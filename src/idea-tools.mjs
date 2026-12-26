import { createHash } from "node:crypto";
import { canon, existingParts } from "./miss-mining.mjs";
import { assertUnique } from "./schema.mjs";
import { excerpt, nameShape, round } from "./text.mjs";

// Tools that work an idea out. They combine, order and calculate what the caller supplies. None of them says that an
// idea is good, new or true, and none of them builds or runs anything.
const refer = (map, id, what) => { if (!map.has(id)) throw new Error(`${what} names unknown id "${id}"`); };

// Chains of parts in which the output of one is the input of the next.
export function recombine({ parts, have = [], want, maxParts = 4 }) {
  assertUnique(parts, "part");
  const chains = [];
  let looked = 0;
  // From the wish back to what is there. A part is used once in a chain.
  const search = (open, used) => {
    looked += 1;
    if (looked > 5000 || chains.length >= 200) return;
    const need = open.filter((item) => !have.includes(item));
    const makers = need.flatMap((item) => parts.filter((part) => part.gives.includes(item) && !used.includes(part)).map((part) => [item, part]));
    if (used.length && (!need.length || !makers.length || used.length >= maxParts)) { chains.push({ used: [...used].reverse(), missing: need }); return; }
    if (used.length && need.length) chains.push({ used: [...used].reverse(), missing: need });
    for (const [item, part] of makers) search([...need.filter((other) => other !== item && !part.gives.includes(other)), ...part.needs], [...used, part]);
  };
  search([want], []);
  const seen = new Set();
  const results = chains.map(({ used, missing }) => ({ parts: used.map((part) => part.id), missing: [...new Set(missing)].sort(), domains: [...new Set(used.map((part) => part.domain).filter(Boolean))], limits: used.flatMap((part) => (part.limit ? [`${part.id}: ${part.limit}`] : [])) }))
    .filter((entry) => { const key = [...entry.parts].sort().join("|") + entry.missing.join(); if (seen.has(key)) return false; seen.add(key); return true; })
    .sort((a, b) => a.missing.length - b.missing.length || a.parts.length - b.parts.length || b.domains.length - a.domains.length || (a.parts.join() < b.parts.join() ? -1 : 1)).slice(0, 10);
  const whole = results.filter((entry) => !entry.missing.length);
  return { schemaVersion: 1, want, status: whole.length ? "complete_chain" : results.length ? "missing_link" : "no_part_gives_this", combinations: results.map((entry) => ({ ...entry, hypothesis: `Together, ${entry.parts.join(", then ")} could give ${want}${entry.missing.length ? `, if there is something that gives ${entry.missing.join(" and ")}` : ""}.` })), ...(looked > 5000 ? { searchCutShort: true } : {}), nextAction: whole.length ? "Try the shortest chain on one real case. Look at the limits first: they add up." : results.length ? `Look for something that gives ${results[0].missing[0]}.` : `No part gives ${want}. Describe the parts in smaller steps, or add one.`, limitations: ["Parts fit when you use the same word for what one gives and the other needs.", "That parts fit on paper does not show that they work together."] };
}

