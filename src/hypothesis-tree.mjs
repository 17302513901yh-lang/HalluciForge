import { createHash } from "node:crypto";
import { fold } from "./text.mjs";

// Version control for ideas. A history is a list of steps that only grows; every step carries a digest of all
// steps before it, so a later reader can see that nothing was quietly rewritten. The caller keeps the history.
export const STEP_KINDS = ["propose", "refine", "narrow", "variant", "merge", "support", "counter", "answer", "retract", "restore"];
const MAKES = new Set(["propose", "refine", "narrow", "variant", "merge"]);
const REPLACES = new Set(["refine", "narrow", "merge"]);
const FIELDS = ["id", "type", "on", "text", "prediction", "reason", "evidence", "by", "at"];

const digestOf = (previous, step) => createHash("sha256").update(JSON.stringify([previous, FIELDS.map((field) => step[field] ?? null)])).digest("hex");
const need = (ok, step, message) => { if (!ok) throw new Error(`Step "${step.id}" (${step.type}): ${message}`); };

function play(steps) {
  const ideas = new Map();
  const notes = new Map();
  const used = new Set();
  const flags = [];
  for (const step of steps) {
    need(!used.has(step.id), step, "this id was used before");
    used.add(step.id);
    const on = step.on ?? [];
    const target = (index = 0) => ideas.get(on[index]);
    if (MAKES.has(step.type)) {
      need(step.text, step, "needs the text of the idea");
      need(step.type === "propose" ? !on.length : step.type === "merge" ? on.length >= 2 : on.length === 1, step, step.type === "propose" ? "starts a new line, so leave out \"on\"" : step.type === "merge" ? "needs at least two ideas in \"on\"" : "needs exactly one idea in \"on\"");
      if (step.type !== "propose") need(step.reason, step, "needs a reason");
      for (const id of on) { need(ideas.has(id), step, `unknown idea "${id}"`); need(ideas.get(id).state === "open", step, `"${id}" is ${ideas.get(id).state}`); }
      const parents = on.map((id) => ideas.get(id));
      // Counterevidence is not lost when the wording changes. It stays open until a step answers it.
      const unanswered = [...new Set(parents.flatMap((parent) => parent.unanswered))];
      ideas.set(step.id, { id: step.id, state: "open", text: step.text, prediction: step.prediction ?? null, parents: on, support: [], unanswered, inherited: [...unanswered], by: step.by ?? null });
      if (REPLACES.has(step.type)) for (const parent of parents) parent.state = "replaced";
      if (step.type === "refine" && unanswered.length && (!step.prediction || parents.some((parent) => parent.prediction && fold(parent.prediction) === fold(step.prediction))))
        flags.push({ step: step.id, code: "rescued_without_new_prediction", detail: `Changed after counterevidence (${unanswered.join(", ")}) without a new prediction that could fail.` });
      continue;
    }
    need(on.length === 1 && ideas.has(on[0]), step, on.length === 1 ? `unknown idea "${on[0]}"` : "needs exactly one idea in \"on\"");
    const idea = target();
    if (step.type === "restore") {
      need(idea.state === "retracted", step, `"${idea.id}" is not retracted`);
      need(step.reason, step, "needs a reason: which condition has changed?");
      if (!step.evidence?.length) flags.push({ step: step.id, code: "restored_without_evidence", detail: `"${idea.id}" was taken back up without anything new to show.` });
      idea.state = "open";
      continue;
    }
    if (step.type === "retract") {
      need(idea.state !== "retracted", step, `"${idea.id}" is already retracted`);
      need(step.reason, step, "needs a reason");
      idea.state = "retracted";
      idea.retractedFor = step.reason;
      continue;
    }
    need(step.evidence?.length, step, "needs evidence: a run, a source or a measurement");
    if (step.type === "support") idea.support.push(step.id);
    if (step.type === "counter") { idea.unanswered.push(step.id); notes.set(step.id, step); }
    if (step.type === "answer") {
      const answered = (step.text ?? "").split(/[\s,]+/).filter((id) => idea.unanswered.includes(id));
      need(answered.length, step, `put the id of the counterevidence in "text"; open: ${idea.unanswered.join(", ") || "none"}`);
      idea.unanswered = idea.unanswered.filter((id) => !answered.includes(id));
    }
  }
  return { ideas, flags };
}

