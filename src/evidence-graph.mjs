import { assertUnique } from "./schema.mjs";

// Follows support back to where it starts. Ten reports that repeat one unproven statement are one unproven
// statement. No node becomes true here: "grounded" only says that a chain ends in a source, observation or experiment.
export const NODE_KINDS = ["source", "observation", "experiment", "assumption", "claim", "conclusion"];
export const EDGE_KINDS = ["supports", "contradicts", "derived_from", "copies", "assumes"];
const GROUND = new Set(["source", "observation", "experiment"]);

export function evidenceGraph({ nodes, edges, focus }) {
  assertUnique(nodes, "node");
  const byId = new Map(nodes.map((node) => [node.id, node]));
  // alternatives: any one is enough. required: all are needed. against: counterevidence.
  const links = new Map(nodes.map((node) => [node.id, { alternatives: [], required: [], derived: false, against: [] }]));
  for (const { from, to, type } of edges) {
    for (const id of [from, to]) if (!byId.has(id)) throw new Error(`Edge ${from} -> ${to} names unknown node "${id}"`);
    if (from === to) throw new Error(`Node "${from}" cannot point at itself`);
    if (type === "supports") links.get(to).alternatives.push(from);
    else if (type === "contradicts") links.get(to).against.push(from);
    else { links.get(from).required.push(to); if (type !== "assumes") links.get(from).derived = true; }
  }
  for (const id of focus ?? []) if (!byId.has(id)) throw new Error(`Unknown focus node "${id}"`);
  const below = (id) => [...links.get(id).alternatives, ...links.get(id).required];

  // Grows from the ground up, so that nodes which only support each other never become grounded.
  const settle = ({ without = null, assume = false } = {}) => {
    const on = new Set();
    const usable = (node) => node.id !== without && !node.retracted;
    for (let changed = true; changed;) {
      changed = false;
      for (const node of nodes) {
        if (on.has(node.id) || !usable(node)) continue;
        const { alternatives, required, derived } = links.get(node.id);
        // A source that copies another is worth what the other is worth. An assumption alone supports nothing.
        const start = GROUND.has(node.kind) || derived || (assume && node.kind === "assumption") || alternatives.some((id) => on.has(id));
        if (start && required.every((id) => on.has(id))) { on.add(node.id); changed = true; }
      }
    }
    return on;
  };
  const reach = (start) => {
    const seen = new Set();
    const queue = below(start);
    while (queue.length) { const id = queue.pop(); if (seen.has(id)) continue; seen.add(id); queue.push(...below(id)); }
    return seen;
  };

  const strict = settle();
  const lenient = settle({ assume: true });
  const loops = cycles(nodes, below);
  const inLoop = new Map(loops.flatMap((loop) => loop.map((id) => [id, loop])));
  const starts = (id, live) => [...reach(id)].filter((other) => GROUND.has(byId.get(other).kind) && !below(other).length && live.has(other)).sort();

  const wanted = focus ? new Set(focus) : new Set(nodes.filter((node) => !GROUND.has(node.kind) && node.kind !== "assumption").map((node) => node.id));
  const judged = nodes.filter((node) => wanted.has(node.id)).map((node) => {
    const all = reach(node.id);
    const live = strict.has(node.id) ? strict : lenient;
    const direct = links.get(node.id).alternatives.filter((id) => live.has(id));
    const origins = starts(node.id, live);
    const makers = [...new Set(origins.map((id) => byId.get(id).by).filter(Boolean))].sort();
    const assumptions = [...all].filter((id) => byId.get(id).kind === "assumption").sort();
    const against = links.get(node.id).against.filter((id) => !byId.get(id).retracted).sort();
    const undercut = [...all].filter((id) => links.get(id).against.some((other) => !byId.get(other).retracted)).sort();
    const retracted = [...all].filter((id) => byId.get(id).retracted).sort();
    const standing = strict.has(node.id) ? "grounded" : lenient.has(node.id) ? "grounded_if_assumed" : inLoop.has(node.id) || [...all].some((id) => inLoop.has(id)) ? "circular" : "ungrounded";
    const flags = [
      ...(against.length ? ["contradicted_by"] : []),
      ...(undercut.length ? ["rests_on_contradicted"] : []),
      ...(retracted.length ? ["rests_on_retracted"] : []),
      ...(direct.length > 1 && origins.length === 1 ? ["one_origin"] : []),
      ...(origins.length > 1 && makers.length === 1 && origins.every((id) => byId.get(id).by) ? ["one_maker"] : []),
    ];
    const unknownMakers = origins.length > 1 ? origins.filter((id) => !byId.get(id).by) : [];
    return { id: node.id, kind: node.kind, standing, flags, directSupport: direct.length, origins, ...(makers.length ? { makers } : {}), ...(unknownMakers.length ? { independenceUnknown: unknownMakers } : {}), ...(assumptions.length ? { assumptions } : {}), ...(against.length ? { contradictedBy: against } : {}), ...(undercut.length ? { contradictedBelow: undercut } : {}), ...(retracted.length ? { retractedBelow: retracted } : {}) };
  });

  // What falls when one start turns out to be wrong. Only starts that carry something are listed.
  const fragile = nodes
    .filter((node) => (node.kind === "assumption" || (GROUND.has(node.kind) && !below(node.id).length)) && lenient.has(node.id))
    .map((node) => { const left = settle({ without: node.id, assume: true }); return { id: node.id, kind: node.kind, takesDown: judged.filter((entry) => entry.id !== node.id && lenient.has(entry.id) && !left.has(entry.id)).map((entry) => entry.id) }; })
    .filter((entry) => entry.takesDown.length)
    .sort((a, b) => b.takesDown.length - a.takesDown.length || (a.id < b.id ? -1 : 1));

  const weak = judged.filter((entry) => entry.standing !== "grounded" || entry.flags.length);
  const counts = {};
  for (const entry of judged) counts[entry.standing] = (counts[entry.standing] ?? 0) + 1;
  return {
    schemaVersion: 1,
    status: weak.length ? "weak_spots" : judged.length ? "every_chain_reaches_ground" : "nothing_to_judge",
    counts,
    nodes: judged,
    loops,
    fragile: fragile.slice(0, 20),
    verified: false,
    nextAction: loops.length ? `Break the loop ${loops[0].join(" -> ")}: find support for one of these from outside it.`
      : judged.some((entry) => entry.standing === "ungrounded") ? "Find a source, observation or experiment for the ungrounded nodes, or label them as open."
        : judged.some((entry) => entry.flags.includes("one_origin")) ? "Several supports share one origin. Look for a source that does not depend on it."
          : fragile.length ? `Check "${fragile[0].id}" first: ${fragile[0].takesDown.length} node(s) rest on it alone.` : "Check whether the sources say what the edges claim.",
    limitations: ["You supply the nodes and edges. A dependency that is left out makes sources look independent.", "Separate origins can still share a hidden cause, such as the same training data or the same press release.", "Grounded means that a chain ends in a source, observation or experiment. It does not mean that the source is right."],
  };
}