// What would have to change to make this possible?
export function counterfactual({ goal, conditions }) {
  assertUnique(conditions, "condition");
  const byId = new Map(conditions.map((entry) => [entry.id, entry]));
  for (const entry of conditions) for (const id of entry.after ?? []) refer(byId, id, `Condition "${entry.id}"`);
  const open = conditions.filter((entry) => entry.holds !== "yes");
  const blockers = open.filter((entry) => entry.holds === "no" && entry.canChange === false);
  const unknown = open.filter((entry) => entry.holds === "unknown");
  const order = [];
  const state = new Map();
  const visit = (entry, path) => {
    if (state.get(entry.id) === 2) return;
    if (state.get(entry.id) === 1) throw new Error(`Conditions wait for each other: ${[...path, entry.id].join(" -> ")}`);
    state.set(entry.id, 1);
    for (const id of entry.after ?? []) visit(byId.get(id), [...path, entry.id]);
    state.set(entry.id, 2);
    if (entry.holds === "no" && entry.canChange !== false) order.push(entry);
  };
  conditions.forEach((entry) => visit(entry, []));
  const waiting = new Set(blockers.map((entry) => entry.id));
  for (let grew = true; grew;) { grew = false; for (const entry of conditions) if (!waiting.has(entry.id) && (entry.after ?? []).some((id) => waiting.has(id))) { waiting.add(entry.id); grew = true; } }
  const costs = order.filter((entry) => entry.effort !== undefined);
  return { schemaVersion: 1, goal, status: blockers.length ? "blocked" : unknown.length ? "depends_on_unknowns" : order.length ? "possible_if_changed" : "conditions_hold", change: order.map((entry) => ({ id: entry.id, text: entry.text, ...(entry.effort !== undefined ? { effort: entry.effort } : {}), ...(waiting.has(entry.id) ? { waitsForBlocker: true } : {}) })), blockers: blockers.map(({ id, text }) => ({ id, text })), findOutFirst: unknown.map(({ id, text }) => ({ id, text })), effort: { known: round(costs.reduce((sum, entry) => sum + entry.effort, 0)), withoutEstimate: order.length - costs.length }, nextAction: blockers.length ? `As long as "${blockers[0].id}" cannot change, stop here, or look for a goal without it.` : unknown.length ? `Find out first: ${unknown[0].text}` : order.length ? `Start with "${order[0].id}".` : "Every listed condition holds. Then why does it not exist yet? A condition is probably missing from the list.", limitations: ["Only the conditions that you list are considered.", "When every condition holds, the goal is possible on paper. It is not shown to be useful."] };
}

// An invented name often mixes things that do exist. Which ones?
export function creativeError({ mistake, concepts }) {
  const targets = concepts.map((entry) => ({ ...entry, tokens: canon(entry.name), shape: nameShape(entry.name) }));
  const cluster = { name: mistake.name, tokens: canon(mistake.name), kind: "other" };
  const parts = existingParts(cluster, targets);
  const used = parts?.use ?? [];
  const blend = used.length >= 2;
  return { schemaVersion: 1, mistake: mistake.name, status: blend ? "mix_of_existing_things" : used.length === 1 ? "variant_of_one_thing" : "no_known_part", madeOf: used.map((name) => ({ name, ...(concepts.find((entry) => entry.name === name).description ? { description: concepts.find((entry) => entry.name === name).description } : {}) })), newWords: parts?.notCovered ?? canon(mistake.name), boundary: `"${excerpt(mistake.name, 200)}" does not exist. What follows is a separate idea.`, questions: blend ? [`What would ${used.join(" and ")} do together that they cannot do alone?`, "Who would use that, and what do they do now?", "What result would show that the mix adds nothing?"] : used.length ? [`Is this only another name for ${used[0]}?`, "What did the new word promise that is missing now?"] : ["Which need was behind it?", "Which existing thing comes closest?"], ideaEstablished: false, nextAction: blend ? "Describe both parts for hf_recombine, with what each needs and gives." : used.length ? `Compare it with ${used[0]} first.` : "Ask what the agent was trying to do, and pass that as purpose to hf_mine.", limitations: ["Compares words in names. A mix of ideas under a completely new name is not recognised."] };
}

