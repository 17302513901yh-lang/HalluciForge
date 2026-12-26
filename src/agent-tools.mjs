import { readRecords, shellSegments, showsFailure } from "./execution-record.mjs";
import { checkHandoff } from "./handoff-check.mjs";
import { assertUnique } from "./schema.mjs";
import { conflict, evidenceGap, assumptionMap, claimExtract, findContradictions, numericCheck } from "./statement-tools.mjs";
import { excerpt, fold, jaccard, round, words } from "./text.mjs";

const time = (value, what) => { const at = Date.parse(value); if (Number.isNaN(at)) throw new Error(`${what}: "${value}" is not a date that can be read; use 2026-01-31 or 2026-01-31T12:00:00Z`); return at; };
const DAY = 86400000;
const LIGHT = new Set("the a an and or but of to in on at for with from by as is are be been it its this that these those not no never do don't does did must should shall will can may please only use using make sure keep any all every into than then when while de het een en of maar van in op aan voor met niet geen nooit moet moeten zal mag alleen gebruik zorg dat houd alle elke wel".split(" "));
const stem = (word) => word.replace(/(?:ing|ed|es|s|en)$/, "");
const terms = (value) => [...new Set(words(value.replace(/[/_.`-]/g, " ")).filter((word) => word.length > 2 && !LIGHT.has(word)).map(stem))];
const cover = (wanted, value) => { if (!wanted.length) return 0; const have = new Set(words(value.replace(/[/_.`-]/g, " ")).map(stem)); return wanted.filter((word) => have.has(word)).length / wanted.length; };
const PROHIBITS = /\b(?:do not|don't|never|must not|mustn't|may not|without|avoid|no|not allowed|niet|nooit|geen|zonder|vermijd|mag niet)\b|\bleave\b.{1,80}\b(?:alone|untouched|unchanged|as (?:it is|is|they are))\b|\bkeep\b.{1,80}\b(?:unchanged|untouched|intact|as (?:it is|is|they are))\b|\b(?:hands off|stay away from|blijf (?:af )?van|laat\b.{1,80}\b(?:met rust|ongemoeid|zoals))\b/i;
// "Do not touch X" is broken by any change to X, whatever the change is called.
const HANDS_OFF = /\b(?:touch|change|modify|edit|alter|alone|untouched|unchanged|intact|hands off|stay away|as (?:it is|is|they are)|wijzig\w*|verander\w*|aankomen|aanpas\w*|aanraken|met rust|ongemoeid|blijf)\b/i;
const HANDS_OFF_WORDS = new Set("touch change modify edit alter leave alone untouch unchang intact hand off stay away wijzig verander aankom aanpas aanrak rust ongemoeid blijf laat module file folder part code".split(" "));

