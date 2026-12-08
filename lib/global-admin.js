/**
 * Exclusive platform-owner access. The e-mail is an identifier, not proof of identity.
 * Proof is the high-entropy password stored as a Netlify function secret.
 * A successful authentication is bound to a single elevated DB session, and the
 * session loses elevation immediately when the environment secret is rotated.
 */
import { query } from './db.js';
import { sha256, hashPassword, constantTimeEqual } from './crypto.js';

export const GLOBAL_ADMIN_EMAIL = 'ninadxbuilds@gmail.com';
const ATTEMPT_KEY = 'global-admin:' + GLOBAL_ADMIN_EMAIL;

export function adminPasswordConfigured() {
  const secret = process.env.GLOBAL_ADMIN_PASSWORD;
  return typeof secret === 'string' && secret.length >= 16 && secret.length <= 200 &&
    !['YOUR_ADMIN_PASSWORD','CHANGE_ME','PASSWORD'].includes(secret.trim().toUpperCase());
}
export function adminSessionTag() {
  return adminPasswordConfigured() ? sha256('ReplyPilot elevated admin session v1:' + process.env.GLOBAL_ADMIN_PASSWORD) : '';
}
export function isGlobalAdminEmail(value) {
  return String(value || '').trim().toLowerCase() === GLOBAL_ADMIN_EMAIL;
}
const invalid = () => Object.assign(new Error('Incorrect administrator email or password.'), {status:401});

export async function loginGlobalAdmin(email, password) {
  if (!adminPasswordConfigured()) throw Object.assign(new Error('Global Admin is not configured. Add a strong GLOBAL_ADMIN_PASSWORD (16+ characters) to Netlify environment variables and redeploy.'), {status:503, publicSetup:true});
  const normalized = String(email || '').trim().toLowerCase();
  const attempts = await query(`SELECT attempts FROM rp_login_attempts WHERE email=$1 AND window_start>now()-interval '15 minutes'`, [ATTEMPT_KEY]);
  if (Number(attempts[0]?.attempts || 0) >= 8) throw Object.assign(new Error('Too many unsuccessful admin sign-in attempts. Try again after 15 minutes.'), {status:429});
  const allowedEmail = constantTimeEqual(normalized, GLOBAL_ADMIN_EMAIL);
  const allowedPassword = typeof password === 'string' && password.length >= 16 && password.length <= 200 &&
    constantTimeEqual(password, process.env.GLOBAL_ADMIN_PASSWORD);
  if (!allowedEmail || !allowedPassword) {
    await query(`INSERT INTO rp_login_attempts(email,attempts,window_start) VALUES ($1,1,now())
      ON CONFLICT(email) DO UPDATE SET attempts=CASE WHEN rp_login_attempts.window_start>now()-interval '15 minutes' THEN rp_login_attempts.attempts+1 ELSE 1 END,
      window_start=CASE WHEN rp_login_attempts.window_start>now()-interval '15 minutes' THEN rp_login_attempts.window_start ELSE now() END`, [ATTEMPT_KEY]);
    throw invalid();
  }
  // Never grant a role merely by matching an e-mail address. This upsert runs
  // ONLY after a successful secret comparison against the Netlify server secret.
  const passwordHash = hashPassword(password);
  const records = await query(`INSERT INTO rp_users(name,email,password_hash,role,status,last_login_at,last_seen_at)
    VALUES ('Global Administrator',$1,$2,'admin','active',now(),now())
    ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash, role='admin', status='active',
    last_login_at=now(),last_seen_at=now(),updated_at=now()
    RETURNING id,name,email,role,status`, [GLOBAL_ADMIN_EMAIL,passwordHash]);
  const user = records[0];
  if (!user) throw Object.assign(new Error('Could not provision the Global Admin account.'), {status:503});
  await query(`INSERT INTO rp_preferences(user_id) VALUES ($1) ON CONFLICT(user_id) DO NOTHING`, [user.id]);
  // Invalidate prior regular/member/admin sessions for this account on privileged login.
  await query('DELETE FROM rp_sessions WHERE user_id=$1', [user.id]);
  await query('DELETE FROM rp_login_attempts WHERE email=$1', [ATTEMPT_KEY]);
  await query(`INSERT INTO rp_admin_audit(actor_user_id,target_user_id,action,detail)
    VALUES ($1,$1,'global_admin_login','Exclusive Global Admin password verified; sessions rotated')`, [user.id]);
  return user;
}