// An order, with how sure that order is. An idea without a user behind it goes to "test the need first".
export function opportunityRank({ ideas }) {
  assertUnique(ideas, "idea");
  const scored = ideas.map((idea) => {
    const sure = idea.confidence ?? 0.5;
    const middle = (idea.value * sure) / idea.effort;
    const low = (idea.value * Math.max(0, sure - 0.25)) / (idea.effort * 1.5);
    const high = (idea.value * Math.min(1, sure + 0.25)) / (idea.effort / 1.5);
    const group = idea.blockers?.length ? "blocked" : !idea.askedByUsers ? "test_the_need_first" : idea.risk >= 0.7 ? "lower_the_risk_first" : "can_start";
    return { id: idea.id, group, score: round(middle), range: [round(low), round(high)], ...(idea.blockers?.length ? { blockers: idea.blockers } : {}), ...(idea.seenInSessions && !idea.askedByUsers ? { note: `Agents expected it in ${idea.seenInSessions} session(s). That is a signal, not a user.` } : {}) };
  });
  const order = { can_start: 0, lower_the_risk_first: 1, test_the_need_first: 2, blocked: 3 };
  scored.sort((a, b) => order[a.group] - order[b.group] || b.score - a.score || (a.id < b.id ? -1 : 1));
  // An idea for which another one gives at least as much for no more effort and risk.
  const beaten = ideas.filter((idea) => ideas.some((other) => other !== idea && other.value >= idea.value && other.effort <= idea.effort && (other.risk ?? 0.5) <= (idea.risk ?? 0.5) && (other.value > idea.value || other.effort < idea.effort || (other.risk ?? 0.5) < (idea.risk ?? 0.5)))).map((idea) => idea.id);
  const [first, second] = scored.filter((entry) => entry.group === scored[0].group);
  return { schemaVersion: 1, ranking: scored, beatenOnEveryPoint: beaten, map: Object.fromEntries(Object.keys(order).map((group) => [group, scored.filter((entry) => entry.group === group).map((entry) => entry.id)])), firstPlace: !second ? "only_one" : first.range[0] > second.range[1] ? "clear" : "close", demandEstablished: false, nextAction: scored[0].group === "can_start" ? `Start with "${scored[0].id}"${second && first.range[0] <= second.range[1] ? `. "${second.id}" is so close that a better estimate can turn them round` : ""}.` : scored[0].group === "test_the_need_first" ? `Ask real users about "${scored[0].id}" before you build it.` : `First remove what is in the way of "${scored[0].id}".`, limitations: ["Value, effort, risk and confidence are your estimates. The range shows what happens when they are a quarter to a half off."] };
}

export function prototypePlan({ idea }) {
  const gaps = [];
  const need = (field, ok, ask) => { if (!ok) gaps.push({ field, ask }); };
  need("problem", idea.problem, "Who has which problem, and when did it last happen?");
  need("hypothesis", idea.hypothesis, "What do you expect to be better, and how would you see that?");
  need("design", idea.design?.length, "Which few parts does the smallest version have?");
  need("acceptance", idea.acceptance?.length, "Which result makes it good enough, and how is it measured?");
  need("tests", idea.tests?.length, "Which cases must work, and which must be refused?");
  need("counterevidence", idea.counterevidence?.length, "What already speaks against it?");
  need("stopRules", idea.stopRules?.length, "Which result ends it?");
  need("limits", idea.maxDays !== undefined || idea.maxCost !== undefined, "How much time or money may it take at most?");
  if (idea.tests?.length && !idea.tests.some((entry) => entry.kind === "must_fail")) gaps.push({ field: "tests", ask: "Add a case that has to be refused. A prototype that accepts everything passes too." });
  if (idea.design?.length > 7) gaps.push({ field: "design", ask: `${idea.design.length} parts is a lot for a first version. Which three can wait?` });
  const line = (value) => value.replace(/\s+/g, " ").trim();
  const list = (title, items) => (items?.length ? ["", `## ${title}`, ...items.map((entry) => `- ${line(entry)}`)] : []);
  const plan = [`# Prototype: ${line(idea.title)}`, ...(idea.fromMistake ? ["", `Comes from a mistake: "${line(idea.fromMistake)}". That statement stays false.`] : []), ...list("Problem", idea.problem && [idea.problem]), ...list("Expectation", idea.hypothesis && [idea.hypothesis]), ...list("Smallest version", idea.design), ...list("Good enough when", idea.acceptance), ...list("Cases", idea.tests?.map((entry) => `${entry.kind === "must_fail" ? "Must be refused" : "Must work"}: ${entry.text}`)), ...list("Speaks against it", idea.counterevidence), ...list("Stop when", idea.stopRules), ...list("At most", [idea.maxDays !== undefined ? `${idea.maxDays} days` : null, idea.maxCost !== undefined ? `${idea.maxCost} in cost` : null].filter(Boolean)), ...list("Still open", gaps.map((entry) => entry.ask))].join("\n");
  return { schemaVersion: 1, id: idea.id, status: gaps.length ? "plan_has_gaps" : "ready_to_hand_over", gaps, plan, records: { mistake: idea.fromMistake ? { text: idea.fromMistake, status: "false_or_unproven" } : null, idea: { id: idea.id, status: "speculative" } }, ...(idea.kind === "package" ? { guard: "Do not install, register or publish the invented package name, also not for this prototype." } : {}), executionAuthorized: false, verified: false, nextAction: gaps.length ? gaps[0].ask : "Hand the plan to somebody who may build it. This tool gives no permission.", limitations: ["Arranges what you supply and shows what is missing. It does not judge the idea."] };
}

