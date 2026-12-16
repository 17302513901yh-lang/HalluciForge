import {pairedSummary} from "../src/paired-summary.mjs";

// Executors receive only these public inputs. Pass the held-out labels
// separately to the scorer after both sets of predictions are frozen.
export function scoreFrozenPairs(expected, baseline, candidate) {
  function index(rows) {
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 1000) throw new TypeError("Invalid case count");
    const result = new Map();
    for (const row of rows) {
      if (!row || typeof row.id !== "string" || !row.id.trim() || row.id.length > 100 ||
          typeof row.label !== "string" || !row.label.trim() || row.label.length > 100 ||
          result.has(row.id)) throw new TypeError("Invalid or duplicate case");
      result.set(row.id, row.label);
    }
    return result;
  }
  const truth=index(expected), left=index(baseline), right=index(candidate);
  if (left.size !== truth.size || right.size !== truth.size) throw new Error("Missing or unexpected case");
  const cases = [];
  for (const [id,label] of truth) {
    if (!left.has(id) || !right.has(id)) throw new Error("Missing or unexpected case");
    cases.push({id,baseline:left.get(id)===label,candidate:right.get(id)===label});
  }
  return {...pairedSummary(cases),externalSuperiorityEstablished:false};
}
