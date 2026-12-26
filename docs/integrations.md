# Use it with other tools

HalluciForge needs none of these. They already write files that it can read, and a file is only opened by a command that you type.

## Does this name exist?

`halluciforge names` checks names against a list of real ones. It reads Godot's `extension_api.json`, the tool list of an MCP server, OpenAPI, `package.json`, a lock file, a JSON list or one name per line. It exits with 1 when a name does not exist.

```sh
godot --headless --dump-extension-api
halluciforge names extension_api.json Tween.fade_out --in scripts/player.gd,scripts/menu.gd
```

```text
MISSING     Tween.fade_out
            Did you mean Tween.EASE_OUT, Tween.EASE_IN_OUT, Tween.EASE_OUT_IN?
MISSING     OS.get_ticks_msec  scripts/player.gd:12
            Exists as Time.get_ticks_msec.
```

`MISSING` is certain: the class itself was used. `POSSIBLY` means that a variable has a type without that name; a subclass or an attached script can add it, so it does not fail the command. Variables without a type are not checked. Tried on 419 scripts from three of the repositories below, with 2,980 checked uses. The rule for dictionaries was added after a first look at them. It reported six certain ones, all names from Godot 3 in example projects that are old on purpose, and nine possible ones.

With `--ledger misses.jsonl` the missing names are kept for `hf_mine`.

## Is it really faster?

`halluciforge measure` reads numbers from the reports of repeated runs, and tells a real change from noise.

```sh
node src/cli.mjs measure --before examples/runs/before --after examples/runs/after \
  --metrics frame_ms.p50:lower,video_mem_mb:lower --claim better --percent 40
```

```text
BETTER               frame_ms.p50: 16.4 -> 12.4 (-24.4%, 95% between -26.7% and -21.7%)
WORSE                video_mem_mb: 812 -> 905 (+11.4%, 95% between 10.9% and 11.8%)
CLAIM overstated: Measured: 24.4%, at most 26.7%.
Mention that video_mem_mb got worse, or repair it.
```

The runs in `examples/runs` are made up. `--before` and `--after` take a folder, or files with commas between them. A metric can also point to a list, such as `results.0.times:lower` in the JSON of [hyperfine](https://github.com/sharkdp/hyperfine). It exits with 1 when something got worse or the claim does not hold. Use at least four runs on each side; ten is better. [How often it is wrong](benchmarks.md#before-and-after-measurements).

## With these projects

| Project | Useful together | How |
| --- | --- | --- |
| [Godotwright](https://github.com/laaielichter/Godotwright) | Invented engine names, repairs that were never tested, and what agents expect Godot to have | `halluciforge names` also reads Godotwright's `data/godot-api.json.gz`. Audit the session with `halluciforge audit`, collect errors with `halluciforge misses`. |
| [Godotwright Game Optimizer](https://github.com/laaielichter/godotwright-gameoptimizer) | "Twice as fast" | Run its `bench` at least four times before and after, and pass the reports in `.gameoptimizer/bench/` to `halluciforge measure`. |
| [ReversePort](https://github.com/laaielichter/Reverseport) | A guess about how something is built, treated as a fact | Make each reading a claim in `hf_gate` with what it rests on. Give two readings to `hf_compare`, and let `hf_information_value` choose the next check. |
| [AI Edit Studio](https://github.com/laaielichter/Ai-edit-studio) | Editing functions that do not exist, and "the render is fine" | Save its MCP tool list and pass it to `halluciforge names`. Give the output of its check as a record to `hf_audit_report`, and quality numbers to `hf_measure_check`. |

These are recipes, not built-in links. Of the four, reading Godotwright's data and AI Edit Studio's tool list was tried with the real files. The Game Optimizer recipe was tried with reports of the same shape, not with a running game.

## Outside software

- Literature: look the reference up in your library or register, and pass that record to `hf_source_check`.
- Teaching and field work: `hf_experiment_design` before you measure, `hf_measure_check` after.
- Product ideas: `hf_mine` with questions that customers ask about things you do not have.