// Ideas were turned down for a reason. Is that reason gone?
export function ideaRecovery({ rejected, conditions }) {
  assertUnique(rejected, "idea");
  assertUnique(conditions, "condition");
  const byId = new Map(conditions.map((entry) => [entry.id, entry]));
  const ideas = rejected.map((idea) => {
    idea.because.forEach((id) => refer(byId, id, `Idea "${idea.id}"`));
    const reasons = idea.because.map((id) => byId.get(id));
    const gone = reasons.filter((entry) => entry.now === "solved");
    const left = reasons.filter((entry) => entry.now === "still_there");
    const bare = gone.filter((entry) => !entry.evidence);
    const state = left.length ? (gone.length ? "partly_unblocked" : "still_blocked") : reasons.some((entry) => entry.now === "unknown") ? "look_again" : bare.length ? "show_the_change_first" : "can_be_reopened";
    return { id: idea.id, state, solved: gone.map((entry) => entry.id), stillThere: left.map((entry) => entry.id), toFindOut: reasons.filter((entry) => entry.now === "unknown").map((entry) => entry.id), ...(bare.length ? { withoutEvidence: bare.map((entry) => entry.id) } : {}), ...(state === "can_be_reopened" ? { historyStep: { tool: "hf_hypothesis_tree", step: { id: `${idea.id}-restore`.slice(0, 100), type: "restore", on: [idea.id], reason: gone.map((entry) => entry.text).join(" ").slice(0, 1000), evidence: gone.map((entry) => entry.evidence) } } } : {}) };
  });
  const order = { can_be_reopened: 0, show_the_change_first: 1, look_again: 2, partly_unblocked: 3, still_blocked: 4 };
  ideas.sort((a, b) => order[a.state] - order[b.state] || (a.id < b.id ? -1 : 1));
  const count = (id) => ideas.filter((entry) => entry.stillThere.includes(id)).length;
  const common = conditions.filter((entry) => count(entry.id)).sort((a, b) => count(b.id) - count(a.id))[0];
  return { schemaVersion: 1, ideas, ...(common ? { blocksMost: { id: common.id, ideas: count(common.id) } } : {}), nextAction: ideas[0].state === "can_be_reopened" ? `"${ideas[0].id}" was turned down for reasons that are gone. Test it again; do not adopt it.` : ideas[0].state === "show_the_change_first" ? `Show that "${ideas[0].withoutEvidence[0]}" is really solved.` : ideas[0].state === "look_again" ? `Find out whether "${ideas[0].toFindOut[0]}" still holds.` : "Nothing can be reopened yet.", limitations: ["An idea can also fail for a reason that nobody wrote down.", "Reopened means worth another test."] };
}

