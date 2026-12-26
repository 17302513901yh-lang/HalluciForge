import { createHash } from "node:crypto";
import { assertUnique } from "./schema.mjs";
import { excerpt, fold, jaccard, round, words } from "./text.mjs";

const LIGHT = new Set("the a an of on in for and to with from by at de het een van en op voor met".split(" "));
const titleWords = (value) => new Set(words(value).map((word) => word.normalize("NFD").replace(/\p{M}/gu, "")).filter((word) => !LIGHT.has(word)));
// A subtitle is often left out or added.
const titleLike = (a, b) => Math.max(jaccard(titleWords(a), titleWords(b)), ...[[a, b], [b, a]].map(([long, short]) => { const main = long.split(/\s*[:\u2013\u2014]\s+|\s+-\s+|\?\s+/)[0]; return main !== long && titleWords(main).size >= 3 ? jaccard(titleWords(main), titleWords(short)) : 0; }));
const plainDoi = (value) => fold(value).replace(/^(?:https?:\/\/)?(?:dx\.)?doi\.org\/|^doi:\s*/i, "").trim();
// "Garcia Lopez, Elena", "Elena Garcia Lopez", "E. Garcia Lopez" and "Garcia Lopez E" are one person.
const plain = (value) => fold(value).normalize("NFD").replace(/\p{M}/gu, "").replace(/ß/g, "ss").replace(/ø/g, "o").replace(/[’'`]/g, "");
const PARTICLES = new Set("van von de den der del della di da dos du la le el al bin ibn ter ten zu und y e".split(" "));
function person(value) {
  const [before, after] = value.split(",");
  const read = (part) => plain(part ?? "").match(/[\p{L}\p{N}]+/gu) ?? [];
  const isInitial = (word, raw) => word.length === 1 || (word.length <= 3 && new RegExp(`(?:^|[\\s,])${word.toUpperCase().split("").join("\\.?")}\\.?(?:\\s|$)`, "u").test(raw) && raw.toUpperCase() !== raw);
  const all = read(before);
  if (after !== undefined) return { family: all.filter((word) => !PARTICLES.has(word)), given: read(after), all: [...all, ...read(after)] };
  const names = all.filter((word) => !isInitial(word, before.normalize("NFD").replace(/\p{M}/gu, "")) && !PARTICLES.has(word));
  return { family: null, names, given: all.filter((word) => !names.includes(word) && !PARTICLES.has(word)), all };
}
function samePerson(cited, real) {
  const [a, b] = [person(cited), person(real)];
  const family = b.family ?? b.names.slice(-1);
  const wanted = a.family ?? a.names;
  if (!family.length || !wanted.length || !(a.family ? wanted.every((word) => b.all.includes(word)) && wanted.some((word) => family.includes(word)) : family.every((word) => wanted.includes(word)) || wanted.at(-1) === family.at(-1))) return false;
  // Initials that clash mean another person with the same surname.
  const first = a.given[0] ?? wanted.find((word) => !family.includes(word));
  const other = b.given[0] ?? b.names?.find((word) => !family.includes(word));
  return !first || !other || first[0] === other[0];
}

// An invented reference is often put together from real ones: the DOI of one article under the title of another.
export function sourceCheck({ citations, records, complete = false }) {
  assertUnique(citations, "citation");
  assertUnique(records, "record");
  const results = citations.map((citation) => {
    const byDoi = citation.doi && records.find((record) => record.doi && plainDoi(record.doi) === plainDoi(citation.doi));
    const titled = citation.title ? records.map((record) => [titleLike(citation.title, record.title), record]).sort((a, b) => b[0] - a[0] || (a[1].id < b[1].id ? -1 : 1))[0] : null;
    const byTitle = titled && titled[0] >= 0.6 ? titled[1] : null;
    const named = citation.recordId && records.find((record) => record.id === citation.recordId);
    if (citation.recordId && !named) throw new Error(`Citation "${citation.id}" names unknown record "${citation.recordId}"`);
    if (byDoi && citation.title && (!byTitle || byTitle !== byDoi) && titleLike(citation.title, byDoi.title) < 0.6) return { id: citation.id, verdict: "contradicted", reason: "doi_belongs_to_another_work", detail: `This DOI belongs to "${excerpt(byDoi.title, 200)}".`, record: byDoi.id, ...(byTitle ? { titleFoundAs: byTitle.id } : {}), fields: [] };
    const record = named || byDoi || byTitle;
    if (!record) return { id: citation.id, verdict: complete ? "contradicted" : "not_checkable", reason: complete ? "not_in_complete_list" : "no_record_supplied", detail: complete ? "The list holds every existing work, and this one is not in it." : "None of the supplied records is about this work. That does not show that it is invented.", record: null, ...(titled && titled[0] >= 0.3 ? { closest: { record: titled[1].id, title: titled[1].title } } : {}), fields: [] };
    const fields = [];
    const add = (field, cited, found, same) => fields.push({ field, state: found === undefined ? "not_in_record" : same ? "same" : "different", ...(found !== undefined && !same ? { cited, found } : {}) });
    if (citation.title) add("title", citation.title, record.title, titleLike(citation.title, record.title) >= 0.8);
    if (citation.year !== undefined) add("year", citation.year, record.year, citation.year === record.year);
    if (citation.doi) add("doi", citation.doi, record.doi, record.doi && plainDoi(record.doi) === plainDoi(citation.doi));
    if (citation.venue) add("venue", citation.venue, record.venue, record.venue && jaccard(titleWords(citation.venue), titleWords(record.venue)) >= 0.6);
    if (citation.authors?.length) {
      const real = record.authors;
      const cited = citation.authors.filter((author) => !/^et\.? al/i.test(author.trim()));
      const strange = real ? cited.filter((author) => !real.some((name) => samePerson(author, name))) : [];
      add("authors", citation.authors, record.authors, real && !strange.length);
      if (strange.length) fields.at(-1).notAnAuthor = strange;
    }
    const wrong = fields.filter((entry) => entry.state === "different");
    const open = fields.filter((entry) => entry.state === "not_in_record");
    const old = record.status && record.status !== "current";
    const base = { id: citation.id, record: record.id, fields };
    if (wrong.length) return { ...base, verdict: "contradicted", reason: "fields_differ", detail: `Different from the record: ${wrong.map((entry) => entry.field).join(", ")}.` };
    if (old) return { ...base, verdict: "stale", reason: record.status, detail: record.status === "retracted" ? "This work was retracted. Say so, or leave it out." : "There is a newer version." };
    if (open.length === fields.length) return { ...base, verdict: "not_checkable", reason: "record_too_short", detail: "The record holds none of the cited details." };
    return { ...base, verdict: "supported", reason: "matches_record", detail: open.length ? `Matches; not in the record: ${open.map((entry) => entry.field).join(", ")}.` : "Every cited detail matches the record." };
  });
  const summary = {};
  for (const entry of results) summary[entry.verdict] = (summary[entry.verdict] ?? 0) + 1;
  const first = results.find((entry) => entry.verdict === "contradicted") ?? results.find((entry) => entry.verdict === "stale") ?? results.find((entry) => entry.verdict === "not_checkable");
  return { schemaVersion: 1, summary, results, nextAction: !first ? "The references match. Now check with hf_check_quotes that the text says what you claim." : first.verdict === "not_checkable" ? `Look up "${first.id}" in a register or library and pass the record.` : `Correct "${first.id}": ${first.detail}`, limitations: ["Compares with the records that you supply, which are not looked up.", "A correct reference can still not say what you claim."] };
}

// Three digits are enough in a sentence; the fields keep the full value.
const brief = (value) => String(Number(value.toPrecision(3)));
const span = (range) => `${brief(range[0])} to ${brief(range[1])}`;
const middle = (values) => { const sorted = [...values].sort((a, b) => a - b); const half = sorted.length >> 1; return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2; };
// The number of ways in which chance alone gives each count of (after > before) pairs, without ties.
function ways(n, m) {
  let rows = Array.from({ length: n + 1 }, () => [1]);
  for (let j = 1; j <= m; j += 1) { const next = [[1]]; for (let i = 1; i <= n; i += 1) { const row = new Array(i * j + 1).fill(0); next[i - 1].forEach((count, k) => { row[k + j] += count; }); rows[i].forEach((count, k) => { row[k] += count; }); next.push(row); } rows = next; }
  return rows[n];
}
// Two-sided 95% interval of the shift between two groups, from the ranks. It needs no normal distribution, and one odd run hardly moves it.
function shift(before, after, relative) {
  const differences = after.flatMap((b) => before.map((a) => (relative ? (b / a - 1) * 100 : b - a))).sort((a, b) => a - b);
  const [n, m] = [before.length, after.length];
  let skip;
  if (n * m <= 900) { const table = ways(n, m); const total = table.reduce((sum, count) => sum + count, 0); let sum = 0; skip = 0; while (skip < table.length && (sum += table[skip]) / total <= 0.025) skip += 1; } else skip = Math.max(0, Math.floor((n * m) / 2 - 1.96 * Math.sqrt((n * m * (n + m + 1)) / 12)));
  return { middle: middle(differences), low: skip ? differences[skip - 1] : null, high: skip ? differences[differences.length - skip] : null };
}

export function measureCheck({ metrics, claims = [], settings, failedRuns }) {
  assertUnique(metrics, "metric");
  assertUnique(claims, "claim");
  const judged = new Map(metrics.map((metric) => {
    const relative = [...metric.before, ...metric.after].every((value) => value > 0);
    const change = shift(metric.before, metric.after, relative);
    const good = metric.better === "higher" ? 1 : -1;
    const sure = change.low !== null && (change.low > 0 || change.high < 0);
    const warnings = [];
    if (change.low === null) warnings.push(`${metric.before.length} and ${metric.after.length} runs are too few to exclude chance. Use at least 4 and 4, better 10.`);
    for (const [name, values] of [["before", metric.before], ["after", metric.after]]) {
      if (new Set(values).size === 1 && values.length > 2) warnings.push(`All values ${name} are the same. Is something cached or limited, such as vsync?`);
      if (values.length >= 4 && Math.abs(values[0] / middle(values.slice(1)) - 1) > 0.25) warnings.push(`The first run ${name} differs a lot from the rest. A warm-up?`);
    }
    const state = !sure ? "no_clear_difference" : Math.sign(change.middle) === good ? "better" : "worse";
    return [metric.id, { id: metric.id, unit: metric.unit, before: round(middle(metric.before)), after: round(middle(metric.after)), change: { [relative ? "percent" : "absolute"]: round(change.middle), interval95: change.low === null ? null : [round(change.low), round(change.high)] }, state, ...(warnings.length ? { warnings } : {}), relative, raw: change }];
  }));
  // A run that crashed has no value. When more of them drop out, the rest can look better while the program got worse.
  const lost = failedRuns && failedRuns.after > failedRuns.before;
  const differ = settings ? Object.keys({ ...settings.before, ...settings.after }).filter((key) => JSON.stringify(settings.before[key]) !== JSON.stringify(settings.after[key])) : [];
  const others = differ.filter((key) => !(settings.changedOnPurpose ?? []).includes(key));
  const results = claims.map((claim) => {
    const metric = judged.get(claim.metric);
    if (!metric) throw new Error(`Claim "${claim.id}" names unknown metric "${claim.metric}"`);
    const wanted = claim.says;
    if (metric.state === "no_clear_difference") return wanted === "same" ? { id: claim.id, verdict: "not_checkable", reason: "no_difference_is_not_equality", detail: `No difference was found. The interval says what is still possible: ${metric.change.interval95 ? span(metric.change.interval95) : "anything, with so few runs"}.` } : { id: claim.id, verdict: "unsupported", reason: metric.change.interval95 ? "within_noise" : "too_few_runs", detail: metric.change.interval95 ? `The change can be chance: the interval ${span(metric.change.interval95)} holds 0.` : metric.warnings[0] };
    if (wanted !== metric.state) return { id: claim.id, verdict: "contradicted", reason: "other_direction", detail: `${metric.id} got ${metric.state}.` };
    if (claim.percent !== undefined) {
      if (!metric.relative) return { id: claim.id, verdict: "not_checkable", reason: "no_percentage", detail: "A percentage needs values above zero." };
      const size = [Math.abs(metric.raw.low), Math.abs(metric.raw.high)].sort((a, b) => a - b);
      if (claim.percent > size[1]) return { id: claim.id, verdict: "overstated", reason: "more_than_measured", detail: `Measured: ${brief(Math.abs(metric.raw.middle))}%, at most ${brief(size[1])}%.` };
      if (claim.percent < size[0]) return { id: claim.id, verdict: "contradicted", reason: "less_than_measured", detail: `Measured: ${brief(Math.abs(metric.raw.middle))}%, at least ${brief(size[0])}%.` };
    }
    if (lost && wanted === "better") return { id: claim.id, verdict: "overstated", reason: "more_runs_failed", detail: `The runs that are left are better, but ${failedRuns.after} failed after the change and ${failedRuns.before} before.` };
    return others.length ? { id: claim.id, verdict: "overstated", reason: "more_changed", detail: `The difference is there, but so is another setting: ${others.join(", ")}.` } : { id: claim.id, verdict: "supported", reason: "outside_noise", detail: `95% interval: ${span(metric.change.interval95)}${metric.relative ? "%" : ` ${metric.unit}`}.` };
  });
  const list = [...judged.values()].map(({ raw, relative, ...entry }) => entry);
  const worse = list.filter((entry) => entry.state === "worse").map((entry) => entry.id);
  const quiet = worse.filter((id) => !claims.some((claim) => claim.metric === id && claim.says === "worse"));
  const bad = results.find((entry) => entry.verdict !== "supported");
  return { schemaVersion: 1, metrics: list, claims: results, ...(lost ? { moreRunsFailed: failedRuns } : {}), worse, ...(quiet.length ? { notMentioned: quiet } : {}), otherSettingsThatDiffer: others, nextAction: quiet.length ? `Mention that ${quiet[0]} got worse, or repair it.` : bad ? `"${bad.id}": ${bad.detail}` : others.length ? `Measure again with the same ${others[0]}.` : !claims.length ? "Pass what you want to say as claims." : "Say it with the interval, the number of runs and the machine.", limitations: ["The runs are yours. This does not see how they were made. Pass failedRuns for runs that gave no value.", "The interval covers chance between runs on this machine, not other machines.", metrics.length > 5 ? `With ${metrics.length} metrics, one can stand out by chance.` : "Alternate before and after when you measure, so that a slow drift does not look like a change."] };
}

const QUALITY = [
  ["testable", (h) => (h.tests?.length ? "ok" : "missing"), "Which measurement decides it, with which limit?"],
  ["can_fail", (h) => (h.wrongWhen ? "ok" : h.tests?.length ? "weak" : "missing"), "Which result would make you give it up?"],
  ["specific", (h) => (/\b(?:may|might|could|can|sometimes|often|some|better|improves?|helps?|kan|soms|vaak|beter|helpt)\b/i.test(h.claim) && !/\d/.test(h.claim) ? "weak" : /\d/.test(h.claim) || h.tests?.length ? "ok" : "weak"), "How much, for whom, and compared with what?"],
  ["data", (h) => (h.data === undefined ? "missing" : h.data === "none" ? "weak" : "ok"), "Which data exist already, and which must you collect?"],
  ["alternatives", (h) => (!h.alternatives?.length ? "missing" : h.alternatives.length < 2 ? "weak" : "ok"), "What else would give the same observation?"],
  ["cost", (h) => (h.cost === undefined ? "missing" : "ok"), "What does the cheapest useful test cost?"],
  ["worth_knowing", (h) => (h.changesWhat ? "ok" : "missing"), "What will you do differently if it is true, and what if it is not?"],
  ["limits", (h) => (h.limits?.length ? "ok" : "missing"), "Where does it stop holding?"],
];
export function hypothesisQuality({ hypotheses }) {
  assertUnique(hypotheses, "hypothesis");
  const results = hypotheses.map((hypothesis) => {
    const points = QUALITY.map(([point, test, ask]) => { const state = test(hypothesis); return { point, state, ...(state === "ok" ? {} : { ask }) }; });
    const open = points.filter((entry) => entry.state !== "ok");
    // Without these two there is nothing to test, however well the rest is filled in.
    const ready = !["testable", "can_fail"].some((point) => points.find((entry) => entry.point === point).state === "missing");
    return { id: hypothesis.id, state: !ready ? "not_testable_yet" : open.length ? "testable_with_gaps" : "ready_to_test", points, open: open.length };
  });
  const order = { ready_to_test: 0, testable_with_gaps: 1, not_testable_yet: 2 };
  results.sort((a, b) => order[a.state] - order[b.state] || a.open - b.open || (a.id < b.id ? -1 : 1));
  const first = results[0];
  return { schemaVersion: 1, results, nextAction: first.state === "ready_to_test" ? `Test "${first.id}": hf_experiment_design, then hf_plan.` : `"${first.id}": ${first.points.find((entry) => entry.state === "missing")?.ask ?? first.points.find((entry) => entry.state === "weak").ask}`, limitations: ["Looks at whether the parts are there, not at whether they are good.", "A well-written hypothesis is not more likely to be true."] };
}

const OBJECTIONS = [
  ["no_comparison", "high", (w) => w.kind === "cause" && !w.controls?.length, "Nothing to compare with. What happened without it?"],
  ["other_explanation", "high", (w) => (w.kind === "cause" || w.kind === "prediction") && !w.alternatives?.some((entry) => entry.ruledOutBy), "No other explanation was ruled out. Which one is most likely, and which observation excludes it?"],
  ["instrument", "high", (w) => w.measured !== false && !w.instrumentCheckedWith, "Was the measuring method tried on a case with a known answer?"],
  ["once", "high", (w) => w.measured !== false && (w.repeats ?? 1) < 3, "It was seen fewer than three times. Does it come back?"],
  ["against_left_out", "high", (w) => w.counterevidence === undefined, "What speaks against it? Say so also when you looked and found nothing."],
  ["wider_than_tested", "high", (w) => w.concludedFor?.some((entry) => !(w.testedOn ?? []).some((tested) => fold(tested) === fold(entry))), "The conclusion covers more than was tested."],
  ["too_certain", "medium", (w) => /\b(?:prov(?:es?|en)|certain(?:ly)?|always|never|guarantee[sd]?|definitely|bewijst|bewezen|altijd|nooit|zeker)\b/i.test(w.conclusion), "The wording is more certain than one study can be."],
  ["unchecked_assumption", "medium", (w) => w.assumptions?.some((entry) => !entry.checkedBy), "It rests on something nobody checked."],
  ["chosen_afterwards", "medium", (w) => w.plannedBefore !== true, "Were the measure and the limit written down before the result was known?"],
  ["not_repeatable", "medium", (w) => !w.materials?.length, "Can somebody else repeat it? Name the data, versions and steps."],
  ["left_out", "medium", (w) => w.excluded === undefined, "Was anything left out, and by which rule?"],
];
export function scienceReview({ work, reviewer, answers = [] }) {
  const raised = OBJECTIONS.filter(([, , test]) => test(work)).map(([id, weight, , ask]) => ({ id, weight, ask, ...(id === "wider_than_tested" ? { about: work.concludedFor.filter((entry) => !(work.testedOn ?? []).some((tested) => fold(tested) === fold(entry))) } : {}), ...(id === "unchecked_assumption" ? { about: work.assumptions.filter((entry) => !entry.checkedBy).map((entry) => entry.text) } : {}) }));
  const own = (work.objections ?? []).map((entry) => ({ id: entry.id, weight: entry.weight ?? "medium", ask: entry.text, from: "reviewer" }));
  const all = [...raised, ...own];
  assertUnique(all, "objection");
  for (const answer of answers) if (!all.some((entry) => entry.id === answer.objection)) throw new Error(`An answer names "${answer.objection}", which is not an open objection`);
  const list = all.map((entry) => { const given = answers.filter((answer) => answer.objection === entry.id); const shown = given.find((answer) => answer.evidence); return { ...entry, state: shown ? "answered_with_evidence" : given.length ? "answered_without_evidence" : "open", ...(shown ? { evidence: shown.evidence } : {}) }; });
  const open = list.filter((entry) => entry.state !== "answered_with_evidence");
  const same = Boolean(work.author && fold(work.author) === fold(reviewer));
  const heavy = open.filter((entry) => entry.weight === "high");
  return { schemaVersion: 1, conclusion: excerpt(work.conclusion, 300), status: heavy.length ? "serious_objections_open" : open.length ? "objections_open" : "standard_objections_answered", independent: !same, objections: list, ...(same ? { warning: "Author and reviewer are the same. This is a self-check, not a review." } : {}), saferWording: heavy.length ? `So far we saw this${work.testedOn?.length ? ` in ${work.testedOn.join(", ")}` : ""}; ${heavy.length} serious question(s) are open.` : null, nextAction: open.length ? open[0].ask : "Let somebody who disagrees look for an objection that is not in this list.", limitations: ["Goes through eleven standard objections. The best objection to your work may be another one: add it under objections.", "Whether an answer is good, a person or another agent decides.", "All answered does not mean that the conclusion is true."] };
}

const canonical = (value) => (Array.isArray(value) ? value.map(canonical) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])])) : value);
const seal = (body) => `sha256:${createHash("sha256").update(JSON.stringify(canonical(body))).digest("hex")}`;
const PARTS = ["requirements", "facts", "decisions", "open", "steps"];

