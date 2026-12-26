import { counterfactual, creativeError, experimentDesign, ideaRecovery, negativeResult, opportunityRank, prototypePlan, recombine, replicatePlan, researchCompare, researchGap } from "./idea-tools.mjs";
import { bool, choice, id, integer, json, list, number, object, text } from "./schema.mjs";

const word = text(200);
const value = number(-1e15, 1e15);
const share = number(0, 1);
const setup = json("Names with values, for example {\"cache\": \"on\", \"size\": 40}.");

export const ideaDefinitions = [
  { name: "hf_recombine", title: "Combine parts into something new",
    description: "Find chains of existing parts that together give what you want: what one part gives is what the next one needs. Shows complete chains, chains with one missing link, and the limits that add up. Parts can come from different fields.",
    schema: object({ parts: list(object({ id: id(), does: text(500), needs: list(word, 0, 10), gives: list(word, 1, 10), domain: word, limit: text(500) }, ["id", "needs", "gives"]), 1, 60), have: list(word, 0, 50, "What is already there."), want: word, maxParts: integer(1, 6, "Default 4.") }, ["parts", "want"]), run: recombine },
  { name: "hf_counterfactual", title: "What would it take?",
    description: "Work out what would have to change to make something possible. Orders the conditions that do not hold yet, and shows blockers that cannot change, what must be found out first, and the known effort.",
    schema: object({ goal: text(1000), conditions: list(object({ id: id(), text: text(1000), holds: choice(["yes", "no", "unknown"]), canChange: bool("false when nobody can change this."), after: list(id(), 0, 20, "Conditions that must hold first."), effort: number(0, 1e9, "One unit for all.") }, ["id", "text", "holds"]), 1, 100) }), run: counterfactual },
  { name: "hf_creative_error", title: "Take an invented name apart",
    description: "See which existing things an invented name mixes, and which word is new. Gives questions to find out whether the mix is useful. The invented thing itself stays non-existent.",
    schema: object({ mistake: object({ name: text(300), purpose: text(500) }, ["name"]), concepts: list(object({ name: text(300), description: text(1000) }, ["name"]), 1, 1000) }), run: creativeError },
  { name: "hf_opportunity_rank", title: "Rank ideas",
    description: "Put ideas in order by value, confidence, effort and risk, with a range for how sure that order is. Keeps blocked ideas and ideas that no user asked for apart, and names ideas that another one beats on every point.",
    schema: object({ ideas: list(object({ id: id(), value: number(0, 1e6), effort: number(0.001, 1e6), confidence: share, risk: share, blockers: list(text(300), 0, 20), askedByUsers: bool("Real people asked for it or tried to do it."), seenInSessions: integer(0, 1e6, "Sessions in which agents expected it.") }, ["id", "value", "effort"]), 1, 100) }), run: opportunityRank },
  { name: "hf_prototype_plan", title: "Turn an idea into a plan",
    description: "Turn an idea into a short plan for the smallest version: problem, expectation, parts, acceptance criteria, cases that must work and cases that must be refused, counterevidence, stop rules and limits. Asks for what is missing. Builds nothing and gives no permission.",
    schema: object({ idea: object({ id: id(), title: text(200), kind: choice(["feature", "tool", "function", "package", "process", "product", "other"]), fromMistake: text(500, "The false statement it came from."), problem: text(1000), hypothesis: text(1000), design: list(text(500), 0, 30), acceptance: list(text(500), 0, 20), tests: list(object({ text: text(500), kind: choice(["must_work", "must_fail"]) }), 0, 40), counterevidence: list(text(500), 0, 20), stopRules: list(text(500), 0, 20), maxDays: number(0, 10000), maxCost: number(0, 1e12) }, ["id", "title"]) }), run: prototypePlan },
  { name: "hf_idea_recovery", title: "Can a rejected idea be reopened?",
    description: "Compare the reasons for which ideas were turned down with how things are now. Shows which ideas can be tested again, which change still has to be shown, and which obstacle blocks most ideas.",
    schema: object({ rejected: list(object({ id: id(), text: text(1000), because: list(id(), 1, 20) }, ["id", "because"]), 1, 200), conditions: list(object({ id: id(), text: text(1000, "The reason, as it was then."), now: choice(["still_there", "solved", "unknown"]), evidence: text(500, "What shows that it is solved.") }, ["id", "text", "now"]), 1, 200) }), run: ideaRecovery },
  { name: "hf_experiment_design", title: "Design an experiment",
    description: "Design a comparison that somebody else can repeat: control group, number of runs per group, an order made by chance from a seed, expectation, success and stop rules, and what to keep the same. Calculates how many runs an effect of your size needs, and what you miss with fewer. Runs nothing.",
    schema: object({ id: id(), hypothesis: text(1000), groups: list(word, 1, 8, "The first is the control group."), outcome: object({ name: word, unit: text(50), better: choice(["higher", "lower"]) }), smallestEffect: number(1e-12, 1e15, "The smallest difference that would matter to you. For a share: 0.05 is five points."), baseline: object({ spread: number(1e-12, 1e15, "Standard deviation of a measured value."), share: number(0.0001, 0.9999, "Share that says yes now, for a yes-or-no outcome.") }, []), power: number(0.5, 0.99, "Chance to find the effect if it is there. Default 0.8."), falseAlarm: number(0.0001, 0.2, "Default 0.05."), maxPerGroup: integer(2, 1e7), confounders: list(object({ name: word, handledBy: text(300) }, ["name"]), 0, 20), seed: text(100), observer: id() }, ["id", "hypothesis", "groups", "outcome", "smallestEffect", "baseline"]), run: experimentDesign },
  { name: "hf_research_gap", title: "Map what is known and unknown",
    description: "Sort questions into supported so far, contested, thin (one origin), against so far and unknown, and rank them by importance and by how many other questions rest on them.",
    schema: object({ questions: list(object({ id: id(), text: text(1000), for: integer(0, 1e6, "Results for it."), against: integer(0, 1e6), origins: integer(0, 1e6, "Separate origins of those results."), importance: number(0.01, 100), needs: list(id(), 0, 20, "Questions that must be answered first.") }, ["id", "for", "against"]), 1, 200) }), run: researchGap },
  { name: "hf_negative_result", title: "Learn from what failed",
    description: "Find what failed attempts have in common that successes do not, attempts that were repeated without a change, and whether a planned attempt has failed before.",
    schema: object({ attempts: list(object({ id: id(), setup, outcome: choice(["worked", "failed", "unclear"]), reason: text(1000) }, ["id", "setup", "outcome"]), 1, 500), planned: setup }, ["attempts"]), run: negativeResult },
  { name: "hf_replicate_plan", title: "Repeat a result",
    description: "Check whether a result is described well enough to repeat, set the margin within which it counts as the same, and compare the repeat with the original.",
    schema: object({ original: object({ id: id(), procedure: text(4000), parameters: setup, environment: setup, inputDigest: text(200), value, unit: text(50), spread: number(0, 1e15), repeats: integer(1, 1e9), tolerance: number(0, 1e15), observer: id() }, ["id", "value", "unit"]), result: object({ value, unit: text(50), repeats: integer(1, 1e9), parameters: setup, observer: id() }, ["value", "unit"]) }, ["original"]), run: replicatePlan },
  { name: "hf_research_compare", title: "Compare studies",
    description: "Compare results that answer the same question with the same measure. Shows which ones lie outside each other's margin, which difference in method fits that split, and whether they share data. Names no winner.",
    schema: object({ studies: list(object({ id: id(), question: text(500), measure: word, unit: text(50), value, spread: number(0, 1e15), n: integer(1, 1e12), margin: number(0, 1e15, "Half the width of the interval, if you know it."), data: text(200, "Name of the data set."), traits: json("Differences in method, for example {\"season\": \"winter\"}.") }, ["id", "question", "measure", "unit", "value"]), 2, 100) }), run: researchCompare },
];
