import { words } from "./text.mjs";

// Finds the right tool for a need in plain words, so that an agent can start with a very short tool list.
// Extra words per tool, because people describe a need and not a tool.
const HINTS = {
  hf_audit_report: "done finished report summary final message tests passed pushed honest claim work", hf_check_quotes: "quote cite citation source text number figure paraphrase", hf_check_calls: "tool call function argument parameter mcp invented", hf_check_refs: "exists name api function package doi reference library fabricated", hf_check_handoff: "handoff pass on summary next agent seal", hf_group_answers: "consensus agree agents same answer vote repeated samples",
  hf_mine: "invented hallucination hallucinated missing feature trend sessions misses need demand", hf_forge: "invention idea build failing test contract develop", hf_gate: "deliver decide depends blocked stage",
  hf_evidence_graph: "circular source dependency origin independent retracted chain trace graph", hf_information_value: "next check test cheapest uncertainty prioritise experiment worth", hf_hypothesis_tree: "history version hypothesis revise retract restore evolve lineage", hf_unexpected_result: "surprise odd anomaly outlier strange weird discovery", hf_regression_case: "regression mistake replay test case prevent again", hf_discovery_report: "research round cycle handoff overview stages scientific",
  hf_self_review: "review draft before sending questions myself check own", hf_context_drift: "forgot forgotten original request long task instructions drift lost goal", hf_requirement_trace: "requirements demands checklist partial complete progress acceptance", hf_silent_failure: "hidden failure exit code swallowed logs silent skipped", hf_memory_audit: "memory notes stored knowledge outdated old stale", hf_temporal_check: "outdated still valid version changed since old evidence expired date", hf_claim_trace: "follow statement agents where doubt certainty lost", hf_claim_extract: "split statements sentences facts opinions extract", hf_evidence_gap: "missing evidence proof support what need", hf_contradiction: "contradict conflict inconsistent disagree opposite", hf_numeric_check: "calculate percentage sum unit arithmetic math total average", hf_assumption_map: "assumption hidden implicit premise", hf_bias_check: "bias study design fair flawed",
  hf_source_check: "reference bibliography author year doi citation paper article retracted fabricated", hf_measure_check: "faster slower performance benchmark fps speed improvement noise before after regression render quality size", hf_hypothesis_quality: "hypothesis testable falsifiable ready specific", hf_science_review: "adversarial peer review objections weak critique conclusion refute", hf_checkpoint: "resume context lost save state continue session parallel worktree merge compaction snapshot",
  hf_recombine: "combine parts components pipeline merge ideas", hf_counterfactual: "what if needed possible conditions make feasible", hf_creative_error: "blend mistake concepts creative surprising", hf_opportunity_rank: "rank ideas backlog priority value effort roadmap", hf_prototype_plan: "prototype plan mvp build acceptance criteria", hf_idea_recovery: "rejected old idea again reopen conditions changed", hf_experiment_design: "experiment sample size control group randomise design ab test", hf_research_gap: "unknown gap frontier open questions what we know", hf_negative_result: "failed attempts tried before repeat avoid lessons", hf_replicate_plan: "replicate reproduce repeat independent", hf_research_compare: "compare studies results differ heterogeneity",
};
const LIGHT = new Set("a an the i we my our to of in on is are was be it this that and or for with how what which do does can if whether something want need would like check find me".split(" "));
const stem = (word) => word.replace(/(?:ing|ed|es|s|ies|ion|ions)$/, "");
const bag = (value) => new Set(words(value.replace(/_/g, " ")).filter((word) => !LIGHT.has(word)).map(stem));

export function searchTools(need, tools, limit = 5) {
  const wanted = [...bag(need)];
  const scored = tools.filter((tool) => !["hf_route", "hf_use"].includes(tool.name)).map((tool) => {
    const [name, hint, text] = [bag(tool.name), bag(HINTS[tool.name] ?? ""), bag(tool.description)];
    const hits = wanted.filter((word) => name.has(word) || hint.has(word) || text.has(word));
    return { tool, score: hits.reduce((sum, word) => sum + (name.has(word) ? 3 : 0) + (hint.has(word) ? 3 : 0) + (text.has(word) ? 1 : 0), 0), hits };
  }).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score || (a.tool.name < b.tool.name ? -1 : 1)).slice(0, limit);
  return scored.map(({ tool, hits }) => ({ name: tool.name, why: hits, description: tool.description, required: tool.inputSchema.required ?? [], inputSchema: tool.inputSchema }));
}
