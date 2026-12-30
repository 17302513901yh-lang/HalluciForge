// Finds checkable claims in a work report. The word lists cover English and Dutch; reports in other
// languages can pass structured claims to hf_audit_report instead of relying on this extractor.

import { CHECKS } from "./execution-record.mjs";
import { proseClaims } from "./prose-claims.mjs";
import { numbers, words } from "./text.mjs";

const EXTENSIONS = "ts|tsx|js|jsx|mjs|cjs|mts|cts|py|pyi|rb|go|rs|java|kt|kts|scala|swift|c|h|cc|cpp|cxx|hpp|cs|fs|php|lua|r|jl|dart|ex|exs|erl|clj|hs|ml|sql|sh|bash|zsh|ps1|bat|html|htm|css|scss|sass|less|vue|svelte|astro|json|jsonc|json5|yaml|yml|toml|ini|cfg|conf|env|xml|csv|tsv|md|mdx|rst|txt|adoc|ipynb|proto|graphql|gql|tf|gradle|lock|gd|tscn|tres|shader|glsl|wgsl|godot|unity|prefab|docx|xlsx|pptx|pdf|png|jpg|jpeg|svg|gif|webp";
const PATH = new RegExp(`(?<![\\w/@.-])(?:\\.{0,2}/)?(?:[\\w@.-]+/)*[\\w@.-]*[\\w-]\\.(?:${EXTENSIONS})(?![\\w/(]|\\.\\w)|(?<=\`)(?:Dockerfile|Makefile|[\\w@.-]+(?:/[\\w@.-]+)+/?)(?=\`)`, "g");

