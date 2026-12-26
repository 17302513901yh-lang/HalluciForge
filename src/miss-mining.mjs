import { extractMisses } from "./miss-extract.mjs";
import { assertUnique } from "./schema.mjs";
import { jaccard, nameShape, nameTokens, round, shapeSimilarity, words } from "./text.mjs";

// Turns a pile of misses into a ranked list of decisions. When agents keep reaching for something that does not
// exist, the name is sometimes a sign of what they need: an alias, a clearer document, or a missing feature.
const VERBS = [
  ["get", "fetch", "read", "load", "retrieve", "lookup", "find", "obtain"],
  ["list", "all", "enumerate", "browse"],
  ["create", "add", "new", "make", "insert", "generate"],
  ["update", "set", "edit", "modify", "change", "patch", "write", "save", "store"],
  ["delete", "remove", "destroy", "drop", "clear", "erase"],
  ["run", "execute", "exec", "start", "launch", "invoke", "call"],
  ["stop", "end", "kill", "cancel", "abort", "terminate"],
  ["search", "query", "grep", "filter"],
  ["send", "post", "publish", "emit", "dispatch"],
  ["batch", "bulk", "mass", "multi", "many", "multiple"],
  ["convert", "transform", "parse", "to", "as", "export"],
];
const CANON = new Map(VERBS.flatMap((group) => group.map((word) => [word, group[0]])));
const NOISE = new Set(["the", "a", "an", "of", "for", "by", "with", "sync", "async", "do", "my"]);
export const canon = (name) => [...new Set(nameTokens(name).filter((token) => !NOISE.has(token)).map((token) => CANON.get(token) ?? singular(token)))].sort();
const singular = (token) => (token.length > 3 && token.endsWith("s") && !token.endsWith("ss") ? token.slice(0, -1) : token);

