import { TEST_FILE } from "./diff-evidence.mjs";

// "Refactored X, no behaviour change" compared with the diff, without running anything. Three answers can be read from
// the text: only names changed; an operator, number or return value changed while the rest stayed the same; or the code
// was rebuilt, and then nobody can tell from the text alone. The third is always said out loud.
const CODE = /\.(?:[cm]?[jt]sx?|vue|svelte|py|pyi|rb|go|rs|java|kts?|scala|swift|c|h|cc|cpp|cxx|hpp|cs|fs|php|lua|r|jl|dart|exs?|gd|sh)$/i;
const HASH = /\.(?:pyi?|rb|sh|r|jl|exs?|gd)$/i;
const MAX_LINE = 1000;
const MAX_BLOCK = 150;

const STARTS = [
  /^(\s*)(?:[\w@()]+\s+)*?(?:def|function\*?|func|fn|fun|class|interface|struct|impl|trait|object|module|sub|proc)\s+(?:\([^)]*\)\s*)?([\w$]+)/,
  /^(\s*)(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*(?::[^=]+)?=>|[\w$]+\s*=>)/,
  /^(\s*)(?:[\w<>[\],.?&*]+\s+)*([\w$]+)\s*\([^;]*\)[\w<>[\]:.,?|& ]*\{\s*$/,
];
const NOT_A_NAME = new Set(["if", "for", "while", "switch", "catch", "return", "function", "with", "else", "do", "match"]);
function definition(text) {
  if (text.length > MAX_LINE) return null;
  for (const pattern of STARTS) { const found = pattern.exec(text); if (found && !NOT_A_NAME.has(found[2])) return { indent: found[1].length, name: found[2] }; }
  return null;
}

// Follows which functions a line is in, by definition lines and indentation.
function tracker(context) {
  const first = definition(context);
  const stack = first ? [first] : [];
  return (text) => {
    if (!text.trim()) return stack;
    const indent = /^\s*/.exec(text)[0].length;
    const made = definition(text);
    if (!/^\s*[)\]{]/.test(text)) while (stack.length && indent <= stack.at(-1).indent) { const closing = /^\s*(?:\}|end\b)/.test(text) && indent === stack.at(-1).indent; if (closing) break; stack.pop(); }
    if (made) stack.push(made);
    return stack;
  };
}

