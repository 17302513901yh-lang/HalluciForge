import { labelled, wordSwap } from "./word-swap.mjs";
import { clauses, filePaths, sentences } from "./report-claims.mjs";
import { assertUnique } from "./schema.mjs";
import { excerpt, jaccard, numbers, round, sameNumber, words } from "./text.mjs";

// Tools that look at what a text says: which kind of statement, which assumptions, which contradictions, which sums.
const KINDS = [
  ["question", /\?\s*$/],
  ["example", /\b(?:for example|for instance|e\.g\.|such as when|bijvoorbeeld|zoals wanneer)\b/i],
  ["assumption", /\b(?:assum(?:e|es|ing|ed|ption)|suppos(?:e|ing)|presum(?:e|ably|ed)|given that|provided that|taking for granted|aangenomen|ervan uitgaand|gaan? ervan uit|stel dat|mits)\b/i],
  ["prediction", /\b(?:will|won't|going to|expect(?:s|ed)? to|is likely to|by next (?:week|month|year)|zal|zullen|gaat (?:stijgen|dalen|leiden)|verwacht(?:en|ing)?)\b/i],
  ["hypothesis", /\b(?:hypothes[ie]s|might|may|could be|could explain|possibly|perhaps|maybe|one explanation|mogelijk|misschien|zou kunnen|wellicht|hypothese)\b/i],
  ["interpretation", /\b(?:suggests?|indicates?|implies|means that|shows that|seems?|appears? to|I think|I believe|in my view|probably|apparently|wijst op|betekent dat|lijkt|volgens mij|waarschijnlijk|blijkbaar)\b/i],
  ["advice", /\b(?:should|ought to|recommend|I'd suggest|please|must|need to|zou(?:den)? moeten|moet(?:en)?|raad .{1,20} aan|beter om)\b/i],
];
const kindOf = (value) => KINDS.find(([, pattern]) => pattern.test(value))?.[0] ?? "fact";
const CAUSE = /\b(?:because|caused?|causes|due to|led to|leads to|as a result|therefore|results? in|thanks to|omdat|doordat|veroorzaakt|leidt tot|dankzij|daarom)\b/i;
const COMPARE = /\b(?:than|faster|slower|better|worse|more|less|fewer|higher|lower|improved?|dan|sneller|trager|beter|slechter|hoger|lager|meer|minder)\b/i;
const WORKS = /\b(?:works?|passes|passed|succeeds?|runs|compiles|handles|supports|werkt|slaagt|draait)\b/i;
const GENERAL = /\b(?:all|every|always|never|everyone|nobody|users|people|most|in general|alle|elke?|altijd|nooit|iedereen|niemand|gebruikers|mensen|meestal)\b/i;
const NONE = /\b(?:no|none|not any|nothing|could not find|geen|niets|nergens)\b/i;

const pieces = (value) => sentences(value).flatMap((sentence) => (/\?\s*$/.test(sentence.text) ? [{ text: sentence.text, start: sentence.start }] : clauses(sentence).map((part) => { const lead = /^[\s;,\u2014\u2013-]*(?:(?:and|but|so|en|maar|dus)\s+)?/i.exec(part.text)[0].length; return { text: part.text.slice(lead).replace(/[\s,;]+$/, ""), start: part.start + lead }; }))).filter((part) => words(part.text).length > 1);

const NEEDS = [
  ["measurement", (value) => numbers(value).length > 0, "The measurement or source that gives this number."],
  ["comparison", (value) => COMPARE.test(value), "Both values, measured in the same way."],
  ["isolated_cause", (value) => CAUSE.test(value), "A case in which only this cause changes."],
  ["run", (value) => WORKS.test(value), "A run that shows it, on this version."],
  ["search", (value) => NONE.test(value), "The search, and where it looked."],
  ["several_cases", (value) => GENERAL.test(value), "More than one independent case, and a look for exceptions."],
  ["file", (value) => filePaths(value).length > 0, "The file or the change itself."],
];
const needsOf = (value) => NEEDS.filter(([, test]) => test(value)).map(([need, , ask]) => ({ need, ask }));

export function claimExtract({ text }) {
  const statements = pieces(text).slice(0, 300).map((part, index) => {
    const kind = kindOf(part.text);
    const needs = ["fact", "interpretation"].includes(kind) ? needsOf(part.text) : [];
    return { id: `s${index + 1}`, kind, text: excerpt(part.text, 400), start: part.start, end: part.start + part.text.length, checkable: needs.length > 0, ...(needs.length ? { needs: needs.map((entry) => entry.need) } : {}) };
  });
  const counts = {};
  for (const entry of statements) counts[entry.kind] = (counts[entry.kind] ?? 0) + 1;
  return { schemaVersion: 1, counts, statements, nextAction: statements.some((entry) => entry.checkable) ? "Find evidence for the checkable statements, or pass them as typed claims to hf_audit_report." : "No statement here can be compared with evidence.", limitations: ["The kind follows from signal words in English and Dutch. A guess without such a word looks like a fact.", "Checkable means that evidence could exist, not that the statement is right."] };
}

// What has to be true for a statement of this form, although the text does not say so.
const HIDDEN = [
  ["other_causes", CAUSE, "Nothing else changed that could have the same effect.", "What else changed at the same time?"],
  ["same_conditions", COMPARE, "Both sides were measured under the same conditions.", "Were the machine, the data and the settings the same?"],
  ["sample_fits", GENERAL, "The cases that were seen stand for all the others.", "Which kind of case was not looked at?"],
  ["search_complete", NONE, "The search covered every place where it could be.", "Where was not looked?"],
  ["same_elsewhere", WORKS, "It behaves the same where it will really be used.", "What is different there?"],
  ["trend_holds", /\b(?:will|expect|forecast|scales?|keeps?|zal|zullen|verwacht|blijft)\b/i, "What happened until now goes on.", "What would end the trend?"],
  ["source_right", /\b(?:according to|says|reported by|as stated in|volgens|zegt|meldt)\b/i, "The source is right, and says this about the same case.", "Does the source have this first-hand?"],
  ["measure_fits", /\b(?:measured|score|accuracy|benchmark|rated|gemeten|cijfer|beoordeeld)\b/i, "The measure shows what is really meant.", "Could this number go up while things get worse?"],
];

export function assumptionMap({ text, conclusion }) {
  const parts = pieces(text).slice(0, 200);
  const explicit = parts.filter((part) => kindOf(part.text) === "assumption").map((part) => ({ text: excerpt(part.text, 300), start: part.start, stated: true }));
  const implicit = new Map();
  for (const part of [...parts, ...(conclusion ? [{ text: conclusion }] : [])]) {
    if (["question", "assumption", "advice"].includes(kindOf(part.text))) continue;
    for (const [code, pattern, assumption, question] of HIDDEN) {
      const match = pattern.exec(part.text);
      if (!match) continue;
      const entry = implicit.get(code) ?? { code, assumption, question, stated: false, from: [] };
      if (entry.from.length < 5) entry.from.push({ text: excerpt(part.text, 160), signal: match[0] });
      implicit.set(code, entry);
    }
  }
  const hidden = [...implicit.values()].sort((a, b) => b.from.length - a.from.length || (a.code < b.code ? -1 : 1));
  return { schemaVersion: 1, explicit, implicit: hidden, nextAction: hidden.length ? `Ask first: ${hidden[0].question}` : "No common hidden assumption was recognised. That does not mean that there is none.", limitations: ["Hidden assumptions come from a fixed list that fits the form of a sentence: a cause, a comparison, a general rule. Assumptions about the subject itself are not found.", "A listed assumption can be true. The list says what to ask, not what is wrong."] };
}

const NEGATION = /\b(?:not|no|never|none|without|cannot|can't|don't|doesn't|didn't|isn't|aren't|wasn't|weren't|won't|niet|geen|nooit|zonder)\b/iu;
const OPPOSITES = [["increase", "decrease"], ["increased", "decreased"], ["rose", "fell"], ["up", "down"], ["faster", "slower"], ["higher", "lower"], ["more", "less"], ["better", "worse"], ["pass", "fail"], ["passed", "failed"], ["passes", "fails"], ["safe", "unsafe"], ["enabled", "disabled"], ["on", "off"], ["open", "closed"], ["open", "gesloten"], ["open", "dicht"], ["locked", "unlocked"], ["much", "little"], ["many", "few"], ["everyone", "nobody"], ["everybody", "nobody"], ["everything", "nothing"], ["iedereen", "niemand"], ["alles", "niets"], ["rises", "falls"], ["rising", "falling"], ["gained", "lost"], ["gestegen", "gedaald"], ["steeg", "daalde"], ["stijgt", "daalt"], ["hot", "cold"], ["warm", "koud"], ["full", "empty"], ["vol", "leeg"], ["early", "late"], ["cheap", "expensive"], ["cheaper", "dearer"], ["larger", "smaller"], ["bigger", "smaller"], ["longer", "shorter"], ["stronger", "weaker"], ["groter", "kleiner"], ["langer", "korter"], ["sterker", "zwakker"], ["easy", "hard"], ["easier", "harder"], ["possible", "impossible"], ["legal", "illegal"], ["known", "unknown"], ["allowed", "forbidden"], ["alive", "dead"], ["won", "lost"], ["accepted", "rejected"], ["increases", "decreases"], ["grew", "shrank"], ["best", "worst"], ["first", "last"], ["true", "false"], ["valid", "invalid"], ["present", "absent"], ["before", "after"], ["always", "never"], ["all", "none"], ["success", "failure"], ["hoger", "lager"], ["sneller", "trager"], ["meer", "minder"], ["beter", "slechter"], ["aan", "uit"], ["veilig", "onveilig"], ["geslaagd", "mislukt"]];
const LIGHT = new Set("the a an is are was were be been it its this that these those of to in on at for and or but by with from as has have had do does did de het een en van op voor met is zijn was dat dit die er".split(" "));
const content = (value) => words(value).filter((word) => !LIGHT.has(word) && !NEGATION.test(word) && !/^\d/.test(word)).map((word) => (word.length > 3 && !OPPOSITES.some((pair) => pair.includes(word)) ? word.replace(/s$/, "") : word));

// "All were tested" against "two were not tested"; "none failed" against "three failed".
const AMOUNT = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|some|several|a few|half|een|twee|drie|vier|vijf|zes|zeven|acht|negen|tien|sommige|enkele|een paar)";
const ALL = /\b(?:all|every|each|alle|elke?|allemaal)\b(?:\s+of the)?/iu;
const NOBODY = /\b(?:none|no|not one|geen(?: enkele)?)\b(?:\s+(?:of the|van de))?/iu;
const SOME = new RegExp(`\\b${AMOUNT}\\b(?:\\s+(?:of the|van de))?`, "iu");
function amounts(a, b) {
  for (const [whole, part] of [[a, b], [b, a]]) {
    if (!SOME.test(part) || ALL.test(part) || NOBODY.test(part)) continue;
    const denied = NEGATION.test(part);
    const rest = (value, amount) => new Set(content(value.replace(amount, " ")));
    if (ALL.test(whole) && !NEGATION.test(whole) && denied && jaccard(rest(whole, ALL), rest(part, SOME)) >= 0.75) return { kind: "all_against_some", detail: "One says that it holds for all, the other names exceptions.", alike: 1 };
    if (NOBODY.test(whole) && !denied && jaccard(rest(whole, NOBODY), rest(part, SOME)) >= 0.75) return { kind: "none_against_some", detail: "One says none, the other names some.", alike: 1 };
  }
  return null;
}

const labels = (value) => (labelled(value).match(/\p{L}+_\d[\d.]*/gu) ?? []).join().toLowerCase();

function conflict(a, b) {
  const quantity = amounts(a, b);
  if (quantity) return quantity;
  const swap = NEGATION.test(a) === NEGATION.test(b) ? wordSwap(a, b) : null;
  if (swap && !swap.unsure) return { ...swap, alike: 1 };
  const [left, right] = [content(a), content(b)];
  if (Math.min(left.length, right.length) < 2) return null;
  const [setA, setB] = [new Set(left), new Set(right)];
  const pair = OPPOSITES.find(([x, y]) => (setA.has(x) && setB.has(y) && !setA.has(y) && !setB.has(x)) || (setA.has(y) && setB.has(x) && !setA.has(x) && !setB.has(y)));
  const strip = (list) => list.filter((word) => !pair?.includes(word));
  const alike = jaccard(strip(left), strip(right));
  if (alike < 0.6) return null;
  const flipped = NEGATION.test(a) !== NEGATION.test(b);
  if (pair && !flipped) return { kind: "opposite_words", detail: `"${pair[0]}" against "${pair[1]}"`, alike };
  if (flipped && !pair) return { kind: "negation", detail: "One says that it is so, the other that it is not.", alike };
  if (flipped) return null;
  // Another step, page or version is another subject.
  if (labelled(a) !== a && labels(a) !== labels(b)) return swap ? { ...swap, alike: 1 } : null;
  const [m, n] = [numbers(a), numbers(b)];
  if (m.length && m.length === n.length && alike >= 0.7) {
    const other = m.findIndex((entry, index) => !sameNumber(entry, n[index]) || entry.percent !== n[index].percent);
    if (other >= 0) return { kind: "other_number", detail: `${m[other].raw} against ${n[other].raw}`, alike };
  }
  return swap ? { ...swap, alike: 1 } : null;
}

export function findContradictions({ texts }) {
  assertUnique(texts, "text");
  const parts = texts.flatMap((entry) => pieces(entry.text).filter((part) => kindOf(part.text) !== "question").slice(0, 200).map((part) => ({ textId: entry.id, at: entry.at, by: entry.by, text: part.text, start: part.start }))).slice(0, 600);
  const conflicts = [];
  const unsure = [];
  for (let i = 0; i < parts.length && conflicts.length < 60; i += 1) for (let j = 0; j < i; j += 1) {
    const found = conflict(parts[j].text, parts[i].text);
    if (!found) continue;
    const [a, b] = [parts[j], parts[i]];
    const show = (part) => ({ textId: part.textId, text: excerpt(part.text, 240), start: part.start });
    if (found.unsure && unsure.length >= 20) continue;
    (found.unsure ? unsure : conflicts).push({ kind: found.kind, where: a.textId === b.textId ? "within_one_text" : "between_texts", detail: found.detail, a: show(a), b: show(b), ...(a.at && b.at && a.at !== b.at ? { note: "Written at different times. The later one may be an update; then the earlier one is out of date." } : {}) });
  }
  return { schemaVersion: 1, status: conflicts.length ? "contradictions_found" : "none_found", compared: parts.length, conflicts: conflicts.slice(0, 50), ...(unsure.length ? { lookYourself: unsure } : {}), nextAction: conflicts.length ? "Find out which one is right from a source, not from which one is said more often. Then correct the other." : unsure.length ? `Two sentences are the same except for one place: ${unsure[0].detail}. Can both be true?` : "No two statements contradict each other in wording. They can still disagree in other words.", limitations: ["Compares statements that use mostly the same words. A contradiction in other words is not found.", "lookYourself holds sentences that differ in one place, where these rules do not know the words. Often both can be true.", "Two different values can both be right, for example at different times or for different cases."] };
}

const UNITS = { ms: ["time", 0.001], s: ["time", 1], sec: ["time", 1], second: ["time", 1], seconden: ["time", 1], seconde: ["time", 1], min: ["time", 60], minute: ["time", 60], minuten: ["time", 60], minuut: ["time", 60], h: ["time", 3600], hour: ["time", 3600], uur: ["time", 3600], day: ["time", 86400], dag: ["time", 86400], dagen: ["time", 86400], week: ["time", 604800], weken: ["time", 604800], mm: ["length", 0.001], cm: ["length", 0.01], m: ["length", 1], meter: ["length", 1], km: ["length", 1000], mg: ["mass", 0.001], g: ["mass", 1], gram: ["mass", 1], kg: ["mass", 1000], ton: ["mass", 1e6], ml: ["volume", 0.001], l: ["volume", 1], liter: ["volume", 1], litre: ["volume", 1], kb: ["data", 1e3], mb: ["data", 1e6], gb: ["data", 1e9], tb: ["data", 1e12], kib: ["data", 1024], mib: ["data", 1048576], gib: ["data", 1073741824] };
const unitOf = (raw) => UNITS[raw.toLowerCase()] ?? UNITS[raw.toLowerCase().replace(/s$/, "")];
const N = "(-?\\d[\\d.,]*\\d|-?\\d)";
const read = (raw) => numbers(raw)[0]?.values ?? [];
const decimals = (raw) => /[.,](\d+)$/.exec(raw)?.[1].length ?? 0;
// A stated number may be rounded: 33% stands for anything between 32.5 and 33.5.
const close = (stated, real, raw) => Math.abs(stated - real) <= 0.5 * 10 ** -decimals(raw) + Math.abs(real) * 1e-9;
const any = (left, right, test) => left.some((a) => right.some((b) => test(a, b)));
const show = (value) => String(round(value));

const SUMS = [
  { name: "change_in_percent", pattern: new RegExp(`\\b(?:from|van)\\s+${N}\\s*(%)?[^.;%\\d]{0,20}?\\b(?:to|naar)\\s+${N}\\s*(%)?[^;\\d%]{0,60}?${N}\\s*(%|percent|procent)`, "gi"), check: (m) => {
    const [a, b, p] = [read(m[1])[0], read(m[3])[0], Math.abs(read(m[5])[0])];
    if (!a) return null;
    const real = Math.abs((b - a) / a) * 100;
    if (close(p, real, m[5])) return { holds: true, expected: `${show(real)}%` };
    if (m[2] && m[4] && close(p, Math.abs(b - a), m[5])) return { holds: false, expected: `${show(Math.abs(b - a))} percentage points, or ${show(real)}%`, why: "percentage_points" };
    return { holds: false, expected: `${show(real)}%`, ...(close(p, Math.abs((b - a) / b) * 100, m[5]) ? { why: "wrong_base" } : {}) };
  } },
  { name: "share", pattern: new RegExp(`${N}\\s+(?:out of|of the|of|van de|van)\\s+${N}\\b[^.;\\d%]{0,40}?[(,:=-]?\\s*${N}\\s*(%|percent|procent)`, "gi"), check: (m) => { const [a, b, p] = [read(m[1])[0], read(m[2])[0], read(m[3])[0]]; return b ? { holds: close(p, (a / b) * 100, m[3]), expected: `${show((a / b) * 100)}%` } : null; } },
  { name: "arithmetic", pattern: new RegExp(`${N}\\s*([+\\-\u2212*x\u00d7/\u00f7])\\s*${N}(?:\\s*([+\\-\u2212*x\u00d7/\u00f7])\\s*${N})?\\s*=\\s*${N}`, "g"), check: (m) => {
    const apply = (a, sign, b) => (sign === "+" ? a + b : /[-\u2212]/.test(sign) ? a - b : /[*x\u00d7]/.test(sign) ? a * b : b ? a / b : NaN);
    const [a, b, c, stated] = [read(m[1])[0], read(m[3])[0], m[5] === undefined ? null : read(m[5])[0], read(m[6])[0]];
    const first = (sign) => /[*x\u00d7/\u00f7]/.test(sign);
    const real = c === null ? apply(a, m[2], b) : first(m[4]) && !first(m[2]) ? apply(a, m[2], apply(b, m[4], c)) : apply(apply(a, m[2], b), m[4], c);
    return Number.isFinite(real) ? { holds: close(stated, real, m[6]), expected: show(real) } : { holds: false, expected: "no value: division by zero" };
  } },
  { name: "list", pattern: new RegExp(`\\b(sum|total|average|mean|som|totaal|gemiddelde)\\s+(?:of|van)\\s+((?:${N}(?:\\s*,\\s*|\\s+(?:and|en)\\s+|,\\s*(?:and|en)\\s+)){1,20}${N})\\s+(?:is|=|was|equals|bedraagt)\\s+${N}`, "gi"), check: (m) => {
    const list = m[2].split(/\s*,\s*(?:and\s+|en\s+)?|\s+(?:and|en)\s+/).map((part) => read(part)[0]).filter((value) => value !== undefined);
    const total = list.reduce((sum, value) => sum + value, 0);
    const real = /^(?:average|mean|gemiddelde)$/i.test(m[1]) ? total / list.length : total;
    const raw = m.at(-1);
    return { holds: close(read(raw)[0], real, raw), expected: show(real) };
  } },
  { name: "together", pattern: new RegExp(`((?:${N}\\s*[\\p{L}€$£%]{0,12}(?:\\s*,\\s*(?:and\\s+|en\\s+)?|\\s+(?:and|en|plus)\\s+)){1,20}${N}\\s*[\\p{L}€$£%]{0,12})[^.;\\d]{0,12}\\b(?:together|altogether|in total|for a total of|adding up to|which adds up to|a total of|samen|in totaal|bij elkaar)\\b[^.;\\d]{0,12}${N}`, "giu"), check: (m) => {
    const parts = [...m[1].matchAll(new RegExp(`${N}\\s*([\\p{L}€$£%]{0,12})`, "gu"))].map((part) => [read(part[1])[0], part[2]]);
    // Different units cannot be added here.
    if (parts.length < 2 || new Set(parts.map((part) => part[1]).filter((unit) => unit && !/^(?:and|en|plus)$/.test(unit))).size > 1) return null;
    const real = parts.reduce((sum, part) => sum + part[0], 0);
    return { holds: close(read(m.at(-1))[0], real, m.at(-1)), expected: show(real) };
  } },
  { name: "price", pattern: new RegExp(`\\b(?:at|à|tegen)\\s+[€$£]?\\s*${N}\\s*(?:euros?|dollars?|pounds?)?\\s*(?:each|per \\p{L}+|apiece|per stuk),?\\s*${N}\\s+\\p{L}+\\s+(?:costs?|kosten|is|are|makes?)\\s+[€$£]?\\s*${N}`, "giu"), check: (m) => { const real = read(m[1])[0] * read(m[2])[0]; return { holds: close(read(m[3])[0], real, m[3]), expected: show(real) }; } },
  { name: "unit", pattern: new RegExp(`${N}\\s*([a-zA-Z]{1,8})\\s*(?:\\(|=|,?\\s*(?:or|or about|which is|which equals|equals|dat is|ofwel|that is|i\\.e\\.|oftewel|dus|is)\\s+)\\s*(?:about |around |ongeveer |circa |ca\\. ?)?${N}\\s*([a-zA-Z]{1,8})\\b`, "g"), check: (m) => {
    const [from, to] = [unitOf(m[2]), unitOf(m[4])];
    if (!from || !to || from[0] !== to[0] || from[1] === to[1]) return null;
    const holds = any(read(m[1]), read(m[3]), (a, b) => close(b, (a * from[1]) / to[1], m[3]) || Math.abs(b - (a * from[1]) / to[1]) / Math.abs(b || 1) < 0.01);
    // 1.5 GB is 1500 MB, and 1536 MB for those who count in 1024.
    const binary = from[0] === "data" && any(read(m[1]), read(m[3]), (a, b) => [1024, 1048576, 1 / 1024, 1 / 1048576].some((factor) => Math.abs(b - a * factor) / Math.abs(b || 1) < 0.01));
    return { holds: holds || binary, expected: `${show((read(m[1])[0] * from[1]) / to[1])} ${m[4]}`, ...(binary && !holds ? { why: "counted_in_1024" } : {}) };
  } },
  { name: "multiple", pattern: new RegExp(`\\b(doubled|tripled|halved|verdubbeld|gehalveerd|verdrievoudigd)\\s+(?:from|van)\\s+${N}[^.;\\d]{0,20}?\\b(?:to|naar)\\s+${N}`, "gi"), check: (m) => { const factor = /^(?:doubled|verdubbeld)$/i.test(m[1]) ? 2 : /^(?:tripled|verdrievoudigd)$/i.test(m[1]) ? 3 : 0.5; const [a, b] = [read(m[2])[0], read(m[3])[0]]; return a ? { holds: Math.abs(b / a - factor) <= factor * 0.06, expected: show(a * factor) } : null; } },
];

export function numericCheck({ items }) {
  assertUnique(items, "item");
  const results = items.map((item) => {
    const checks = [];
    for (const { name, pattern, check } of SUMS) for (const match of item.text.matchAll(pattern)) {
      const outcome = check(match);
      if (outcome) checks.push({ kind: name, text: excerpt(match[0], 160), start: match.index, verdict: outcome.holds ? "supported" : "contradicted", reason: outcome.why ?? (outcome.holds ? "calculation_holds" : "other_result"), expected: outcome.expected });
    }
    return { id: item.id, verdict: checks.some((entry) => entry.verdict === "contradicted") ? "contradicted" : checks.length ? "supported" : "not_checkable", checks };
  });
  const wrong = results.filter((entry) => entry.verdict === "contradicted");
  return { schemaVersion: 1, status: wrong.length ? "wrong_calculation" : results.some((entry) => entry.checks.length) ? "calculations_hold" : "nothing_to_calculate", results, nextAction: wrong.length ? `Correct "${wrong[0].checks.find((entry) => entry.verdict === "contradicted").text}": it should be ${wrong[0].checks.find((entry) => entry.verdict === "contradicted").expected}.` : "The sums that were recognised are right. Whether the numbers themselves are right is another question: use hf_check_quotes or hf_audit_report.", limitations: ["Recognises changes in percent, shares, sums written out, totals and averages of a list, unit conversions, and doubled or halved. Other calculations come back as not_checkable.", "Works with the numbers in the sentence. It does not know where they come from."] };
}

const WANTED = { measurement: ["measurement"], comparison: ["measurement", "experiment"], isolated_cause: ["experiment"], run: ["test", "log"], search: ["log", "source"], several_cases: ["experiment", "measurement", "source"], file: ["log", "source"] };
export function evidenceGap({ claims, evidence = [] }) {
  assertUnique(claims, "claim");
  const known = new Set(claims.map((claim) => claim.id));
  for (const item of evidence) if (!known.has(item.claimId)) throw new Error(`Evidence names unknown claim "${item.claimId}"`);
  const results = claims.map((claim) => {
    const own = evidence.filter((item) => item.claimId === claim.id);
    const pro = own.filter((item) => item.relation === "supports");
    const con = own.filter((item) => item.relation === "contradicts");
    const missing = needsOf(claim.text).filter(({ need }) => !pro.some((item) => WANTED[need].includes(item.kind)));
    const several = GENERAL.test(claim.text) && new Set(pro.map((item) => item.origin ?? item.ref)).size < 2;
    if (several && !missing.some((entry) => entry.need === "several_cases")) missing.push({ need: "several_cases", ask: NEEDS.find(([need]) => need === "several_cases")[2] });
    const state = pro.length && con.length ? "conflicting" : con.length ? "only_against" : !pro.length ? "no_evidence" : missing.length ? "incomplete" : "covered";
    return { id: claim.id, state, supports: pro.map((item) => item.ref), against: con.map((item) => item.ref), missing, lookedForCounterevidence: con.length > 0 || own.some((item) => item.relation === "searched_against") };
  });
  const order = { conflicting: 0, only_against: 1, no_evidence: 2, incomplete: 3, covered: 4 };
  const first = [...results].sort((a, b) => order[a.state] - order[b.state])[0];
  return { schemaVersion: 1, status: results.every((entry) => entry.state === "covered") ? "every_claim_has_evidence" : "gaps_found", results, oneSided: results.filter((entry) => entry.supports.length && !entry.lookedForCounterevidence).map((entry) => entry.id), nextAction: first.state === "covered" ? "Check that the evidence says what you think it says." : first.state === "conflicting" ? `Settle the conflict on "${first.id}" before you use it.` : `Start with "${first.id}": ${first.missing[0]?.ask ?? "find evidence for it."}`, limitations: ["What a claim needs follows from its form: a number, a cause, a comparison. A claim in unusual words can need more.", "Evidence of the right kind can still be wrong or about something else."] };
}
export { conflict, pieces };
