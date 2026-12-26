import { choice, id, json, list, object, text, validate } from "./schema.mjs";

// What people said and what was seen: evidence without a number. It stays in words. No score is made of it, because
// "three of five were positive" says little about how strong, how sure or how independent they were.
const KINDS = ["interview", "observation", "document", "message", "open_answer"];
const finding = object({ id: id(), kind: choice(KINDS), relation: choice(["supports", "contradicts", "mixed", "unclear"], "To the claim of the hypothesis."), said: text(4000, "Word for word."), noted: text(4000, "In your own words."), speaker: text(200, "Who said it, or a fixed label such as participant-3. Leave it out when unknown."), observer: id("Who wrote it down."), source: text(2000), testId: id("The test it is about, if any."), context: text(1000, "Setting, question that was asked, date.") }, ["id", "kind", "relation", "observer", "source"]);
const extra = object({ path: list(text(200), 1, 10), value: text(20000, "JSON.") });

export function noScore(entry) {
  for (const key of ["confidence", "score", "strength", "value", "rating"]) if (entry && typeof entry === "object" && Object.hasOwn(entry, key)) throw new Error(`A finding has no "${key}". Describe it in words, or record a measurement with hf_record`);
}

export function checkFindings(findings, hypothesis, evidence) {
  if (!Array.isArray(findings) || findings.length > 200) throw new Error("Invalid findings");
  const seen = new Set(evidence.map((entry) => entry.id));
  for (const [index, entry] of findings.entries()) {
    noScore(entry);
    validate(entry, finding, `findings[${index}]`);
    if (!entry.said && !entry.noted) throw new Error(`findings[${index}]: pass "said" (word for word) or "noted" (in your own words)`);
    if (entry.testId && !hypothesis.tests.some((test) => test.id === entry.testId)) throw new Error(`findings[${index}] names unknown test "${entry.testId}"`);
    if (seen.has(entry.id)) throw new Error(`Duplicate evidence ID "${entry.id}"`);
    seen.add(entry.id);
  }
  return findings.map((entry) => ({ ...entry }));
}

export function readFindings(findings, proposer) {
  const by = (relation) => findings.filter((entry) => entry.relation === relation);
  const speakers = (entries) => new Set(entries.map((entry) => entry.speaker).filter(Boolean).map((name) => name.trim().toLowerCase()));
  const nameless = findings.filter((entry) => !entry.speaker && entry.kind !== "observation" && entry.kind !== "document").map((entry) => entry.id);
  const [pro, con] = [by("supports"), by("contradicts")];
  // One person can be on both sides, for example in two interviews.
  const turned = [...speakers(pro)].filter((name) => speakers(con).has(name));
  const own = findings.filter((entry) => entry.observer === proposer).map((entry) => entry.id);
  const loose = findings.filter((entry) => !entry.said).map((entry) => entry.id);
  return {
    status: pro.length && con.length ? "voices_on_both_sides" : con.length ? "voices_against" : pro.length ? "voices_for" : findings.length ? "nothing_clear" : "none",
    for: pro.map((entry) => entry.id), against: con.map((entry) => entry.id), mixed: by("mixed").map((entry) => entry.id), unclear: by("unclear").map((entry) => entry.id),
    separateSpeakers: { for: speakers(pro).size, against: speakers(con).size }, ...(turned.length ? { onBothSides: turned } : {}),
    ...(nameless.length ? { speakerUnknown: nameless } : {}), ...(own.length ? { writtenDownByProposer: own } : {}), ...(loose.length ? { onlyInOwnWords: loose } : {}),
    nextAction: con.length ? `Read "${con[0].id}" again before you conclude: it speaks against the claim.` : nameless.length ? `Find out who said "${nameless[0]}". Otherwise it may be one person several times.` : own.length === findings.length && findings.length ? "Let somebody else than the proposer read or repeat this." : findings.length ? "Ask for the case that does not fit." : "Nothing recorded yet.",
    limitations: ["Counts voices, not how right they are.", "You decide what supports the claim. Let a second person decide too, without seeing your answer."],
  };
}

