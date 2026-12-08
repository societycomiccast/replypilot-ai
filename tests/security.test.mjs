import test from 'node:test';
import assert from 'node:assert/strict';
import {randomSecret,sha256,constantTimeEqual,hashPassword,checkPassword,encrypt,decrypt} from '../lib/crypto.js';

process.env.ENCRYPTION_KEY='f'.repeat(64);
test('different secrets generated for each connection',()=>assert.notEqual(randomSecret(),randomSecret()));
test('password hashing uses salt and validates securely',()=>{
  const first=hashPassword('the-good-secret-1234'),second=hashPassword('the-good-secret-1234');
  assert.notEqual(first,second);assert.ok(checkPassword('the-good-secret-1234',first));assert.ok(!checkPassword('bad-password12345',first));
  assert.throws(()=>hashPassword('short'),/Password/);
});
test('credential encryption roundtrips without plaintext',()=>{
  const secret='user-owned-cloudflare-api-token-123';const ciphertext=encrypt(secret);
  assert.ok(!ciphertext.includes(secret));assert.equal(decrypt(ciphertext),secret);
  assert.throws(()=>decrypt(ciphertext.slice(0,-3)+'abc'));
});
test('key and hash comparisons are timing-safe',()=>{
  assert.equal(sha256('one').length,64);assert.ok(constantTimeEqual('same','same'));assert.ok(!constantTimeEqual('x','y'));
});