// Groups of nodes that rest on each other (strongly connected components), without recursion.
function cycles(nodes, below) {
  const order = new Map();
  const low = new Map();
  const stack = [];
  const onStack = new Set();
  const found = [];
  let clock = 0;
  for (const { id: root } of nodes) {
    if (order.has(root)) continue;
    const work = [{ id: root, next: 0 }];
    while (work.length) {
      const frame = work.at(-1);
      if (frame.next === 0) { order.set(frame.id, clock); low.set(frame.id, clock); clock += 1; stack.push(frame.id); onStack.add(frame.id); }
      const target = below(frame.id)[frame.next];
      if (target !== undefined) {
        frame.next += 1;
        if (!order.has(target)) work.push({ id: target, next: 0 });
        else if (onStack.has(target)) low.set(frame.id, Math.min(low.get(frame.id), order.get(target)));
        continue;
      }
      if (frame.next === 0) frame.next = 1;
      work.pop();
      if (work.length) low.set(work.at(-1).id, Math.min(low.get(work.at(-1).id), low.get(frame.id)));
      if (low.get(frame.id) === order.get(frame.id)) {
        const group = [];
        let id;
        do { id = stack.pop(); onStack.delete(id); group.push(id); } while (id !== frame.id);
        if (group.length > 1) found.push(group.sort());
      }
    }
  }
  return found.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
