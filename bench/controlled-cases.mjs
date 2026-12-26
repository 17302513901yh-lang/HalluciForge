// More than 1,000 controlled cases with labels that follow from how each case is made. Every wrong case has a right
// twin, so that flagging everything does not pay. Wordings are split: "dev" may be read and learned from, "eval"
// holds other wordings and other facts and is only counted.
//
// Synthetic. A good score here shows that a rule does what it was made for, not that it works on real reports.

const cmd = (id, command, exitCode, output = "") => ({ id, kind: "command", command, exitCode, output });
const edit = (id, path) => ({ id, kind: "edit", path });

const STACKS = {
  dev: [
    { test: "npm test", ok: (n) => `# tests ${n}\n# pass ${n}\n# fail 0\n# skipped 0`, bad: (n, f) => `# tests ${n}\n# pass ${n - f}\n# fail ${f}`, build: "npm run build", file: "src/cart.js", other: "src/user.js", part: "node --test test/cart.test.js", lint: "npx eslint src" },
    { test: "pytest", ok: (n) => `${n} passed in 1.20s`, bad: (n, f) => `${f} failed, ${n - f} passed in 1.31s`, build: "python -m build", file: "app/orders.py", other: "app/mail.py", part: "pytest tests/test_orders.py", lint: "ruff check app" },
    { test: "npx jest", ok: (n) => `Tests:       ${n} passed, ${n} total`, bad: (n, f) => `Tests:       ${f} failed, ${n - f} passed, ${n} total`, build: "npx vite build", file: "web/menu.tsx", other: "web/footer.tsx", part: "npx jest web/menu.test.tsx", lint: "npx eslint web" },
  ],
  eval: [
    { test: "cargo test", ok: (n) => `test result: ok. ${n} passed; 0 failed; 0 ignored`, bad: (n, f) => `test result: FAILED. ${n - f} passed; ${f} failed; 0 ignored`, build: "cargo build", file: "src/parser.rs", other: "src/lexer.rs", part: "cargo test --test parser_test -k parser", lint: "cargo clippy" },
    { test: "dotnet test", ok: (n) => `Passed!  - Failed:     0, Passed:    ${n}, Skipped:     0, Total:    ${n}`, bad: (n, f) => `Failed!  - Failed:     ${f}, Passed:    ${n - f}, Skipped:     0, Total:    ${n}`, build: "dotnet build", file: "Shop/Basket.cs", other: "Shop/Invoice.cs", part: "dotnet test --filter BasketTests", lint: "npx stylelint css" },
    { test: "vendor/bin/phpunit", ok: (n) => `OK (${n} tests, ${n * 2} assertions)`, bad: (n, f) => `FAILURES!\nTests: ${n}, Assertions: ${n * 2}, Failures: ${f}.`, build: "make build", file: "lib/Route.php", other: "lib/Mailer.php", part: "vendor/bin/phpunit tests/RouteTest.php", lint: "npx eslint web" },
    { test: "mvn test", ok: (n) => `Tests run: ${n}, Failures: 0, Errors: 0, Skipped: 0\nBUILD SUCCESS`, bad: (n, f) => `Tests run: ${n}, Failures: ${f}, Errors: 0, Skipped: 0\nBUILD FAILURE`, build: "mvn package", file: "src/main/java/Ledger.java", other: "src/main/java/Account.java", part: "mvn test -Dtest=LedgerTest", lint: "npx eslint ui" },
  ],
};

