import { createHash } from 'node:crypto';

const MAX_B64 = 174764, MAX_BYTES = 131072, HEX64 = /^[0-9a-f]{64}$/;
const isPlain = v => v !== null && typeof v === 'object' && !Array.isArray(v) &&
  (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

export function fingerprintBytes(base64, expected) {
  if (typeof base64 !== 'string') throw new TypeError('base64 must be a string');
  if (base64.length > MAX_B64) throw new RangeError('base64 exceeds maximum length');
  if (base64.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(base64)) throw new TypeError("Invalid base64");
  const pad = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  if (base64.length / 4 * 3 - pad > MAX_BYTES) throw new RangeError("decoded bytes exceed maximum length");
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length > MAX_BYTES) throw new RangeError('decoded bytes exceed maximum length');
  if (bytes.toString('base64') !== base64) throw new TypeError('base64 is not canonical');
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (expected !== undefined) {
    if (typeof expected !== 'string' || !HEX64.test(expected)) throw new TypeError('expectedSha256 must be 64 lowercase hex chars');
    if (expected !== hash) throw new Error('sha256 mismatch');
  }
  return { id: 'sha256:' + hash, contentHash: hash, byteLength: bytes.length };
}

export function sourceEvidence(base64, metadata = {}) {
  if (!isPlain(metadata)) throw new TypeError('metadata must be a plain JSON object');
  const allowed = ['locator', 'license', 'mediaType', 'expectedSha256'];
  for (const key of Object.keys(metadata)) if (!allowed.includes(key)) throw new TypeError('unexpected metadata property: ' + key);
  const str = (key) => {
    if (!has(metadata, key) || metadata[key] === undefined) return null;
    if (typeof metadata[key] !== 'string') throw new TypeError(key + ' must be a string');
    return metadata[key];
  };
  for (const key of ['locator', 'license', 'mediaType']) {
    const v = str(key);
    if (v !== null && (v.trim() === '' || v.length > 512)) throw new RangeError(key + ' must be nonblank and <=512 chars');
  }
  const expectedSha256 = str('expectedSha256');
  const fp = expectedSha256 === null ? fingerprintBytes(base64) : fingerprintBytes(base64, expectedSha256);
  return {
    schemaVersion: 1, ...fp,
    locator: str('locator'), license: str('license'), mediaType: str('mediaType'),
    authentication: { state: 'caller-declared', verified: false },
  };
}
