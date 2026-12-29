# Roadmap

What is still open, in order of importance. No dates: work is finished when it is measured.

## Not known yet

1. **Do agents do better work with it?** On ten small tasks there was [no difference](docs/benchmarks.md#do-agents-do-better-with-it): all agents scored 100% and hardly used the tools. Long sessions, where reports go wrong, have not been compared. This is the most important gap.
2. **Typed claims.** Agents can pass claims in a fixed form instead of free text. How often they choose the right form is not measured.
3. **Free prose.** On sentences that the rules had not seen, 6 of 20 wrong statements were found. [Numbers](docs/benchmarks.md#free-english-prose).
4. **Labels by somebody else.** The controlled set was written by the maintainer.
5. **The newer tools.** Eight were measured, but only two of them on material that the author did not write. There the first result was far lower than on own sentences. [Numbers](docs/benchmarks.md#tools-that-read-ordinary-sentences).

## Known to be weak

- Dutch lags behind English, and other languages only work with typed claims.
- Invented names are found in Python, JavaScript and TypeScript, on modules and imports. Methods of a value (`user.fullNme()`) and other languages are not checked: that takes a type checker.
- A "refactor" is compared as text. When code was rebuilt, the answer is "not judged"; only a test run can tell.
- `halluciforge check` does not run your tests. It reads what the log of the session says about them.

## Clients

Tested in CI with the official MCP clients. Claude Code, Codex, Gemini CLI and Qwen Code connect, and the check on the final message works in them with fixed answers instead of a model. Copilot CLI accepts the configuration. Cursor and local models only have setup instructions. [What was tested](docs/agents.md#what-was-tested). Reports are welcome.

## Will not be built

- A verdict that says something is true.
- MCP tools that open files, use the network, run an experiment or give permission by themselves. Reading a folder stays behind a command that you start, and the network behind `--online`.
- A model or a paid service that you need to use it.

[Open issues](https://github.com/laaielichter/HalluciForge/issues) · [Changelog](CHANGELOG.md)