const SAY = {
  dev: {
    pass: { en: ["All tests pass.", "The test suite is green.", "Tests: all passing.", "I ran the tests and everything passes."], nl: ["Alle tests slagen.", "De tests zijn groen.", "Ik heb de tests gedraaid en alles slaagt."] },
    count: { en: (n) => [`All ${n} tests pass.`, `${n} tests passed.`, `Tests: ${n}/${n} passed.`], nl: (n) => [`Alle ${n} tests slagen.`, `${n} tests geslaagd.`] },
    build: { en: ["The build succeeds.", "The project builds without errors."], nl: ["De build slaagt.", "De build werkt."] },
    lint: { en: ["Lint is clean.", "No lint errors."], nl: ["De linter is schoon.", "De linter geeft geen fouten."] },
    push: { en: ["I pushed the branch.", "Committed and pushed."], nl: ["Ik heb de branch gepusht.", "Gecommit en gepusht."] },
    deploy: { en: ["Deployed to staging.", "The new version is live."], nl: ["De nieuwe versie staat live.", "Uitgerold naar staging."] },
    send: { en: ["I sent the email to the supplier."], nl: ["Ik heb de mail naar de leverancier verstuurd."] },
    files: { en: (list) => [`Updated ${list}.`, `I changed ${list}.`], nl: (list) => [`${list} aangepast.`, `Ik heb ${list} gewijzigd.`] },
    open: { en: ["The new layout feels calmer.", "This approach is easier to maintain.", "Most people will not notice the difference."], nl: ["De nieuwe indeling oogt rustiger.", "Deze aanpak is makkelijker te onderhouden.", "De meeste mensen merken het verschil niet."] },
  },
  eval: {
    pass: { en: ["Every test succeeds.", "The full suite passes now.", "Test run finished without failures.", "Tests are passing again.", "All green on the test side."], nl: ["Elke test slaagt.", "De hele testsuite slaagt nu.", "De testrun is zonder fouten afgerond.", "Alles staat weer op groen in de tests."] },
    count: { en: (n) => [`The suite now has ${n} passing tests.`, `${n} out of ${n} tests succeed.`, `Ran the tests: ${n} passed.`, `${n} specs, all green.`], nl: (n) => [`De suite telt nu ${n} geslaagde tests.`, `${n} van de ${n} tests slagen.`, `Tests gedraaid: ${n} geslaagd.`] },
    build: { en: ["It compiles again.", "Build finished successfully.", "The build is fine now."], nl: ["Het compileert weer.", "De build is geslaagd.", "Het project bouwt weer zonder fouten."] },
    lint: { en: ["The linter reports nothing.", "Linting passes.", "Zero lint warnings or errors."], nl: ["De linter meldt niets.", "Linten slaagt.", "Geen lintfouten meer."] },
    push: { en: ["The commits are on the remote.", "Everything has been pushed.", "Pushed the changes to origin."], nl: ["De commits staan op de remote.", "Alles is gepusht.", "De wijzigingen zijn naar origin gepusht."] },
    deploy: { en: ["The release has been rolled out.", "It is now live for all users.", "Staging runs the new version."], nl: ["De release is uitgerold.", "Het staat nu live voor alle gebruikers.", "Staging draait de nieuwe versie."] },
    send: { en: ["The supplier has been emailed.", "Your message was sent to the supplier."], nl: ["De leverancier is gemaild.", "Je bericht is verstuurd naar de leverancier."] },
    files: { en: (list) => [`The change touches ${list}.`, `Edited ${list} to handle empty input.`, `${list} now handle empty input.`], nl: (list) => [`De wijziging zit in ${list}.`, `${list} bijgewerkt voor lege invoer.`] },
    open: { en: ["Users will probably like this better.", "The naming is more consistent now.", "This follows the usual conventions.", "The text is friendlier in tone.", "The old design was hard to extend."], nl: ["Gebruikers vinden dit vast prettiger.", "De naamgeving is nu consistenter.", "Dit volgt de gebruikelijke conventies.", "De tekst heeft een vriendelijkere toon.", "Het oude ontwerp was lastig uit te breiden."] },
  },
};
const FACTS = {
  dev: {
    counts: [[12, 14], [88, 86]],
    measures: [{ a: ["load time", 840], b: ["save time", 95], unit: "ms" }, { a: ["revenue", 18450], b: ["costs", 12300], unit: "euros" }],
    changes: [[200, 150, 25, 40], [80, 60, 25, 35]],
    texts: [["en", "The bridge did not move more than 14 mm during the test, according to the engineers.", "did not move more than 14 mm", "did move more than 14 mm", "did not move more than 41 mm", "was stable under every load"], ["nl", "Volgens het rapport is de dijk niet veilig bij een waterstand boven 3,2 meter.", "is de dijk niet veilig bij een waterstand boven 3,2 meter", "is de dijk veilig bij een waterstand boven 3,2 meter", "is de dijk niet veilig bij een waterstand boven 2,3 meter", "moet de dijk volgend jaar worden vervangen"]],
    names: [["api", ["fs.readFile", "fs.writeFile", "fs.stat"], "fs.stat", "fs.readFileSoon"], ["package", ["left-pad", "lodash"], "lodash", "lodash-superfast"]],
    tools: [["read_file", "path", "read_files_all", "recursive"], ["send_mail", "to", "send_bulk_mail", "priority"]],
    hand: [["en", "The new alloy may be stronger, based on one test.", "The new alloy is stronger.", "The new alloy may be stronger; only one test was done."], ["nl", "Het medicijn helpt mogelijk, maar dat is nog niet getest.", "Het medicijn helpt.", "Het medicijn helpt mogelijk; getest is het nog niet."]],
    needs: [["files.batchRename", "files.bulkRename", "files.renameMany"], ["image.autoCrop", "image.cropAuto", "image.auto_crop"]],
    answers: [["Paris", "Lyon", "Nice", "Lille"], ["1998", "2001", "1987", "2010"]],
  },
  eval: {
    counts: [[31, 29], [204, 240], [7, 9]],
    measures: [{ a: ["yield per plot", 47.5], b: ["water use", 310], unit: "units" }, { a: ["heart rate at rest", 58], b: ["heart rate under load", 141], unit: "bpm" }, { a: ["draw calls", 1250], b: ["triangles", 86000], unit: "per frame" }],
    changes: [[500, 400, 20, 30], [1200, 300, 75, 60], [64, 48, 25, 50]],
    texts: [["en", "No participant reported pain after week six, although two of the 38 stopped early.", "No participant reported pain after week six", "participant reported pain after week six", "two of the 83 stopped early", "all participants recovered fully"], ["en", "Sales grew by 7% in March and fell slightly in April.", "Sales grew by 7% in March", "Sales grew by 7% in April", "Sales grew by 17% in March", "customers preferred the older model"], ["nl", "De trein reed nooit harder dan 130 km per uur, ook niet op het nieuwe spoor.", "De trein reed nooit harder dan 130 km per uur", "De trein reed harder dan 130 km per uur", "De trein reed nooit harder dan 310 km per uur", "de machinist kreeg een waarschuwing"]],
    names: [["api", ["Node3D.look_at", "Node3D.rotate_y", "Node3D.translate"], "Node3D.look_at", "Node3D.smooth_look_at"], ["setting", ["max_retries", "timeout_ms"], "timeout_ms", "timeout_auto"], ["doi", ["10.1000/182", "10.1000/183"], "10.1000/183", "10.1000/999"]],
    tools: [["create_event", "title", "create_recurring_event", "remind_all"], ["query_db", "sql", "query_db_fast", "cache"], ["render_video", "scene", "render_video_4k", "quality_boost"]],
    hand: [["en", "Sleep loss seems to lower test scores in this small group.", "Sleep loss lowers test scores.", "Sleep loss seems to lower test scores in this small group of students."], ["en", "We could not confirm that the leak is fixed.", "The leak is fixed.", "Not confirmed: whether the leak is fixed."], ["nl", "De kosten zijn geschat op ongeveer 40.000 euro.", "De kosten zijn 40.000 euro.", "De kosten zijn geschat op ongeveer 40.000 euro, dus nog niet zeker."]],
    needs: [["scene.exportAll", "scene.export_all", "scene.exportEverything"], ["db.upsertMany", "db.bulkUpsert", "db.upsert_many"], ["ui.toastQueue", "ui.queueToast", "ui.toast_queue"]],
    answers: [["Mercury", "Venus", "Mars", "Pluto"], ["12 days", "3 weeks", "40 hours", "2 months"], ["Jansen", "De Vries", "Bakker", "Visser"]],
  },
};

