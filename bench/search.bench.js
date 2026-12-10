// Compares SearchService with a linear scan over the same records.
//
//   npm run bench                 100,000 records
//   npm run bench -- 250000       any other size
//
// The records are generated from a fixed seed, so every run searches the same
// data. Word frequencies follow a skewed distribution, as in real text: a few
// words are everywhere and most are rare.

import { performance } from "node:perf_hooks";
import { SearchService } from "../src/core/SearchService.js";

const RECORDS = Number(process.argv[2]) || 100_000;
const VOCABULARY = 20_000;
const RUNS = 25;

// mulberry32: small, fast, seedable.
function random(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = random(42);
const SYLLABLES = "ka lo mi ne su ta ri vo be da fe gu hi jo pa qu ra se ti zo".split(" ");

const words = [];
const seen = new Set();
while (words.length < VOCABULARY) {
  const length = 2 + Math.floor(rand() * 3);
  let word = "";
  for (let i = 0; i < length; i++) {
    word += SYLLABLES[Math.floor(rand() * SYLLABLES.length)];
  }
  if (!seen.has(word)) {
    seen.add(word);
    words.push(word);
  }
}

// Rank 0 is the most common word.
const pick = () => words[Math.floor(VOCABULARY * rand() ** 3)];
const sentence = (min, max) =>
  Array.from({ length: min + Math.floor(rand() * (max - min)) }, pick).join(" ");

const data = Array.from({ length: RECORDS }, (_, id) => ({
  id,
  title: sentence(4, 8),
  body: sentence(20, 40),
}));

const mostCommon = words[0];
// A mid-frequency word long enough to tolerate typos, with one letter changed.
const typoTarget = words.slice(1_000).find((word) => word.length >= 8);
const typo = (word) => word.slice(0, 4) + (word[4] === "x" ? "y" : "x") + word.slice(5);

const QUERIES = [
  ["prefix of the most common word", mostCommon.slice(0, 3)],
  ["most common word", mostCommon],
  ["mid-frequency word", words[2_000]],
  ["rare word", words[15_000]],
  ["two words", `${words[50]} ${words[400]}`],
  ["one typo", typo(typoTarget)],
];

// The baseline most code starts with: lowercase every record once, then check
// each one for every term. It only filters: no ranking, no typo tolerance,
// and it matches anywhere inside a word rather than at the start.
const haystacks = data.map(({ title, body }) => `${title} ${body}`.toLowerCase());
const linearScan = (query) => {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = [];
  for (let i = 0; i < haystacks.length; i++) {
    if (terms.every((term) => haystacks[i].includes(term))) found.push(i);
  }
  return found;
};

function median(fn) {
  for (let i = 0; i < 3; i++) fn();
  const times = [];
  for (let i = 0; i < RUNS; i++) {
    const start = performance.now();
    fn();
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  return times[Math.floor(times.length / 2)];
}

const ms = (value) => `${value < 10 ? value.toFixed(2) : value.toFixed(0)} ms`;

const buildStart = performance.now();
const service = new SearchService(data, { fields: ["title", "body"] });
const buildTime = performance.now() - buildStart;

console.log(
  `${RECORDS.toLocaleString("en")} records, ${VOCABULARY.toLocaleString("en")}-word vocabulary, ` +
    `median of ${RUNS} runs, Node ${process.version}`
);
console.log(`Index built in ${ms(buildTime)}\n`);

const rows = QUERIES.map(([label, query]) => {
  const trieResults = service.search(query).results.length;
  const scanResults = linearScan(query).length;
  return {
    query: `${label} ("${query}")`,
    trie: ms(median(() => service.search(query))),
    "trie results": trieResults,
    "linear scan": ms(median(() => linearScan(query))),
    "scan results": scanResults,
  };
});

console.table(rows);
console.log(
  "\nTrie: match every term, score and sort. Linear scan: substring filter only."
);
