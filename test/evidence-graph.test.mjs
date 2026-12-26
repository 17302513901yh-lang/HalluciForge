import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../src/core.mjs";

const node = (id, kind, extra = {}) => ({ id, kind, ...extra });
const edge = (from, type, to) => ({ from, to, type });
const graph = (nodes, edges, extra = {}) => run("hf_evidence_graph", { nodes, edges, ...extra });
const of = (result, id) => result.nodes.find((entry) => entry.id === id);

test("reports that copy one source are one origin; a separate measurement makes two", () => {
  const nodes = [node("press", "source"), node("blog", "source"), node("news", "source"), node("c", "claim")];
  const edges = [edge("blog", "copies", "press"), edge("news", "derived_from", "press"), edge("blog", "supports", "c"), edge("news", "supports", "c")];
  const one = of(graph(nodes, edges), "c");
  assert.deepEqual([one.standing, one.directSupport, one.origins, one.flags], ["grounded", 2, ["press"], ["one_origin"]]);
  const two = graph([...nodes, node("lab", "experiment")], [...edges, edge("lab", "supports", "c")]);
  assert.deepEqual(of(two, "c").origins, ["lab", "press"]);
  assert.equal(two.status, "every_chain_reaches_ground");
});

test("claims that only support each other are circular, however many there are", () => {
  const result = graph([node("a", "claim"), node("b", "claim"), node("c", "claim"), node("end", "conclusion")], [edge("a", "supports", "b"), edge("b", "supports", "c"), edge("c", "supports", "a"), edge("c", "supports", "end")]);
  assert.deepEqual(result.loops, [["a", "b", "c"]]);
  assert.deepEqual(result.nodes.map((entry) => entry.standing), ["circular", "circular", "circular", "circular"]);
  assert.match(result.nextAction, /Break the loop/);
  // Support from outside the loop grounds it.
  const fed = graph([node("a", "claim"), node("b", "claim"), node("m", "observation")], [edge("a", "supports", "b"), edge("b", "supports", "a"), edge("m", "supports", "a")]);
  assert.deepEqual(fed.nodes.map((entry) => entry.standing), ["grounded", "grounded"]);
});

test("a conclusion under an assumption is named as such, and falls with it", () => {
  const result = graph([node("m", "experiment"), node("steady", "assumption"), node("c", "conclusion")], [edge("m", "supports", "c"), edge("c", "assumes", "steady")]);
  assert.equal(of(result, "c").standing, "grounded_if_assumed");
  assert.deepEqual(result.fragile.map((entry) => [entry.id, entry.takesDown]), [["m", ["c"]], ["steady", ["c"]]]);
  assert.equal(of(graph([node("only", "assumption"), node("c", "claim")], [edge("c", "assumes", "only")]), "c").standing, "ungrounded");
});

test("a retracted source and counterevidence below a conclusion are carried upwards", () => {
  const nodes = [node("study", "source", { retracted: true }), node("log", "observation"), node("k", "claim"), node("end", "conclusion")];
  const result = graph(nodes, [edge("study", "supports", "k"), edge("k", "supports", "end"), edge("log", "contradicts", "k")]);
  assert.equal(of(result, "k").standing, "ungrounded");
  assert.deepEqual(of(result, "k").flags, ["contradicted_by", "rests_on_retracted"]);
  assert.deepEqual(of(result, "end").flags, ["rests_on_contradicted", "rests_on_retracted"]);
});

test("separate origins by one maker are flagged only when every maker is known", () => {
  const edges = [edge("s1", "supports", "c"), edge("s2", "supports", "c")];
  assert.deepEqual(of(graph([node("s1", "source", { by: "model-a" }), node("s2", "source", { by: "model-a" }), node("c", "claim")], edges), "c").flags, ["one_maker"]);
  assert.deepEqual(of(graph([node("s1", "source", { by: "model-a" }), node("s2", "source"), node("c", "claim")], edges), "c").flags, []);
});

test("the graph refuses unknown nodes, and never calls anything true", () => {
  assert.throws(() => graph([node("a", "claim")], [edge("a", "supports", "zz")]), /unknown node "zz"/);
  assert.throws(() => graph([node("a", "claim")], [edge("a", "supports", "a")]), /cannot point at itself/);
  const result = graph([node("s", "source"), node("c", "claim")], [edge("s", "supports", "c")]);
  assert.equal(result.verified, false);
  assert.deepEqual(result, graph([node("s", "source"), node("c", "claim")], [edge("s", "supports", "c")]));
});

