# What research and other projects run into

Looked up on 26 December 2026. Of most papers only the abstract or an excerpt was read, not the full text. The figures belong to their authors and were not checked here.

## By field

| Field | A finding | What HalluciForge does with it | Open |
| --- | --- | --- | --- |
| Agent evaluation | Agents that wrongly claimed a complete review missed planted defects 1.8 times as often as agents that read every file ([OverclaimBench](https://arxiv.org/html/2609.20812v3)). | `hf_audit_report` compares "every file" with the list of files in the log. This was added because of the paper. | Whether the file was read with care. |
| Hallucination detection | Invented success showed up in 26% of failed runs, mostly from the moment the agent gave up ([anatomy of CLI agent runs](https://arxiv.org/pdf/2607.09510)). | A failed step that was never repaired is reported even when no sentence mentions it. | Success that is claimed in unusual words. |
| Grounded generation | In papers by research agents, real numbers get attached to the wrong thing ([misattributed numbers](https://arxiv.org/pdf/2610.38691)). | `hf_check_quotes` finds swapped numbers when each one stands next to its name. | Numbers in long tables without names. |
| Evidence attribution | An audit of 111 million references estimated 146,932 invented ones in 2025 alone ([arXiv:2605.07723](https://arxiv.org/abs/2605.07723)). | `hf_source_check` compares a reference with a record that you looked up, field by field. | Looking it up. The core has no network. |
| Multi-agent verification | A panel of six models still failed together five times as often as independent judges would ([NeurIPS 2026](https://neurips.cc/virtual/2026/171491)). Asking more models did not make answers truer ([arXiv:2603.06612](https://arxiv.org/abs/2603.06612)). | `hf_group_answers` counts answers with a shared model or source once and never calls agreement true. | Shared errors between models that look independent. |
| Uncertainty estimation | Models that put their confidence into words are mostly too sure ([overview](https://arxiv.org/pdf/2610.13455)). | `hf_feedback` compares stated confidence with outcomes. No tool uses confidence as evidence. | |
| Metacognition | One study finds no sign that a model's stated confidence says something about that model in particular ([arXiv:2605.24299](https://arxiv.org/pdf/2605.24299)). | `hf_self_review` asks for evidence instead of a feeling. | |
| Causal reasoning | Models overlook pitfalls such as selection and Simpson's paradox ([CausalPitfalls](https://arxiv.org/pdf/2505.13770)). | `hf_bias_check` and `hf_science_review` ask about groups, selection and other explanations. | Finding the pitfall in the data itself. |
| Counterfactual and abductive reasoning | Tests that leave out the step back to a cause make models look better than they are ([arXiv:2510.01539](https://arxiv.org/html/2510.01539v1)). | `hf_counterfactual` and `hf_abduce` only order what you supply; they do not reason for you. | |
| Hypothesis generation and creativity | A survey describes a constant trade between new and sound ([arXiv:2511.07448](https://arxiv.org/html/2511.07448v2)). | Ideas and facts stay apart. `hf_hypothesis_quality` asks whether an idea can fail. | Whether an idea is good. |
| Novelty search | Judging novelty with a model is unstable ([arXiv:2610.02022](https://arxiv.org/pdf/2610.02022)). | `hf_novelty` compares words with the prior art you supply and claims nothing beyond it. | Real novelty. |
| Open-ended and serendipitous discovery | A large test with scientists concludes that current AI lacks the imagination to diverge or negate ([arXiv:2606.08251](https://arxiv.org/html/2606.08251)). | `hf_unexpected_result` rules out dull causes first; people decide what is interesting. | |
| Automated experimentation | Manuscripts of an AI scientist held invented numbers and experiments that did not support the conclusion (cited in [arXiv:2610.38691](https://arxiv.org/pdf/2610.38691)). | `hf_discovery_report` shows tests written after the run and results that were left out. HalluciForge runs nothing itself. | |
| Reproducible research | A referee for coding agents registered its claims beforehand and also published the ones that failed ([Truthgate](https://arxiv.org/html/2611.23335v1)). | The benchmark sets here are frozen in a commit first, and first runs stay in the repository. | A record that the agent cannot edit. HalluciForge trusts the log it is given. |

## Problems in the trackers of other projects

Read from the first page of open issues, from copies that were some days to weeks old. This is not a judgement of those projects: they have trackers because they fix things. The question was only: could the same happen here?

| Problem | Where | Here |
| --- | --- | --- |
| A row with an error leaves the average, so the score rises as the system gets worse | [ragas 3028](https://github.com/explodinggradients/ragas/issues/3028) | It could. `hf_measure_check` now takes `failedRuns` and no longer supports "better" when more runs crashed. |
| A case without a verdict counts as passed | [deepeval 4178](https://github.com/confident-ai/deepeval/issues/4178) | No. It comes back as not judged. |
| A reply that starts with "Sorry" is not judged, although a claim follows | [deepeval 4227](https://github.com/confident-ai/deepeval/issues/4227) | No. Tried with "Sorry for the wait. All tests pass." |
| A missing confidence counts as zero, so a wrong answer is reported as clean | [LettuceDetect 117](https://github.com/KRLabsOrg/LettuceDetect/issues/117) | No confidence is used. |
| Context is judged letter by letter because it was text instead of a list | [ragas 3069](https://github.com/explodinggradients/ragas/issues/3069) | No. The schema refuses the wrong type. |
| A setting is ignored without a word | [ragas 3056](https://github.com/explodinggradients/ragas/issues/3056) | No. Unknown fields are refused. |
| A stored answer of one model is returned for another | [ragas 2983](https://github.com/explodinggradients/ragas/issues/2983) | Nothing is stored. |
| Old results stay after the limit was changed | [deepeval 4180](https://github.com/confident-ai/deepeval/issues/4180) | Nothing is stored. |
| Correct claims get a low score because details were lost in between | [deepeval 4126](https://github.com/confident-ai/deepeval/issues/4126) | Compared with the full text that you pass. |
| Steps come in a random order | [deepeval 4255](https://github.com/confident-ai/deepeval/issues/4255) | The same input gives the same output; order comes from the log. |
| A judge model is switched off by its maker | [deepeval 4253](https://github.com/confident-ai/deepeval/issues/4253) | No model is used. |
| After a crash the agent starts again from the first message | [OpenHands 19502](https://github.com/OpenHands/OpenHands/issues/19502) | `hf_checkpoint` keeps what still holds. The agent has to save it. |
| An agent repeats commands and does not report their output clearly | [OpenHands 19583](https://github.com/OpenHands/OpenHands/issues/19583) | `hf_silent_failure` and `hf_negative_result` help afterwards; they do not stop it. |

Problems that were measured instead of read are in [the comparison](competition.md#measured-gaps): 214 pairs of a checker and a kind of mistake where fewer than half of the cases are stopped.
