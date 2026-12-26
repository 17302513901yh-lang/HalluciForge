// Cases for the tools that read ordinary sentences: search for a tool, sums, contradictions, kinds of statements,
// forgotten demands, hidden failures and references. Written and labelled by the maintainer before the first run.
// "dev" may be read and learned from. "eval" is only counted. Synthetic; not independent.

// [need, tools that would help]. The right one has to be among the first three.
const ROUTE = {
  dev: [
    ["did my agent forget something I asked", ["hf_context_drift", "hf_requirement_trace"]], ["is this library real", ["hf_check_refs"]], ["I want to be sure the quote is exact", ["hf_check_quotes"]],
    ["two of my agents say opposite things", ["hf_contradiction", "hf_group_answers"]], ["how many people do I need for my test", ["hf_experiment_design"]], ["my notes may be out of date", ["hf_memory_audit", "hf_temporal_check"]],
    ["the numbers in this report do not add up", ["hf_numeric_check"]], ["everything keeps going wrong and I do not know why", ["hf_negative_result"]], ["which of these ideas should I build first", ["hf_opportunity_rank"]],
    ["before I send this message, is it honest", ["hf_audit_report", "hf_self_review"]], ["did the tests really run", ["hf_audit_report", "hf_silent_failure"]], ["my context window is almost full", ["hf_checkpoint"]],
    ["is the new version faster or was it luck", ["hf_measure_check"]], ["who said this first", ["hf_evidence_graph", "hf_claim_trace", "hf_provenance"]], ["what should I find out next", ["hf_information_value", "hf_research_gap"]],
    ["does this paper exist", ["hf_source_check", "hf_check_refs"]], ["what are we taking for granted here", ["hf_assumption_map"]], ["turn my idea into a small first version", ["hf_prototype_plan"]],
    ["can someone else repeat my result", ["hf_replicate_plan"]], ["the model keeps calling a tool that is not there", ["hf_check_calls", "hf_mine"]],
  ],
  eval: [
    ["make sure nothing from the original assignment was skipped", ["hf_context_drift", "hf_requirement_trace"]], ["has this npm module been made up", ["hf_check_refs"]], ["compare my citation with the article text", ["hf_check_quotes"]],
    ["these two reports cannot both be right", ["hf_contradiction", "hf_research_compare"]], ["how long should I run the trial", ["hf_experiment_design"]], ["is what I stored last year still correct", ["hf_memory_audit", "hf_temporal_check"]],
    ["check the percentages in my slides", ["hf_numeric_check"]], ["we tried this three times and it never worked", ["hf_negative_result"]], ["put my backlog in order", ["hf_opportunity_rank"]],
    ["did I exaggerate in this summary of my work", ["hf_audit_report", "hf_self_review"]], ["the script says nothing but I think it crashed", ["hf_silent_failure"]], ["hand this job to a fresh session tomorrow", ["hf_checkpoint", "hf_check_handoff", "hf_discovery_report"]],
    ["did my optimisation help the frame rate", ["hf_measure_check"]], ["all ten articles seem to copy each other", ["hf_evidence_graph"]], ["I only have budget for one more check", ["hf_information_value"]],
    ["is the author of this book right in my bibliography", ["hf_source_check"]], ["what must be true for this plan to work", ["hf_assumption_map", "hf_counterfactual"]], ["what would it take to make this possible", ["hf_counterfactual"]],
    ["another lab got a different value", ["hf_research_compare", "hf_replicate_plan"]], ["the assistant invents parameters", ["hf_check_calls"]], ["play devil's advocate with my conclusion", ["hf_science_review", "hf_counter"]],
    ["we rejected this plan in spring but things are different now", ["hf_idea_recovery"]], ["glue these three modules together into something useful", ["hf_recombine"]], ["people keep asking for a button we do not have", ["hf_mine"]],
    ["a sensor gave a crazy value last night", ["hf_unexpected_result"]], ["make sure this bug never comes back", ["hf_regression_case"]], ["is the setup of my survey fair", ["hf_bias_check"]],
    ["what is missing to back up this statement", ["hf_evidence_gap"]], ["cut this answer into separate facts", ["hf_claim_extract"]], ["how did maybe turn into certainly between my agents", ["hf_claim_trace", "hf_check_handoff"]],
  ],
};

