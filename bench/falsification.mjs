// Finding the real cause between candidates that only seem to be it (issue #49). Made-up worlds from a fixed seed.
// Run: node bench/falsification.mjs
//
// A hidden factor drives the outcome and also one or two decoys, so that a decoy often goes together with the outcome
// more strongly than the real cause. In one world in five no candidate is the cause. In one in four the measuring
// setup gives a positive result whatever you change, which only a negative control shows.
import { run } from "../src/core.mjs";

let state = 49;
const uniform = () => { state = (state * 1103515245 + 12345) % 2147483648; return (state + 0.5) / 2147483648; };
const normal = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
const SETTINGS = { "plant growth": { candidates: 5, effect: 0.9, hidden: 1.2, noise: 0.7 }, "shop sales": { candidates: 6, effect: 0.7, hidden: 1.5, noise: 1 }, "machine faults": { candidates: 4, effect: 1.2, hidden: 1, noise: 0.6 }, "exam results": { candidates: 6, effect: 0.6, hidden: 0.9, noise: 1.1 } };
const WORLDS = 500; const BUDGET = 5;
const correlation = (x, y) => { const mean = (list) => list.reduce((a, b) => a + b) / list.length; const [mx, my] = [mean(x), mean(y)]; let [xy, xx, yy] = [0, 0, 0]; x.forEach((value, i) => { xy += (value - mx) * (y[i] - my); xx += (value - mx) ** 2; yy += (y[i] - my) ** 2; }); return xy / Math.sqrt(xx * yy); };

function world({ candidates, effect, hidden, noise }) {
  const cause = uniform() < 0.2 ? -1 : Math.floor(uniform() * candidates);
  const decoys = new Set(); while (decoys.size < 2) { const pick = Math.floor(uniform() * candidates); if (pick !== cause) decoys.add(pick); }
  const broken = uniform() < 0.25;
  const watch = () => { const rows = Array.from({ length: 60 }, () => { const secret = normal(); const x = Array.from({ length: candidates }, (_, i) => (decoys.has(i) ? 0.9 * secret + 0.45 * normal() : normal())); return { x, y: (cause >= 0 ? effect * x[cause] : 0) + hidden * secret + noise * normal() }; }); return Array.from({ length: candidates }, (_, i) => correlation(rows.map((row) => row.x[i]), rows.map((row) => row.y))); };
  // Changing one candidate on purpose, in 20 of 40 cases. -1 is a sham change that cannot do anything.
  const spread = Math.sqrt((hidden ** 2 + noise ** 2) * (2 / 20)) ;
  const change = (i) => (i >= 0 && i === cause ? 2 * effect : 0) + (broken ? 2 * effect : 0) + spread * normal() > effect;
  return { cause, watch, change, candidates };
}

// Each returns the chosen candidate, -1 for "none of these", or null for "I cannot tell".
const STRATEGIES = {
  "confirm the best guess": ({ watch }) => { const first = watch(); const best = first.indexOf(Math.max(...first)); return watch()[best] > 0.3 ? best : null; },
  "test the best guess first": ({ watch, change, candidates }) => { const seen = watch(); const order = seen.map((_, i) => i).sort((a, b) => seen[b] - seen[a]); for (const i of order.slice(0, BUDGET)) if (change(i)) return i; return candidates <= BUDGET ? -1 : null; },
  "try to refute, without a control": (w) => refute(w, false),
  "try to refute, with a control": (w) => refute(w, true),
};
function refute({ watch, change, candidates }, control) {
  let left = BUDGET;
  if (control) { left -= 1; if (change(-1)) return null; }
  const seen = watch(); const pull = seen.map((value) => Math.max(0.05, value));
  const sum = pull.reduce((a, b) => a + b); let belief = [...pull.map((value) => (0.8 * value) / sum), 0.2];
  const [ifTrue, ifFalse] = [0.95, 0.05];
  for (; left > 0; left -= 1) {
    const top = Math.max(...belief); if (top > 0.9) break;
    const plan = run("hf_information_value", { claims: Array.from({ length: candidates }, (_, i) => ({ id: `x${i}`, belief: belief[i] })), checks: Array.from({ length: candidates }, (_, i) => ({ id: `t${i}`, claimId: `x${i}`, ifTrue, ifFalse, cost: 1 })) });
    const i = Number(plan.ranking[0].id.slice(1)); const positive = change(i);
    belief = belief.map((value, j) => value * (j === i ? (positive ? ifTrue : 1 - ifTrue) : positive ? ifFalse : 1 - ifFalse));
    const total = belief.reduce((a, b) => a + b); belief = belief.map((value) => value / total);
  }
  const best = belief.indexOf(Math.max(...belief));
  return belief[best] < 0.8 ? null : best === candidates ? -1 : best;
}

const share = (count, all) => Math.round((count / all) * 1000) / 10;
const rows = [];
for (const [field, setting] of Object.entries(SETTINGS)) {
  const count = Object.fromEntries(Object.keys(STRATEGIES).map((name) => [name, { right: 0, wrong: 0, open: 0 }]));
  for (let i = 0; i < WORLDS; i += 1) { const made = world(setting); for (const [name, solve] of Object.entries(STRATEGIES)) { const answer = solve(made); count[name][answer === null ? "open" : answer === made.cause ? "right" : "wrong"] += 1; } }
  for (const [name, entry] of Object.entries(count)) rows.push({ field, strategy: name, right: share(entry.right, WORLDS), wrong: share(entry.wrong, WORLDS), cannotTell: share(entry.open, WORLDS) });
}
const total = Object.keys(STRATEGIES).map((name) => { const mine = rows.filter((row) => row.strategy === name); const mean = (key) => Math.round((mine.reduce((sum, row) => sum + row[key], 0) / mine.length) * 10) / 10; return { strategy: name, right: mean("right"), wrong: mean("wrong"), cannotTell: mean("cannotTell"), rightWhenItAnswers: Math.round((mean("right") / (mean("right") + mean("wrong"))) * 1000) / 10 }; });
console.log(JSON.stringify({ issue: 49, worldsPerField: WORLDS, experiments: BUDGET, unit: "percent", total, rows }, null, 1));
