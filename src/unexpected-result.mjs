import { assertUnique } from "./schema.mjs";
import { round } from "./text.mjs";

// A surprising result is usually a mistake, and sometimes a discovery. The order matters: first the boring
// causes, then the interesting question.
export const CAUSES = ["unit", "single_value", "stuck_value", "instrument", "data_entry", "selection", "changed_conditions", "chance"];
const QUESTIONS = {
  unit: "Are the measured value and the expected value in the same unit and scale?",
  single_value: "Does the result stay when the most extreme value is left out or measured again?",
  stuck_value: "Why are the repeated values identical? A cache, a default or a broken sensor gives that too.",
  instrument: "Does the instrument or script give the right answer on a case with a known result?",
  data_entry: "Do the raw data match the original record?",
  selection: "Were results left out, filtered or chosen after they were seen?",
  changed_conditions: "What else was different from the situation for which the expectation was made?",
  chance: "Does it come back in a new, independent series?",
};
// Small factors such as 1.6 (mile and km) are left out: too many real effects have that size.
const SCALES = [[10, "a factor 10"], [100, "a factor 100, as between a fraction and a percentage"], [1000, "a factor 1000, as between milli and whole"], [1024, "a factor 1024, as between KB and MB"], [60, "a factor 60, as between seconds and minutes"], [3600, "a factor 3600, as between seconds and hours"], [1000000, "a factor 1000000"], [8, "a factor 8, as between bit and byte"]];

const median = (values) => { const sorted = [...values].sort((a, b) => a - b); const half = sorted.length >> 1; return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2; };

export function unexpectedResult({ results, minRepeats = 3 }) {
  assertUnique(results, "result");
  const judged = results.map((result) => {
    const { low, high } = result.expected;
    if (low > high) throw new Error(`Result "${result.id}": expected.low is above expected.high`);
    const { values } = result;
    const middle = median(values);
    const outside = (value) => (value < low ? -1 : value > high ? 1 : 0);
    const side = outside(middle);
    const same = values.filter((value) => outside(value) === side).length;
    const base = { id: result.id, median: round(middle), expected: { low, high }, repeats: values.length };
    if (!side) {
      const strays = values.filter((value) => outside(value));
      return { ...base, status: "within_expectation", ...(strays.length ? { note: `${strays.length} of ${values.length} values fall outside, the middle one does not.` } : {}) };
    }
    const bound = side < 0 ? low : high;
    const suspects = [];
    const centre = (low + high) / 2;
    // The scale is suspicious only when correcting it brings the value back into the expected range.
    const scale = centre && middle ? SCALES.find(([factor]) => [middle / factor, middle * factor].some((value) => value >= low && value <= high)) : null;
    if (scale) suspects.push({ cause: "unit", detail: `The result fits the expectation after ${scale[1]}.` });
    else if (middle && -middle >= low && -middle <= high) suspects.push({ cause: "unit", detail: "The result fits the expectation with the opposite sign." });
    if (values.length > 2 && new Set(values).size === 1) suspects.push({ cause: "stuck_value", detail: `All ${values.length} values are ${values[0]}.` });
    if (values.length > 1 && values.length < 5) {
      const without = values.map((_, index) => median(values.filter((__, other) => other !== index)));
      if (without.some((value) => outside(value) !== side)) suspects.push({ cause: "single_value", detail: "Leaving out one value brings the middle back to the expectation." });
    }
    const excluded = new Map((result.excluded ?? []).map((entry) => [entry.cause, entry.how]));
    const open = CAUSES.filter((cause) => !excluded.has(cause) && (["unit", "single_value", "stuck_value"].includes(cause) ? suspects.some((entry) => entry.cause === cause) : true));
    const live = suspects.filter((entry) => !excluded.has(entry.cause));
    const status = live.length ? "check_measurement" : values.length < minRepeats || same < values.length * 0.8 ? "repeat_first" : open.length ? "rule_out_causes" : "open_question";
    return {
      ...base,
      status,
      direction: side < 0 ? "lower" : "higher",
      distance: high > low ? round(Math.abs(middle - bound) / (high - low)) : null,
      agreement: round(same / values.length),
      ...(suspects.length ? { suspects } : {}),
      stillOpen: open.map((cause) => ({ cause, question: QUESTIONS[cause] })),
      excluded: [...excluded].map(([cause, how]) => ({ cause, how })),
      ...(status === "open_question" ? { dossierInput: { tool: "hf_capture", arguments: { id: `${result.id}-question`.slice(0, 100), domain: result.domain ?? "unspecified", observation: `${result.metric ?? result.id}: middle value ${round(middle)}${result.unit ? ` ${result.unit}` : ""} in ${values.length} repeats, expected ${low} to ${high}.`, claim: "State one explanation here, and give it a prediction that differs from the old expectation.", proposer: result.observer ?? "observer" } } } : {}),
    };
  });
  const order = { open_question: 0, rule_out_causes: 1, repeat_first: 2, check_measurement: 3, within_expectation: 4 };
  judged.sort((a, b) => order[a.status] - order[b.status] || (b.distance ?? 0) - (a.distance ?? 0) || (a.id < b.id ? -1 : 1));
  const surprising = judged.filter((entry) => entry.status !== "within_expectation");
  const first = surprising[0];
  return {
    schemaVersion: 1,
    looked: results.length,
    unexpected: surprising.length,
    results: judged,
    discoveryEstablished: false,
    nextAction: !first ? "Nothing falls outside the expectations that you gave."
      : first.status === "open_question" ? `"${first.id}" is worth a new question. Pass dossierInput to hf_capture, with an explanation of your own.`
        : first.status === "rule_out_causes" ? `Before you explain "${first.id}": ${first.stillOpen[0].question}`
          : first.status === "repeat_first" ? `Repeat "${first.id}" until at least ${minRepeats} values point the same way.` : `Check the measurement of "${first.id}": ${first.suspects.find((entry) => first.stillOpen.some((open) => open.cause === entry.cause)).detail}`,
    limitations: ["You supply the expected range. A range made after seeing the result proves nothing.", ...(results.length >= 10 ? [`You looked at ${results.length} results. With that many, some fall outside by chance alone; repeat before you explain.`] : []), "That a cause was excluded is your statement; it is not checked here.", "A lasting surprise is a question, not a discovery."],
  };
}
