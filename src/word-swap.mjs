import { words } from "./text.mjs";

// Two sentences that are the same except for one place. What stands there decides: another number, colour or weekday
// excludes the first; a synonym does not; for other words nobody can tell without knowing them.
const list = (value) => value.split(" ");
const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, "\u00e9\u00e9n": 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, negen: 9, tien: 10, elf: 11, twaalf: 12, dertien: 13, veertien: 14, vijftien: 15, twintig: 20, dertig: 30, veertig: 40, vijftig: 50, honderd: 100, duizend: 1000, dozen: 12, dozijn: 12 };
const ORDER = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30, fortieth: 40, fiftieth: 50, hundredth: 100, eerste: 1, tweede: 2, derde: 3, vierde: 4, vijfde: 5, zesde: 6, zevende: 7, achtste: 8, negende: 9, tiende: 10 };
// Of each list, one thing is only one of them at a time.
const CLASSES = {
  colour: list("red blue green yellow orange purple pink brown black white grey gray beige violet turquoise silver golden rood rode blauw blauwe groen groene geel gele oranje paars paarse roze bruin bruine zwart zwarte wit witte grijs grijze"),
  weekday: list("monday tuesday wednesday thursday friday saturday sunday maandag dinsdag woensdag donderdag vrijdag zaterdag zondag"),
  month: list("january february march april june july august september october november december januari februari maart mei juni juli augustus oktober"),
  season: list("spring summer autumn fall winter lente zomer herfst"), direction: list("north south east west northern southern eastern western left right noord zuid oost west links rechts"),
  continent: list("africa asia europe america australia antarctica"), planet: list("mercury venus mars jupiter saturn uranus neptune"),
  country: list("argentina australia austria bangladesh belgium brazil bulgaria canada chile china colombia croatia cuba denmark egypt england ethiopia finland france germany ghana greece hungary iceland india indonesia iran iraq ireland israel italy jamaica japan jordan kenya korea kuwait lebanon libya luxembourg malaysia mexico morocco nepal netherlands nigeria norway pakistan peru philippines poland portugal romania russia scotland serbia singapore slovakia slovenia somalia spain sudan sweden switzerland syria taiwan thailand tunisia turkey uganda ukraine uruguay venezuela vietnam wales yemen zimbabwe nederland belgi\u00eb duitsland frankrijk engeland spanje itali\u00eb"),
  nationality: list("american argentinian australian austrian belgian brazilian british bulgarian canadian chilean chinese colombian croatian cuban danish dutch egyptian english ethiopian finnish french german ghanaian greek hungarian icelandic indian indonesian iranian iraqi irish israeli italian jamaican japanese kenyan korean lebanese libyan malaysian mexican moroccan nepali nigerian norwegian pakistani peruvian philippine polish portuguese romanian russian scottish serbian singaporean slovak somali spanish sudanese swedish swiss syrian taiwanese thai tunisian turkish ukrainian venezuelan vietnamese welsh"),
  material: list("wood wooden metal plastic glass stone concrete leather cotton wool silk paper steel iron copper bronze silver gold golden brick rubber ceramic marble aluminium aluminum houten metalen plastic glazen stenen betonnen leren"),
};
// Words on the two sides of one | exclude each other. Words on one side are near enough in meaning.
const OPPOSITE = `start starts started starting begin begins began beginning | finish finishes finished finishing stop stops stopped stopping end ends ended ending
small little tiny minor smaller | big large huge great enormous giant bigger larger ; young younger | old elderly older ; happy glad cheerful | sad unhappy angry unwilling miserable
near nearby close | far distant ; bright light | dark dull dim ; love loves loved like likes liked enjoy enjoys enjoyed | hate hates hated dislike dislikes disliked
man men gentleman | woman women lady ; boy boys | girl girls ; father dad | mother mom ; son sons | daughter daughters ; brother brothers | sister sisters ; husband | wife ; king | queen
sun sunlit sun-lit sunny | moon moonlit moon-lit ; including with | excluding without except ; inside indoors in indoor | outside outdoors outdoor ; hot warm warmer hotter | cold cool colder cooler
front | back rear ; top upper | bottom lower ; above over | below under beneath underneath ; day daytime morning | night nighttime evening ; fast quick quickly | slow slowly ; high tall higher | low short lower
full crowded | empty deserted ; open opened opens | closed shut closes ; clean cleaned | dirty filthy ; dry | wet soaked ; hard difficult tough harder | easy simple easier ; strong stronger | weak weaker
rich wealthy | poor ; heavy heavier | light lighter ; loud noisy | quiet silent ; early earlier | late later ; long longer | short shorter ; wide broad | narrow ; thick | thin ; new modern | old ancient
enter enters entered entering | leave leaves left leaving exit exits exited ; arrive arrives arrived arriving | depart departs departed departing leave leaves left leaving ; buy buys bought buying | sell sells sold selling
win wins won winning | lose loses lost losing ; push pushes pushed pushing | pull pulls pulled pulling ; stand stands standing stood | sit sits sitting sat lie lies lying ; awake | asleep sleeping ; alive living | dead
rise rises rose rising risen increase increases increased increasing grow grows grew growing | fall falls fell falling fallen decrease decreases decreased decreasing shrink shrinks shrank shrinking drop drops dropped
succeed succeeds succeeded success passed passes pass | fail fails failed failure ; accept accepts accepted approve approves approved | reject rejects rejected refuse refuses refused ; safe | unsafe dangerous
allow allows allowed permit permits permitted | forbid forbids forbade forbidden prohibit prohibits prohibited ban bans banned ; always | never ; everyone everybody | nobody ; many most | few ; much | little ; more | less fewer
beautiful pretty | ugly ; good better best | bad worse worst poor ; right correct true | wrong incorrect false ; public | private ; present | absent ; before | after ; on | off ; up upstairs | down downstairs
klein kleine kleiner | groot grote groter ; jong jonge | oud oude ; hoog hoge hoger | laag lage lager ; warm warme | koud koude ; open | dicht gesloten ; snel snelle sneller | langzaam langzame traag trage trager
goed goede beter | slecht slechte slechter ; meer | minder ; binnen | buiten ; begint begon | eindigt eindigde stopt stopte ; veilig | onveilig gevaarlijk ; iedereen | niemand ; steeg stijgt gestegen | daalde daalt gedaald`
  .split(/[;\n]/).map((line) => line.split("|").map((side) => list(side.trim()))).filter((pair) => pair.length === 2);