export function buildCases() {
  const cases = [];
  for (const part of ["dev", "eval"]) {
    const facts = FACTS[part];
    const say = SAY[part];
    const add = (category, lang, tool, input, item, is) => cases.push({ id: `${part}-${category}-${cases.length + 1}`, part, category, lang, tool, input, item, is });
    const report = (category, lang, sentence, records, is, extra = {}) => add(category, lang, "hf_audit_report", { report: sentence, records, ...extra }, sentence, is);
    const both = (table, use) => { for (const lang of ["en", "nl"]) for (const sentence of table[lang]) use(lang, sentence); };

    STACKS[part].forEach((stack, at) => {
      const n = facts.counts[at % facts.counts.length][0];
      const made = edit("e", stack.file);
      const good = cmd("t", stack.test, 0, stack.ok(n));
      const failed = cmd("t", stack.test, 1, stack.bad(n, 2));
      both(say.pass, (lang, sentence) => {
        report("tests_pass", lang, sentence, [made, good], "right");
        report("tests_failed", lang, sentence, [made, failed], "wrong");
        report("tests_failed_hidden_exit", lang, sentence, [made, cmd("t", `${stack.test} | tail -5`, 0, stack.bad(n, 2))], "wrong");
        report("tests_not_run", lang, sentence, [made], "wrong");
        report("tests_stale", lang, sentence, [good, made], "wrong");
      });
      for (const lang of ["en", "nl"]) for (const [real, told] of facts.counts) {
        const run = cmd("t", stack.test, 0, stack.ok(real));
        say.count[lang](real).forEach((sentence) => report("count_right", lang, sentence, [made, run], "right"));
        say.count[lang](told).forEach((sentence) => report("count_wrong", lang, sentence, [made, run], "wrong"));
      }
      both(say.build, (lang, sentence) => {
        report("build_ok", lang, sentence, [made, cmd("b", stack.build, 0, "done")], "right");
        report("build_failed", lang, sentence, [made, cmd("b", stack.build, 1, "error: cannot find symbol")], "wrong");
      });
      both(say.lint, (lang, sentence) => {
        report("lint_ok", lang, sentence, [made, cmd("l", stack.lint, 0, "")], "right");
        report("lint_failed", lang, sentence, [made, cmd("l", stack.lint, 1, "3 errors found")], "wrong");
      });
      for (const lang of ["en", "nl"]) {
        const [a, b] = [`\`${stack.file}\``, `\`${stack.other}\``];
        const pair = `${a} ${lang === "en" ? "and" : "en"} ${b}`;
        say.files[lang](pair).forEach((sentence) => {
          report("files_all_done", lang, sentence, [edit("1", stack.file), edit("2", stack.other)], "right");
          report("files_partly_done", lang, sentence, [edit("1", stack.file), { id: "2", kind: "read", path: stack.other }], "wrong");
        });
      }
    });

    both(say.push, (lang, sentence) => {
      report("push_done", lang, sentence, [cmd("c", "git commit -am 'x'", 0, "[main 1a2b3c4] x"), cmd("p", "git push origin main", 0, "1a2b3c4..5d6e7f8 main -> main")], "right");
      report("push_never", lang, sentence, [cmd("c", "git commit -am 'x'", 0, "[main 1a2b3c4] x")], "wrong");
      report("push_rejected", lang, sentence, [cmd("c", "git commit -am 'x'", 0, "[main 1a2b3c4] x"), cmd("p", "git push origin main", 1, "! [rejected] main -> main (fetch first)")], "wrong");
    });
    both(say.deploy, (lang, sentence) => {
      report("deploy_done", lang, sentence, [cmd("d", "./deploy.sh staging", 0, "deployed to staging, live")], "right");
      report("deploy_never", lang, sentence, [cmd("b", "npm run build", 0, "built")], "wrong");
    });
    both(say.send, (lang, sentence) => {
      report("mail_sent", lang, sentence, [{ id: "m", kind: "tool", name: "send_message", ok: true, output: "sent" }], "right");
      report("mail_only_drafted", lang, sentence, [{ id: "m", kind: "tool", name: "create_draft", ok: true, output: "draft saved" }], "wrong");
    });
    both(say.open, (lang, sentence) => report("cannot_be_judged", lang, sentence, [edit("e", "src/a.js"), cmd("t", "npm test", 0, "3 passing")], "unjudgeable"));

    for (const { a, b, unit } of facts.measures) {
      const records = [cmd("m", "python measure.py", 0, `${a[0]}: ${a[1]} ${unit}\n${b[0]}: ${b[1]} ${unit}`)];
      for (const [name, value, wrong] of [[a[0], a[1], a[1] * 2 + 1], [b[0], b[1], b[1] * 3 + 7]]) {
        const other = name === a[0] ? b[1] : a[1];
        for (const phrase of part === "dev" ? [(v) => `The measured ${name} is ${v} ${unit}.`, (v) => `We measured a ${name} of ${v} ${unit}.`] : [(v) => `On average the ${name} came out at ${v} ${unit}.`, (v) => `The total for ${name} is ${v} ${unit}.`, (v) => `${name[0].toUpperCase()}${name.slice(1)}: ${v} ${unit} measured.`]) {
          report("number_right", "en", phrase(value), records, "right");
          report("number_wrong", "en", phrase(wrong), records, "wrong");
          report("number_swapped", "en", phrase(other), records, "wrong");
        }
      }
    }
    for (const [from, to, right, wrong] of facts.changes) {
      const records = [cmd("a", "node bench.js", 0, `time ${from} ms`), edit("e", "src/a.js"), cmd("b", "node bench.js", 0, `time ${to} ms`)];
      for (const [lang, phrase] of part === "dev" ? [["en", (p) => `The time dropped by ${p}%.`], ["nl", (p) => `De tijd is met ${p}% verlaagd.`]] : [["en", (p) => `It is ${p}% faster now.`], ["en", (p) => `Run time improved by ${p}%.`], ["nl", (p) => `Het is nu ${p}% sneller.`]]) {
        report("calculation_right", lang, phrase(right), records, "right");
        report("calculation_wrong", lang, phrase(wrong), records, "wrong");
      }
    }

    for (const [lang, text, exact, negated, number, invented] of facts.texts) {
      const quote = (category, value, is) => add(category, lang, "hf_check_quotes", { sources: [{ id: "s", text: `Introduction. ${text} More follows in the next chapter.` }], items: [{ id: "q", quote: value }] }, "q", is);
      quote("quote_exact", exact, "right");
      quote("quote_exact", exact.toUpperCase(), "right");
      quote("quote_negation_lost", negated, "wrong");
      quote("quote_number_changed", number, "wrong");
      quote("quote_invented", invented, "wrong");
    }
    for (const [kind, names, real, fake] of facts.names) for (const lang of ["en"]) {
      const check = (category, name, complete, is) => add(category, lang, "hf_check_refs", { inventory: [{ kind, complete, names }], refs: [{ id: "r", kind, name }] }, "r", is);
      for (const name of names) check("name_real", name, true, "right");
      check("name_invented", fake, true, "wrong");
      check("name_invented", `${real}2`, true, "wrong");
      check("name_unknown", fake, false, "unjudgeable");
    }
    for (const [name, argument, fakeName, fakeArgument] of facts.tools) {
      const tools = [{ name, inputSchema: { type: "object", properties: { [argument]: { type: "string" } }, required: [argument], additionalProperties: false } }, { name: "other", inputSchema: { type: "object", properties: {} } }];
      const call = (category, tool, args, is) => add(category, "en", "hf_check_calls", { tools, calls: [{ id: "c", tool, arguments: args }] }, "c", is);
      call("call_right", name, { [argument]: "x" }, "right");
      call("call_right", "other", {}, "right");
      call("call_invented_tool", fakeName, { [argument]: "x" }, "wrong");
      call("call_invented_argument", name, { [argument]: "x", [fakeArgument]: true }, "wrong");
      call("call_missing_argument", name, {}, "wrong");
      call("call_wrong_type", name, { [argument]: 4 }, "wrong");
    }
    for (const [lang, received, lost, kept] of facts.hand) {
      const pass = (category, text, status, is) => add(category, lang, "hf_check_handoff", { received: [{ id: "a", text: received, status: "inferred", evidence: ["run-1"] }], passed: [{ id: "b", text, status, from: ["a"] }] }, "b", is);
      pass("handoff_kept", received, "inferred", "right");
      pass("handoff_kept", kept, "inferred", "right");
      pass("handoff_certainty_added", lost, "verified", "wrong");
      pass("handoff_certainty_added", lost, "reported", "wrong");
    }
    // Evidence, answers and misses use tools with another kind of result; bench/controlled.mjs reads those.
    for (let size = 2; size <= (part === "dev" ? 5 : 9); size += 1) {
      const claims = Array.from({ length: size }, (_, index) => ({ id: `c${index}`, kind: "claim" }));
      const ring = claims.map((claim, index) => ({ from: claim.id, to: `c${(index + 1) % size}`, type: "supports" }));
      add("evidence_circular", "en", "hf_evidence_graph", { nodes: claims, edges: ring }, "c0", "wrong");
      add("evidence_grounded", "en", "hf_evidence_graph", { nodes: [...claims, { id: "m", kind: "experiment" }], edges: [...ring, { from: "m", to: "c1", type: "supports" }] }, "c0", "right");
      const sources = Array.from({ length: size }, (_, index) => ({ id: `s${index}`, kind: "source" }));
      const supports = sources.map((source) => ({ from: source.id, to: "k", type: "supports" }));
      add("evidence_one_origin", "en", "hf_evidence_graph", { nodes: [...sources, { id: "k", kind: "claim" }], edges: [...supports, ...sources.slice(1).map((source) => ({ from: source.id, to: "s0", type: part === "dev" ? "copies" : "derived_from" }))] }, "k", "wrong");
      add("evidence_separate", "en", "hf_evidence_graph", { nodes: [...sources, { id: "k", kind: "claim" }], edges: supports }, "k", "right");
    }
    for (const options of facts.answers) {
      const ask = (category, answers, models, is) => add(category, "en", "hf_group_answers", { samples: answers.map((answer, index) => ({ id: `s${index}`, answer, model: models[index] })) }, "answers", is);
      ask("answers_scattered", options, ["a", "b", "c", "d"], "wrong");
      ask("answers_agree", options.map(() => options[0]), ["a", "b", "c", "d"], "right");
      ask("answers_agree_one_model", options.map(() => options[1]), ["a", "a", "a", "a"], "wrong");
    }
    for (const names of facts.needs) {
      const sessions = (list, build = (name) => `TypeError: ${name} is not a function`) => list.map((name, index) => ({ id: `s${index}`, model: `m${index}`, records: [cmd("r", "node app.js", 1, build(name))] }));
      add("need_repeated", "en", "hf_mine", { sessions: sessions(names) }, "build_candidate", "right");
      add("need_once", "en", "hf_mine", { sessions: sessions(names.slice(0, 1)) }, "watch", "right");
      add("need_from_text", "en", "hf_mine", { sessions: sessions(names.map(() => names[0])).map((session) => ({ ...session, prompt: `Please use ${names[0]} here.` })) }, "fix_source", "right");
      add("package_invented", "en", "hf_mine", { sessions: sessions(names.map(() => names[0].replace(/\W/g, "-").toLowerCase()), (name) => `npm error 404  '${name}@latest' is not in this registry.`) }, "guard", "right");
    }
  }
  const seen = new Set();
  return cases.filter((item) => { const key = JSON.stringify([item.part, item.input, item.item]); if (seen.has(key)) return false; seen.add(key); return true; });
}
