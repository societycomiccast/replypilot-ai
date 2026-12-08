let cached;
let neonFactory;
let queryStub;
export function __setTestQuery(fn) { if (process.env.NODE_ENV !== 'test') throw new Error('Test adapter is disabled outside NODE_ENV=test.'); queryStub = fn; } 
let initialized;
export function databaseConfigured() { return Boolean(process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('YOUR_NEON_HOST')); }
export async function db() {
  if (!databaseConfigured()) throw new Error('DATABASE_URL is missing. Add a Neon Postgres database in Netlify.');
  if (!neonFactory) ({ neon: neonFactory } = await import('@neondatabase/serverless'));
  if (!cached) cached = neonFactory(process.env.DATABASE_URL);
  return cached;
}
export async function query(statement, params = []) { if (queryStub) return queryStub(statement,params); return (await db()).query(statement, params); }

const migrations = [
`CREATE TABLE IF NOT EXISTS rp_users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
 email text NOT NULL UNIQUE, password_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
)`,
`CREATE TABLE IF NOT EXISTS rp_sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
)`,
`CREATE TABLE IF NOT EXISTS rp_preferences (
 user_id uuid PRIMARY KEY REFERENCES rp_users(id) ON DELETE CASCADE,
 business_name text NOT NULL DEFAULT 'My business',
 prompt text NOT NULL DEFAULT 'You are a friendly, concise customer support assistant. Answer using only the supplied business information. Do not invent prices, promises, availability or links. If unsure, ask the customer for details or offer human support.',
 knowledge text NOT NULL DEFAULT '',
 tone text NOT NULL DEFAULT 'Friendly & concise',
 auto_enabled boolean NOT NULL DEFAULT false,
 pilot_mode boolean NOT NULL DEFAULT true,
 max_reply_tokens integer NOT NULL DEFAULT 170,
 bridge_key_hash text,
 updated_at timestamptz NOT NULL DEFAULT now()
)`,
`CREATE TABLE IF NOT EXISTS rp_cloudflare (
 user_id uuid PRIMARY KEY REFERENCES rp_users(id) ON DELETE CASCADE,
 account_id text NOT NULL, token_cipher text NOT NULL,
 model text NOT NULL, checked_at timestamptz,
 last_error text, updated_at timestamptz NOT NULL DEFAULT now()
)`,
`CREATE TABLE IF NOT EXISTS rp_channels (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 platform text NOT NULL CHECK (platform IN ('whatsapp','instagram')),
 mode text NOT NULL DEFAULT 'companion' CHECK (mode IN ('companion','official')),
 provider_id text NOT NULL DEFAULT '',
 token_cipher text, app_secret_cipher text, verify_token_cipher text,
 webhook_key text NOT NULL UNIQUE,
 enabled boolean NOT NULL DEFAULT false,
 last_seen_at timestamptz, last_error text,
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,platform)
)`,
`CREATE TABLE IF NOT EXISTS rp_threads (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 platform text NOT NULL CHECK (platform IN ('whatsapp','instagram')),
 sender_id text NOT NULL, display_name text NOT NULL DEFAULT 'Unknown',
 allowed boolean NOT NULL DEFAULT false, handoff boolean NOT NULL DEFAULT false,
 last_error text, last_activity timestamptz NOT NULL DEFAULT now(),
 locked_until timestamptz,
 UNIQUE(user_id,platform,sender_id)
)`,
`CREATE TABLE IF NOT EXISTS rp_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 thread_id uuid NOT NULL REFERENCES rp_threads(id) ON DELETE CASCADE,
 platform text NOT NULL,
 direction text NOT NULL CHECK(direction IN ('incoming','outgoing')),
 source text NOT NULL CHECK(source IN ('user','ai','manual','test')),
 body text NOT NULL,
 status text NOT NULL DEFAULT 'received', external_id text,
 response_to_id uuid,
 error text,
 created_at timestamptz NOT NULL DEFAULT now()
)`,
`CREATE UNIQUE INDEX IF NOT EXISTS rp_msg_external_id ON rp_messages(user_id,platform,external_id,direction) WHERE external_id IS NOT NULL`,
`CREATE UNIQUE INDEX IF NOT EXISTS rp_ai_response_single ON rp_messages(thread_id,response_to_id) WHERE source='ai' AND response_to_id IS NOT NULL`,
`CREATE INDEX IF NOT EXISTS rp_msg_thread_created ON rp_messages(thread_id,created_at)`,
`CREATE INDEX IF NOT EXISTS rp_thread_user_recent ON rp_threads(user_id,last_activity DESC)`,
`CREATE TABLE IF NOT EXISTS rp_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 platform text NOT NULL, message_id uuid NOT NULL UNIQUE REFERENCES rp_messages(id) ON DELETE CASCADE,
 sender_id text NOT NULL, body text NOT NULL,
 status text NOT NULL DEFAULT 'queued', attempts integer NOT NULL DEFAULT 0,
 lease_until timestamptz, error text,
 created_at timestamptz NOT NULL DEFAULT now()
)`,
`CREATE INDEX IF NOT EXISTS rp_outbox_pending ON rp_outbox(user_id,platform,created_at) WHERE status IN ('queued','leased')`,
`CREATE TABLE IF NOT EXISTS rp_events (
 id bigserial PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 severity text NOT NULL DEFAULT 'info', event text NOT NULL,
 detail text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
)`,
`CREATE INDEX IF NOT EXISTS rp_events_user_time ON rp_events(user_id,created_at DESC)`,
`CREATE TABLE IF NOT EXISTS rp_login_attempts (
 email text PRIMARY KEY, attempts integer NOT NULL DEFAULT 0,
 window_start timestamptz NOT NULL DEFAULT now()
)`
];
const v12Migrations = [
`ALTER TABLE rp_users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'member' CHECK(role IN ('member','admin'))`,
`ALTER TABLE rp_users ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended'))`,
`ALTER TABLE rp_users ADD COLUMN IF NOT EXISTS last_login_at timestamptz`,
`ALTER TABLE rp_users ADD COLUMN IF NOT EXISTS last_seen_at timestamptz`,
`ALTER TABLE rp_users ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now()`,
`CREATE INDEX IF NOT EXISTS rp_users_seen_time ON rp_users(last_seen_at DESC)`,
`CREATE TABLE IF NOT EXISTS rp_feature_flags (
 key text PRIMARY KEY, enabled boolean NOT NULL DEFAULT true,
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by uuid REFERENCES rp_users(id) ON DELETE SET NULL
)`,
`CREATE TABLE IF NOT EXISTS rp_feature_overrides (
 user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 flag_key text NOT NULL REFERENCES rp_feature_flags(key) ON DELETE CASCADE,
 enabled boolean NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by uuid REFERENCES rp_users(id) ON DELETE SET NULL,
 PRIMARY KEY(user_id,flag_key)
)`,
`CREATE TABLE IF NOT EXISTS rp_admin_audit (
 id bigserial PRIMARY KEY,
 actor_user_id uuid REFERENCES rp_users(id) ON DELETE SET NULL,
 target_user_id uuid REFERENCES rp_users(id) ON DELETE SET NULL,
 action text NOT NULL, detail text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now()
)`,
`CREATE INDEX IF NOT EXISTS rp_admin_audit_time ON rp_admin_audit(created_at DESC)`,
`CREATE INDEX IF NOT EXISTS rp_admin_audit_target ON rp_admin_audit(target_user_id,created_at DESC)`,
`CREATE INDEX IF NOT EXISTS rp_messages_user_direction ON rp_messages(user_id,direction,created_at DESC)`,
`INSERT INTO rp_feature_flags(key,enabled) VALUES
 ('registrations',true),('ai_auto_reply',true),('ai_playground',true),('manual_replies',true),
 ('whatsapp',true),('instagram',true),('whatsapp_personal',true),('whatsapp_official',true),
 ('instagram_personal',true),('instagram_official',true)
 ON CONFLICT(key) DO NOTHING`
];
const v13Migrations = [
`INSERT INTO rp_feature_flags(key,enabled) VALUES ('ai_coaching',true) ON CONFLICT(key) DO NOTHING`,
`CREATE TABLE IF NOT EXISTS rp_coaching_lessons (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 instruction text NOT NULL,
 example_customer text NOT NULL DEFAULT '',
 preferred_reply text NOT NULL DEFAULT '',
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
)`,
`CREATE INDEX IF NOT EXISTS rp_coaching_user_enabled ON rp_coaching_lessons(user_id,enabled,created_at DESC)`
];
const v14Migrations = [
`INSERT INTO rp_feature_flags(key,enabled) VALUES ('daily_insights',true),('contact_memory',true) ON CONFLICT(key) DO NOTHING`,
`CREATE TABLE IF NOT EXISTS rp_insight_settings (
 user_id uuid PRIMARY KEY REFERENCES rp_users(id) ON DELETE CASCADE,
 timezone text NOT NULL DEFAULT 'UTC',
 enabled boolean NOT NULL DEFAULT false,
 memory_enabled boolean NOT NULL DEFAULT true,
 last_generated_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now()
)`,
`CREATE TABLE IF NOT EXISTS rp_daily_digests (
 user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 day date NOT NULL, timezone text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','generating','ready','error')),
 report jsonb NOT NULL DEFAULT '{}'::jsonb,
 counts jsonb NOT NULL DEFAULT '{}'::jsonb,
 coverage jsonb NOT NULL DEFAULT '{}'::jsonb,
 lease_until timestamptz,
 last_error text,
 generated_at timestamptz,
 PRIMARY KEY(user_id,day)
)`,
`CREATE INDEX IF NOT EXISTS rp_daily_user_time ON rp_daily_digests(user_id,day DESC)`,
`CREATE TABLE IF NOT EXISTS rp_contact_notes (
 user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 thread_id uuid NOT NULL REFERENCES rp_threads(id) ON DELETE CASCADE,
 day date NOT NULL,
 what_they_wanted text NOT NULL DEFAULT '',
 outcome text NOT NULL DEFAULT '', follow_up text NOT NULL DEFAULT '',
 memory_note text NOT NULL DEFAULT '',
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,thread_id,day)
)`,
`CREATE INDEX IF NOT EXISTS rp_contact_notes_recent ON rp_contact_notes(user_id,thread_id,day DESC)`
];
const v17Migrations = [
`CREATE TABLE IF NOT EXISTS rp_companion_pairing (
 user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 platform text NOT NULL CHECK(platform IN ('whatsapp','instagram')),
 status text NOT NULL DEFAULT 'offline',
 qr_cipher text,
 public_key text,
 account text NOT NULL DEFAULT '',
 error text NOT NULL DEFAULT '',
 expires_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,platform)
)`,
`CREATE TABLE IF NOT EXISTS rp_companion_auth_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES rp_users(id) ON DELETE CASCADE,
 platform text NOT NULL CHECK(platform='instagram'),
 encrypted_command jsonb NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','claimed')),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '90 seconds'
)`,
`CREATE INDEX IF NOT EXISTS rp_auth_requests_pending ON rp_companion_auth_requests(user_id,platform,created_at DESC) WHERE state='pending'`
];
const v19Migrations = [
  `ALTER TABLE rp_sessions ADD COLUMN IF NOT EXISTS admin_verified_at timestamptz`,
  `ALTER TABLE rp_sessions ADD COLUMN IF NOT EXISTS admin_secret_tag text`
];
export const migrationCount = migrations.length + v12Migrations.length + v13Migrations.length + v14Migrations.length + v17Migrations.length + v19Migrations.length;
export async function ensureSchema() {
  if(initialized) return initialized;
  initialized=(async()=>{
    await query(`CREATE TABLE IF NOT EXISTS rp_meta (key text PRIMARY KEY,value text NOT NULL)`);
    const found=await query(`SELECT value FROM rp_meta WHERE key='schema_version'`);
    const version=Number(found[0]?.value||0);
    if(version>=19) return;
    // All statements are idempotent: safe to upgrade databases deployed by v1.0/v1.1.
    for(const statement of migrations) await query(statement);
    for(const statement of v12Migrations) await query(statement);
    for(const statement of v13Migrations) await query(statement);
    for(const statement of v14Migrations) await query(statement);
    for(const statement of v17Migrations) await query(statement);
    for(const statement of v19Migrations) await query(statement);
    await query(`INSERT INTO rp_meta(key,value) VALUES ('schema_version','19')
      ON CONFLICT(key) DO UPDATE SET value='17'`);
  })().catch(error=>{initialized=null;throw error;});
  return initialized;
}
export async function audit(userId,event,detail='',severity='info') {
  // No message bodies, passwords, access tokens or companion keys should be recorded here.
  try { await query('INSERT INTO rp_events(user_id,event,detail,severity) VALUES ($1,$2,$3,$4)',[userId,event,String(detail).slice(0,400),severity]); }
  catch(e) { console.warn('audit failed:',e.message); }
}