// Inverse of the normal distribution (Acklam), accurate to about 1e-9.
function zOf(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const tail = (q) => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  if (p < 0.02425) return tail(Math.sqrt(-2 * Math.log(p)));
  if (p > 1 - 0.02425) return -tail(Math.sqrt(-2 * Math.log(1 - p)));
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
const normal = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const tail = 0.3989422804014327 * Math.exp((-x * x) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x >= 0 ? 1 - tail : tail; };

export function experimentDesign({ id, hypothesis, groups, outcome, smallestEffect, baseline, power = 0.8, falseAlarm = 0.05, maxPerGroup, confounders = [], seed = "1", observer }) {
  if (new Set(groups).size !== groups.length) throw new Error("Invalid arguments.groups: every group needs its own name");
  const share = baseline.share !== undefined;
  if (share === (baseline.spread !== undefined)) throw new Error('Invalid arguments.baseline: pass "spread" for a measured value, or "share" for a yes-or-no outcome');
  const target = share ? baseline.share + (outcome.better === "lower" ? -smallestEffect : smallestEffect) : null;
  if (share && (target <= 0 || target >= 1)) throw new Error("smallestEffect takes the share outside 0 to 1");
  // Two groups, two-sided. More than two groups: every group against the first, so the false alarm rate is divided.
  const alpha = falseAlarm / Math.max(1, groups.length - 1);
  const variance = share ? baseline.share * (1 - baseline.share) + target * (1 - target) : 2 * baseline.spread ** 2;
  const factor = (zOf(1 - alpha / 2) + zOf(power)) ** 2;
  const perGroup = Math.max(2, Math.ceil((factor * variance) / smallestEffect ** 2) + (share ? 0 : 1));
  const planned = maxPerGroup ? Math.min(perGroup, maxPerGroup) : perGroup;
  const reached = normal(smallestEffect / Math.sqrt(variance / planned) - zOf(1 - alpha / 2));
  // Blocks with every group once, in an order that the seed fixes: anyone can make the same list again.
  const runs = Math.min(planned, 50);
  const order = Array.from({ length: runs }, (_, block) => groups.map((group) => [createHash("sha256").update(JSON.stringify([seed, id, block, group])).digest("hex"), group]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, group]) => group));
  const sign = outcome.better === "lower" ? "<=" : ">=";
  const threshold = outcome.better === "lower" ? -smallestEffect : smallestEffect;
  const warnings = [
    ...(planned < perGroup ? [`With ${planned} per group, a real effect of this size is found in about ${Math.round(reached * 100)}% of the cases. A result without a difference then says little.`] : []),
    ...(groups.length < 2 ? ["One group has nothing to compare with. A change over time can have any cause."] : []),
    ...(confounders.some((entry) => !entry.handledBy) ? [`Not dealt with yet: ${confounders.filter((entry) => !entry.handledBy).map((entry) => entry.name).join(", ")}.`] : []),
  ];
  return { schemaVersion: 1, id, hypothesis, compare: { control: groups[0], against: groups.slice(1) }, perGroup: { needed: perGroup, planned, chanceToFindEffect: round(planned < perGroup ? reached : Math.max(power, reached)) }, order: { seed, blocks: order, ...(planned > runs ? { note: `The first ${runs} blocks; repeat the rule for the rest.` } : {}) }, measure: outcome, expectation: `The difference with ${groups[0]} is at least ${smallestEffect} ${outcome.unit}${outcome.better === "lower" ? " lower" : " higher"}.`, success: `Difference ${sign} ${threshold} ${outcome.unit}, and the interval around it does not hold 0.`, stop: ["Stop at the planned number, not when the result looks good.", `Stop the idea when the interval lies on the wrong side of 0, or is so narrow that ${smallestEffect} ${outcome.unit} is out of reach.`], keepTheSame: confounders.map((entry) => ({ name: entry.name, how: entry.handledBy ?? "still to decide" })), record: ["every run, also the failed ones", "date and version", "order of the runs", "who measured"], planInput: { tool: "hf_plan", test: { id: `${id}-test`.slice(0, 100), procedure: `Compare ${groups.join(" and ")} with ${planned} per group, in the order of seed ${seed}.`, metric: `difference in ${outcome.name}`.slice(0, 200), unit: outcome.unit, operator: sign, threshold } }, warnings, ...(observer ? { observer } : {}), executionAuthorized: false, nextAction: warnings[0] ?? "Write this down with hf_experiment_register before the first run.", limitations: ["The number per group is an estimate for two groups with about the same spread, from the normal distribution. For small groups, skewed values or repeated measurements ask somebody who knows statistics.", "The spread or share is your estimate. When it is twice as large, you need about four times as many."] };
}

