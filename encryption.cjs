/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS backup utility. */
const fs = require('node:fs');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { pipeline } = require('node:stream/promises');
const header = Buffer.from('CMDBBK01');
async function encrypt(readable, filename, key) {
  if (key.length !== 32) throw new Error('Unexpected backup key length');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(header);
  const destination = fs.createWriteStream(filename, { flags: 'wx' });
  destination.write(Buffer.concat([header, iv]));
  await pipeline(readable, zlib.createGzip({ level: 6 }), cipher, destination);
  fs.appendFileSync(filename, cipher.getAuthTag());
}
function decryptVerified(filename, key) {
  const size = fs.statSync(filename).size;
  if (size < 36 || size > 256 * 1024 * 1024) throw new Error('Invalid backup size');
  const input = fs.readFileSync(filename);
  if (!input.subarray(0, 8).equals(header)) throw new Error('Invalid backup format');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, input.subarray(8, 20));
  decipher.setAAD(header);
  decipher.setAuthTag(input.subarray(-16));
  // Authenticate the entire ciphertext before any SQL is decompressed or executed.
  const compressed = Buffer.concat([decipher.update(input.subarray(20, -16)), decipher.final()]);
  return zlib.gunzipSync(compressed, { maxOutputLength: 512 * 1024 * 1024 });
}
module.exports = { encrypt, decryptVerified };
