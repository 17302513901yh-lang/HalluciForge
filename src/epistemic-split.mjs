const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/;
const KINDS = new Set([
  "observation",
  "sourced_claim",
  "unsupported_claim",
  "speculation",
  "creative_seed",
  "action",
]);
const ALLOWED_KEYS = new Set(["id", "kind", "text", "sourceIds"]);
const MAX_FRAGMENTS = 50;
const MAX_TEXT_LENGTH = 2000;
const MAX_SOURCE_IDS = 10;

const STATUS_BY_KIND = new Map([
  ["observation", "unverified"],
  ["sourced_claim", "caller_cited"],
  ["unsupported_claim", "unverified"],
  ["speculation", "speculative"],
  ["creative_seed", "speculative"],
  ["action", "proposed"],
]);

function fail(message) {
  throw new TypeError(message);
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function validateText(value, index) {
  if (typeof value !== "string") {
    fail(`fragments[${index}].text must be a string`);
  }
  if (value.trim().length === 0) {
    fail(`fragments[${index}].text must not be blank`);
  }
  if (value.length > MAX_TEXT_LENGTH) {
    fail(`fragments[${index}].text must be at most ${MAX_TEXT_LENGTH} characters`);
  }
  return value;
}

function validateKind(value, index) {
  if (typeof value !== "string" || !KINDS.has(value)) {
    fail(`fragments[${index}].kind must be one of ${[...KINDS].join(", ")}`);
  }
  return value;
}

function validateSourceIds(value, kind, index) {
  if (value === undefined) {
    if (kind === "sourced_claim") {
      fail(`fragments[${index}].sourceIds is required for sourced_claim`);
    }
    return [];
  }
  if (kind !== "sourced_claim") {
    fail(`fragments[${index}].sourceIds is only allowed for sourced_claim`);
  }
  if (!Array.isArray(value)) {
    fail(`fragments[${index}].sourceIds must be an array`);
  }
  if (value.length < 1 || value.length > MAX_SOURCE_IDS) {
    fail(`fragments[${index}].sourceIds must contain 1..${MAX_SOURCE_IDS} ids`);
  }
  const seen = new Set();
  const ids = [];
  for (let j = 0; j < value.length; j += 1) {
    const id = value[j];
    if (typeof id !== "string" || !ID_PATTERN.test(id)) {
      fail(`fragments[${index}].sourceIds[${j}] is not a valid id`);
    }
    if (seen.has(id)) {
      fail(`fragments[${index}].sourceIds contains duplicate id "${id}"`);
    }
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

export function epistemicSplit(fragments) {
  if (!Array.isArray(fragments)) {
    fail("fragments must be an array");
  }
  if (fragments.length < 1 || fragments.length > MAX_FRAGMENTS) {
    fail(`fragments must contain 1..${MAX_FRAGMENTS} items`);
  }

  const seenIds = new Set();
  const out = [];

  for (let i = 0; i < fragments.length; i += 1) {
    const fragment = fragments[i];
    if (!isPlainObject(fragment)) {
      fail(`fragments[${i}] must be a plain object`);
    }

    for (const key of Object.keys(fragment)) {
      if (!ALLOWED_KEYS.has(key)) {
        fail(`fragments[${i}] contains unsupported key "${key}"`);
      }
    }

    const { id, kind, text, sourceIds } = fragment;

    if (typeof id !== "string" || !ID_PATTERN.test(id)) {
      fail(`fragments[${i}].id is not a valid id`);
    }
    if (seenIds.has(id)) {
      fail(`fragments[${i}].id "${id}" is duplicated`);
    }
    seenIds.add(id);

    const validKind = validateKind(kind, i);
    const validText = validateText(text, i);
    const validSourceIds = validateSourceIds(sourceIds, validKind, i);

    out.push({
      id,
      kind: validKind,
      text: validText,
      sourceIds: validSourceIds,
      status: STATUS_BY_KIND.get(validKind),
    });
  }

  return {
    schemaVersion: 1,
    fragments: out,
    verified: false,
    executionAuthorized: false,
  };
}
