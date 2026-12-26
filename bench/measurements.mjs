// How often does hf_measure_check see a difference that is not there, and how often does it find one that is?
// Made-up runs from a fixed seed. Run: node bench/measurements.mjs
import { run } from "../src/core.mjs";

let state = 7;
const uniform = () => { state = (state * 1103515245 + 12345) % 2147483648; return (state + 1) / 2147483649; };
const normal = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
const SHAPES = { even: () => normal(), skewed: () => Math.exp(normal()) - 1.65, "one in ten far off": () => (uniform() < 0.1 ? 15 : 0) + normal() };
const ROUNDS = 2000;
const rows = [];
for (const [shape, noise] of Object.entries(SHAPES)) for (const runs of [5, 10, 40]) {
  const found = [0, 1, 2].map((effect) => {
    let hits = 0;
    for (let i = 0; i < ROUNDS; i += 1) {
      const series = (shift) => Array.from({ length: runs }, () => 50 + shift + noise());
      if (run("hf_measure_check", { metrics: [{ id: "m", unit: "x", better: "higher", before: series(0), after: series(effect) }] }).metrics[0].state !== "no_clear_difference") hits += 1;
    }
    return Math.round((hits / ROUNDS) * 1000) / 10;
  });
  rows.push({ shape, runs, falseAlarm: found[0], findsEffectOf1: found[1], findsEffectOf2: found[2] });
}
console.log(JSON.stringify({ seed: 7, rounds: ROUNDS, unit: "percent of comparisons; an effect of 1 is one standard deviation of the even shape", rows }, null, 1));
