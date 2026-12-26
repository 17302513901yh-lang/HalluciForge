// Other names under which agents look for a tool. They work when called, and stay out of the tool list, where they
// would cost context and suggest that there are two tools.
export const ALIASES = {
  hf_execution_check: "hf_audit_report", hf_handoff_diff: "hf_check_handoff", hf_agent_consistency: "hf_group_answers", hf_source_dependency: "hf_evidence_graph",
  hf_completion_audit: "hf_requirement_trace", hf_partial_success: "hf_requirement_trace", hf_claim_replay: "hf_regression_case", hf_missing_feature: "hf_mine",
  hf_invention_discover: "hf_mine", hf_research_handoff: "hf_discovery_report", hf_innovation_map: "hf_opportunity_rank",
};
export const realName = (name) => (Object.hasOwn(ALIASES, name) ? ALIASES[name] : name);