const number = (word) => (Object.hasOwn(UNITS, word) ? ["amount", UNITS[word]] : Object.hasOwn(ORDER, word) ? ["order", ORDER[word]] : /^\d+(?:st|nd|rd|th|e|de|ste)$/.test(word) ? ["order", parseInt(word, 10)] : /^\d+(?:[.,]\d+)*$/.test(word) ? ["amount", Number(word.replace(/,/g, ""))] : null);

const ARTICLE = /^(?:the|a|an|this|that|our|my|de|het|een|dit|deze|dat|die|onze|mijn)$/;
const PEOPLE = /^(?:man|men|gentleman|woman|women|lady|boys?|girls?|father|dad|mother|mom|sons?|daughters?|brothers?|sisters?|husband|wife|king|queen)$/;
// "Step 3 is done" and "step 4 is done": the number is a name here.
const LABEL = /^(?:step|test|case|page|room|version|chapter|figure|table|line|item|task|phase|part|section|number|no|nr|issue|pr|day|week|year|level|group|sample|run|round|stap|pagina|kamer|versie|hoofdstuk|figuur|tabel|regel|taak|fase|deel|dag|jaar|groep|ronde|nummer)$/;
export const labelled = (value) => value.replace(/\b(\p{L}+)[ #-]+(\d[\d.]*)/gu, (all, word, digits) => (LABEL.test(word.toLowerCase()) ? `${word}_${digits}` : all));
// null when the sentences differ in more than one place, or not at all.
export function wordSwap(a, b) {
  const [left, right] = [a, b].map((value) => words(value.replace(/\bno one\b/gi, "nobody").replace(/\bfar away(?: from)?\b/gi, "far")));
  let start = 0;
  while (start < left.length && start < right.length && left[start] === right[start]) start += 1;
  let end = 0;
  while (end < left.length - start && end < right.length - start && left.at(-1 - end) === right.at(-1 - end)) end += 1;
  const [x, y] = [left.slice(start, left.length - end), right.slice(start, right.length - end)];
  // Two words that both change, as in "Sunday open" and "Monday closed", are two differences.
  if (!x.length || !y.length || x.length > 2 || y.length > 2 || (x.length === 2 && y.length === 2) || start + end < 3) return null;
  const [from, to] = [x.join(" "), y.join(" ")];
  // "Belgium exports steel" and "France exports steel": another subject, so both can be true.
  const subject = start === 0 || (start === 1 && ARTICLE.test(left[0]));
  const otherSubject = { kind: "another_subject", detail: `"${from}" against "${to}"`, unsure: true };
  if (x.length === 1 && y.length === 1) {
    const [m, n] = [number(from), number(to)];
    if (m && n) return m[0] !== n[0] || m[1] === n[1] || (m[0] === "amount" && LABEL.test(left[start - 1] ?? "")) ? null : m[0] === "order" && subject ? otherSubject : { kind: "other_number", detail: `${from} against ${to}` };
    for (const [name, members] of Object.entries(CLASSES)) if (members.includes(from) && members.includes(to)) return same(from, to) ? null : subject ? otherSubject : { kind: "other_value", detail: `Another ${name}: "${from}" against "${to}"` };
  }
  for (const [one, other] of OPPOSITE) for (const [p, q] of [[x, y], [y, x]]) if (p.some((word) => one.includes(word)) && q.some((word) => other.includes(word)) && !p.some((word) => other.includes(word)) && !q.some((word) => one.includes(word))) return subject && PEOPLE.test(from) ? otherSubject : { kind: "opposite_words", detail: `"${from}" against "${to}"` };
  // The same word in another form, or a small word, changes little.
  const root = (word) => word.replace(/(?:ing|ed|es|s|en|e)$/, "");
  if (x.every((word) => y.some((other) => root(other) === root(word))) || [...x, ...y].every((word) => word.length <= 3)) return null;
  return { kind: "one_place_differs", detail: `"${from}" against "${to}"`, unsure: true };
}
const SAME = [["grey", "gray"], ["rood", "rode", "red"], ["blauw", "blauwe", "blue"], ["groen", "groene", "green"], ["geel", "gele", "yellow"], ["paars", "paarse", "purple", "violet"], ["bruin", "bruine", "brown"], ["zwart", "zwarte", "black"], ["wit", "witte", "white"], ["grijs", "grijze", "grey"], ["autumn", "fall", "herfst"], ["aluminium", "aluminum"], ["gold", "golden"], ["wood", "wooden", "houten"], ["glass", "glazen"], ["stone", "stenen"], ["concrete", "betonnen"], ["metal", "metalen"], ["leather", "leren"], ["north", "northern", "noord"], ["south", "southern", "zuid"], ["east", "eastern", "oost"], ["west", "western"]];
const same = (a, b) => SAME.some((group) => group.includes(a) && group.includes(b));
