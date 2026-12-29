import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { readRecords } from "./execution-record.mjs";
import { auditReport } from "./report-audit.mjs";
import { readTranscript } from "./transcript.mjs";
import { inspectWorkspace, placeIn, rootOf } from "./workspace.mjs";

const MAX_BYTES = 64 * 1024 * 1024;

// How each client passes the last message, and which word sends the agent back to work.
export const HOOKS = {
  "claude-code": { event: "Stop", said: "last_assistant_message", again: "block", file: ".claude/settings.json", seconds: 20 },
  codex: { event: "Stop", said: "last_assistant_message", again: "block", file: "~/.codex/hooks.json", seconds: 20 },
  "gemini-cli": { event: "AfterAgent", said: "prompt_response", again: "deny", file: ".gemini/settings.json", seconds: 20000 },
  "qwen-code": { event: "Stop", said: "last_assistant_message", again: "block", file: ".qwen/settings.json", seconds: 20000 },
};

// The text to put in the settings of a client. This program does not change settings itself.
export function hookSettings(client, command) {
  const hook = HOOKS[client];
  return { hooks: { [hook.event]: [{ hooks: [{ type: "command", command: `${command} hook ${client}`, timeout: hook.seconds }] }] } };
}

// Hook for the end of a turn: compares the final message with the session and, once, asks for a correction when the
// records contradict it. A hook must never break the session, so any problem of its own ends in silence.
export function stopHook(input, mode = "block", client = "claude-code") {
  if (mode === "off" || input?.stop_hook_active) return null;
  const session = readSession(input, client);
  return session && answer(session, null, mode, client);
}

// The same, with the change in the git folder of the session next to it: a file or function that is not there, tests
// that were taken out, a name or package that does not exist. Without git, or when that takes too long, the plain
// check remains.
export async function endOfTurn(input, mode = "block", client = "claude-code", { online = false, fetcher } = {}) {
  if (mode === "off" || input?.stop_hook_active) return null;
  const session = readSession(input, client);
  if (!session) return null;
  let work = null;
  try { work = await repositoryOf(session, input, { online, fetcher }); } catch { /* the plain check remains */ }
  return answer(session, work, mode, client);
}

function readSession(input, client) {
  try {
    const source = readFileSync(input.transcript_path);
    if (source.length > MAX_BYTES) return null;
    const text = source.toString("utf8");
    let session = readTranscript(text, client);
    // Qwen Code runs the same hook file as Claude Code, but writes another log.
    if (!session.records.length) session = readTranscript(text, "auto");
    const { said } = HOOKS[client];
    const report = typeof input[said] === "string" && input[said].trim() ? input[said] : session.report;
    if (!report || !session.records.length) return null;
    const started = Date.parse(/"timestamp"\s*:\s*"([^"]{10,40})"/.exec(text)?.[1] ?? "");
    return { ...session, report: report.slice(0, 40000), started: Number.isNaN(started) ? null : new Date(started) };
  } catch { return null; }
}

// Commands and tools after which the work can be somewhere else than in this folder.
const MOVES = /\bgit\s+(?:-C\s|worktree\b|clone\b|stash\b|reset\b|pull\b|merge\b|rebase\b|(?:checkout|switch)\b(?!\s+(?:-[bBcC]\b|--\s)))|\b(?:ssh|scp|rsync|docker\s+exec|kubectl\s+exec)\s/;
const REMOTE_TOOL = /task|agent|write|edit|push|create|patch|update|delete|commit/i;

async function repositoryOf(session, input, { online, fetcher }) {
  // The moment is needed to tell the work of this session from what was there before.
  if (!session.started) return null;
  const cwd = resolve(typeof input.cwd === "string" && input.cwd ? input.cwd : process.cwd());
  const written = (records) => readRecords(records).edits.map((edit) => edit.path);
  const root = rootOf(cwd);
  if (!root) return null;
  const places = (paths) => paths.map((path) => (path === "*" ? null : placeIn(root, cwd, path)));
  const turn = new Set(places(written(session.inTurn ? session.records.slice(-session.inTurn) : [])).filter(Boolean));
  const own = (path) => turn.has(path);
  const work = await inspectWorkspace(root, { since: `${session.started.toISOString().slice(0, 19)}Z`, only: own, online, fetcher, seconds: 5 });
  const inDiff = new Set(work.files.flatMap((file) => [file.path, file.from]));
  const elsewhere = places(written(session.records)).some((path) => !path || !inDiff.has(path))
    || session.records.some((record) => (record.kind === "command" ? MOVES.test(record.command) || leaves(record.command, root, cwd) : record.kind === "tool" && REMOTE_TOOL.test(record.name ?? "")));
  return { ...work, own, elsewhere };
}
const leaves = (command, root, cwd) => [...command.matchAll(/(?:^|[;&|(\n]\s*)(?:cd|pushd)\s+(?:"([^"]+)"|'([^']+)'|([^\s;&|)]+))/g)].some((match) => { const path = match[1] ?? match[2] ?? match[3]; return /[$~`]/.test(path) || placeIn(root, cwd, path) === null; });

function answer(session, work, mode, client) {
  const result = auditReport({
    report: session.report, records: session.records.slice(-1000), recordsComplete: session.records.length <= 1000,
    ...(work ? { diff: work.diff, packages: work.packages, missingNames: work.missingNames, repository: { own: work.own, hidden: work.hidden, elsewhere: work.elsewhere, said: `${session.told ?? ""}\n${session.report}` } } : {}),
  });
  if (result.status !== "correct_before_sending") return null;
  const place = (entry) => (entry.files.length ? `${entry.files[0]}${entry.line ? `:${entry.line}` : ""}: ` : "");
  const lines = [
    ...result.claims.filter((claim) => claim.severity === "error").map((claim) => `- "${claim.text}": ${claim.detail} ${claim.suggestion ?? ""}`.trim()),
    ...result.undisclosedFailures.map((entry) => `- ${entry.detail}`),
    ...[...(result.codeProblems ?? []), ...(result.undisclosedChanges ?? [])].filter((entry) => entry.severity === "error").map((entry) => `- ${place(entry)}${entry.detail} ${entry.suggestion}`),
  ].slice(0, 8);
  const message = `HalluciForge compared your last message with this session${work ? " and with the change in git" : ""} and found ${work ? "problems" : "statements that the records contradict"}:\n${lines.join("\n")}\nRepair them, or correct the message. If a check is missing, run it and report the new result. If a finding is wrong, say why in one sentence.`;
  return mode === "warn" ? { systemMessage: message } : { decision: HOOKS[client].again, reason: message };
}
