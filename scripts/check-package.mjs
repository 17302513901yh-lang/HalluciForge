import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

assert.ok(process.env.npm_execpath, "Run this check via npm run pack:check");
const p = spawnSync(process.execPath, [
  process.env.npm_execpath, "pack", "--dry-run", "--json", "--ignore-scripts",
], { encoding: "utf8", timeout: 15_000 });
assert.equal(p.status, 0, p.error?.message ?? p.stderr);

const [pkg] = JSON.parse(p.stdout);
const files = pkg.files.map(({ path }) => path).sort();
assert.deepEqual(files, [
  "LICENSE", "README.md", "package.json",
  "src/cli.mjs", "src/core.mjs", "src/innovation.mjs", "src/tools.mjs",
].sort());
assert.equal(pkg.name, "halluciforge");
assert.ok(pkg.entryCount === files.length);
console.log("Package contains only the approved CLI, SDK and notices.");
