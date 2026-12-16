import { createHash } from 'node:crypto';

const OPERATORS = new Set(['>=', '<=', '==']);
const FIELDS = ['hypothesisId', 'metric', 'operator', 'threshold', 'maxRuns', 'registeredAt'];

const canonicalIso = (v) => {
  if (typeof v !== 'string') return false;
  const d = new Date(v);
  return !Number.isNaN(d.getTime()) && d.toISOString() === v;
};

export function registerExperiment(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input) || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) {
    throw new TypeError('input must be a plain object');
  }
  const keys = Object.keys(input);
  const extra = keys.filter((k) => !FIELDS.includes(k));
  if (extra.length) throw new Error(`unexpected field(s): ${extra.join(', ')}`);
  const missing = FIELDS.filter((k) => !Object.prototype.hasOwnProperty.call(input, k));
  if (missing.length) throw new Error(`missing field(s): ${missing.join(', ')}`);

  const { hypothesisId, metric, operator, threshold, maxRuns, registeredAt } = input;
  if (typeof hypothesisId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(hypothesisId)) throw new Error('invalid hypothesisId');
  if (typeof metric !== 'string' || metric.trim() === '' || metric.length > 100) throw new Error('invalid metric');
  if (!OPERATORS.has(operator)) throw new Error('invalid operator');
  if (typeof threshold !== 'number' || !Number.isFinite(threshold)) throw new Error('invalid threshold');
  if (!Number.isInteger(maxRuns) || maxRuns < 1 || maxRuns > 100) throw new Error('invalid maxRuns');
  if (!canonicalIso(registeredAt)) throw new Error('invalid registeredAt');

  const manifest = { schemaVersion: 1, hypothesisId, metric, operator, threshold, maxRuns, registeredAt };
  const sha256 = createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
  return { manifest, sha256, executionAuthorized: false };
}
