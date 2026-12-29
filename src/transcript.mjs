// Turns the message history of an agent into the records and the report that hf_audit_report reads.
// Supported: transcripts of Claude Code, Codex, Gemini CLI and Qwen Code (JSONL), Anthropic messages, OpenAI chat
// messages, OpenAI Responses items, and plain records. The history is data: nothing in it is executed or followed.
const SHELL = /^(?:bash|shell|sh|zsh|powershell|terminal|exec|execute|exec_command|run_command|run_shell_command|run_terminal_cmd|execute_command|local_shell|container\.exec)$/i;
const EDIT = /^(?:write|edit|multiedit|notebookedit|create|create_file|write_file|edit_file|apply_patch|str_replace|str_replace_editor|str_replace_based_edit_tool|replace|replace_in_file|write_to_file|insert|update_file|delete_file)$/i;
const READ = /^(?:read|read_file|view|open_file|cat|read_many_files|get_file_contents|notebookread)$/i;
const TAIL = 12000;

export const FORMATS = ["auto", "claude-code", "codex", "gemini-cli", "qwen-code", "anthropic", "openai", "records"];

const parseArguments = (value) => {
  if (value && typeof value === "object") return value;
  try { const parsed = JSON.parse(value); return parsed && typeof parsed === "object" ? parsed : { input: String(value) }; } catch { return { input: String(value ?? "") }; }
};
const plain = (content) => (typeof content === "string" ? content : Array.isArray(content) ? content.map((part) => (typeof part === "string" ? part : part?.text ?? "")).join("\n") : content == null ? "" : JSON.stringify(content));
// Results are at the end of an output, so keep the tail.
const tail = (value) => (value.length > TAIL ? "\u2026" + value.slice(-TAIL) : value);

function toRecords(id, name, args) {
  if (SHELL.test(name)) {
    const raw = args.command ?? args.cmd ?? args.script ?? args.input ?? "";
    // ["bash", "-lc", "npm test"] carries the shell line in its last part.
    const command = Array.isArray(raw) ? (/(?:^|\/)(?:ba|z|da)?sh$/.test(raw[0] ?? "") && /^-\w*c$/.test(raw[1] ?? "") ? raw.slice(2).join(" ") : raw.join(" ")) : String(raw);
    if (command.trim()) return [{ id, kind: "command", command: command.slice(0, 8000) }];
  }
  if (EDIT.test(name)) {
    if (/^view$/i.test(args.command ?? "")) return [{ id, kind: "read", path: String(args.path ?? "unknown").slice(0, 500) }];
    const patch = typeof args.input === "string" ? args.input : typeof args.patch === "string" ? args.patch : "";
    const patched = [...patch.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)].map((match) => match[1].trim());
    const files = patched.length ? patched : [args.file_path ?? args.path ?? args.filename ?? args.notebook_path ?? args.target_file].filter(Boolean).map(String);
    if (files.length) return files.map((path, index) => ({ id: files.length > 1 ? `${id}.${index + 1}` : id, kind: "edit", path: path.slice(0, 500) }));
  }
  if (READ.test(name)) {
    const files = [args.file_path ?? args.path ?? args.filename ?? args.notebook_path ?? args.paths].flat().filter(Boolean).map(String);
    if (files.length) return files.map((path, index) => ({ id: files.length > 1 ? `${id}.${index + 1}` : id, kind: "read", path: path.slice(0, 500) }));
  }
  return [{ id, kind: "tool", name: name.slice(0, 200), command: JSON.stringify(args).slice(0, 2000) }];
}

