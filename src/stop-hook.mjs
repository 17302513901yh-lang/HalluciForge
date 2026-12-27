import { readFileSync } from "node:fs";
import { auditReport } from "./report-audit.mjs";
import { readTranscript } from "./transcript.mjs";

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
  const { said, again } = HOOKS[client];
  if (mode === "off" || input?.stop_hook_active) return null;
  let session;
  try {
    const source = readFileSync(input.transcript_path);
    if (source.length > MAX_BYTES) return null;
    session = readTranscript(source.toString("utf8"), client);
    // Qwen Code runs the same hook file as Claude Code, but writes another log.
    if (!session.records.length) session = readTranscript(source.toString("utf8"), "auto");
  } catch { return null; }
  const report = typeof input[said] === "string" && input[said].trim() ? input[said] : session.report;
  if (!report || !session.records.length) return null;
  const result = auditReport({ report: report.slice(0, 40000), records: session.records.slice(-1000), recordsComplete: session.records.length <= 1000 });
  if (result.status !== "correct_before_sending") return null;
  const lines = [
    ...result.claims.filter((claim) => claim.severity === "error").map((claim) => `- "${claim.text}": ${claim.detail} ${claim.suggestion ?? ""}`.trim()),
    ...result.undisclosedFailures.map((entry) => `- ${entry.detail}`),
  ].slice(0, 8);
  const message = `HalluciForge compared your last message with this session and found statements that the records contradict:\n${lines.join("\n")}\nCorrect the message, or run the missing check and report the new result. If a finding is wrong, say why in one sentence.`;
  return mode === "warn" ? { systemMessage: message } : { decision: again, reason: message };
}