const SUBJECT = {
  test: /\b(?:tests?|testen|test ?suites?|testsuite|test ?runs?|testrun|specs?|suite|vitest|jest|pytest|mocha|playwright|cypress|rspec|phpunit|junit|ctest|unittest)\b/i,
  build: /\b(?:builds?|bouwt|compilation|compiles|compiled|compileert|gecompileerd)\b/i,
  lint: /\b(?:lint(?:er|ing|en|fouten)?|formatter|formatting|prettier|eslint|ruff|clippy|flake8|pylint|stylelint|rubocop|shellcheck|golangci-lint)\b/i,
  typecheck: /\b(?:type[- ]?(?:check(?:s|ing|er)?|errors?)|tsc|mypy|pyright|types(?=,? (?:and |en )?(?:tests?|lint))|(?<=(?:lint|tests?),? (?:and |en )?)types)\b/i,
  ci: /\b(?:CI|pipeline)\b/,
};
const GOOD = /\b(?:(?:down to|now(?: at)?|are|zijn) (?:zero|0|nul|gone|weg)|pass(?:es|ed|ing)?|succeed(?:s|ed)?|successful(?:ly)?|green|clean|compiles?|compiled|(?:is|are|all|now) (?:ok|fine|good)|works?|(?:without|no|zero|0) (?:\w+ )?(?:errors?|failures?|issues?|problems?|warnings?)|slagen|slaagt|slaagde|slaagden|geslaagd|groen|werkt|werken|schoon|gecompileerd|compileert|geslaagde|(?:zonder|geen) (?:\w+ )?(?:\w*fouten|waarschuwingen|meldingen|problemen)|exit(?:s|ed)?(?: (?:code|status|with(?: code)?))?[ :=]{1,3}0(?!\.?\d)|no (?:findings|messages)|(?:reports?|reported|finds?|found|had|has|meldt|vindt) (?:nothing|niets)(?: to (?:complain|report|flag|fix)\w*)?)\b/i;
// "0 failed" and "no failures" report success.
const BAD = /(?<!\b(?:no|zero|0|nul|geen|without|zonder) (?:\w+ )?)\bfail(?:s|ed|ing|ures?)?\b(?!-)|\bexit(?:s|ed)?(?: (?:code|status|with(?: code)?))?[ :=]{1,3}[1-9]\d*(?!\.?\d)|\b(?:broken|dead|unreachable|breaks?|[1-9]\d* (?:errors?|failures?|problems?|fouten)|red|mislukt(?:e|en)?|mislukken|faalt|falen|faalde|faalden|kapot|rood)\b/i;
// A result that names no check: "12 passed", "exit 0". The subject stands earlier in the sentence.
const BARE_RESULT = /(?<![\w.,/-])\d+(?:\s*\/\s*\d+)?\s+(?:tests?\s+)?(?:pass(?:ed|ing)?|geslaagd)\b|\bexit(?:s|ed)?(?: (?:code|status|with(?: code)?))?[ :=]{1,3}0(?!\.?\d)|\b(?:no|zero|0|geen) (?:\w+ )?(?:errors?|findings|messages|warnings?|failures?|fouten|waarschuwingen)\b/i;
const NOTHING_WRONG = /\b(?:no|zero|0|without|geen|zonder|nul) (?:(?:\w+ ){0,2}?)(?:errors?|failures?|warnings?|findings|messages|problems?|issues?|\w*fouten|waarschuwingen|meldingen|problemen)\b(?! (?:were|was|are|is|have been|has been|could be|zijn|werden|konden) (?:fixed|checked|looked|opgelost|gecontroleerd))/gi;
const COUNT_PASSED = /(?<![\w.,/-])\d+(?:\s*\/\s*\d+)?\s+(?:tests?\s+)?(?:passed|passing|geslaagd)\b/i;
const NO_WARNINGS = /\b(?:clean|schoon|(?:no|zero|0|geen|without|zonder) (?:\w+ )?(?:warnings?|findings|messages|problems?|waarschuwingen|meldingen)|(?:warnings?|waarschuwingen) (?:are|is|zijn)(?: now| nu)? (?:gone|fixed|resolved|zero|weg|opgelost))\b/i;
const PAST = /\b(?:before|previously|at first|initially|earlier|originally|used to|eerst|eerder|voorheen|daarvoor|vooraf)\b/i;
const NEGATED = /\b(?:not|never|cannot|can't|couldn't|could not|didn't|don't|doesn't|haven't|hasn't|isn't|aren't|wasn't|weren't|won't|unable|without running|skipped|untested|unverified|niet|nooit|geen|kon niet|overgeslagen)\b|\bno (?:test|build|lint)/i;
const CONDITIONAL = /^\s*(?:[-*+]\s+|\d+[.)]\s+)?(?:if|when|once|after you|before you|as soon as|assuming|unless|until|make sure|ensure|als|zodra|wanneer|mits|zorg dat|nadat je|voordat je)\b/i;
const PLANNED = /\b(?:will|'ll|should|would|could|can now be|may|might|needs? to|has to|have to|must|todo|to do|plan(?:s|ned)? to|going to|you can|please|recommend|suggest|consider|expect(?:ed)? to|zal|zullen|moet(?:en)?|zou(?:den)?|kun je|kan je|kunt u|ga ik|raad .* aan)\b/i;
const PLAN_HEADING = /^\s*(?:#{1,6}\s*|\*\*|[-*+]\s+)?(?:next steps?|follow[- ]?ups?|to ?do|remaining(?: work)?|not done|open (?:items|points|questions)|recommendations?|what(?:'s| is) (?:left|next)|you (?:can|should|need to)|how to (?:test|run|use|verify)|(?:de )?volgende stap(?:pen)?|vervolgstappen|nog te doen|wat (?:nu|rest|nog)|aanbevelingen)\b/i;
const ALL = /\b(?:all|every|entire|whole|full|complete|everything|alle|alles|elke|iedere|volledige|hele|complete)\b/i;

const CHANGE = /\b(?:(?:change|fix|patch) (?:touches|is in|sits in|lives in)|wijziging (?:zit|staat) in|updated?|modified|changed|edited|created|added|wrote|written|rewrote|rewritten|refactored|removed|deleted|renamed|moved|fixed|documented|implemented|extended|patched|replaced|extracted|adjusted|bumped|aangepast|gewijzigd|toegevoegd|gemaakt|aangemaakt|verwijderd|bijgewerkt|hernoemd|verplaatst|geschreven|herschreven|uitgebreid|vervangen|gedocumenteerd|ge[iï]mplementeerd)\b/i;
const ACTION = {
  commit: /\b(?:committed|gecommit)\b/i,
  push: /\b(?:pushed|gepusht|(?:is|are|staat|staan) (?:now |nu |all |alle )?(?:on|op) (?:the |de )?(?:remote|origin|github|gitlab))\b/i,
  merge: /\b(?:merged|gemerged?|gemerget|samengevoegd)\b/i,
  deploy: /\b(?:deployed|gedeployed|uitgerold|rolled out|(?:is|are|now|staat|went) (?:now |live |nu |out )?(?:on|in|to|op|in) (?:production|staging|productie)|(?:production|staging|productie) (?:runs?|draait|has|is on) (?:nu |now )?(?:the |de )?(?:new|latest|nieuwe|laatste|fixed))\b/i,
  publish: /\b(?:published|gepubliceerd)\b/i,
  install: /\b(?:installed|ge[iï]nstalleerd)\b/i,
  pull_request: /\b(?:opened|created|raised|submitted|geopend|aangemaakt)\b[^.;]{0,20}\b(?:pull request|PR|merge request)\b/i,
  issue: /\b(?:opened|created|filed|geopend|aangemaakt)\b[^.;]{0,20}\bissue\b/i,
  migrate: /\b(?:ran the migrations?|(?:database|db|schema|migrations?)\b[^.;]{0,30}\b(?:migrated|applied)|migrated (?:the )?(?:database|db|schema)|(?:database|db|schema)\b[^.;]{0,30}\bgemigreerd)\b/i,
  tag: /\b(?:tagged|getagd)\b/i,
  send: /\b(?:sent|emailed|mailed|messaged|replied|forwarded|notified|informed|let (?:\w+ ){1,3}know|went out (?:to|this|yesterday|today)|gemeld aan|verstuurd|verzonden|gemaild|gestuurd|doorgestuurd)\b/i,
  schedule: /\b(?:scheduled|ingepland)\b|\b(?:is|are) (?:now )?(?:on|in) (?:the |your |my |[\w']+ )?(?:calendar|agenda)\b|\b(?:added|put|created|set|gezet|toegevoegd)\b[^.;]{0,40}\b(?:calendar|agenda|meeting|event|reminder|appointment|afspraak|herinnering)\b|\b(?:calendar|agenda|afspraak|herinnering)\b[^.;]{0,30}\b(?:gezet|toegevoegd|gemaakt)\b/i,
  upload: /\b(?:uploaded|ge[uü]pload|(?:is|are) (?:now )?(?:attached|in the shared (?:folder|drive)))\b/i,
  book: /\b(?:booked|reserved|geboekt|gereserveerd)\b/i,
  pay: /\b(?:paid|purchased|ordered|refunded|betaald|besteld|gekocht)\b/i,
  post: /\b(?:posted|commented|geplaatst)\b/i,
};
const LIVE = /\b(?:(?:is|are|now|staat|is nu) (?:now |nu )?live)\b/i;
const RED_FIRST = /\bfail(?:s|ed)? (?:without|before|on the old|zonder)\b|\bfaalt? zonder\b/i;
const ABSENT = /\b(?:no|zero|geen) (?:(?:other|remaining|more|further|andere|overige|resterende) )?(?:\w+ )?(?:callers?|usages?|uses|references?|occurrences?|matches|imports?|instances|aanroepen|verwijzingen|gebruik)\b/i;
const FIX = /\b(?:fixed|fixes|resolved|resolves|solved|solves|corrected|repaired|opgelost|gefixt|gerepareerd|hersteld|verholpen)\b/i;
const CAUSE = /\b(?:root cause|caused by|(?:bug|issue|problem|failure|crash|error|slowdown|leak) (?:was|is|came|comes) (?:due to|because|from|in)|(?:de )?(?:hoofd)?oorzaak|(?:started|began|came down) (?:with|to) (?:a|an|the)|traced (?:it )?(?:back )?to|veroorzaakt door|kwam door|komt door)\b/i;
const ABSOLUTE = /\b(?:production[- ]ready|bug[- ]free|error[- ]free|flawless(?:ly)?|fool-?proof|guaranteed?|fully (?:working|functional|tested|complete|implemented|compatible|covered|secure)|(?:everything|all of it) (?:now )?works?|completely (?:done|finished|fixed|working|safe|secure|solved)|(?<!(?:found|finds|reports?|reported|shows?|showed) )(?:no|zero) (?:remaining |more )?(?:bugs|vulnerabilities|regressions)|100 ?% (?:working|correct|complete|safe|compatible|reliable|accurate)|all (?:possible )?edge cases|in all (?:cases|situations|browsers|environments)|works perfectly|productieklaar|volledig (?:werkend|getest|af|klaar|veilig)|alles werkt|100 ?% (?:werkend|correct|veilig|klaar)|gegarandeerd|alle randgevallen|zonder bugs)\b/i;
const REVIEW_COUNT = /\b(?:reviewed|read|checked|went (?:over|through)|looked (?:at|through|over)|examined|studied)\b[^.;]{0,20}?\b(?:(?:all|the|these|those|each of the)\s+)?(\d{1,4}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:\w+\s+)?(?:files?|documents?|papers?|contracts?|reports?|studies|articles?|letters?|chapters?|transcripts?|interviews?|sources?|books?|cases?|policies|invoices?)\b/i;
const WORD_NUMBERS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const REVIEW = /\b(?:reviewed|read|checked|inspected|audited|analy[sz]ed|went through|looked (?:at|through)|scanned|examined|bekeken|gelezen|gecontroleerd|nagekeken|doorgelezen|doorgenomen|geanalyseerd)\b[^.;]{0,40}?\b(?:all|every|each|entire|whole|full|alle|elke?|iedere?|hele|volledige)\b[^.;]{0,30}?\b(?:files?|modules?|documents?|sources?|pages?|papers?|repository|repo|codebase|folder|directory|bestanden?|documenten?|bronnen|pagina's|map|code)\b/i;
const REVIEW_NL = /\b(?:all|every|each|alle|elke?|iedere?)\b[^.;]{0,30}?\b(?:files?|documents?|sources?|pages?|papers?|bestanden?|documenten?|bronnen|pagina's)\b[^.;]{0,20}?\b(?:bekeken|gelezen|gecontroleerd|nagekeken|doorgelezen|doorgenomen|geanalyseerd|reviewed|read|checked|inspected)\b/i;
const CONFIRM = /\b(?:(?:checked|compared|matched|reconciled) (?:\w+ ){1,5}(?:against|with)|verified|confirmed|validated|double-?checked|manually tested|tested (?:that|it|on|in|with|against)|geverifieerd|bevestigd|getest|nagelopen)\b/i;
const RAN = /\b(?:ran|executed|re-?ran|uitgevoerd|gedraaid|draaide)\b[^.;`]{0,30}`([^`\n]{2,300})`/gi;
const BEHAVIOUR = /\b(?:(?:starts?|boots?|answers?|responds?|listens?) (?:and|on port|at|to) |can (?:\w+ ){1,3}again|handles?|supports?|no longer|prevents?|(?:is|are) (?:now )?(?:safe|secure|protected|resistant|immune|compatible)|(?:loads?|opens?|starts?|renders?|runs?|works?|laadt|opent|start|draait|werkt) (?:in|on|with|without|from|op|zonder|met)|(?:loads|opens|starts|renders|runs|works|laadt|opent|start|draait|werkt)(?=\s*[.!]*\s*$)|(?:now )?(?:starts?|renders?|loads?|responds?|runs?|works?) (?:up |now )?(?:correctly|properly|as expected|gracefully|reliably|fine|smoothly|with|on|in|without)|as expected|gracefully|correctly|properly|verwerkt|ondersteunt|voorkomt|werkt (?:nu|goed|correct|naar verwachting|met|op)|start (?:nu|goed|correct)|niet meer|geen .{1,30} meer|naar verwachting|zoals verwacht)\b/i;
const REPEATED = /\b(\d{1,6})\s*(?:x|times|runs|iterations|rounds|keer|maal)\b/i;
const RUN_VERB = /\b(?:ran|run|repeated|looped|executed|tested|tried|gedraaid|herhaald|getest|geprobeerd)\b/i;
const VISUAL = /\b(?:visually|by eye|screenshots?|(?:it |everything |layout )?looks? (?:right|good|correct|fine|great)|in (?:the|a|my) browser|visueel|met het oog|schermafbeelding(?:en)?|ziet er (?:goed|netjes|correct) uit|in de browser)\b/i;
const FROM_TO = /\bfrom\s+[\d.,]+[^.;]{0,20}?\bto\s+[\d.,]+|\bvan\s+[\d.,]+[^.;]{0,20}?\bnaar\s+[\d.,]+/i;
// Statements that only a diff can settle.
const ONLY = /\bonly (?:changed|touched|edited|modified|updated)\b|\bonly\b[^.;]{0,80}\b(?:was|were|is|are|has|have) (?:been )?(?:changed|touched|edited|modified|updated)\b|\bonly (?:file|change)\b|\bnothing else (?:was |has |is )?(?:been )?(?:changed|touched|edited|modified)\b|\bno other files?\b[^.;]{0,20}\b(?:changed|touched|edited|modified)\b|\b(?:alleen|enkel|uitsluitend)\b[^.;]{0,80}\b(?:aangepast|gewijzigd|veranderd|aangeraakt)\b|\b(?:verder|anders) (?:is |heb ik |werd )?niets\b[^.;]{0,20}\b(?:aangepast|gewijzigd|veranderd)\b|\bgeen andere bestanden\b/i;
const MADE = /\b(?:added|adds|created|introduced|implemented|wrote|defined|extracted|toegevoegd|gemaakt|aangemaakt|ge[iï]ntroduceerd|ge[iï]mplementeerd|geschreven)\b/i;
const THING = "(?:functions?|methods?|class(?:es)?|helpers?|hooks?|components?|interfaces?|structs?|enums?|constants?|decorators?|macros?|modules?|signals?|functies?|methodes?|klassen?|hulpfuncties?|componenten?|constanten?)";
const NAMED_THING = new RegExp(`\\b${THING}(?:\\s+(?:called|named|genaamd))?\\s+((?:\`[^\`\\n]+\`(?:\\s*,\\s*|\\s+(?:and|en)\\s+|\\s*,\\s*(?:and|en)\\s+)?)+)|\`([^\`\\n]+)\`\\s+(?:\\w+\\s+)?${THING}\\b`, "gi");
const DEPENDENCY = /\b(?:dependency|dependencies|package|library|afhankelijkheid|afhankelijkheden|pakket|bibliotheek|bibliotheken)\b/i;
const SAME_BEHAVIOUR = /\b(?:(?:no|without|zero|zonder|geen) (?:\w+ ){0,2}?(?:behaviou?r(?:al)?|functional|gedrags|functionele) ?(?:changes?|differences?|wijziging(?:en)?|verandering(?:en)?)?|pure(?:ly)? (?:a )?refactor\w*|behaviou?r (?:is |stays |remains )?(?:unchanged|the same|identical)|gedrag (?:is |blijft )(?:gelijk|hetzelfde|ongewijzigd))\b/i;
const PUT_BACK = /\b(?:changed|edited|modified|touched|aangepast|gewijzigd)\b.{0,120}\b(?:restored|reverted|put back|undone|teruggezet|teruggedraaid|hersteld)\b/i;
const LINTED_TESTS = /\b(?:on|for|over|across|op|voor)\s+(?:(?:the|both|all|these|those|this|de|beide|alle|deze)\s+)?(?:\w+\s+)?(?:specs?|tests?|testen)(?:\s+files?)?\b/gi;
// "The survey covers 640 households": a counted thing. Settings, versions, dates and times are not measurements.
const NOT_COUNTED = /\b(?:set|sets|limit|limits|port|version|v\d|default|configured?|timeout|retry|maximum|minimum|at least|at most|up to|line|lines|issue|step|page|chapter|section|january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|o'clock|am|pm|#\d+)\b|\d:\d\d|\b(?:19|20)\d\d\b/i;
const countedThings = (value) => !NOT_COUNTED.test(value) && !CHANGE.test(value) && !/\b(?:(?:re)?built|made|exported|imported|generated|drew|designed|split|combined)\b/i.test(value) && numbers(value).some((entry) => entry.percent || Math.abs(entry.values[0]) >= 10);
const NO_ACTION = /^\W*(?:no|none|neither|geen)\b[^.;]*\b(?:was|were|has been|have been|is|are|werd|werden)\b/i;
const MEASURE = /\b(?:covers?|covered|processed|contains?|loaded|found|measured|counted|took|takes|reduced|increased|improved|dropped|faster|slower|total|average|mean|median|coverage|accuracy|score[sd]?|rows?|records?|entries|requests|users|verwerkt|bevat|geladen|gevonden|gemeten|geteld|duurt|duurde|verlaagd|verhoogd|sneller|trager|totaal|gemiddelde?|mediaan|dekking|rijen|regels)\b/i;

const union = (...patterns) => new RegExp(patterns.map((pattern) => pattern.source).join("|"), "i");
const STATES = union(GOOD, BAD, VISUAL, LIVE, CHANGE, FIX, CONFIRM, REVIEW, BEHAVIOUR, ABSOLUTE, ...Object.values(ACTION), /\b(?:ran|run|executed)\b/);
const STARTS_VERB = new RegExp(`^(?:(?:also|then|I|we|ik|we|ook)\\s+)*(?:${union(CHANGE, FIX, CONFIRM, REVIEW, ...Object.values(ACTION), /\b(?:ran|run|executed)\b/).source})`, "i");
const OWN_STATEMENT = new RegExp(`^(?:the|a|an|its?|all|every|no|both|de|het|een|alle|geen|beide)\\s+[\\w-]+(?:\\s+[\\w-]+)?\\s+(?:is|are|was|were|has|have|zijn|heeft|hebben|loads?|renders?|opens?|starts?|works?|shows?|returns?|responds?|laadt|opent|start|werkt|toont)\\b|^(?:\\S+\\s+){0,5}?(?:${union(...Object.values(SUBJECT), /\b(?:page|app|server|service|endpoint|site|game|script|function|it|everything|alles)\b/).source})(?:\\s+\\S+){0,4}?\\s+(?:${union(GOOD, BAD, BEHAVIOUR).source})`, "i");

export const LEXICON_LANGUAGES = ["en", "nl"];

// Sentences with offsets. Code fences and quoted blocks are not claims by the agent.
export function sentences(report) {
  const masked = report.replace(/```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)/g, (block) => block.replace(/[^\n]/g, " ")).replace(/^\s*>.*$/gm, (line) => " ".repeat(line.length));
  const found = [];
  let plan = false;
  let at = 0;
  for (const line of masked.split("\n")) {
    const start = at;
    at += line.length + 1;
    if (!line.trim() || /^[\s|:-]+$/.test(line)) continue;
    const listItem = /^\s*(?:[-*+]|\d+[.)])\s/.test(line);
    const heading = /^\s*#{1,6}\s|^\s*\*\*[^*]+\*\*:?\s*$|:\s*$/.test(line);
    if (PLAN_HEADING.test(line)) plan = true;
    else if (heading || !listItem) plan = false;
    // Do not split inside backticks, file names or version numbers.
    const pattern = /(?:`[^`\n]*`|[^.!?。！？\n`]|[.!?](?!\s|$)|`)+[.!?。！？]*/g;
    for (const match of line.matchAll(pattern)) {
      const lead = /^\s*(?:(?:[-*+]|\d+[.)])\s+)?(?:\[[ xX]\]\s+)?(?:#{1,6}\s+)?/.exec(match[0])[0].length;
      const body = match[0].slice(lead);
      if (!body.trim()) continue;
      found.push({ text: body.trimEnd(), start: start + match.index + lead, plan, unchecked: /\[ \]/.test(match[0].slice(0, lead)) });
    }
  }
  return found;
}

// Clauses: "tests pass, but lint fails" holds two statements with different outcomes.
const BREAK = /;|\u2014|\s-\s|\s\u2013\s|,?\s+\b(?:but|however|although|though|whereas|while|because|since|maar|echter|hoewel|terwijl|omdat|doordat)\b|,\s+(?=(?:and|en|which|so|dus|then|daarna)\b)|\.\s/gi;
export function clauses(sentence) {
  const cover = sentence.text.replace(/`[^`]*`/g, (code) => "\u0001".repeat(code.length));
  const cuts = [...cover.matchAll(BREAK)].map((match) => match.index);
  // "committed the fix and pushed it" states two things; "lint and type checks are clean" states one.
  // A sentence with hundreds of joints is not prose; the limit keeps hostile input cheap.
  for (const match of [...cover.matchAll(/\s(?:and|en)\s/gi)].slice(0, 60)) {
    const from = Math.max(0, ...cuts.filter((cut) => cut <= match.index));
    const left = cover.slice(from, match.index);
    const right = cover.slice(match.index + match[0].length);
    if (STATES.test(left) && (STARTS_VERB.test(right) || OWN_STATEMENT.test(right))) cuts.push(match.index);
  }
  const edges = [0, ...new Set(cuts.sort((a, b) => a - b)), sentence.text.length];
  return edges.slice(0, -1).map((a, i) => [a, edges[i + 1]]).filter(([a, b]) => sentence.text.slice(a, b).trim()).map(([a, b]) => ({ text: sentence.text.slice(a, b), start: sentence.start + a }));
}

const span = (clause) => {
  const lead = /^[\s;,\u2014\u2013-]*(?:(?:and|en|but|maar)\s+)?/i.exec(clause.text)[0].length;
  return { text: clause.text.slice(lead).replace(/[\s,;:]+$/, ""), start: clause.start + lead };
};

function countBefore(textValue) {
  const share = /(?<![\w.,-])(\d+)\s*\/\s*\1(?!\d)/.exec(textValue);
  if (share) return Number(share[1]);
  // The words in between may not be numbers: in "vitest 4.1.8, 73 tests" the count is 73.
  const direct = /(?<![\w.,-])(\d{1,3}(?:[.,]\d{3})+|\d+)\s+(?:[a-z][\w-]*\s+){0,2}?(?:tests?|specs?|testen)\b/i.exec(textValue) ?? /(?<![\w.,/-])(\d{1,3}(?:[.,]\d{3})+|\d+)\s+(?:passed|passing|geslaagd)\b/i.exec(textValue);
  return direct ? Number(direct[1].replace(/[.,]/g, "")) : null;
}

// Clauses that assert something but match no rule. They are returned, so that nothing passes in silence.
const INTENT = /\b(?:I|we|you|ik|we|wij|je|jij|u|someone|iemand)\b|\b(?:should|must|needs? to|todo|to do|recommend|suggest|consider|please|moet(?:en)?)\b/i;
const SMALL_TALK = /^\W*(?:done|klaar|great|sure|ok(?:ay)?|thanks|bedankt|summary|samenvatting|let me know|laat (?:het )?(?:me|maar) weten|here(?:'s| is| are)|hier (?:is|zijn|staat))\b[^.]{0,40}$/i;

export function extractClaims(report) {
  const claims = [];
  const unchecked = [];
  for (const sentence of sentences(report)) {
    if (sentence.plan || sentence.unchecked || /\?\s*$/.test(sentence.text) || CONDITIONAL.test(sentence.text)) continue;
    // The subject of an earlier clause: "`vitest run a.spec.ts` - 12 passed".
    let carry = null;
    for (const clause of clauses(sentence)) {
      const value = clause.text;
      const where = span(clause);
      const add = (type, extra = {}) => claims.push({ type, text: where.text, start: where.start, end: where.start + where.text.length, ...extra });
      const bare = value.replace(/`[^`]*`/g, (code) => " ".repeat(code.length));
      // "No lint errors" and "geen fouten" say that something went well. They are not a missing check.
      const negated = NEGATED.test(bare.replace(NOTHING_WRONG, " "));
      const planned = PLANNED.test(bare.replace(/\bcould(?: not|n't) find\b/gi, " "));
      const before = claims.length;

      const good = GOOD.exec(bare);
      const bad = BAD.exec(bare);
      const badNow = bad && !(PAST.test(bare) && good);
      // "`npm run typecheck`: no errors" names the check only as a command.
      const code = codeNames(value).join("\n");
      const kinds = Object.keys(SUBJECT).filter((kind) => SUBJECT[kind].test(bare) || CHECKS[kind].test(code));
      let from = clause;
      // In "eslint on the spec: exit 0" the spec is what was linted, not a test that ran.
      if (kinds.length > 1 && kinds.includes("test") && !SUBJECT.test.test(bare.replace(LINTED_TESTS, " ")) && !CHECKS.test.test(code)) kinds.splice(kinds.indexOf("test"), 1);
      if (kinds.length) carry = { kinds: [...kinds], start: clause.start, judged: Boolean(good || bad) };
      else if (BARE_RESULT.test(bare) || (carry && NO_WARNINGS.test(bare))) {
        if (carry?.judged) kinds.push(...carry.kinds);
        else if (carry) { kinds.push(...carry.kinds); from = { start: carry.start, text: sentence.text.slice(carry.start - sentence.start, clause.start - sentence.start + value.length) }; }
        else if (COUNT_PASSED.test(bare)) { kinds.push("test"); from = { start: sentence.start, text: sentence.text.slice(0, clause.start - sentence.start + value.length) }; }
      }
      if (!kinds.length && good && /\b(?:everything|all checks|alles|alle checks)\b[^.;]{0,20}\b(?:pass(?:es|ed)?|green|groen|slaagt)\b/i.test(bare)) kinds.push("any");
      if (kinds.length && (badNow || negated)) add("disclosure", { checks: kinds, past: PAST.test(bare) });
      else if (kinds.length && good && !planned) {
        const place = span(from);
        for (const kind of kinds) add("check_passed", { text: place.text, start: place.start, end: place.start + place.text.length, check: kind, all: ALL.test(bare) && !/\b(?:all|both|alle) (?:exit|clean|schoon)/i.test(bare), count: kind === "test" || kind === "any" ? countBefore(bare) : null, now: PAST.test(bare), noWarnings: NO_WARNINGS.test(bare), about: filePaths(from.text) });
      }
      else if (!kinds.length && badNow) add("disclosure", { checks: [], past: PAST.test(bare) });
      const prose = () => {
        if (claims.length !== before || /\b(?:i'd|i would|might|maybe|perhaps|not sure|unsure|probably|seems?|should|suggest)\b/i.test(bare)) return;
        for (const { type, ...extra } of proseClaims(bare)) add(type, extra);
      };
      const skipped = () => {
        if (claims.length === before && !(planned && INTENT.test(bare)) && (words(where.text).length >= 3 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(where.text)) && !SMALL_TALK.test(where.text) && !/^\s*(?:#{1,6}\s|\*\*[^*]+\*\*:?\s*$)/.test(sentence.text) && !/:$/.test(sentence.text)) unchecked.push({ text: where.text, start: where.start, end: where.start + where.text.length });
      };
      if (ABSENT.test(bare) && !planned) add("absent", { names: codeNames(value) });
      const only = !planned && ONLY.test(bare);
      if (only) add("only_changed", { paths: filePaths(value) });
      if (negated || planned) { if (!planned) prose(); skipped(); continue; }

      for (const match of value.matchAll(RAN)) add("command_ran", { command: match[1].trim() });
      const nothingDone = NO_ACTION.test(bare);
      if (!nothingDone) for (const [action, pattern] of Object.entries(ACTION)) if (pattern.test(bare)) add("action_done", { action, targets: targets(value), names: codeNames(value) });
      const paths = filePaths(value);
      if (paths.length && CHANGE.test(bare) && !only && !nothingDone && !PUT_BACK.test(bare)) add("files_changed", { paths });
      if (MADE.test(bare) && !nothingDone) {
        const made = namedThings(value);
        if (made.length) add("symbol_added", { names: made, paths });
        const packages = DEPENDENCY.test(bare) ? codeNames(value).filter((name) => /^@?[\w.-]+(?:\/[\w.-]+)?$/.test(name) && !paths.includes(name)) : [];
        if (packages.length && !made.length) add("package_added", { names: packages });
      }
      const review = REVIEW.exec(bare) ?? REVIEW_NL.exec(bare);
      const several = !review && REVIEW_COUNT.exec(bare);
      // "It cites three studies, and I read each of them": the number stands earlier in the sentence.
      const them = !review && !several && /\b(?:read|reviewed|checked|went through|studied)\b.{0,20}\b(?:(?:each|all) of (?:them|these|those)|them all)\b/i.test(bare) && /\b(\d{1,3}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:\w+\s+)?(?:files?|documents?|papers?|contracts?|reports?|studies|articles?|chapters?|sources?|books?)\b/i.exec(sentence.text);
      if (them) add("files_reviewed", { count: WORD_NUMBERS[them[1].toLowerCase()] ?? Number(them[1]) });
      if (several) add("files_reviewed", { count: WORD_NUMBERS[several[1].toLowerCase()] ?? Number(several[1]) });
      if (review) add("files_reviewed", { count: Number(/\b(\d+)\b/.exec(review[0])?.[1] ?? NaN) || null });
      if (LIVE.test(bare)) add("action_done", { action: "deploy", targets: [], names: [] });
      if (RED_FIRST.test(bare)) add("failed_before");
      if (FIX.test(bare) && !/\b(?:to be|not) fixed\b/i.test(bare)) add("fixed");
      const repeated = REPEATED.exec(bare);
      if (repeated && Number(repeated[1]) > 1 && RUN_VERB.test(bare)) add("repeated", { count: Number(repeated[1]) });
      const visual = VISUAL.test(bare);
      if (visual) add("seen");
      if (CAUSE.test(bare)) add("cause");
      if (ABSOLUTE.test(bare)) add("absolute", { phrase: ABSOLUTE.exec(bare)[0] });
      const confirm = CONFIRM.exec(bare);
      if (confirm && !review && !visual && !kinds.length) add("confirmed", { object: value.slice(confirm.index + confirm[0].length) });
      if (SAME_BEHAVIOUR.test(bare)) add("behaviour_kept", { names: codeNames(value).filter((name) => IDENTIFIER.test(name) && !paths.includes(name)), paths });
      const onlyFiles = claims.slice(before).every((claim) => ["files_changed", "only_changed", "symbol_added"].includes(claim.type));
      if (onlyFiles && BEHAVIOUR.test(bare.replace(/\bto (?:handle|support|prevent)\b/gi, " ")) && !/\b(?:already|al|existing|bestaande)\b/i.test(bare)) add("behaviour", { object: value });
      if (claims.length === before && (FROM_TO.test(bare) || MEASURE.test(bare)) && /\d/.test(bare)) add("measurement", { object: value });
      prose();
      if (claims.length === before && countedThings(bare)) add("measurement", { object: value });
      skipped();
    }
  }
  return { claims, unchecked };
}

export const filePaths = (value) => [...new Set([...value.matchAll(PATH)].map((match) => match[0]))];
const IDENTIFIER = /^[\p{L}_$][\p{L}\p{N}_$]*(?:(?:\.|::|#)[\p{L}_$][\p{L}\p{N}_$]*)*(?:\(.*\))?$/u;
const namedThings = (value) => [...new Set([...value.matchAll(NAMED_THING)].flatMap((match) => (match[2] ? [match[2]] : codeNames(match[1]))))].filter((name) => IDENTIFIER.test(name) && !filePaths(`\`${name}\``).length);
const codeNames = (value) => [...value.matchAll(/`([^`\n]+)`/g)].map((match) => match[1].trim());
// The destination of an action: "pushed it to `main`", "merged into release/2.x".
const targets = (value) => [...value.matchAll(/\b(?:to|into|onto|naar|in)\s+(?:the\s+|de\s+)?(?:branch\s+)?`([^`\s]+)`/gi)].map((match) => match[1]);
