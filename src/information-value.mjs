import { assertUnique } from "./schema.mjs";
import { round } from "./text.mjs";

// Which check should come next? The one that is expected to remove most uncertainty for its cost. A check that
// comes out the same whether the claim holds or not is worth nothing, however convincing its result looks.
const entropy = (p) => (p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p)));

// Belief after each outcome, with the chance of that outcome.
function outcomes(belief, check) {
  const positive = belief * check.ifTrue + (1 - belief) * check.ifFalse;
  return [
    { result: "positive", chance: positive, belief: positive ? (belief * check.ifTrue) / positive : belief },
    { result: "negative", chance: 1 - positive, belief: positive < 1 ? (belief * (1 - check.ifTrue)) / (1 - positive) : belief },
  ];
}
const gainOf = (states, check) => states.reduce((sum, state) => sum + state.chance * (entropy(state.belief) - outcomes(state.belief, check).reduce((rest, out) => rest + out.chance * entropy(out.belief), 0)), 0);
const advance = (states, check) => {
  const next = new Map();
  for (const state of states) for (const out of outcomes(state.belief, check)) {
    const key = out.belief.toFixed(9);
    const entry = next.get(key) ?? { chance: 0, belief: out.belief };
    entry.chance += state.chance * out.chance;
    next.set(key, entry);
  }
  return [...next.values()].filter((state) => state.chance > 1e-12);
};

export function informationValue({ claims, checks, budget }) {
  assertUnique(claims, "claim");
  assertUnique(checks, "check");
  const byId = new Map(claims.map((claim) => [claim.id, claim]));
  for (const check of checks) if (!byId.has(check.claimId)) throw new Error(`Check "${check.id}" is about unknown claim "${check.claimId}"`);
  const weight = (claim) => claim.importance ?? 1;

  const ranked = checks.map((check) => {
    const claim = byId.get(check.claimId);
    const [yes, no] = outcomes(claim.belief, check);
    const gain = gainOf([{ chance: 1, belief: claim.belief }], check);
    const acts = (belief) => belief >= claim.actAbove;
    const notes = [];
    if (check.ifTrue === check.ifFalse) notes.push("says_nothing");
    else if (check.ifTrue < check.ifFalse) notes.push("reversed_probabilities");
    else if (check.ifFalse >= 0.5) notes.push("mostly_confirms");
    const decides = claim.actAbove === undefined ? null : [yes, no].some((out) => out.chance > 0 && acts(out.belief) !== acts(claim.belief));
    if (decides === false) notes.push("cannot_change_decision");
    return { id: check.id, claimId: claim.id, bits: round(gain), cost: check.cost, value: round((gain * weight(claim)) / check.cost), beliefNow: claim.belief, ifPositive: round(yes.belief), ifNegative: round(no.belief), ...(decides === null ? {} : { canChangeDecision: decides }), notes };
  });
  ranked.sort((a, b) => Number(b.canChangeDecision ?? true) - Number(a.canChangeDecision ?? true) || b.value - a.value || a.cost - b.cost || (a.id < b.id ? -1 : 1));

  // Greedy plan: after each step the gain of the rest is counted again, because two checks of one claim overlap.
  const states = new Map(claims.map((claim) => [claim.id, [{ chance: 1, belief: claim.belief }]]));
  const useful = new Set(ranked.filter((entry) => entry.canChangeDecision !== false).map((entry) => entry.id));
  let open = checks.filter((check) => useful.has(check.id));
  let spent = 0;
  const plan = [];
  while (open.length && plan.length < 10) {
    const options = open.filter((check) => budget === undefined || spent + check.cost <= budget + 1e-9)
      .map((check) => ({ check, gain: gainOf(states.get(check.claimId), check) }))
      .filter((entry) => entry.gain > 1e-6)
      .sort((a, b) => (b.gain * weight(byId.get(b.check.claimId))) / b.check.cost - (a.gain * weight(byId.get(a.check.claimId))) / a.check.cost || (a.check.id < b.check.id ? -1 : 1));
    if (!options.length) break;
    const { check, gain } = options[0];
    spent += check.cost;
    states.set(check.claimId, advance(states.get(check.claimId), check));
    plan.push({ id: check.id, claimId: check.claimId, extraBits: round(gain), spent: round(spent) });
    open = open.filter((entry) => entry !== check);
  }
  const unchecked = claims.filter((claim) => !checks.some((check) => check.claimId === claim.id)).map((claim) => claim.id);
  return {
    schemaVersion: 1,
    ranked,
    plan,
    ...(budget === undefined ? {} : { budget }),
    uncertainty: { before: round(claims.reduce((sum, claim) => sum + entropy(claim.belief), 0)), expectedAfterPlan: round(claims.reduce((sum, claim) => sum + states.get(claim.id).reduce((rest, state) => rest + state.chance * entropy(state.belief), 0), 0)) },
    withoutCheck: unchecked,
    executionAuthorized: false,
    nextAction: plan.length ? `Do "${plan[0].id}" first, then run this again with the new belief: the best next step depends on the result.` : "No listed check removes uncertainty that matters. Think of a check that would come out differently if the claim is false.",
    limitations: ["All numbers are your own estimates; the order is only as good as they are. Change them and see whether the first step stays the same.", "Checks of one claim are treated as independent. Two checks on the same data are not.", "A belief of exactly 0 or 1 cannot be changed by any check."],
  };
}