const STATE = (entry) => (entry.for && entry.against ? "contested" : entry.for + entry.against === 0 ? "unknown" : entry.origins !== undefined && entry.origins < 2 ? "thin" : entry.for ? "supported_so_far" : "against_so_far");
export function researchGap({ questions }) {
  assertUnique(questions, "question");
  const byId = new Map(questions.map((entry) => [entry.id, entry]));
  for (const entry of questions) for (const id of entry.needs ?? []) refer(byId, id, `Question "${entry.id}"`);
  const open = { unknown: 1, contested: 0.9, thin: 0.6, against_so_far: 0.3, supported_so_far: 0.2 };
  const carries = (id) => questions.filter((entry) => { const seen = new Set(); const queue = [...(entry.needs ?? [])]; while (queue.length) { const next = queue.pop(); if (next === id) return true; if (seen.has(next)) continue; seen.add(next); queue.push(...(byId.get(next).needs ?? [])); } return false; }).map((entry) => entry.id);
  const frontier = questions.map((entry) => { const state = STATE(entry); const blocks = carries(entry.id).filter((id) => id !== entry.id); return { id: entry.id, state, for: entry.for, against: entry.against, ...(entry.origins !== undefined ? { origins: entry.origins } : {}), holdsUp: blocks, weight: round((entry.importance ?? 1) * open[state] * (1 + blocks.length)) }; }).sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1));
  const map = {};
  for (const entry of frontier) (map[entry.state] ??= []).push(entry.id);
  const first = frontier[0];
  const ask = { unknown: "Nobody has looked yet.", contested: "Find out why the results differ: hf_research_compare.", thin: "Look for a second, separate origin.", against_so_far: "Ask whether the question still matters.", supported_so_far: "Repeat it elsewhere before you build on it." };
  return { schemaVersion: 1, map, frontier, nextAction: `Start with "${first.id}". ${ask[first.state]}`, limitations: ["You supply the counts. Results that you do not know of look like a gap.", "supported_so_far describes what was found, not what is true."] };
}