const KNOWN = { "": ["schemaVersion", "hypothesis", "evidence"], hypothesis: ["id", "domain", "observation", "claim", "proposer", "assumptions", "tests"], test: ["id", "procedure", "metric", "unit", "operator", "threshold"], evidence: ["id", "testId", "observer", "source", "method", "value", "unit"] };
const UNSAFE = new Set(["__proto__", "constructor", "prototype"]);

// Version 1 to 2 and back. Fields that a version does not know are kept with their place, never dropped in silence.
export function migrate({ dossier, to = 2 }, read) {
  const from = dossier.schemaVersion;
  if (![1, 2].includes(from)) throw new Error(`This version reads dossiers of version 1 and 2, not ${JSON.stringify(from) ?? "without a version"}. ${Number(from) > 2 ? "Use a newer HalluciForge" : "Add schemaVersion only if you know which one it is"}`);
  const done = (value, changed, note) => ({ schemaVersion: 1, from, to, changed, dossier: value, ...(note ? { keptAside: note } : {}), nextAction: changed ? "Keep the old file until you have read the new one." : "It already has this version.", limitations: ["Changes the form, not the content. Nothing is checked for truth."] });
  if (from === to) { read(dossier); return done(dossier, false); }
  if (to === 2) {
    const aside = [];
    const pick = (value, keys, path) => { const out = {}; for (const key of Object.keys(value)) { if (keys.includes(key)) out[key] = value[key]; else aside.push({ path: [...path, key], value: JSON.stringify(value[key]) }); } return out; };
    const copy = JSON.parse(JSON.stringify(dossier));
    const top = pick(copy, KNOWN[""], []);
    top.hypothesis = pick(top.hypothesis ?? {}, KNOWN.hypothesis, ["hypothesis"]);
    if (Array.isArray(top.hypothesis.tests)) top.hypothesis.tests = top.hypothesis.tests.map((entry, index) => pick(entry, KNOWN.test, ["hypothesis", "tests", String(index)]));
    if (Array.isArray(top.evidence)) top.evidence = top.evidence.map((entry, index) => pick(entry, KNOWN.evidence, ["evidence", String(index)]));
    if (aside.length > 100) throw new Error("More than 100 unknown fields. Is this a dossier?");
    const made = { ...top, schemaVersion: 2, findings: [], ...(aside.length ? { extra: aside } : {}) };
    read(made);
    return done(made, true, aside.map((entry) => entry.path.join(".")).join(", ") || undefined);
  }
  read(dossier);
  if (dossier.findings.length) throw new Error(`Version 1 cannot hold findings (${dossier.findings.map((entry) => entry.id).slice(0, 5).join(", ")}). They would be lost`);
  const { findings: _, extra: aside = [], ...rest } = JSON.parse(JSON.stringify(dossier));
  const made = { ...rest, schemaVersion: 1 };
  for (const { path, value } of aside) { let at = made; for (const key of path.slice(0, -1)) at = at?.[key]; if (at && typeof at === "object") at[path.at(-1)] = JSON.parse(value); }
  return done(made, true);
}

export function checkExtra(entries) {
  entries.forEach((entry, index) => { validate(entry, extra, `extra[${index}]`); if (entry.path.some((key) => UNSAFE.has(key))) throw new Error(`extra[${index}]: not an allowed name`); try { JSON.parse(entry.value); } catch { throw new Error(`extra[${index}].value is not JSON`); } });
  return entries;
}

const dossier = json("A dossier from hf_capture, hf_plan, hf_record or hf_finding.");
export const findingDefinitions = [
  { name: "hf_finding", title: "Record what people said or what was seen",
    description: "Add evidence in words to a hypothesis: an interview, an observation, a document or an open answer. Keeps the exact words apart from your own summary, shows voices on both sides, unknown speakers and one person counted twice. Makes no score of it.",
    schema: object({ dossier, finding }), run: null },
  { name: "hf_migrate", title: "Convert a dossier to another version",
    description: "Convert a hypothesis dossier from version 1 to 2 or back, offline. Unknown fields are kept with their place, and a conversion that would lose evidence is refused.",
    schema: object({ dossier, to: { type: "integer", enum: [1, 2], description: "Default 2." } }, ["dossier"]), run: null },
];