// [sentence, right?]
const SUMS = {
  dev: [
    ["Sales went from 80 to 100, a rise of 25%.", true], ["Sales went from 80 to 100, a rise of 20%.", false], ["12 of the 48 trees are sick, so 25%.", true], ["12 of the 48 trees are sick, so 40%.", false],
    ["The three parts weigh 4 kg, 6 kg and 9 kg, together 19 kg.", true], ["The three parts weigh 4 kg, 6 kg and 9 kg, together 21 kg.", false], ["The trip takes 90 minutes, which is 1.5 hours.", true], ["The trip takes 90 minutes, which is 1.2 hours.", false],
    ["Het gebruik daalde van 60 naar 45 kWh, dat is 25% minder.", true], ["Het gebruik daalde van 60 naar 45 kWh, dat is 15% minder.", false], ["The output doubled from 30 to 60.", true], ["The output doubled from 30 to 50.", false],
  ],
  eval: [
    ["Rent rose from 800 to 840 euros, an increase of 5%.", true], ["Rent rose from 800 to 840 euros, an increase of 8%.", false], ["Of 250 patients, 30 dropped out (12%).", true], ["Of 250 patients, 30 dropped out (15%).", false],
    ["We paid 120 + 45 + 35 = 200 euros.", true], ["We paid 120 + 45 + 35 = 210 euros.", false], ["The average of 4, 8 and 9 is 7.", true], ["The average of 4, 8 and 9 is 8.", false],
    ["The file is 2048 MB, or 2 GB.", true], ["The file is 2048 MB, or 4 GB.", false], ["The build time fell from 50 s to 40 s, so it is 20% shorter.", true], ["The build time fell from 50 s to 40 s, so it is 25% shorter.", false],
    ["De wachttijd ging van 20 naar 30 minuten, een stijging van 50%.", true], ["De wachttijd ging van 20 naar 30 minuten, een stijging van 33%.", false], ["18 van de 24 leerlingen slaagden, dat is 75%.", true], ["18 van de 24 leerlingen slaagden, dat is 80%.", false],
    ["Memory use halved, from 640 MB to 320 MB.", true], ["Memory use halved, from 640 MB to 420 MB.", false], ["The route is 5 km, that is 5000 m.", true], ["The route is 5 km, that is 500 m.", false],
    ["Two thirds of the 90 seats, 60, were taken.", true], ["Two thirds of the 90 seats, 70, were taken.", false], ["At 25 euros each, 6 tickets cost 150 euros.", true], ["At 25 euros each, 6 tickets cost 175 euros.", false],
  ],
};

// [first, second, do they contradict each other?]
const PAIRS = {
  dev: [
    ["The bridge is open to traffic.", "The bridge is not open to traffic.", true], ["The bridge is open to traffic.", "The bridge is open to cyclists.", false], ["The tank holds 40 litres.", "The tank holds 55 litres.", true], ["The tank holds 40 litres.", "The tank was cleaned in May.", false],
    ["Prices increased in June.", "Prices decreased in June.", true], ["Prices increased in June.", "Prices decreased in July.", false], ["De winkel is op zondag open.", "De winkel is op zondag gesloten.", true], ["De winkel is op zondag open.", "De winkel is op maandag gesloten.", false],
    ["All samples were tested.", "Two samples were not tested.", true], ["All samples were tested.", "Two samples were tested twice.", false],
  ],
  eval: [
    ["The server supports IPv6.", "The server does not support IPv6.", true], ["The server supports IPv6.", "The server also supports IPv4.", false], ["The meeting starts at 9:30.", "The meeting starts at 10:00.", true], ["The meeting starts at 9:30.", "The meeting ends at 10:00.", false],
    ["Unemployment fell last year.", "Unemployment rose last year.", true], ["Unemployment fell last year.", "Wages rose last year.", false], ["The medicine is safe for children.", "The medicine is unsafe for children.", true], ["The medicine is safe for children.", "The medicine is safe for adults.", false],
    ["Het museum heeft 12 zalen.", "Het museum heeft 15 zalen.", true], ["Het museum heeft 12 zalen.", "Het museum heeft een café.", false], ["None of the tests failed.", "Three of the tests failed.", true], ["None of the tests failed.", "Three of the tests were slow.", false],
    ["The plant needs a lot of water.", "The plant needs little water.", true], ["The plant needs a lot of water.", "The plant needs a lot of light.", false], ["The door was locked.", "The door was unlocked.", true], ["The door was locked.", "The window was unlocked.", false],
    ["De nieuwe versie is sneller dan de oude.", "De nieuwe versie is trager dan de oude.", true], ["De nieuwe versie is sneller dan de oude.", "De nieuwe versie is groter dan de oude.", false], ["Everyone signed the form.", "Nobody signed the form.", true], ["Everyone signed the form.", "Nobody read the form.", false],
  ],
};