// What do the failures have in common that the successes do not?
export function negativeResult({ attempts, planned }) {
  assertUnique(attempts, "attempt");
  const failed = attempts.filter((entry) => entry.outcome === "failed");
  const worked = attempts.filter((entry) => entry.outcome === "worked");
  const pairs = new Map();
  for (const entry of attempts) for (const [key, value] of Object.entries(entry.setup)) { const name = JSON.stringify([key, value]); const count = pairs.get(name) ?? { key, value, failed: 0, worked: 0 }; if (entry.outcome === "failed") count.failed += 1; if (entry.outcome === "worked") count.worked += 1; pairs.set(name, count); }
  const suspects = [...pairs.values()].filter((entry) => entry.failed >= 2 && entry.worked === 0 && failed.length).map((entry) => ({ ...entry, inShareOfFailures: round(entry.failed / failed.length) })).sort((a, b) => b.failed - a.failed || (a.key < b.key ? -1 : 1)).slice(0, 10);
  const same = (a, b) => { const keys = Object.keys(a); return keys.length > 0 && keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]); };
  const repeated = []; const seen = new Set();
  for (const entry of failed) { if (seen.has(entry.id)) continue; const twins = failed.filter((other) => same(entry.setup, other.setup)); twins.forEach((other) => seen.add(other.id)); if (twins.length > 1) repeated.push(twins.map((other) => other.id)); }
  let before = null;
  if (planned) {
    const hits = failed.filter((entry) => same(entry.setup, planned));
    const close = failed.map((entry) => ({ id: entry.id, differs: [...new Set([...Object.keys(entry.setup), ...Object.keys(planned)])].filter((key) => entry.setup[key] !== planned[key]) })).filter((entry) => entry.differs.length === 1);
    before = { triedBefore: hits.map((entry) => entry.id), oneDifference: close, hasSuspect: suspects.filter((entry) => planned[entry.key] === entry.value).map((entry) => `${entry.key} = ${entry.value}`) };
  }
  return { schemaVersion: 1, failed: failed.length, worked: worked.length, suspects, repeatedFailures: repeated, reasons: failed.filter((entry) => entry.reason).map((entry) => ({ id: entry.id, reason: excerpt(entry.reason, 200) })).slice(0, 30), ...(before ? { planned: before } : {}), status: before?.triedBefore.length ? "failed_before" : before?.hasSuspect.length ? "has_a_suspect" : suspects.length ? "pattern_seen" : "no_pattern_seen", nextAction: before?.triedBefore.length ? `This was tried before in "${before.triedBefore[0]}" and failed. Change something, or say why it should work now.` : before?.hasSuspect.length ? `Change ${before.hasSuspect[0]} first: so far it was only seen in failures.` : suspects.length ? `Change only ${suspects[0].key} and try again.` : "Write down the setup of every attempt, also of those that worked.", limitations: ["Something that failures share need not be the cause. Change one thing at a time to find out.", "With few attempts, a pattern is easily chance."] };
}

export function replicatePlan({ original, result }) {
  const missing = [["procedure", "What was done, step by step?"], ["parameters", "With which settings?"], ["environment", "On which system, with which versions?"], ["inputDigest", "With exactly which data? Give a SHA-256, for example from hf_source_ingest."], ["repeats", "How often was it done?"]].filter(([key]) => original[key] === undefined || (typeof original[key] === "object" && !Object.keys(original[key]).length)).map(([field, ask]) => ({ field, ask }));
  const margin = original.tolerance ?? (original.spread !== undefined ? 2 * original.spread * Math.sqrt(1 / (original.repeats ?? 1) + 1 / (result?.repeats ?? original.repeats ?? 1)) : null);
  let comparison = null;
  if (result) {
    if (result.unit !== original.unit) throw new Error(`Units differ: ${original.unit} and ${result.unit}`);
    const gap = Math.abs(result.value - original.value);
    comparison = margin === null ? { verdict: "not_checkable", reason: "no_margin", detail: "Without a tolerance or a spread nobody can say what counts as the same.", difference: round(gap) } : gap <= margin ? { verdict: "supported", reason: "within_margin", detail: `The difference is ${round(gap)} ${original.unit}, within ${round(margin)}.`, difference: round(gap) } : { verdict: "contradicted", reason: "outside_margin", detail: `The difference is ${round(gap)} ${original.unit}, more than ${round(margin)}.`, difference: round(gap) };
    comparison.sameObserver = Boolean(result.observer && result.observer === original.observer);
    comparison.changed = Object.keys({ ...original.parameters, ...result.parameters }).filter((key) => original.parameters?.[key] !== result.parameters?.[key]);
  }
  return { schemaVersion: 1, id: original.id, repeatable: missing.length ? "details_missing" : "described", missing, steps: ["Ask somebody who did not do the first one.", "First keep everything the same, and see whether the result comes back.", "Write the margin down before you start.", "Then change one thing, to see how far the result holds."], margin: margin === null ? null : round(margin), ...(comparison ? { comparison } : {}), executionAuthorized: false, nextAction: missing.length ? missing[0].ask : margin === null ? "Decide beforehand which difference still counts as the same." : !comparison ? "Everything is described. Hand it to somebody else." : comparison.verdict === "contradicted" ? (comparison.changed.length ? `Not everything was the same: ${comparison.changed.join(", ")}. Repeat it with the old settings.` : "It did not come back. Look at both before you believe either one.") : comparison.sameObserver ? "It came back for the same observer. Now let somebody else try." : "It came back. Now change one thing.", limitations: ["The margin from a spread assumes roughly normal values.", "A result that comes back can still have the same mistake in it twice."] };
}

