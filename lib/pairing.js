/* Ephemeral pairing exchange. The hosted app never receives Instagram plaintext credentials. */
const STATES = {
  whatsapp: new Set(['connecting','scan_qr','connected','disconnected','logged_out','error']),
  instagram: new Set(['connecting','login_required','logging_in','connected','login_failed','disconnected','error'])
};
export function verifyPairingUpdate(data) {
  if (!data || !STATES[data.platform]?.has(data.status)) throw Object.assign(new Error('Invalid pairing status or platform.'), {status:400});
  const qr = data.qrDataUrl || '';
  if (qr && (data.platform !== 'whatsapp' || data.status !== 'scan_qr' || !/^data:image\/png;base64,[A-Za-z0-9+/=]{100,95000}$/.test(qr)))
    throw Object.assign(new Error('Invalid QR image.'), {status:400});
  if (data.status === 'scan_qr' && !qr) throw Object.assign(new Error('QR image missing.'), {status:400});
  const publicKey = String(data.publicKey || '');
  if (publicKey && (data.platform !== 'instagram' || !/^-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+/=\n]{100,1800}\n-----END PUBLIC KEY-----\n?$/.test(publicKey)))
    throw Object.assign(new Error('Invalid Instagram login key.'), {status:400});
  const account = typeof data.account === 'string' ? data.account.slice(0,100).replace(/[\r\n<>]/g, '') : '';
  const error = typeof data.error === 'string' ? data.error.slice(0,100).replace(/[\r\n<>]/g, '') : '';
  return {platform:data.platform,status:data.status,qr,publicKey,account,error};
}
export function verifyEncryptedLogin(data) {
  // Only ciphertext from Web Crypto is accepted; no plaintext username/password fields.
  if (!data || typeof data !== 'object' || Object.keys(data).some(k => !['wrappedKey','iv','ciphertext'].includes(k)))
    throw Object.assign(new Error('Send encrypted login data only.'), {status:400});
  for (const [key,min,max] of [['wrappedKey',340,750],['iv',16,24],['ciphertext',40,6400]]) {
    if (typeof data[key] !== 'string' || !new RegExp(`^[A-Za-z0-9_-]{${min},${max}}$`).test(data[key]))
      throw Object.assign(new Error('Invalid encrypted login data.'), {status:400});
  }
  return {wrappedKey:data.wrappedKey,iv:data.iv,ciphertext:data.ciphertext};
}
export function pairingView(record,now=Date.now()) {
  if (!record || now-new Date(record.updated_at).getTime() > 150000) return {status:'offline',online:false};
  const result={status:record.status,online:true,updatedAt:record.updated_at,account:record.account||'',error:record.error||''};
  if (record.status==='scan_qr' && record.qr_cipher && record.expires_at && new Date(record.expires_at).getTime()>now)
    result.hasQr=true;
  if (record.public_key && record.status !== 'connected') result.publicKey=record.public_key;
  return result;
}