// The part of a name that says what it does: fade_out in AudioStreamPlayer.fade_out, --fix-all in "eslint --fix-all".
// Two methods of one class share a long prefix, and that says nothing about whether they do the same thing.
const member = (name) => (/\(([^()]+)\)$/.exec(name)?.[1] ?? name.replace(/\(\)$/, "").split(/(?:[.:/#]|\s)+/).filter(Boolean).at(-1) ?? name);
const memberScore = (a, b) => {
  const [left, right] = [canon(a), canon(b)];
  return left.length && left.join(" ") === right.join(" ") ? 1 : Math.max(jaccard(left, right), shapeSimilarity(nameShape(a), nameShape(b)));
};

// Which kinds can become something you build, and which kinds may never be built from a repeated mistake.
const BUILDABLE = new Set(["api", "tool", "feature", "parameter", "command", "setting", "file", "other"]);
const FACTUAL = new Set(["fact", "citation", "person", "event", "number"]);

export function mineMisses({ misses: given = [], sessions: logs = [], existing = [], thresholds = {} }) {
  assertUnique(logs, "session");
  const misses = [...given, ...logs.flatMap(extractMisses)];
  assertUnique(misses, "miss");
  const minSessions = thresholds.sessions ?? 3;
  const minModels = thresholds.models ?? 2;
  const clusters = [];
  const bySpelling = new Map();
  for (const miss of misses) {
    const tokens = canon(miss.name);
    const key = `${miss.kind}\n${tokens.length ? tokens.join(" ") : miss.name.toLowerCase()}`;
    let home = bySpelling.get(key);
    if (!home && tokens.length) {
      const shape = nameShape(miss.name);
      home = clusters.find((cluster) => cluster.kind === miss.kind && alike(cluster, shape, tokens) && memberScore(member(cluster.name), member(miss.name)) >= 0.75);
      if (!home) clusters.push(home = { kind: miss.kind, tokens, name: miss.name, shape, members: [] });
    } else if (!home) clusters.push(home = { kind: miss.kind, tokens, name: miss.name, shape: nameShape(miss.name), members: [] });
    bySpelling.set(key, home);
    home.members.push(miss);
  }
  const targets = existing.map((entry) => ({ ...entry, tokens: canon(entry.name), shape: nameShape(entry.name) }));
  const opportunities = clusters.map((cluster) => {
    const { members } = cluster;
    const names = tally(members.map((miss) => miss.name));
    const sessions = new Set(members.map((miss) => miss.session).filter(Boolean));
    const models = new Set(members.map((miss) => miss.model).filter(Boolean));
    const purposes = [...new Set(members.map((miss) => miss.purpose).filter(Boolean))].slice(0, 5);
    const evidence = { occurrences: members.length, sessions: sessions.size || null, models: models.size || null };
    const near = bestTarget(cluster, purposes, targets);
    // A name that the agent had just read was not thought up by the agent. It says something about that text.
    const read = members.filter((miss) => miss.seenIn);
    const own = members.filter((miss) => !miss.seenIn);
    const ownSessions = new Set(own.map((miss) => miss.session).filter(Boolean));
    const ownModels = new Set(own.map((miss) => miss.model).filter(Boolean));
    const recurring = read.length ? ownSessions.size >= minSessions || ownModels.size >= minModels : sessions.size >= minSessions || models.size >= minModels || (!sessions.size && !models.size && members.length >= minSessions);
    const sharedCauses = [
      ...(read.length ? [{ cause: "named_in_input", misses: read.length, where: [...new Set(read.map((miss) => `${miss.session ?? "session"}/${miss.seenIn}`))].slice(0, 5) }] : []),
      ...(members.length > 1 && sessions.size === 1 ? [{ cause: "one_session" }] : []),
      ...(sessions.size > 1 && models.size === 1 ? [{ cause: "one_model" }] : []),
    ];
    const decision = decide(cluster, near, recurring, evidence, read.length * 2 > members.length ? read.length : 0);
    const parts = decision.decision === "build_candidate" ? existingParts(cluster, targets) : null;
    return { name: names[0].name, kind: cluster.kind, variants: names.slice(0, 8), evidence, purposes, ...decision, ...(sharedCauses.length ? { sharedCauses } : {}), ...(parts ? { parts } : {}), missIds: members.map((miss) => miss.id) };
  });
  const order = { guard: 0, build_candidate: 1, add_alias: 2, document: 3, fix_source: 4, correct_misconception: 5, verify_or_drop: 6, watch: 7 };
  opportunities.sort((a, b) => order[a.decision] - order[b.decision] || weight(b) - weight(a) || (a.name < b.name ? -1 : 1));
  const counts = {};
  for (const entry of opportunities) counts[entry.decision] = (counts[entry.decision] ?? 0) + 1;
  return {
    schemaVersion: 1,
    misses: misses.length,
    counts,
    opportunities,
    ...(logs.length ? { extracted: misses.slice(given.length) } : {}),
    demandEstablished: false,
    nextAction: "Take one build_candidate or add_alias to hf_forge for a contract and a failing test. Ask users before building: repetition by agents is a signal, not proof of demand.",
    limitations: ["Groups names by their words and common verb synonyms; read the variants before acting.", "Counts come from the misses you supplied. Without session and model labels, one looping agent can look like a trend.", "Different models can share training data. That several of them expect a name does not make them independent witnesses.", ...(logs.length ? ["From a session, only error messages that name the missing thing are read. A missing module is not counted, because a real package that is not installed looks the same."] : [])],
  };
}

const weight = (entry) => (entry.evidence.models ?? 0) * 100 + (entry.evidence.sessions ?? 0) * 10 + entry.evidence.occurrences;

const alike = (cluster, shape, tokens) => cluster.tokens.length > 0 && (jaccard(tokens, cluster.tokens) >= 0.75 || shapeSimilarity(shape, cluster.shape, 0.88) >= 0.88);

function tally(names) {
  const counts = new Map();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
}

function bestTarget(cluster, purposes, targets) {
  let best = null;
  for (const target of targets) {
    if (target.kind && target.kind !== cluster.kind) continue;
    const whole = target.tokens.join(" ") === cluster.tokens.join(" ") ? 1 : Math.max(jaccard(cluster.tokens, target.tokens), shapeSimilarity(cluster.shape, target.shape));
    const byName = Math.min(whole, memberScore(member(cluster.name), member(target.name)));
    const byPurpose = target.description && purposes.length ? Math.max(...purposes.map((purpose) => overlap(purpose, target.description))) : 0;
    const score = Math.max(byName, byPurpose);
    if (!best || score > best.score) best = { name: target.name, score, byName: round(byName), byPurpose: round(byPurpose) };
  }
  return best;
}

// Which existing names together cover the words of the missing one: the start of an answer to "can this be built?".
export function existingParts(cluster, targets) {
  let open = canon(member(cluster.name));
  const use = [];
  while (open.length && use.length < 4) {
    const best = targets.filter((target) => !use.includes(target.name) && target.kind !== "package").map((target) => ({ name: target.name, covers: open.filter((token) => canon(member(target.name)).includes(token)), extra: target.tokens.length })).filter((entry) => entry.covers.length).sort((a, b) => b.covers.length - a.covers.length || a.extra - b.extra || (a.name < b.name ? -1 : 1))[0];
    if (!best) break;
    use.push(best.name);
    open = open.filter((token) => !best.covers.includes(token));
  }
  return use.length ? { use, notCovered: open } : null;
}

// Share of the meaningful purpose words that the description also uses.
const COMMON = new Set("the a an of to in on for and or with from by is are be that this it as at into get gets use used using een het de van in op voor en met".split(" "));
function overlap(purpose, description) {
  const wanted = [...new Set(words(purpose).map(singular))].filter((word) => !COMMON.has(word));
  const offered = new Set(words(description).map(singular));
  return wanted.length >= 2 ? wanted.filter((word) => offered.has(word)).length / wanted.length : 0;
}

function decide(cluster, near, recurring, evidence, fromInput) {
  const seen = `${evidence.occurrences} time${evidence.occurrences === 1 ? "" : "s"}${evidence.sessions ? `, ${evidence.sessions} session${evidence.sessions === 1 ? "" : "s"}` : ""}${evidence.models ? `, ${evidence.models} model${evidence.models === 1 ? "" : "s"}` : ""}`;
  if (cluster.kind === "package")
    return { decision: "guard", why: `Seen ${seen}. Attackers register package names that models invent, so this name can turn into malware at any time.`, action: "Never install it. Block the name in your agents, use a package you already trust, or write the small helper yourself.", ...(near && near.score >= 0.75 ? { closestExisting: near.name } : {}) };
  if (FACTUAL.has(cluster.kind))
    return recurring
      ? { decision: "correct_misconception", why: `The same false statement came back: ${seen}.`, action: "If it is about your own product or subject, publish a clear correction where agents read it. Never repeat it as fact." }
      : { decision: "verify_or_drop", why: `Seen ${seen}.`, action: "Find a real source or leave it out. A false fact is never a feature." };
  if (fromInput && !recurring) return { decision: "fix_source", why: `Seen ${seen}. In ${fromInput} of them the name stood in text that the agent had read first.`, action: "Look at that text: it may be out of date or wrong. Correct it before you build or alias anything.", ...(near && near.score >= 0.4 ? { closestExisting: near.name } : {}) };
  if (near && near.byName >= 0.75) return { decision: "add_alias", why: `Seen ${seen}. It is almost the same as ${near.name}.`, action: `Accept the name as an alias of ${near.name}, or name ${near.name} in the error message.`, closestExisting: near.name };
  if (near && near.byPurpose >= 0.6) return { decision: "document", why: `Seen ${seen}. ${near.name} seems to do this under another name.`, action: `Mention this purpose in the description of ${near.name}, so agents find it.`, closestExisting: near.name };
  if (recurring && BUILDABLE.has(cluster.kind)) return { decision: "build_candidate", why: `Seen ${seen}, and nothing supplied does this.`, action: "Work it out with hf_forge and test the need with a real user.", ...(near && near.score >= 0.4 ? { closestExisting: near.name } : {}) };
  return { decision: "watch", why: `Seen ${seen}; too little to act on.`, action: "Keep it in the ledger." };
}
