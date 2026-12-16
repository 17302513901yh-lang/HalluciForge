export function pairedSummary(rows) {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 1000) {
    throw new TypeError("pairedSummary requires a non-empty array of at most 1000 rows");
  }
  const seen = new Set();
  let wins = 0, losses = 0, ties = 0, baseHits = 0, candHits = 0;
  for (const row of rows) {
    if (row === null || typeof row !== "object") throw new TypeError("row must be an object");
    const { id, baseline, candidate } = row;
    if (typeof id !== "string" || id.trim() === "") throw new TypeError("row id must be a non-blank string");
    if (seen.has(id)) throw new Error(`duplicate row id: ${id}`);
    seen.add(id);
    if (typeof baseline !== "boolean" || typeof candidate !== "boolean") {
      throw new TypeError(`row ${id} requires boolean baseline and candidate`);
    }
    if (baseline) baseHits += 1;
    if (candidate) candHits += 1;
    if (baseline && !candidate) losses += 1;
    else if (!baseline && candidate) wins += 1;
    else ties += 1;
  }
  const cases = rows.length;
  return {
    cases, wins, losses, ties,
    baselineAccuracy: baseHits / cases,
    candidateAccuracy: candHits / cases,
    delta: (wins - losses) / cases,
  };
}
