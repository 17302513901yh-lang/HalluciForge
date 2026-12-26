// Does the correction that hf_feedback suggests in one field help in another? (issue #51)
// Made-up forecasters from a fixed seed. Run: node bench/calibration.mjs
import { run } from "../src/core.mjs";

let state = 51;
const uniform = () => { state = (state * 1103515245 + 12345) % 2147483648; return (state + 0.5) / 2147483648; };
const normal = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
const logit = (p) => Math.log(p / (1 - p)); const squash = (x) => 1 / (1 + Math.exp(-x)); const clip = (p) => Math.min(1, Math.max(0, p));
// share: how often it is true. stretch above 1: too sure. shift: leans to yes.
const FIELDS = { home: { share: 0.5, stretch: 1, shift: 0.6 }, "same field, new cases": { share: 0.5, stretch: 1, shift: 0.6 }, "same lean, rarer": { share: 0.2, stretch: 1, shift: 0.6 }, "same lean, very rare": { share: 0.05, stretch: 1, shift: 0.6 }, "too sure, no lean": { share: 0.5, stretch: 2.5, shift: 0 }, "leans the other way": { share: 0.5, stretch: 1, shift: -0.6 } };
const cases = ({ share, stretch, shift }, n) => Array.from({ length: n }, (_, i) => { const p = squash(logit(share) + 1.2 * normal()); return { id: `c${i}`, outcome: uniform() < p, prediction: clip(squash(stretch * logit(p) + shift)) }; });
const brier = (list, offset = 0) => list.reduce((sum, item) => sum + (clip(item.prediction + offset) - Number(item.outcome)) ** 2, 0) / list.length;
const round = (value) => Math.round(value * 1000) / 1000;
const interval = (list, measure) => { const values = Array.from({ length: 1000 }, () => measure(Array.from(list, () => list[Math.floor(uniform() * list.length)]))).sort((a, b) => a - b); return [round(values[25]), round(values[974])]; };

const learned = run("hf_feedback", { cases: cases(FIELDS.home, 100) });
const rows = Object.entries(FIELDS).slice(1).map(([field, setting]) => {
  const list = cases(setting, 1000);
  const change = (sample) => brier(sample, learned.suggestedOffset) - brier(sample);
  const sure = list.filter((item) => Math.abs(item.prediction - 0.5) >= 0.2);
  const range = interval(list, change);
  return { field, share: setting.share, brier: round(brier(list)), withCorrection: round(brier(list, learned.suggestedOffset)), change: round(change(list)), interval95: range, reading: range[1] < 0 ? "helps" : range[0] > 0 ? "harms" : "unclear", alwaysSayingTheShare: round(setting.share * (1 - setting.share)), answersWhenOnlySure: round(sure.length / list.length), brierWhenOnlySure: round(brier(sure)) };
});
console.log(JSON.stringify({ issue: 51, learnedFrom: 100, suggestedOffset: learned.suggestedOffset, testedOn: 1000, rows }, null, 1));