function finishRecords(records, output, failed) {
  const code = /(?:^|\n)\s*(?:Exit code:?|exit_code["']?:|Process exited with code)\s*(-?\d+)/i.exec(output);
  for (const record of records) {
    if (record.kind === "command" || record.kind === "tool") { record.output = tail(output); if (code) record.exitCode = Number(code[1]); }
    if (record.exitCode !== undefined) continue;
    if (failed !== undefined) record.ok = !failed;
    // Some histories carry no error flag. A file step that answered with an error did not happen.
    else if (record.kind === "edit" || record.kind === "read") record.ok = !/^\s*(?:error|failed|traceback|cannot|could not)/i.test(output);
  }
}

function collector() {
  const records = [];
  const open = new Map();
  let report = "";
  let prompt = "";
  let count = 0;
  let turn = 0;
  // The final messages of earlier turns.
  const said = [];
  return {
    // Everything after the last question belongs to the current turn.
    asked(value) { if (value.trim()) { turn = records.length; if (report) said.push(report); } if (!prompt && value.trim()) prompt = value.slice(0, 40000); },
    call(callId, name, args) {
      count += 1;
      const made = toRecords(`step-${count}`, String(name ?? "tool"), parseArguments(args));
      records.push(...made);
      if (callId) open.set(callId, made);
    },
    result(callId, output, failed) { const made = open.get(callId); if (made) finishRecords(made, output, failed); },
    say(value) { if (value.trim()) report = value; },
    done() {
      // A call without a result was interrupted or refused: it is not evidence.
      const answered = (record) => record.output !== undefined || record.ok !== undefined || record.exitCode !== undefined;
      return { records: records.filter(answered), report, prompt, inTurn: records.slice(turn).filter(answered).length, told: said.join("\n").slice(-200000) };
    },
  };
}

function anthropicMessages(messages) {
  const out = collector();
  for (const message of messages) {
    const content = Array.isArray(message.content) ? message.content : [{ type: "text", text: plain(message.content) }];
    if (message.role === "assistant") {
      for (const part of content) if (part.type === "tool_use") out.call(part.id, part.name, part.input);
      out.say(content.filter((part) => part.type === "text").map((part) => part.text).join("\n"));
    } else for (const part of content) if (part.type === "text") out.asked(part.text ?? ""); else if (part.type === "tool_result") out.result(part.tool_use_id, plain(part.content), Boolean(part.is_error));
  }
  return out.done();
}

function openaiMessages(messages) {
  const out = collector();
  for (const item of messages) {
    if (item.type === "function_call" || item.type === "custom_tool_call") out.call(item.call_id, item.name, item.arguments ?? item.input);
    else if (item.type === "local_shell_call") out.call(item.call_id, "local_shell", item.action);
    else if (/_call_output$/.test(item.type ?? "")) {
      let value = item.output;
      let code;
      try { const parsed = typeof value === "string" ? JSON.parse(value) : value; if (parsed && typeof parsed.output === "string") { value = parsed.output; code = parsed.metadata?.exit_code; } } catch { /* plain text output */ }
      const output = plain(value);
      out.result(item.call_id, code === undefined ? output : `${output}\nExit code: ${code}`, undefined);
    } else if (item.role === "assistant") {
      for (const call of item.tool_calls ?? []) out.call(call.id, call.function?.name, call.function?.arguments);
      out.say(plain(item.content));
    } else if (item.role === "user") out.asked(plain(item.content));
    else if (item.role === "tool") out.result(item.tool_call_id, plain(item.content), undefined);
  }
  return out.done();
}

// Gemini writes a message again when it changes; the last version of each id counts.
function geminiMessages(rows) {
  const last = new Map();
  for (const row of rows) if (row.id && ["user", "gemini"].includes(row.type)) last.set(row.id, row);
  const out = collector();
  for (const row of last.values()) {
    if (row.type === "user") { const said = plain(row.content); if (!said.startsWith("<session_context>")) out.asked(said); continue; }
    for (const call of row.toolCalls ?? []) {
      // A call that is still open, or that the user refused, is not evidence.
      if (!["success", "error"].includes(call.status)) continue;
      out.call(call.id, call.name, call.args);
      out.result(call.id, functionOutput((call.result ?? []).map((part) => part.functionResponse?.response).find(Boolean)), call.status === "error" ? true : undefined);
    }
    out.say(plain(row.content));
  }
  return { ...out.done(), model: [...last.values()].findLast((row) => row.model)?.model, session: rows.find((row) => row.sessionId)?.sessionId };
}

function qwenMessages(rows) {
  const out = collector();
  for (const row of rows) {
    const parts = row.message?.parts ?? [];
    if (row.type === "assistant") {
      for (const part of parts) if (part.functionCall) out.call(part.functionCall.id, part.functionCall.name, part.functionCall.args);
      out.say(parts.filter((part) => part.text && !part.thought).map((part) => part.text).join("\n"));
    } else for (const part of parts) if (part.functionResponse) { const { id, response } = part.functionResponse; out.result(id, functionOutput(response), response?.error !== undefined ? true : undefined); } else if (row.type === "user" && part.text) out.asked(part.text);
  }
  return { ...out.done(), model: rows.findLast((row) => row.model)?.model, session: rows.find((row) => row.sessionId)?.sessionId };
}
const functionOutput = (response) => plain(response?.output ?? response?.error ?? response);

export function readTranscript(source, format = "auto") {
  if (!FORMATS.includes(format)) throw new Error(`Unknown transcript format "${format}". Formats: ${FORMATS.join(", ")}`);
  const rows = parseRows(source);
  const kind = format === "auto" ? detect(rows) : format;
  if (kind === "records") return { format: kind, records: rows.filter((row) => row.kind), report: rows.findLast?.((row) => typeof row.report === "string")?.report ?? "" };
  if (kind === "claude-code") {
    // Subagents write to the same file; their steps count, their messages are not the final report.
    const messages = rows.filter((row) => (row.type === "assistant" || row.type === "user") && row.message).map((row) => (row.isSidechain && row.type === "assistant" && Array.isArray(row.message.content) ? { ...row.message, content: row.message.content.filter((part) => part.type !== "text") } : row.message));
    const model = messages.findLast((message) => message.role === "assistant" && message.model)?.model;
    return { format: kind, ...anthropicMessages(messages), ...(model ? { model } : {}), session: rows.find((row) => row.sessionId)?.sessionId };
  }
  if (kind === "gemini-cli") return { format: kind, ...geminiMessages(rows) };
  if (kind === "qwen-code") return { format: kind, ...qwenMessages(rows) };
  return { format: kind, ...(kind === "openai" || kind === "codex" ? openaiMessages(rows) : anthropicMessages(rows)) };
}

function parseRows(source) {
  const trimmed = source.trim();
  if (!trimmed) throw new Error("The transcript is empty");
  try {
    const whole = JSON.parse(trimmed);
    if (Array.isArray(whole)) return whole.filter((row) => row && typeof row === "object");
    for (const key of ["messages", "input", "records", "items"]) if (Array.isArray(whole[key])) return [...whole[key], ...(typeof whole.report === "string" ? [{ report: whole.report }] : [])].filter((row) => row && typeof row === "object");
    if (!trimmed.includes("\n")) return [whole];
  } catch { /* JSON Lines */ }
  const rows = [];
  let broken = 0;
  for (const line of trimmed.split("\n")) {
    if (!line.trim()) continue;
    try { const row = JSON.parse(line); if (row && typeof row === "object") rows.push(row.type === "response_item" && row.payload ? row.payload : row); } catch { broken += 1; }
  }
  // The last line can be cut off while the agent is still writing.
  if (!rows.length || broken > Math.max(1, rows.length / 10)) throw new Error("The transcript is neither JSON nor JSON Lines");
  return rows;
}

function detect(rows) {
  if (rows.some((row) => row.kind && row.id)) return "records";
  if (rows.some((row) => row.type === "gemini")) return "gemini-cli";
  if (rows.some((row) => Array.isArray(row.message?.parts))) return "qwen-code";
  if (rows.some((row) => row.message && (row.type === "assistant" || row.type === "user"))) return "claude-code";
  if (rows.some((row) => row.tool_calls || row.role === "tool" || /^(?:function_call|custom_tool_call|local_shell_call)/.test(row.type ?? ""))) return "openai";
  if (rows.some((row) => row.role)) return "anthropic";
  throw new Error("Unknown transcript shape. Pass --format, or records with id and kind");
}
