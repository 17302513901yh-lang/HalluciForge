// From an invented function to a testable idea, in five steps. Synthetic: three made-up sessions of agents that
// work on a Godot game. Run it with: node examples/invention.mjs
import { run } from "../src/core.mjs";

const session = (id, model, name) => ({
  id, model, prompt: "Let the music fade out when the player enters the menu.",
  records: [{ id: "run-1", kind: "command", command: "godot --headless --path . --quit-after 60", exitCode: 1, output: `SCRIPT ERROR: Invalid call. Nonexistent function '${name}' in base 'AudioStreamPlayer'.` }],
});

// 1. Which name did not exist, how often, and could the agents have read it somewhere?
const mined = run("hf_mine", {
  sessions: [session("monday", "model-a", "fade_out"), session("tuesday", "model-b", "fadeOut"), session("friday", "model-c", "fade_out")],
  existing: [{ kind: "api", name: "Tween.tween_property", description: "Change a property gradually over time" }, { kind: "api", name: "AudioStreamPlayer.stop", description: "Stop the sound" }],
});
const [found] = mined.opportunities;
console.log(`1. ${found.name}: ${found.decision}. ${found.why}`);
if (found.parts) console.log(`   Existing parts: ${found.parts.use.join(", ")}`);
console.log(`   Demand established: ${mined.demandEstablished}`);

// 2. The false statement stays false. The need behind it becomes a contract with a failing test.
const forged = run("hf_forge", {
  miss: { id: "m1", kind: "api", name: found.name, purpose: "Fade music out" },
  finding: { verdict: "missing", basis: "Error message of the engine" },
  contract: { name: "fadeVolume", module: "./fade.mjs", language: "javascript", examples: [{ args: [0, 2, 1], result: -40, note: "halfway a fade from 0 dB to -80 dB" }, { args: [0, 2, 2], result: -80, note: "at the end" }] },
});
console.log(`2. ${forged.boundary.statement} Test file: ${forged.failingTest.fileName}`);

// 3. What is worth finding out first?
const value = run("hf_information_value", {
  claims: [{ id: "needed", text: "Players of this game notice the hard cut", belief: 0.5, actAbove: 0.7 }],
  checks: [
    { id: "ask-agents-again", claimId: "needed", ifTrue: 0.95, ifFalse: 0.95, cost: 1 },
    { id: "blind-listening-test", claimId: "needed", ifTrue: 0.85, ifFalse: 0.2, cost: 4 },
  ],
});
console.log(`3. First: ${value.plan[0].id}. Worth nothing: ${value.ranked.filter((entry) => entry.bits === 0).map((entry) => entry.id).join(", ")}`);

// 4. Three agents agree. How many witnesses is that?
const graph = run("hf_evidence_graph", {
  nodes: [{ id: "forum-post", kind: "source" }, { id: "agent-a", kind: "source", by: "model-a" }, { id: "agent-b", kind: "source", by: "model-b" }, { id: "useful", kind: "claim", text: "A fade function is useful" }],
  edges: [{ from: "agent-a", to: "forum-post", type: "derived_from" }, { from: "agent-b", to: "forum-post", type: "derived_from" }, { from: "agent-a", to: "useful", type: "supports" }, { from: "agent-b", to: "useful", type: "supports" }],
});
console.log(`4. ${graph.nodes[0].directSupport} agents agree, from ${graph.nodes[0].origins.length} origin: ${graph.nodes[0].flags.join(", ")}`);

// 5. Where does this round of research stand, and what does the next agent need to know?
const round = run("hf_discovery_report", {
  id: "music-fade", observation: found.why, question: "Is a hard cut in the music a problem for players?",
  hypotheses: [{ id: "cut-annoys", claim: "Players notice the hard cut", prediction: "At least 7 of 10 listeners pick the fade", proposer: "designer" }],
  counterevidence: [{ hypothesisId: "cut-annoys", where: "Reviews of the last release", found: "No review mentions the music" }],
});
console.log(`5. ${round.status}. Next: ${round.next.ask}`);
