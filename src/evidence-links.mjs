import { createHash } from "node:crypto";

// Reports have already passed input and referential-integrity checks.
export function assertedEvidenceLinks(reports) {
  const tuples = new Map();
  for (const {claimId, sourceId, relation, excerpt} of reports) {
    const key = JSON.stringify([claimId, sourceId, relation, excerpt]);
    if (tuples.has(key)) continue;
    const linkId = "link-v1-" + createHash("sha256").update(key).digest("hex");
    tuples.set(key, {linkId, claimId, sourceId, relation, excerpt, status:"caller_reported", verified:false});
  }
  return [...tuples.values()].sort((a,b) => a.linkId < b.linkId ? -1 : a.linkId > b.linkId ? 1 : 0);
}
