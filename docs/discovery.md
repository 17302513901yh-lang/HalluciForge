# From a mistake to a tested idea

An agent calls a function that does not exist. That is a mistake, and it stays one. Sometimes there is a real need behind it. These tools help you find out, without ever turning the mistake into a fact.

Run the whole road once, with made-up data:

```sh
node examples/invention.mjs
```

```text
1. AudioStreamPlayer.fade_out: build_candidate. Seen 3 times, 3 sessions, 3 models, and nothing supplied does this.
2. "AudioStreamPlayer.fade_out" is not established. Test file: fadeVolume.test.mjs
3. First: blind-listening-test. Worth nothing: ask-agents-again
4. 2 agents agree, from 1 origin: one_origin
5. in_progress. Next: Which other explanation fits the same observation?
```

(Shortened.) HalluciForge runs no experiment and builds nothing. It returns text and data; your own agent or a person decides what to do with it.

## Which tool when

| You wonder | Tool | What it will not say |
| --- | --- | --- |
| What did agents expect to exist? | `halluciforge misses`, `hf_mine` | That users want it. |
| Could it be built, and what would it do? | `hf_forge`, `hf_feasibility` | That it is a good idea. |
| What does this conclusion rest on? | `hf_evidence_graph` | That a source is right. |
| Do these agents agree independently? | `hf_group_answers`, `hf_evidence_graph` | That agreement is proof. |
| What should I check first? | `hf_information_value` | How likely something is: you estimate that. |
| Is this odd result a discovery? | `hf_unexpected_result` | That it is one. At most it becomes a question. |
| What did we believe before, and why did it change? | `hf_hypothesis_tree` | Who changed it. |
| Did we do this round of research properly? | `hf_discovery_report` | That the conclusion is true. |
| Which existing things does this invented name mix? | `hf_creative_error` | That the mix is useful. |
| Can parts from different fields do this together? | `hf_recombine` | That they work together outside the paper. |
| What would have to change to make it possible? | `hf_counterfactual` | That it is worth it. |
| Which idea first? | `hf_opportunity_rank` | That anyone wants it. |
| What is the smallest version, and when do we stop? | `hf_prototype_plan` | That you may build it. |
| We turned this down before. Is that still right? | `hf_idea_recovery` | That the idea is good now. |
| How many runs do I need? | `hf_experiment_design` | That your estimate of the spread is right. |
| What do we not know yet? | `hf_research_gap` | That nobody else knows it. |
| Why does it keep failing? | `hf_negative_result` | What the cause is. |
| Does the result come back? | `hf_replicate_plan` | That both are free of the same mistake. |
| Why do these studies differ? | `hf_research_compare` | Which one is right. |
| How do we stop this mistake from coming back? | `hf_regression_case`, `halluciforge replay` | Anything about cases you did not store. |

`--tools invent` offers the tools for ideas and experiments. `--tools research` offers the six tools for this part together with the hypothesis dossier. `hf_route` knows the goals `trace_evidence`, `next_check`, `surprise`, `revise`, `discover` and `learn`.

## Keep the history of an idea

You keep the history, HalluciForge keeps it honest. Every step gets a digest of all steps before it.

```sh
node src/cli.mjs hf_hypothesis_tree <<'JSON'
{"add":[
  {"id":"h1","type":"propose","text":"The cache makes loading faster","prediction":"Second load below 100 ms"},
  {"id":"k1","type":"counter","on":["h1"],"evidence":["run 12: second load 180 ms"]},
  {"id":"h2","type":"refine","on":["h1"],"text":"The cache usually makes loading faster","reason":"Run 12 was an exception"}
]}
JSON
```

The answer flags `h2` with `rescued_without_new_prediction`: the idea was changed to survive a bad result, and nothing could now speak against it. The counterevidence `k1` moves along to `h2`. Pass the returned `history` with the next steps. When somebody edits an old step, the next call refuses the history and names the step.

A retracted idea can come back with `restore`, when you say which condition has changed.

## Design the test before you run it

```sh
echo '{"id":"menu-fade","hypothesis":"A fade makes the menu feel less abrupt","groups":["cut","fade"],
"outcome":{"name":"score","unit":"points","better":"higher"},"smallestEffect":1,"baseline":{"spread":2},"maxPerGroup":20}' \
  | node src/cli.mjs hf_experiment_design
```

This says that 64 people per group are needed to find a difference of one point, and that with 20 you would find it in about a third of the cases. So "no difference" with 20 people says little. The result holds the order of the runs, the stop rules and a test that fits `hf_plan`.

## Sort surprises

`hf_unexpected_result` needs the range that you expected before you saw the result. It asks the dull questions first: another unit, one odd value, a value that never changes, too few repeats. Then you rule out the other causes one by one, each with a note on how. Only what is left becomes an open question, with input for `hf_capture`.

## Choose the next check

For every check, estimate how often it would come out positive if the claim is true, and if it is false. When those two are equal, the check is worth nothing, even if it always says yes. Asking the same agent again is often such a check.

## Make a mistake useful as a test

```sh
node src/cli.mjs hf_regression_case < mistake.json     # { "make": { "id", "tool", "input", "labels" } }
node src/cli.mjs replay cases.jsonl
```

`make` returns one line for your file of cases, with every step left out that does not matter. `replay` runs the file and ends with exit code 1 when something got worse, so it fits in CI. The line can hold commands and paths from your session; read it before you share it.

## With Godot

`hf_mine` and `halluciforge misses` read the error messages of Godot 4. To check names before you run anything, let the engine write down its own API and pass the names to `hf_check_refs`:

```sh
godot --headless --dump-extension-api
node --input-type=module -e '
import { readFileSync } from "node:fs";
const api = JSON.parse(readFileSync("extension_api.json", "utf8"));
const names = api.classes.flatMap((c) => [c.name, ...(c.methods ?? []).map((m) => `${c.name}.${m.name}`)]);
console.log(JSON.stringify({ inventory: [{ kind: "api", complete: false, names: names.slice(0, 20000) }], refs: [{ id: "r1", kind: "api", name: "AudioStreamPlayer.fade_out" }] }));
' | node src/cli.mjs hf_check_refs
```

Set `complete` to true only for a list that holds every name of that kind. A method that a class inherits is listed under its parent, so an incomplete list gives `unknown` and not `missing`. This recipe was tested with a small file of the same shape, not with a Godot installation.