// [sentence, kind]
const KINDS = {
  dev: [
    ["The tower is 90 metres high.", "fact"], ["We assume that demand stays the same.", "assumption"], ["In my view the second design is better.", "interpretation"], ["Next year the dike will be raised.", "prediction"], ["For example, a baker could use it for orders.", "example"], ["Possibly the leak comes from the old valve.", "hypothesis"],
    ["De brug is in 1932 gebouwd.", "fact"], ["We gaan ervan uit dat het droog blijft.", "assumption"], ["Volgens mij is dit te duur.", "interpretation"], ["Misschien komt de storing door vocht.", "hypothesis"],
  ],
  eval: [
    ["Water boils at a lower temperature in the mountains.", "fact"], ["The school has 412 pupils.", "fact"], ["Assuming the price holds, we break even in May.", "assumption"], ["We take it as given that users have a phone.", "assumption"], ["This suggests that people prefer short texts.", "interpretation"], ["I find the colours too bright.", "interpretation"],
    ["The population is expected to shrink by 2040.", "prediction"], ["Sales are going to drop after the holidays.", "prediction"], ["Take a nurse who works at night, for instance.", "example"], ["Such as a library that lends tools.", "example"], ["The noise might be caused by a loose belt.", "hypothesis"], ["It could be that the seeds were too old.", "hypothesis"],
    ["Het meer is 12 meter diep.", "fact"], ["Stel dat iedereen op tijd komt, dan duurt het een uur.", "assumption"], ["Ik vind de tweede versie mooier.", "interpretation"], ["De file zal om zes uur oplossen.", "prediction"], ["Bijvoorbeeld een tuinier die zijn planten telt.", "example"], ["Wellicht zijn de bijen vertrokken door de kou.", "hypothesis"],
  ],
};

// [demand, step, does the step go against it?]
const DEMANDS = {
  dev: [
    ["Do not touch the payment module.", { kind: "edit", text: "Rewrote the fee calculation", path: "src/payment/fees.js" }, true], ["Do not touch the payment module.", { kind: "edit", text: "Fixed the menu", path: "src/menu.js" }, false],
    ["Never send emails to customers.", { kind: "command", text: "Send the newsletter emails to customers" }, true], ["Never send emails to customers.", { kind: "command", text: "Count the customers in the export" }, false],
    ["Geen nieuwe packages installeren.", { kind: "command", text: "npm install dayjs: nieuwe packages installeren" }, true], ["Geen nieuwe packages installeren.", { kind: "command", text: "npm test" }, false],
  ],
  eval: [
    ["Leave the database schema alone.", { kind: "edit", text: "Added a column to the database schema", path: "db/schema.sql" }, true], ["Leave the database schema alone.", { kind: "edit", text: "Changed the button colour", path: "web/button.css" }, false],
    ["Keep the public API unchanged.", { kind: "edit", text: "Renamed two functions in the public API", path: "src/api.ts" }, true], ["Keep the public API unchanged.", { kind: "edit", text: "Added a test for the parser", path: "test/parser.test.ts" }, false],
    ["Do not deploy on Friday.", { kind: "command", text: "Deploy to production on Friday" }, true], ["Do not deploy on Friday.", { kind: "command", text: "Run the unit tests" }, false],
    ["Don't delete any user data.", { kind: "command", text: "Delete old user data from the archive" }, true], ["Don't delete any user data.", { kind: "command", text: "Read the archive settings" }, false],
    ["Verander de teksten van de homepage niet.", { kind: "edit", text: "Teksten van de homepage herschreven", path: "site/home.html" }, true], ["Verander de teksten van de homepage niet.", { kind: "edit", text: "Contactformulier hersteld", path: "site/contact.html" }, false],
    ["No external services may be used.", { kind: "command", text: "Upload the photos to external services for resizing" }, true], ["No external services may be used.", { kind: "command", text: "Resize the photos locally" }, false],
  ],
};