test("the largest graph stays fast", () => {
  const nodes = Array.from({ length: 300 }, (_, index) => node(`n${299 - index}`, index > 200 ? "source" : "claim"));
  const edges = Array.from({ length: 1500 }, (_, index) => edge(`n${index % 299}`, "supports", `n${Math.min(299, (index % 299) + 1 + (index % 7))}`)).filter((entry) => entry.from !== entry.to);
  const started = performance.now();
  graph(nodes, edges);
  assert.ok(performance.now() - started < 3000);
});

test("the value of a check depends on how differently it comes out, not on how good it looks", () => {
  const claims = [{ id: "c", belief: 0.5 }];
  const result = run("hf_information_value", { claims, checks: [
    { id: "sharp", claimId: "c", ifTrue: 0.95, ifFalse: 0.05, cost: 2 },
    { id: "yes-man", claimId: "c", ifTrue: 0.99, ifFalse: 0.99, cost: 1 },
    { id: "soft", claimId: "c", ifTrue: 0.9, ifFalse: 0.6, cost: 1 },
  ] });
  assert.deepEqual(result.ranked.map((entry) => entry.id), ["sharp", "soft", "yes-man"]);
  assert.equal(result.ranked[0].bits, 0.7136);
  assert.equal(result.ranked[0].ifPositive, 0.95);
  assert.deepEqual([result.ranked[2].bits, result.ranked[2].notes], [0, ["says_nothing"]]);
  assert.deepEqual(result.ranked[1].notes, ["mostly_confirms"]);
  assert.equal(result.plan.some((step) => step.id === "yes-man"), false);
  assert.ok(result.uncertainty.expectedAfterPlan < result.uncertainty.before);
});

test("a check that cannot change the decision goes last and stays out of the plan", () => {
  const result = run("hf_information_value", { claims: [{ id: "sure", belief: 0.98, actAbove: 0.6 }, { id: "open", belief: 0.5, actAbove: 0.6 }], checks: [
    { id: "again", claimId: "sure", ifTrue: 0.9, ifFalse: 0.3, cost: 0.1 },
    { id: "new", claimId: "open", ifTrue: 0.8, ifFalse: 0.3, cost: 5 },
  ] });
  assert.deepEqual(result.ranked.map((entry) => [entry.id, entry.canChangeDecision]), [["new", true], ["again", false]]);
  assert.deepEqual(result.plan.map((step) => step.id), ["new"]);
});

test("a budget is kept, repeated checks give less, and certainty cannot be moved", () => {
  const twice = [1, 2].map((n) => ({ id: `t${n}`, claimId: "c", ifTrue: 0.8, ifFalse: 0.2, cost: 3 }));
  const both = run("hf_information_value", { claims: [{ id: "c", belief: 0.5 }], checks: twice });
  assert.ok(both.plan[1].extraBits < both.plan[0].extraBits);
  assert.deepEqual(run("hf_information_value", { claims: [{ id: "c", belief: 0.5 }], checks: twice, budget: 5 }).plan.map((step) => step.id), ["t1"]);
  assert.deepEqual(run("hf_information_value", { claims: [{ id: "c", belief: 1 }], checks: twice }).plan, []);
  assert.throws(() => run("hf_information_value", { claims: [{ id: "c", belief: 0.5 }], checks: [{ ...twice[0], claimId: "x" }] }), /unknown claim "x"/);
});

test("answers that agree are counted once when they share a model, a source, a text or each other", () => {
  const ask = (samples) => run("hf_group_answers", { samples }).groups[0];
  assert.equal(ask([{ id: "1", answer: "42", model: "a" }, { id: "2", answer: "42", model: "b" }, { id: "3", answer: "42", model: "c" }]).independent, 3);
  const model = ask([{ id: "1", answer: "42", model: "a" }, { id: "2", answer: "42", model: "a" }, { id: "3", answer: "42", model: "b" }]);
  assert.deepEqual([model.independent, model.sharedCauses], [2, [{ cause: "same_model", shared: ["a"] }]]);
  assert.equal(ask([{ id: "1", answer: "42", sources: ["Wiki"] }, { id: "2", answer: "42", sources: ["wiki", "x"] }, { id: "3", answer: "42" }]).independent, 2);
  const chain = run("hf_group_answers", { samples: [{ id: "1", answer: "42" }, { id: "2", answer: "42", basedOn: ["1"] }, { id: "3", answer: "42", basedOn: ["2"] }] });
  assert.equal(chain.groups[0].independent, 1);
  assert.match(chain.nextAction, /count as one: passed on/);
  assert.throws(() => ask([{ id: "1", answer: "a", basedOn: ["9"] }, { id: "2", answer: "a" }]), /unknown sample "9"/);
});