export function hypothesisTree({ history = [], add = [], since }) {
  let previous = "";
  history.forEach((step, index) => {
    const expected = digestOf(previous, step);
    if (step.digest !== expected) throw new Error(`The history does not match its digests from step ${index + 1} ("${step.id}"). It was changed after it was written.`);
    previous = expected;
  });
  const known = history.length;
  const grown = [...history];
  for (const step of add) {
    if (Object.hasOwn(step, "digest")) throw new Error(`Step "${step.id}": leave out "digest"; it is computed here`);
    previous = digestOf(previous, step);
    grown.push({ ...step, digest: previous });
  }
  const { ideas, flags } = play(grown);
  const list = [...ideas.values()];
  const above = (id) => { const seen = []; const queue = [...ideas.get(id).parents]; while (queue.length) { const next = queue.shift(); if (seen.includes(next)) continue; seen.push(next); queue.push(...ideas.get(next).parents); } return seen; };
  const fallen = new Set(list.filter((idea) => idea.state === "retracted").map((idea) => idea.id));
  const show = (idea) => {
    const lineage = above(idea.id);
    const lost = lineage.filter((id) => fallen.has(id));
    return { id: idea.id, state: idea.state, text: idea.text, ...(idea.prediction ? { prediction: idea.prediction } : {}), lineage, support: idea.support.length, openCounterevidence: idea.unanswered, ...(idea.inherited.length ? { inheritedCounterevidence: idea.inherited } : {}), ...(lost.length ? { retractedAncestors: lost } : {}), ...(idea.retractedFor && idea.state === "retracted" ? { retractedFor: idea.retractedFor } : {}) };
  };
  const out = {
    schemaVersion: 1,
    head: previous || null,
    steps: grown.length,
    history: grown,
    ideas: list.map(show),
    flags,
    verified: false,
  };
  if (since !== undefined) {
    const at = since === "" ? 0 : grown.findIndex((step) => step.digest === since) + 1;
    if (since !== "" && !at) throw new Error("\"since\" is not a digest in this history");
    const before = play(grown.slice(0, at)).ideas;
    out.changes = {
      steps: grown.slice(at).map(({ id, type, on, reason }) => ({ id, type, ...(on ? { on } : {}), ...(reason ? { reason } : {}) })),
      newIdeas: list.filter((idea) => !before.has(idea.id)).map((idea) => idea.id),
      stateChanged: list.filter((idea) => before.has(idea.id) && before.get(idea.id).state !== idea.state).map((idea) => ({ id: idea.id, from: before.get(idea.id).state, to: idea.state })),
      counterevidenceChanged: list.filter((idea) => before.has(idea.id) && before.get(idea.id).unanswered.join() !== idea.unanswered.join()).map((idea) => ({ id: idea.id, open: idea.unanswered })),
    };
  }
  const open = out.ideas.filter((idea) => idea.state === "open");
  const pressed = open.find((idea) => idea.openCounterevidence.length);
  const untestable = open.find((idea) => !idea.prediction);
  out.nextAction = flags.some((flag) => flag.code === "rescued_without_new_prediction") ? "Give the changed idea a prediction that could fail, or retract it."
    : pressed ? `Answer the counterevidence on "${pressed.id}" (${pressed.openCounterevidence.join(", ")}), or narrow or retract the idea.`
      : untestable ? `Add a prediction to "${untestable.id}": without one, no result can speak against it.`
        : open.length > 1 ? "Look for a check on which the open ideas disagree; hf_information_value can rank candidates."
          : open.length ? "Propose at least one other explanation, so that a result can choose between them." : "No idea is open. A retracted idea can be restored when a condition has changed.";
  out.limitations = ["You keep the history. A digest shows that a step was changed; it does not show who changed it, and a whole new history can be written from scratch.", "Steps say what you report. Support and counterevidence are not checked here.", ...(known ? [] : ["Keep \"head\" somewhere else as well, so that you can recognise this history later."])];
  return out;
}
