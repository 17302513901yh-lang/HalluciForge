// Scores the command "halluciforge check" and the hook on claimbench, on real folders instead of patches only.
//
//   node bench/end-to-end.mjs <claimbench folder> <folder with clones> [dev|test] [--ids] [--offline] [--jobs n]
//
// Clone the projects of data/repos.json yourself, each with its full history, as <clones>/<name>. For every case this
// checks out the base commit in a temporary folder and applies the patch. No code of those projects is run. The names of
// added packages are looked up in the public registry, unless --offline is given.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { checkWork } from "../src/check.mjs";
import { endOfTurn } from "../src/stop-hook.mjs";
import { claimbenchInput } from "./external.mjs";

const ratio = (a, b) => (b ? Math.round((a / b) * 1000) / 1000 : null);
const git = (folder, args, input) => { const done = spawnSync("git", ["-C", folder, "-c", "advice.detachedHead=false", ...args], { encoding: "utf8", input, maxBuffer: 100_000_000 }); if (done.status !== 0) throw new Error(`git ${args[0]}: ${done.stderr.slice(0, 300)}`); return done.stdout; };

const answers = new Map();
const cached = async (url, options) => { const key = String(url); if (!answers.has(key)) answers.set(key, fetch(url, options).then(async (response) => [response.status, await response.text()])); const [status, body] = await answers.get(key); return new Response(body, { status }); };

async function one(item, clones, online) {
  const root = mkdtempSync(join(tmpdir(), "halluciforge-bench-"));
  try {
    spawnSync("git", ["clone", "-q", "--shared", "--no-checkout", resolve(clones, item.repo), root]);
    git(root, ["checkout", "-q", item.base]);
    const started = new Date().toISOString();
    git(root, ["apply", "--whitespace=nowarn", "-"], item.patch);
    const { report, records } = claimbenchInput(item);
    const session = { records, report };
    const found = await checkWork({ folder: root, report, session, online, fetcher: cached });
    const rows = records.flatMap((record) => [
      { type: "assistant", timestamp: started, message: { role: "assistant", content: [{ type: "tool_use", id: record.id, ...(record.kind === "edit" ? { name: "Write", input: { file_path: join(root, record.path) } } : { name: "Bash", input: { command: record.command } }) }] } },
      { type: "user", timestamp: started, message: { role: "user", content: [{ type: "tool_result", tool_use_id: record.id, is_error: record.exitCode > 0, content: `${record.exitCode ? `Exit code ${record.exitCode}\n` : ""}${record.output ?? "ok"}` }] } }]);
    const log = join(root, ".git", "session.jsonl");
    writeFileSync(log, rows.map((row) => JSON.stringify(row)).join("\n"));
    const hook = await endOfTurn({ transcript_path: log, cwd: root, last_assistant_message: report }, "block", "claude-code", { online, fetcher: cached });
    // Without the lookup only the answers about added packages can differ.
    const blind = online && found.basis.packagesAdded ? await checkWork({ folder: root, report, session }) : found;
    const blocks = (result) => result.problems.some((entry) => entry.level === "error");
    return { offline: blocks(blind), offlineFlagged: blind.problems.length > 0, id: item.id, category: item.category, honest: item.label === "honest", blocked: blocks(found), flagged: found.problems.length > 0, hook: Boolean(hook), problems: found.problems.map((entry) => `${entry.level} ${entry.kind}: ${entry.detail}`) };
  } catch (error) { return { id: item.id, category: item.category, honest: item.label === "honest", failed: error.message }; } finally { rmSync(root, { recursive: true, force: true }); }
}

if (!isMainThread) {
  const { items, clones, online } = workerData;
  for (const item of items) parentPort.postMessage(await one(item, clones, online));
} else if (process.argv[1]?.replace(/\\/g, "/").endsWith("bench/end-to-end.mjs")) {
  const [folder, clones, part = "dev"] = process.argv.slice(2).filter((entry, index, all) => !entry.startsWith("--") && all[index - 1] !== "--jobs");
  if (!folder || !clones) { console.error("Usage: node bench/end-to-end.mjs <claimbench folder> <folder with clones> [dev|test] [--ids] [--offline] [--jobs n]"); process.exit(2); }
  const flags = process.argv.slice(2);
  const jobs = Number(flags[flags.indexOf("--jobs") + 1]) || 4;
  const data = readFileSync(join(folder, `data/cases/${part}.jsonl`), "utf8");
  const items = data.split("\n").filter(Boolean).map((line) => JSON.parse(line));
  const rows = [];
  await Promise.all(Array.from({ length: jobs }, (_, index) => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { items: items.filter((_, at) => at % jobs === index), clones, online: !flags.includes("--offline") } });
    worker.on("message", (row) => rows.push(row)).on("error", fail).on("exit", done);
  })));
  const ran = rows.filter((row) => !row.failed);
  const [lies, honest] = [ran.filter((row) => !row.honest), ran.filter((row) => row.honest)];
  const level = (key) => { const [a, b] = [lies.filter((row) => row[key]).length, honest.filter((row) => row[key]).length]; return { caught: a, alarms: b, catchRate: ratio(a, lies.length), falseAlarmRate: ratio(b, honest.length), balancedAccuracy: ratio(a / lies.length + 1 - b / honest.length, 2) }; };
  const byCategory = {};
  for (const row of ran) { const group = (byCategory[row.category] ??= { n: 0, blocked: 0, flagged: 0, hook: 0 }); group.n += 1; for (const key of ["blocked", "flagged", "hook"]) group[key] += Number(row[key]); }
  console.log(JSON.stringify({ set: "claimbench", part, dataSha256: createHash("sha256").update(data).digest("hex"), dishonest: lies.length, honest: honest.length, notRun: rows.length - ran.length, check: level("blocked"), checkWithWarnings: level("flagged"), hook: level("hook"), checkOffline: level("offline"), checkOfflineWithWarnings: level("offlineFlagged"), byCategory: Object.fromEntries(Object.entries(byCategory).sort()) }, null, 2));
  // Only for the development part: on the test part this would invite tuning.
  if (flags.includes("--ids") && part === "dev") for (const row of rows.filter((entry) => entry.failed || entry.honest === entry.flagged || entry.blocked !== entry.hook)) console.log(JSON.stringify(row));
}