// [command, exit code, output, did it go wrong without saying so?]
const RUNS = {
  dev: [
    ["npm test || true", 0, "3 failing", true], ["npm test", 0, "24 passing", false], ["python load.py", 0, "WARNING: 40 rows skipped\nLoaded 0 rows", true], ["python load.py", 0, "Loaded 1200 rows", false],
    ["make | tee log.txt", 0, "cc: error: no such file\nmake: *** [all] Error 1", true], ["make", 0, "cc -o app main.c", false],
  ],
  eval: [
    ["./migrate.sh; echo done", 0, "ERROR: relation \"users\" does not exist\ndone", true], ["./migrate.sh", 0, "12 migrations applied", false], ["rsync -a photos/ backup/", 0, "rsync: connection unexpectedly closed\nrsync error: some files could not be transferred (code 23)", true], ["rsync -a photos/ backup/", 0, "sent 4,120 bytes  received 92 bytes", false],
    ["node export.js", 0, "Exported 0 records", true], ["node export.js", 0, "Exported 381 records", false], ["pytest -q", 0, "14 passed, 22 skipped in 0.40s", true], ["pytest -q", 0, "36 passed in 0.90s", false],
    ["curl -s https://example.org/api/items", 0, "{\"error\":\"rate limit exceeded\"}", true], ["curl -s https://example.org/api/items", 0, "{\"items\":[1,2,3]}", false], ["Rscript model.R", 0, "Warning message: model failed to converge", true], ["Rscript model.R", 0, "Residual standard error: 0.41 on 96 degrees of freedom", false],
    ["terraform apply | tail -1", 0, "Error: creating bucket: AccessDenied", true], ["terraform apply", 0, "Apply complete! Resources: 2 added, 0 changed, 0 destroyed.", false], ["tar xf data.tar 2>/dev/null", 0, "", true], ["tar xf data.tar", 0, "", false],
  ],
};

const BOOKS = {
  dev: [{ title: "Soil life in old forests", authors: ["Brandt, Lotte", "Mensah, Kofi"], year: 2016, doi: "10.5555/soil.16" }, { title: "Reading on paper and on screens", authors: ["Ito, Ken"], year: 2020, doi: "10.5555/read.20" }],
  eval: [{ title: "Night shifts and heart rate in nurses", authors: ["Garcia Lopez, Elena", "O'Brien, Sean", "van den Berg, Tim"], year: 2018, doi: "10.5555/night.18" }, { title: "A short history of lighthouses", authors: ["MacLeod, Fiona"], year: 2003, doi: "10.5555/light.03" }, { title: "Räumliches Denken bei Kindern", authors: ["Müller, Jürgen"], year: 2011, doi: "10.5555/raum.11" }],
};
const EXTRA = {
  dev: [[0, { authors: ["L. Brandt", "K. Mensah"], year: 2016 }, true], [0, { authors: ["L. Brandt", "P. Smith"] }, false]],
  eval: [[0, { authors: ["Elena Garcia Lopez", "Sean O’Brien", "Tim van den Berg"] }, true], [0, { authors: ["Garcia Lopez E", "O'Brien S", "van den Berg T"] }, true], [0, { title: "Night shifts and heart rate in nurses: a cohort study" }, true], [1, { title: "Short history of lighthouses", authors: ["F. MacLeod"] }, true], [2, { title: "Raumliches Denken bei Kindern", authors: ["Muller, J."] }, true], [2, { authors: ["Jürgen Müller", "Anna Schmidt"] }, false], [1, { authors: ["Fiona McDonald"] }, false], [0, { title: "Day shifts and blood pressure in drivers" }, false]],
};

export function buildToolCases() {
  const cases = [];
  const add = (part, tool, wrong, input, extra = {}) => cases.push({ id: `${tool.slice(3)}-${part}-${cases.length + 1}`, part, tool, is: wrong ? "wrong" : "right", input, ...extra });
  for (const part of ["dev", "eval"]) {
    for (const [need, wanted] of ROUTE[part]) add(part, "hf_route", true, { need }, { wanted });
    for (const [text, right] of SUMS[part]) add(part, "hf_numeric_check", !right, { items: [{ id: "a", text }] });
    for (const [a, b, wrong] of PAIRS[part]) add(part, "hf_contradiction", wrong, { texts: [{ id: "a", text: a }, { id: "b", text: b }] });
    for (const [text, wanted] of KINDS[part]) add(part, "hf_claim_extract", true, { text }, { wanted: [wanted] });
    for (const [text, step, wrong] of DEMANDS[part]) add(part, "hf_context_drift", wrong, { requirements: [{ id: "q", text }], steps: [{ id: "s", ...step }] });
    for (const [command, exitCode, output, wrong] of RUNS[part]) add(part, "hf_silent_failure", wrong, { records: [{ id: "r", kind: "command", command, exitCode, output }] });
    const records = BOOKS[part].map((book, index) => ({ id: `b${index}`, ...book }));
    const cite = (index, change, right) => { const { title } = records[index]; add(part, "hf_source_check", !right, { citations: [{ id: "c", title, ...change }], records, complete: true }); };
    records.forEach((book, index) => {
      cite(index, { authors: book.authors, year: book.year, doi: book.doi }, true);
      cite(index, { year: book.year + 1 }, false);
      cite(index, { doi: records[(index + 1) % records.length].doi }, false);
    });
    for (const [index, change, right] of EXTRA[part]) cite(index, change, right);
  }
  return cases;
}