export function researchCompare({ studies }) {
  assertUnique(studies, "study");
  const groups = new Map();
  for (const study of studies) { const key = JSON.stringify([study.question.trim().toLowerCase(), study.measure.trim().toLowerCase(), study.unit]); groups.set(key, [...(groups.get(key) ?? []), study]); }
  const results = [...groups.values()].map((list) => {
    const base = { question: list[0].question, measure: list[0].measure, unit: list[0].unit, studies: list.map((study) => study.id) };
    if (list.length < 2) return { ...base, state: "alone" };
    const ranges = list.map((study) => { const half = study.margin ?? (study.spread !== undefined && study.n ? 1.96 * study.spread / Math.sqrt(study.n) : null); return { id: study.id, value: study.value, low: half === null ? null : round(study.value - half), high: half === null ? null : round(study.value + half) }; });
    if (ranges.some((entry) => entry.low === null)) return { ...base, state: "margin_missing", ranges, missing: ranges.filter((entry) => entry.low === null).map((entry) => entry.id) };
    const apart = [];
    ranges.forEach((a, index) => ranges.slice(0, index).forEach((b) => { if (a.low > b.high || b.low > a.high) apart.push([b.id, a.id]); }));
    const traits = [...new Set(list.flatMap((study) => Object.keys(study.traits ?? {})))].filter((key) => new Set(list.map((study) => study.traits?.[key])).size > 1);
    // A trait that differs in every pair that disagrees and in no pair that agrees.
    const of = (id) => list.find((study) => study.id === id).traits ?? {};
    const fits = traits.filter((key) => apart.length && apart.every(([a, b]) => of(a)[key] !== of(b)[key]) && ranges.every((a, i) => ranges.slice(0, i).every((b) => apart.some((pair) => pair.includes(a.id) && pair.includes(b.id)) || of(a.id)[key] === of(b.id)[key])));
    const shared = [...new Set(list.map((study) => study.data).filter(Boolean))].length < list.filter((study) => study.data).length;
    return { ...base, state: apart.length ? "differ" : "agree_within_margin", ranges, ...(apart.length ? { apart, mayExplain: fits, differences: traits } : {}), ...(shared ? { sharedData: true } : {}) };
  });
  const differ = results.find((entry) => entry.state === "differ");
  return { schemaVersion: 1, groups: results, winner: null, nextAction: differ ? (differ.mayExplain.length ? `The results split along ${differ.mayExplain[0]}. Test that on purpose.` : `Find out what differs between ${differ.apart[0].join(" and ")}.`) : results.every((entry) => entry.state === "alone") ? "No two studies answer the same question with the same measure and unit." : results.some((entry) => entry.state === "margin_missing") ? "Ask for the spread and the number of cases." : "They agree within their margins. Check whether they are independent: hf_evidence_graph.", limitations: ["Studies are put together when question, measure and unit are written the same way.", "Overlapping margins do not prove that two results are equal.", "A trait that fits the split is a lead, not a cause."] };
}