// Keeps what an agent needs to go on after its context is gone, and shows what must be looked at again.
export function checkpoint({ save, resume, merge }) {
  if ([save, resume, merge].filter(Boolean).length !== 1) throw new Error('Invalid arguments: pass exactly one of "save", "resume" or "merge"');
  const open = (packed, label) => { if (packed.schemaVersion !== 1) throw new Error(`${label} has schemaVersion ${packed.schemaVersion}; this version reads 1`); const { digest, ...body } = packed; if (digest !== seal(body)) throw new Error(`${label} was changed after it was saved. Make a new one instead of editing it`); return body; };
  const check = (body) => { const ids = [...body.inputs, ...PARTS.flatMap((part) => body[part])]; assertUnique(ids, "item"); const known = new Set(ids.map((entry) => entry.id)); for (const entry of [...body.facts, ...body.decisions]) for (const ref of entry.restsOn ?? []) if (!known.has(ref)) throw new Error(`"${entry.id}" rests on unknown id "${ref}"`); return body; };
  const pack = (body) => ({ ...body, digest: seal(body) });
  if (save) {
    const body = check({ schemaVersion: 1, goal: save.goal, owner: save.owner, inputs: save.inputs ?? [], ...Object.fromEntries(PARTS.map((part) => [part, save[part] ?? []])) });
    const bare = body.facts.filter((entry) => !entry.restsOn?.length).map((entry) => entry.id);
    const packed = pack(JSON.parse(JSON.stringify(body)));
    return { schemaVersion: 1, checkpoint: packed, about: `${Math.ceil(JSON.stringify(packed).length / 4)} tokens, counted as four characters each`, ...(bare.length ? { factsWithoutBasis: bare } : {}), nextAction: bare.length ? `Say what "${bare[0]}" rests on, or it must always be checked again.` : "Store it where the next session looks, outside the conversation.", limitations: ["The digest shows whether it was changed, not who made it or whether it is right."] };
  }
  if (merge) {
    const bodies = merge.map((packed, index) => open(packed, `Checkpoint ${index + 1}`));
    const conflicts = [];
    const body = { schemaVersion: 1, goal: bodies[0].goal, owner: [...new Set(bodies.map((entry) => entry.owner))].sort().join("+").slice(0, 200), inputs: [], ...Object.fromEntries(PARTS.map((part) => [part, []])) };
    if (new Set(bodies.map((entry) => entry.goal)).size > 1) conflicts.push({ id: "goal", versions: bodies.map((entry) => ({ owner: entry.owner, goal: entry.goal })) });
    for (const part of ["inputs", ...PARTS]) {
      const seen = new Map();
      for (const source of bodies) for (const entry of source[part]) seen.set(entry.id, [...(seen.get(entry.id) ?? []), { owner: source.owner, entry }]);
      for (const [id, versions] of seen) { const kinds = new Set(versions.map((version) => JSON.stringify(canonical(version.entry)))); if (kinds.size > 1) conflicts.push({ id, part, versions: versions.map((version) => ({ owner: version.owner, ...version.entry })) }); else body[part].push(versions[0].entry); }
    }
    if (conflicts.length) return { schemaVersion: 1, status: "conflicts", conflicts, nextAction: `Decide on "${conflicts[0].id}" first. Nothing was chosen for you.`, limitations: ["The same id with another content is a conflict. Two ids with the same content are not noticed."] };
    return { schemaVersion: 1, status: "merged", checkpoint: pack(check(body)), nextAction: "Resume it with the inputs as they are now.", limitations: ["Facts that contradict each other under different ids stay both. Use hf_contradiction."] };
  }
  const body = open(resume.checkpoint, "The checkpoint");
  const now = new Map((resume.inputs ?? []).map((entry) => [entry.id, entry.digest]));
  const doubt = new Map();
  for (const input of body.inputs) { if (!now.has(input.id)) doubt.set(input.id, "not_looked_at"); else if (now.get(input.id) !== input.digest) doubt.set(input.id, "changed"); }
  const items = [...body.facts, ...body.decisions];
  for (const entry of items) if (!entry.restsOn?.length && body.facts.includes(entry)) doubt.set(entry.id, "no_basis");
  for (let grew = true; grew;) { grew = false; for (const entry of items) { if (doubt.has(entry.id)) continue; const cause = (entry.restsOn ?? []).find((ref) => doubt.has(ref)); if (cause) { doubt.set(entry.id, `rests_on:${cause}`); grew = true; } } }
  const valid = items.filter((entry) => !doubt.has(entry.id)).map((entry) => entry.id);
  const again = items.filter((entry) => doubt.has(entry.id)).map((entry) => ({ id: entry.id, text: entry.text, because: doubt.get(entry.id) }));
  const next = body.steps.find((entry) => entry.state !== "done");
  return { schemaVersion: 1, goal: body.goal, owner: body.owner, requirements: body.requirements, stillValid: valid, checkAgain: again, changedInputs: body.inputs.filter((entry) => doubt.get(entry.id) === "changed").map((entry) => entry.id), notLookedAt: body.inputs.filter((entry) => doubt.get(entry.id) === "not_looked_at").map((entry) => entry.id), open: body.open, steps: body.steps, nextStep: next ?? null, nextAction: again.length ? `Look at "${again[0].id}" again before you build on it. The other ${valid.length} item(s) rest on inputs that did not change.` : next ? `Go on with "${next.id}": ${next.text}` : body.open.length ? `Everything is done except the open question "${body.open[0].id}".` : "Everything is done. Check the requirements with hf_requirement_trace.", limitations: ["An input with the same digest is the same text. The world around it can still have changed.", "A step marked done was reported as done. Check it with hf_audit_report."] };
}