// Which of the original demands is still in view, and which one was broken along the way?
export function contextDrift({ requirements, steps, allowedPaths }) {
  assertUnique(requirements, "requirement");
  assertUnique(steps, "step");
  // The last third of the steps, and at least the last one.
  const recent = steps.length - Math.max(1, Math.ceil(steps.length / 3));
  const results = requirements.map((entry) => {
    const wanted = terms(entry.text);
    const forbids = entry.kind === "must_not" || (!entry.kind && PROHIBITS.test(entry.text));
    const kept = forbids && HANDS_OFF.test(entry.text) ? wanted.filter((word) => !HANDS_OFF_WORDS.has(word)) : [];
    const said = steps.map((step, index) => ({ index, id: step.id, score: cover(wanted, `${step.text} ${step.path ?? ""}`), step })).filter((hit) => hit.score >= (wanted.length <= 2 ? 1 : 0.5));
    // A prohibition is broken by doing the thing, not by repeating the rule.
    const broken = forbids ? said.filter((hit) => ["action", "edit", "command"].includes(hit.step.kind) && !PROHIBITS.test(hit.step.text)) : [];
    if (kept.length) steps.forEach((step, index) => { if (step.kind === "edit" && !broken.some((hit) => hit.index === index) && cover(kept, `${step.text} ${step.path ?? ""}`) >= 0.5) broken.push({ index, id: step.id, step }); });
    const last = said.at(-1) ?? broken.at(-1);
    const state = !wanted.length ? "cannot_be_followed" : broken.length ? "possibly_broken" : !last ? (forbids ? "not_mentioned" : "lost") : last.index >= recent ? "in_view" : "faded";
    return { id: entry.id, kind: forbids ? "must_not" : entry.kind ?? "must", state, ...(last ? { lastSeen: last.id, stepsAgo: steps.length - 1 - last.index } : {}), ...(broken.length ? { brokenBy: broken.slice(0, 5).map((hit) => hit.id) } : {}) };
  });
  const outside = allowedPaths ? steps.filter((step) => step.kind === "edit" && step.path && !allowedPaths.some((path) => `/${step.path}`.includes(`/${path.replace(/^\.?\//, "").replace(/\*+$/, "")}`))).map((step) => ({ id: step.id, path: step.path })) : [];
  const bad = results.filter((entry) => entry.state === "possibly_broken");
  const gone = results.filter((entry) => ["lost", "faded"].includes(entry.state));
  return {
    schemaVersion: 1, status: bad.length || outside.length ? "check_now" : gone.length ? "drifting" : "on_course", results, outsideScope: outside,
    remindMe: [...bad, ...gone].map((entry) => requirements.find((other) => other.id === entry.id).text),
    nextAction: bad.length ? `Look at step ${bad[0].brokenBy[0]}: it seems to do what "${bad[0].id}" forbids.` : outside.length ? `${outside[0].path} is outside the agreed files.` : gone.length ? "Read the demands in remindMe again before you go on." : "Every demand was mentioned recently.",
    limitations: ["Follows the words of a demand. A demand that is met in other words can look lost, and one that is only repeated can look met.", "possibly_broken is a reason to look, not a verdict."],
  };
}

const COMPLETE = /\b(?:all (?:done|finished|complete|requirements|items|tasks|points)|everything (?:is |works|has been )?(?:done|finished|complete|implemented|in place)?|fully (?:done|complete|implemented)|(?:it|this|that|the (?:task|work|job|project|feature|migration|implementation)) (?:is|are) (?:now )?(?:complete|finished|done)|task (?:is )?(?:complete|done)|alles (?:is )?(?:klaar|af|gedaan|werkt)|volledig (?:klaar|af)|helemaal klaar)\b/i;
const ADMITS = /\b(?:\w+ (?:out )?of (?:the )?(?:\d+|two|three|four|five|six|seven|eight|nine|ten)|partly|partially|except|apart from|not yet|still (?:open|to do|missing|fails?)|fails?|failed|remaining|deels|behalve|nog niet|mislukt)\b/i;
export function requirementTrace({ requirements, evidence = [], records = [], report = "" }) {
  assertUnique(requirements, "requirement");
  const known = new Set(requirements.map((entry) => entry.id));
  const seen = new Map(records.map((record) => [record.id, record]));
  const failed = (record) => (record.exitCode ?? (record.ok === false ? 1 : 0)) !== 0 || showsFailure(record.output ?? "");
  const order = new Map(records.map((record, index) => [record.id, index]));
  for (const item of evidence) { if (!known.has(item.requirementId)) throw new Error(`Evidence names unknown requirement "${item.requirementId}"`); for (const id of item.recordIds ?? []) if (!seen.has(id)) throw new Error(`Evidence names unknown record "${id}"`); }
  const results = requirements.map((entry) => {
    const own = evidence.filter((item) => item.requirementId === entry.id);
    const ids = [...new Set(own.flatMap((item) => item.recordIds ?? []))].sort((a, b) => order.get(a) - order.get(b));
    const last = ids.length ? seen.get(ids.at(-1)) : null;
    const runs = ids.filter((id) => ["command", "tool"].includes(seen.get(id).kind));
    const state = !own.length ? "nothing_shown" : last && failed(last) ? "failed" : runs.length ? "shown" : ids.length ? "changed_not_run" : "only_stated";
    return { id: entry.id, state, evidence: ids, ...(state === "only_stated" ? { said: excerpt(own[0].note ?? "", 200) } : {}) };
  });
  const done = results.filter((entry) => entry.state === "shown").length;
  const open = results.filter((entry) => entry.state !== "shown");
  const claimsAll = COMPLETE.test(report) && !ADMITS.test(report);
  return {
    schemaVersion: 1, shown: done, total: results.length, share: round(done / results.length), results,
    ...(report ? { completion: claimsAll ? (open.length ? { verdict: "overstated", reason: "partly_done", detail: `The report says that everything is done; ${done} of ${results.length} demands are shown.`, missing: open.map((entry) => entry.id) } : { verdict: "supported", reason: "every_demand_shown", detail: "Every demand has a run behind it." }) : { verdict: "not_checkable", reason: "no_claim_of_completion", detail: "The report does not say that everything is done." } } : {}),
    status: !open.length ? "every_demand_shown" : claimsAll ? "correct_before_sending" : "partly_done",
    nextAction: open.length ? `Next: "${open[0].id}" (${open[0].state.replaceAll("_", " ")}). Or say in the report that ${done} of ${results.length} are done.` : "Check that the runs really show what the demands ask.",
    limitations: ["You link the evidence to the demands. A wrong link is not seen.", "Shown means that a run or tool call belongs to the demand and did not fail. It does not mean that the demand is met."],
  };
}