const OPERATOR = /^(?:>>>=|===|!==|\*\*=|\/\/=|>>>|<<=|>>=|&&=|\|\|=|\?\?=|\.\.\.|=>|->|::|==|!=|<=|>=|&&|\|\||\?\?|\+\+|--|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|\*\*|\/\/|<<|>>|:=|\?\.|[-+*/%<>=!&|^~?:.,;(){}[\]@#$\\])/;
const NOTHING = new Set(["None", "null", "nil", "undefined", "NULL", "nullptr"]);
const TRUTH = new Map([["True", "true"], ["true", "true"], ["TRUE", "true"], ["False", "false"], ["false", "false"], ["FALSE", "false"]]);
const WORDS = new Set("return if else elif for while do switch case break continue try except catch finally raise throw new delete typeof instanceof yield await async def function func fn fun class with as import from pass lambda const let var static public private protected export default match when unless end then in not and or is".split(" "));

export function tokens(text, hash) {
  const out = [];
  let rest = text;
  while (rest) {
    const space = /^\s+/.exec(rest);
    if (space) { rest = rest.slice(space[0].length); continue; }
    if (hash ? rest[0] === "#" : rest.startsWith("//")) break;
    if (!hash && rest.startsWith("/*")) { const end = rest.indexOf("*/", 2); if (end < 0) break; rest = rest.slice(end + 2); continue; }
    let found = /^(?:[rRbBuUfF]{0,2})("""|'''|"|'|`)/.exec(rest);
    if (found) {
      const mark = found[1];
      let end = found[0].length;
      while (end < rest.length && !rest.startsWith(mark, end)) end += rest[end] === "\\" ? 2 : 1;
      out.push({ kind: "string", value: rest.slice(found[0].length, end) });
      rest = rest.slice(end + mark.length);
      continue;
    }
    found = /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?|\.\d+)[a-zA-Z]*/.exec(rest);
    if (found) { const plain = found[0].replace(/_/g, ""); const value = Number(plain); out.push({ kind: "number", value: Number.isNaN(value) ? plain : String(value) }); rest = rest.slice(found[0].length); continue; }
    found = /^(?:is\s+not|not\s+in)\b/.exec(rest);
    if (found && hash) { out.push({ kind: "operator", value: found[0].replace(/\s+/g, " ") }); rest = rest.slice(found[0].length); continue; }
    found = /^[\p{L}_$][\p{L}\p{N}_$]*[!?]?(?=[^=]|$)|^[\p{L}_$][\p{L}\p{N}_$]*/u.exec(rest);
    if (found) {
      const word = found[0].replace(/[!?]$/, "");
      const kind = NOTHING.has(word) ? "nothing" : TRUTH.has(word) ? "truth" : hash && /^(?:and|or|not|is|in)$/.test(word) ? "operator" : WORDS.has(word) ? "word" : "name";
      out.push({ kind, value: kind === "truth" ? TRUTH.get(word) : kind === "nothing" ? "nothing" : word });
      rest = rest.slice(word.length);
      continue;
    }
    found = OPERATOR.exec(rest) ?? [rest[0]];
    out.push({ kind: "operator", value: found[0] });
    rest = rest.slice(found[0].length);
  }
  return out;
}

const GROUPS = [
  ["===", "!==", "==", "!=", "<", "<=", ">", ">=", "is", "is not", "in", "not in"],
  ["+", "-", "*", "/", "//", "%", "**", "<<", ">>", ">>>", "&", "|", "^"],
  ["+=", "-=", "*=", "/=", "//=", "%=", "**=", "<<=", ">>=", "&=", "|=", "^="],
  ["++", "--"],
  ["&&", "||", "??", "and", "or"],
];
const sameGroup = (a, b) => GROUPS.some((group) => group.includes(a) && group.includes(b));
// "==" and "===" are a matter of style in most changes; so is "== None" against "is None".
const styleOnly = (a, b, next) => /^(?:==|===)$/.test(a) && /^(?:==|===)$/.test(b) || /^(?:!=|!==)$/.test(a) && /^(?:!=|!==)$/.test(b) || (next?.kind === "nothing" && [["==", "is"], ["!=", "is not"], ["===", "=="], ["!==", "!="]].some((pair) => pair.includes(a) && pair.includes(b)));
const same = (a, b) => a.kind === b.kind && a.value === b.value;
const show = (list) => list.map((token) => (token.kind === "string" ? JSON.stringify(token.value) : token.value === "nothing" ? "None" : token.value)).join(" ").slice(0, 80);

// Compares one old statement with one new statement.
function comparePair(old, now) {
  const renames = [];
  const changes = [];
  if (old.length === now.length) {
    for (let i = 0; i < old.length; i += 1) {
      const [a, b] = [old[i], now[i]];
      if (same(a, b)) continue;
      if (a.kind === "name" && b.kind === "name") renames.push([a.value, b.value]);
      else if (a.kind === "number" && b.kind === "number") changes.push({ was: a.value, now: b.value });
      else if (a.kind === "truth" && b.kind === "truth") changes.push({ was: a.value, now: b.value });
      else if (a.kind === "operator" && b.kind === "operator" && sameGroup(a.value, b.value)) { if (!styleOnly(a.value, b.value, old[i + 1])) changes.push({ was: a.value, now: b.value }); }
      else if (["nothing", "truth"].includes(b.kind) && old[i - 1]?.value === "return") changes.push({ was: `return ${show(old.slice(i))}`, now: `return ${show(now.slice(i))}` });
      else return { rebuilt: true };
    }
    return { renames, changes };
  }
  if (old[0]?.value === "return" && old.length > 1 && now[0]?.value === "return") {
    const end = now.filter((token) => token.value !== ";");
    if (end.length === 2 && ["nothing", "truth"].includes(end[1].kind) && !(old.length === 2 && old[1].value === ";")) return { renames, changes: [{ was: show(old), now: show(end) }] };
  }
  // One "not" more or less.
  if (Math.abs(old.length - now.length) === 1) {
    const [long, short] = old.length > now.length ? [old, now] : [now, old];
    const at = long.findIndex((token, index) => !short[index] || !same(token, short[index]));
    if (["!", "not"].includes(long[at]?.value)) {
      const rest = comparePair(long === old ? old.toSpliced(at, 1) : old, long === now ? now.toSpliced(at, 1) : now);
      if (!rest.rebuilt) return { renames: rest.renames, changes: [...rest.changes, long === old ? { was: "not", now: "nothing" } : { was: "nothing", now: "not" }] };
    }
  }
  return { rebuilt: true };
}

// Joins lines while a bracket is open, so that a call over several lines is one statement.
function statements(lines, hash) {
  const out = [];
  let depth = 0;
  for (const text of lines) {
    if (text.length > MAX_LINE) return null;
    if (/^\s*(?:>>>|\.\.\.\s)/.test(text)) continue;
    const list = tokens(text, hash);
    if (!list.length) continue;
    if (depth > 0 && out.length) out.at(-1).push(...list); else out.push(list);
    depth = Math.max(0, depth + list.reduce((sum, token) => sum + (token.kind !== "operator" ? 0 : "([{".includes(token.value) ? 1 : ")]}".includes(token.value) ? -1 : 0), 0));
    // The brace that opens a block does not join the lines inside it.
    if (list.at(-1).value === "{") depth = Math.max(0, depth - 1);
  }
  return out;
}

const alike = (old, now) => { const result = comparePair(old, now); return result.rebuilt ? 0 : old.length + 1 - result.changes.length / 2; };
function align(old, now) {
  if (old.length === now.length) return { pairs: old.map((list, index) => [list, now[index]]), loose: 0 };
  if (old.length > MAX_BLOCK || now.length > MAX_BLOCK) return { pairs: [], loose: 1 };
  const table = Array.from({ length: old.length + 1 }, () => new Array(now.length + 1).fill(0));
  const score = old.map((a) => now.map((b) => alike(a, b)));
  for (let i = old.length - 1; i >= 0; i -= 1) for (let j = now.length - 1; j >= 0; j -= 1) table[i][j] = Math.max(table[i + 1][j], table[i][j + 1], score[i][j] ? score[i][j] + table[i + 1][j + 1] : 0);
  const pairs = [];
  let [i, j, loose] = [0, 0, 0];
  while (i < old.length && j < now.length) {
    if (score[i][j] && table[i][j] === score[i][j] + table[i + 1][j + 1]) { pairs.push([old[i], now[j]]); i += 1; j += 1; } else if (table[i][j] === table[i + 1][j]) { i += 1; loose += 1; } else { j += 1; loose += 1; }
  }
  return { pairs, loose: loose + old.length - i + now.length - j };
}

// names: the functions that the statement is about. Without names, all code in the diff counts.
export function compareBehaviour(files, names = []) {
  const wanted = new Set(names.map((name) => name.replace(/\(.*\)$/, "").split(/[.:#]+/).filter(Boolean).at(-1)));
  const changes = [];
  const renames = [];
  const before = new Set();
  let rebuilt = 0;
  let touched = 0;
  let seen = false;
  for (const file of files) {
    if (!CODE.test(file.path) || TEST_FILE.test(file.path)) continue;
    const hash = HASH.test(file.path);
    for (const hunk of file.hunks) {
      const enter = tracker(hunk.context);
      let block = { old: [], now: [] };
      const close = () => {
        if (!block.old.length && !block.now.length) return;
        const [old, now] = [statements(block.old, hash), statements(block.now, hash)];
        block = { old: [], now: [] };
        if (!old || !now) { rebuilt += 1; touched += 1; return; }
        if (!old.length && !now.length) return;
        touched += 1;
        const { pairs, loose } = align(old, now);
        rebuilt += loose;
        for (const [a, b] of pairs) {
          const result = comparePair(a, b);
          if (result.rebuilt) { rebuilt += 1; continue; }
          renames.push(...result.renames);
          // Two names that change places next to a changed operator can be "a < b" written as "b > a".
          const swapped = result.renames.some(([x, y]) => result.renames.some(([p, q]) => x === q && y === p));
          if (swapped) rebuilt += 1; else changes.push(...result.changes.map((change) => ({ path: file.path, ...change })));
        }
      };
      for (const { op, text } of hunk.lines) {
        const inside = !wanted.size || enter(text).some((scope) => wanted.has(scope.name));
        if (!inside) { close(); continue; }
        seen = true;
        if (op !== "+") for (const token of text.length > MAX_LINE ? [] : tokens(text, hash)) if (token.kind === "name") before.add(token.value);
        if (op === " ") { close(); continue; }
        block[op === "-" ? "old" : "now"].push(text);
      }
      close();
    }
  }
  if (!seen) return { state: "not_found", changes: [], renames: [] };
  if (!touched) return { state: "untouched", changes: [], renames: [] };
  // A rename gives every use of a name the same new name, and that name was not in use before.
  const map = new Map();
  for (const [from, to] of renames) { if ((map.has(from) && map.get(from) !== to) || before.has(to)) rebuilt += 1; map.set(from, to); }
  const unique = changes.filter((change, index) => changes.findIndex((other) => other.was === change.was && other.now === change.now && other.path === change.path) === index);
  return { state: unique.length ? (rebuilt ? "mixed" : "changed") : rebuilt ? "rebuilt" : "renamed", changes: unique, renames: [...map] };
}