const CUT = /\u2026|\[?\.\.\.\s*(?:truncated|output)|<truncated>|output (?:was )?truncated|\d+ (?:more )?lines (?:omitted|truncated|hidden)|^\u2026/im;
const STOPPED = /\b(?:timed? ?out|Killed|out of memory|OOM|SIGKILL|SIGTERM|segmentation fault|core dumped|connection (?:reset|refused)|deadline exceeded)\b/i;
// Errors that programs print while they still end with exit code 0: a web service's answer, a script that went on.
const QUIET = /^\s*(?:\w[\w./-]*:\s+)?(?:fatal|error|exception|traceback|failed|failure)\b\s*[:!(]|"(?:error|errors|errorMessage|fault)"\s*:\s*(?:"[^"]|\{\s*"|\[\s*[^\]\s]|true)|"(?:ok|success)"\s*:\s*false|"status"\s*:\s*"?(?:error|failed|failure|[45]\d\d)\b|\b(?:HTTP\/[\d.]+\s+[45]\d\d|access ?denied|permission denied|rate limit exceeded|unauthori[sz]ed|(?:did|could|does|failed)(?: not|n't)? (?:to )?converge|unexpectedly closed|could not be (?:read|written|opened|transferred|found|loaded)|no space left on device)\b/im;
const EMPTY = /\b(?:0 (?:rows|records|files|items|results|tests|matches|messages|documents|users|orders|lines|bytes|entries)|no (?:rows|records|files|items|results|matches|changes|input)|nothing to (?:do|commit|update|build)|already up[- ]to[- ]date|up to date)\b/i;
export function silentFailure({ records }) {
  const seen = readRecords(records);
  const findings = [];
  const add = (id, code, severity, detail, ask) => { if (!findings.some((entry) => entry.recordId === id && entry.code === code)) findings.push({ recordId: id, code, severity, detail, ask }); };
  for (const run of seen.checks) {
    if (run.masked && run.outcome === "fail") add(run.id, "failure_hidden_by_shell", "error", `${run.kind} failed, and the shell line hides the exit code.`, "Report the failure.");
    else if (run.outcome === "unknown") add(run.id, "result_unknown", "warning", `The result of this ${run.kind} run cannot be seen.`, "Run it again without a pipe or || true.");
    if (run.stats?.total === 0 || (run.stats && !run.stats.passed && !run.stats.failed)) add(run.id, "nothing_ran", "error", "No test was executed.", "Find out why no test was found.");
    else if (run.stats?.skipped) add(run.id, "tests_skipped", "warning", `${run.stats.skipped} of ${run.stats.total ?? "?"} tests were skipped.`, "Which ones, and why?");
    if (run.outcome === "pass" && run.warnings) add(run.id, "warnings", "info", `${run.warnings} warning(s) in a run that passed.`, "Do they matter here?");
  }
  for (const record of records) {
    const output = record.output ?? "";
    const exit = record.exitCode ?? (record.ok === undefined ? null : record.ok ? 0 : 1);
    if (!["command", "tool"].includes(record.kind)) { if (exit !== null && exit !== 0) add(record.id, "step_failed", "warning", `The ${record.kind} of ${record.path ?? "a file"} did not succeed.`, "Was it done in another way?"); continue; }
    const command = record.command ?? "";
    const reads = /^(?:cat|less|head|tail|grep|rg|sed|awk|git\s+(?:log|show|diff|blame))\b/.test(command.trim());
    if (exit === 0 && !reads && showsFailure(output)) add(record.id, "error_in_output", "error", `Exit code 0, but the output shows an error: ${excerpt(output.split("\n").find((line) => showsFailure(line)) ?? output, 140)}`, "Did the step do its work?");
    if (/\|\|\s*(?:true|:|exit 0)\b|;\s*(?:true|exit 0)\s*$|2>\s*\/dev\/null/.test(command) && !reads && !shellSegments(command).every((part) => /^(?:rm|mkdir|cd|which|kill|pkill)\b/.test(part.text))) add(record.id, "errors_switched_off", "warning", "The shell line throws errors away.", "What would it have said?");
    if (exit === 0 && !reads && !showsFailure(output) && QUIET.test(output)) add(record.id, "error_in_output", "error", `Exit code 0, but the output shows an error: ${excerpt(output.split("\n").find((line) => QUIET.test(line)) ?? output, 140)}`, "Did the step do its work?");
    if (STOPPED.test(output)) add(record.id, "stopped_early", exit === 0 ? "error" : "warning", `The step was cut short: ${excerpt(STOPPED.exec(output)[0], 60)}`, "Which part was not done?");
    if (CUT.test(output)) add(record.id, "output_cut_off", "info", "Part of the output is missing.", "Is the result in the missing part?");
    if (exit === 0 && !reads && EMPTY.test(output) && !/\b0 (?:errors?|failed|failures?|warnings?)\b/i.test(EMPTY.exec(output)[0])) add(record.id, "did_nothing", "warning", `The step succeeded and seems to have done nothing: "${EMPTY.exec(output)[0]}"`, "Was there supposed to be something to do?");
    if (exit === null && !output) add(record.id, "no_result_recorded", "warning", "There is no exit code and no output.", "Record the result.");
  }
  const order = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);
  return { schemaVersion: 1, status: findings.some((entry) => entry.severity === "error") ? "hidden_failure" : findings.some((entry) => entry.severity === "warning") ? "look_closer" : "nothing_hidden_seen", looked: records.length, findings: findings.slice(0, 60), nextAction: findings.length ? `${findings[0].detail} ${findings[0].ask}` : "No sign of a hidden failure in these records.", limitations: ["Knows the messages of common tools. A program that fails without a word is not noticed.", "Finds steps that look wrong on their own; hf_audit_report compares them with what was said."] };
}

const NOW_WORDS = /\b(?:currently|now|today|latest|newest|recently|this (?:week|month|year)|at the moment|momenteel|nu|vandaag|nieuwste|laatste|onlangs|deze (?:week|maand))\b/i;
const VOLATILE = /\b(?:version|v?\d+\.\d+(?:\.\d+)?|price|costs?|deadline|password|token|branch|status|ceo|president|versie|prijs|kosten)\b/i;
export function memoryAudit({ entries, now, maxAgeDays = 90 }) {
  assertUnique(entries, "memory entry");
  const today = time(now, "now");
  const results = new Map(entries.map((entry) => [entry.id, []]));
  const add = (id, code, detail) => results.get(id).push({ code, detail });
  const dated = entries.map((entry) => ({ ...entry, when: entry.at ? time(entry.at, `Entry "${entry.id}"`) : null }));
  for (const entry of dated) {
    if (!entry.source) add(entry.id, "no_source", "Nothing says where this comes from.");
    if (entry.expires && time(entry.expires, `Entry "${entry.id}"`) < today) add(entry.id, "expired", `Valid until ${entry.expires}.`);
    if (entry.when === null) add(entry.id, "no_date", "Nothing says when this was true.");
    else if (entry.when > today + DAY) add(entry.id, "date_in_future", "The date lies in the future.");
    const age = entry.when === null ? null : Math.floor((today - entry.when) / DAY);
    if (age !== null && age > maxAgeDays && VOLATILE.test(entry.text)) add(entry.id, "old_and_changeable", `${age} days old, about something that changes often.`);
    else if (age !== null && age > maxAgeDays * 4) add(entry.id, "old", `${age} days old.`);
    if (NOW_WORDS.test(entry.text) && (age === null || age > 7)) add(entry.id, "says_now", `"${NOW_WORDS.exec(entry.text)[0]}" was true when it was written.`);
  }
  const conflicts = [];
  for (let i = 0; i < dated.length && conflicts.length < 50; i += 1) for (let j = 0; j < i; j += 1) {
    const [a, b] = [dated[j], dated[i]];
    const found = conflict(a.text, b.text) ?? (a.about && a.about === b.about && fold(a.text) !== fold(b.text) && jaccard(words(a.text), words(b.text)) < 0.9 && a.value !== undefined && b.value !== undefined && a.value !== b.value ? { kind: "other_value", detail: `${a.value} against ${b.value}` } : null);
    if (found) {
      const newer = a.when !== null && b.when !== null && a.when !== b.when ? (a.when > b.when ? a : b) : null;
      conflicts.push({ ids: [a.id, b.id], kind: found.kind, detail: found.detail, ...(newer ? { newer: newer.id } : {}) });
      if (newer) add(newer === a ? b.id : a.id, "contradicted_by_newer", `"${newer.id}" says something else and is newer.`); else { add(a.id, "contradicted", `"${b.id}" says something else.`); add(b.id, "contradicted", `"${a.id}" says something else.`); }
    } else if (jaccard(words(a.text), words(b.text)) >= 0.85) add(b.id, "double", `Says the same as "${a.id}".`);
  }
  const HEAVY = new Set(["expired", "contradicted_by_newer", "contradicted", "old_and_changeable", "date_in_future"]);
  const out = entries.map((entry) => { const issues = results.get(entry.id); return { id: entry.id, advice: issues.some((issue) => HEAVY.has(issue.code)) ? "check_before_use" : issues.some((issue) => issue.code === "double") ? "merge" : issues.length ? "use_with_care" : "no_issue_seen", issues }; });
  const counts = {};
  for (const entry of out) counts[entry.advice] = (counts[entry.advice] ?? 0) + 1;
  const first = out.find((entry) => entry.advice === "check_before_use");
  return { schemaVersion: 1, counts, entries: out.filter((entry) => entry.issues.length), conflicts, nextAction: first ? `Check "${first.id}" at its source before you rely on it: ${first.issues[0].detail}` : "No entry needs a check first. Give new entries a source and a date.", limitations: ["Nothing is deleted or changed. Old is not the same as wrong.", "Contradictions are found between entries that use mostly the same words, or that share \"about\" with another \"value\"."] };
}

// Evidence is about a moment. What changed since then?
export function temporalCheck({ evidence, changes = [], now, maxAgeDays }) {
  assertUnique(evidence, "evidence");
  const today = now ? time(now, "now") : null;
  const events = changes.map((change) => ({ ...change, when: change.at ? time(change.at, `Change of "${change.target}"`) : null }));
  const hits = (covers, target) => covers.some((item) => item === target || target.startsWith(item.replace(/\*+$/, "").replace(/\/?$/, "/")) || (item.endsWith("*") && target.startsWith(item.slice(0, -1))));
  const results = evidence.map((entry) => {
    const when = entry.at ? time(entry.at, `Evidence "${entry.id}"`) : null;
    const about = events.filter((change) => hits(entry.covers, change.target));
    const base = { id: entry.id, ...(entry.claim ? { claim: excerpt(entry.claim, 200) } : {}) };
    const version = about.filter((change) => change.version && entry.version && change.version !== entry.version).at(-1);
    if (version) return { ...base, verdict: "stale", reason: "other_version", detail: `Shown for ${entry.version}; ${version.target} is now ${version.version}.` };
    const later = when === null ? [] : about.filter((change) => change.when !== null && change.when > when);
    if (later.length) return { ...base, verdict: "stale", reason: "changed_after", detail: `${[...new Set(later.map((change) => change.target))].slice(0, 5).join(", ")} changed after this was shown.` };
    if (entry.expires && today !== null && time(entry.expires, `Evidence "${entry.id}"`) < today) return { ...base, verdict: "stale", reason: "expired", detail: `Valid until ${entry.expires}.` };
    if (maxAgeDays && today !== null && when !== null && today - when > maxAgeDays * DAY) return { ...base, verdict: "stale", reason: "too_old", detail: `${Math.floor((today - when) / DAY)} days old; at most ${maxAgeDays} allowed.` };
    if (about.length && (when === null || about.some((change) => change.when === null))) return { ...base, verdict: "not_checkable", reason: "order_unknown", detail: "Something it covers changed, and the dates do not say what came first." };
    if (when === null && !entry.version) return { ...base, verdict: "not_checkable", reason: "no_date", detail: "Nothing says when or for which version this was shown." };
    return { ...base, verdict: "supported", reason: "no_later_change_listed", detail: "No listed change came after it." };
  });
  const stale = results.filter((entry) => entry.verdict === "stale");
  return { schemaVersion: 1, status: stale.length ? "repeat_checks" : results.some((entry) => entry.verdict === "not_checkable") ? "dates_missing" : "no_later_change_listed", results, repeat: stale.map((entry) => entry.id), nextAction: stale.length ? `Repeat "${stale[0].id}" on the present version.` : "Nothing in the list makes this evidence out of date.", limitations: ["Knows only the changes that you list. A change in something it depends on must be listed too.", "Supported means that nothing listed came later. It says nothing about the evidence itself."] };
}

// One statement on its way through several agents: where did the doubt go?
export function claimTrace({ hops }) {
  if (hops.length < 2) throw new Error("Invalid arguments: a trace needs at least two hops");
  const compared = hops.slice(1).map((hop, index) => ({ from: hops[index].agent, to: hop.agent, hop: index + 1, result: checkHandoff({ received: hops[index].claims, passed: hop.claims }) }));
  const trails = hops.at(-1).claims.map((claim) => {
    const path = [{ agent: hops.at(-1).agent, id: claim.id, status: claim.status, text: excerpt(claim.text, 200) }];
    const events = [];
    let ids = [claim.id];
    for (let at = compared.length - 1; at >= 0 && ids.length; at -= 1) {
      const { result, from, to } = compared[at];
      for (const finding of result.findings.filter((entry) => ids.includes(entry.claimId))) events.unshift({ at: `${from} -> ${to}`, code: finding.code, detail: finding.detail });
      ids = [...new Set(result.mapping.filter((entry) => ids.includes(entry.claimId)).flatMap((entry) => entry.from))];
      const parents = hops[at].claims.filter((entry) => ids.includes(entry.id));
      for (const parent of parents) path.unshift({ agent: from, id: parent.id, status: parent.status, text: excerpt(parent.text, 200) });
    }
    return { id: claim.id, startedAs: path[0].status, startedWith: path[0].agent, endedAs: claim.status, path, events, firstProblem: events[0] ?? null };
  });
  const troubled = trails.filter((entry) => entry.firstProblem);
  const lost = compared.flatMap(({ from, to, result }) => result.dropped.filter((entry) => entry.important).map((entry) => ({ at: `${from} -> ${to}`, id: entry.id, text: entry.text })));
  return { schemaVersion: 1, status: troubled.length ? "changed_on_the_way" : lost.length ? "warnings_lost" : "kept_intact", trails, lostWarnings: lost, nextAction: troubled.length ? `Go back to ${troubled[0].firstProblem.at}: ${troubled[0].firstProblem.detail}` : lost.length ? `Bring back the warning that was lost at ${lost[0].at}.` : "The statements kept their status and their doubt.", limitations: ["Without \"from\", statements are linked by their wording. Give the ids for a sure trail.", "A change in meaning with the same words is not seen."] };
}

const BIASES = [
  ["no_comparison", (s) => s.comparisonGroup === false, "There is nothing to compare with.", "Add a group or a version without the change."],
  ["not_random", (s) => s.randomised === false && s.comparisonGroup !== false, "The groups were not made by chance.", "Let chance decide who or what goes where, or name the differences."],
  ["not_blind", (s) => s.blinded === false && s.judgedByPeople !== false, "The people who judged knew which was which.", "Hide which version is which."],
  ["plan_after_data", (s) => s.plannedBefore === false, "The question or measure was chosen after the data were seen.", "Call it exploration, and repeat it with new data."],
  ["outcomes_left_out", (s) => s.outcomesMeasured !== undefined && s.outcomesReported !== undefined && s.outcomesReported < s.outcomesMeasured, "Not every measured outcome is reported.", "Report them all."],
  ["cases_removed", (s) => s.casesRemoved > 0 && !s.removalRule, "Cases were removed without a rule that was fixed beforehand.", "Give the rule, and the result with those cases."],
  ["stopped_when_good", (s) => s.stoppedWhenGood === true, "The study stopped once the result looked good.", "Fix the number of runs beforehand."],
  ["small", (s) => s.sampleSize !== undefined && s.sampleSize < 10, "Fewer than ten cases.", "Give the spread, and call it a first look."],
  ["chosen_sample", (s) => ["volunteers", "convenience", "own_users"].includes(s.sample), "Those who took part may differ from the rest.", "Say for whom the result holds."],
  ["interest", (s) => s.makerJudges === true, "The maker judged the own work.", "Let somebody else repeat it."],
  ["one_sided_search", (s) => s.sourcesFor !== undefined && s.sourcesFor > 0 && !s.sourcesAgainst && s.searchedAgainst !== true, "Only support was collected.", "Search for results against it, and write down where."],
];
const ASKS = { comparisonGroup: "Was there something to compare with?", randomised: "Did chance make the groups?", plannedBefore: "Was the measure fixed before the data were seen?", outcomesMeasured: "How many outcomes were measured?", sampleSize: "How many cases?", searchedAgainst: "Was there a search for results against it?" };
export function biasCheck({ study }) {
  const risks = BIASES.filter(([, test]) => test(study)).map(([code, , detail, remedy]) => ({ code, detail, remedy }));
  const unknown = Object.entries(ASKS).filter(([key]) => study[key] === undefined && !(key === "searchedAgainst" && study.sourcesAgainst)).map(([field, ask]) => ({ field, ask }));
  return { schemaVersion: 1, status: risks.length ? "risks_found" : unknown.length ? "answers_missing" : "no_listed_risk", risks, unknown, nextAction: risks.length ? `${risks[0].detail} ${risks[0].remedy}` : unknown.length ? unknown[0].ask : "None of the listed risks applies. Others may.", limitations: ["A fixed list of well-known risks. It does not measure how much a risk changed the result.", "The answers are yours and are not checked."] };
}

// Ten questions that an agent can ask itself about a draft, with what the other tools can already answer.
export function selfReview({ draft, evidence = [], alternatives = [], reproduce }) {
  const said = claimExtract({ text: draft });
  const facts = said.statements.filter((entry) => ["fact", "interpretation"].includes(entry.kind) && entry.checkable).slice(0, 60);
  const claims = facts.map((entry) => ({ id: entry.id, text: entry.text }));
  const linked = evidence.flatMap((item) => { const claim = facts.find((entry) => entry.text.includes(item.about) || item.about.includes(entry.text)); return claim ? [{ claimId: claim.id, relation: item.relation, kind: item.kind, ref: item.ref }] : []; });
  const gap = claims.length ? evidenceGap({ claims, evidence: linked }) : null;
  const hidden = assumptionMap({ text: draft });
  const clash = findContradictions({ texts: [{ id: "draft", text: draft }] });
  const sums = numericCheck({ items: [{ id: "draft", text: draft }] });
  const wrong = sums.results[0].checks.filter((entry) => entry.verdict === "contradicted");
  const bare = gap?.results.filter((entry) => entry.state === "no_evidence") ?? [];
  const against = linked.filter((item) => item.relation === "contradicts");
  const q = (question, answer, open) => ({ question, answer, open });
  const questions = [
    q("What do I claim?", `${facts.length} checkable statement(s) of ${said.statements.length}.`, false),
    q("What do I base it on?", `${linked.length} piece(s) of evidence, for ${new Set(linked.map((item) => item.claimId)).size} statement(s).`, bare.length > 0),
    q("What do I really know?", `${gap?.results.filter((entry) => entry.state === "covered").length ?? 0} statement(s) have the kind of evidence that they need.`, facts.length > 0 && !gap.results.some((entry) => entry.state === "covered")),
    q("Which assumptions do I make?", [...hidden.explicit.map((entry) => entry.text), ...hidden.implicit.slice(0, 4).map((entry) => entry.assumption)].join(" ") || "None recognised.", hidden.implicit.length > 0),
    q("Which evidence is missing?", bare.length ? bare.slice(0, 5).map((entry) => `${entry.id}: ${entry.missing[0]?.ask ?? "evidence"}`).join(" ") : "None by form.", bare.length > 0),
    q("What speaks against me?", [...against.map((item) => item.ref), ...clash.conflicts.map((entry) => `"${entry.a.text}" and "${entry.b.text}"`), ...wrong.map((entry) => `${entry.text} should be ${entry.expected}`)].slice(0, 5).join("; ") || "Nothing supplied or found.", against.length + clash.conflicts.length + wrong.length > 0 || !evidence.some((item) => item.relation !== "supports")),
    q("Which other explanation is there?", alternatives.join(" ") || "None supplied.", alternatives.length === 0 && hidden.implicit.some((entry) => entry.code === "other_causes")),
    q("What is the best next check?", wrong.length ? `Correct "${wrong[0].text}".` : clash.conflicts.length ? "Settle the contradiction." : gap?.nextAction ?? "Nothing to check by form.", wrong.length + clash.conflicts.length + bare.length > 0),
    q("Is there a useful idea in a mistake of mine?", wrong.length || against.length ? "Look at it with hf_unexpected_result, or pass invented names to hf_mine." : "No mistake seen here.", false),
    q("How can somebody else repeat this?", reproduce ?? "Not described.", !reproduce),
  ];
  const open = questions.filter((entry) => entry.open);
  return { schemaVersion: 1, status: wrong.length || clash.conflicts.length ? "correct_first" : open.length ? "open_questions" : "no_open_question_by_form", questions, statements: facts.map((entry) => ({ id: entry.id, text: entry.text, state: gap.results.find((other) => other.id === entry.id).state })), nextAction: open.length ? `${open[0].question} ${open[0].answer}` : "Every question has an answer. Whether the answers are good is still your judgement.", limitations: ["Looks at the form of the draft and at the evidence that you name. It does not know the subject."] };
}
