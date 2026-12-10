import { markWords, sanitizeWords, wordToChars } from "./utils.js";

const SUGGESTION_LIMIT = 10;

// How well an indexed word matches a query term: a word typed in full beats a
// completion of it, which beats a word found only after correcting a typo.
export const WEIGHT = { exact: 3, prefix: 2, fuzzy: 1 };

// How many typos a term tolerates. Short terms get none: one edit away from
// "cat" covers far too much of the vocabulary to be useful.
export function maxTypos(term) {
  if (term.length >= 8) return 2;
  if (term.length >= 4) return 1;
  return 0;
}

// Every trie node is an object keyed by single characters; a node that ends a
// word also holds `values` and `counts`, which are never single characters.
const isChild = (key) => key !== "values" && key !== "counts";

const noResults = () => ({ suggestions: [], results: [], matches: new Set() });

// Ranks the items that matched every term: highest score first, ties in data
// order. Scores are small integers, so after putting the items in data order
// this is a counting sort, linear where a comparison sort of a common word's
// tens of thousands of results is not.
function rankResults(items, scores) {
  const sorted = Uint32Array.from(items);
  // Each word's items are already in data order, so a term that matched one
  // word needs no sort.
  if (sorted.some((index, i) => i > 0 && index < sorted[i - 1])) {
    sorted.sort();
  }

  let max = 0;

  for (const index of sorted) {
    max = Math.max(max, scores[index]);
  }

  // Where each score's run of results starts, the highest score first.
  const starts = new Uint32Array(max + 2);
  for (const index of sorted) {
    starts[max - scores[index] + 1]++;
  }
  for (let score = 1; score < starts.length; score++) {
    starts[score] += starts[score - 1];
  }

  const results = new Array(sorted.length);
  for (const index of sorted) {
    results[starts[max - scores[index]]++] = { index, score: scores[index] };
  }

  return results;
}

export class SearchService {
  #root = {};

  constructor(data = [], options = {}) {
    this.data = options.data || data;
    this.fields = options.fields || [];
    this.regex = options.regex || {
      split: /\s/g,
      replace: /[\p{P}\p{S}]/gu,
    };
    this.min = options.min || 3;

    this.#addData();
  }

  // A word's node keeps the items it appears in (`values`, ascending) and how
  // often it appears in each (`counts`, same order). Items are indexed in
  // order, so a repeat in the same item is always the last entry: no scan.
  #addWord(word, index) {
    let node = this.#root;

    for (const char of wordToChars(word)) {
      node[char] = node[char] || {};
      node = node[char];
    }

    node.values = node.values || [];
    node.counts = node.counts || [];

    const last = node.values.length - 1;

    if (node.values[last] === index) {
      node.counts[last]++;
    } else {
      node.values.push(index);
      node.counts.push(1);
    }
  }

  #addData() {
    this.data.forEach((item, index) => {
      this.fields.forEach((field) => {
        const fieldValue = item[field];
        if (!fieldValue) {
          return;
        }

        this.#terms(fieldValue).forEach((word) => {
          if (word.length >= this.min) {
            this.#addWord(word, index);
          }
        });
      });
    });
  }

  #terms(text) {
    return sanitizeWords(text, this.regex.replace, this.regex.split);
  }

  #findNode(term) {
    let node = this.#root;

    for (const char of wordToChars(term)) {
      node = node[char];
      if (!node) {
        return undefined;
      }
    }

    return node;
  }

  // Every word ending at or below `node`, mapped to its node.
  #collect(node, word, found = new Map()) {
    if (node.values) {
      found.set(word, node);
    }

    for (const key in node) {
      if (isChild(key)) {
        this.#collect(node[key], word + key, found);
      }
    }

    return found;
  }

  // Words that start with something at most `typos` edits from `term`. One
  // walk down the trie, carrying a row of the Levenshtein table per node: a
  // node whose last entry is within `typos` matches with its whole subtree,
  // and a branch is dropped once every entry in its row is over `typos`.
  #collectFuzzy(term, typos) {
    const chars = wordToChars(term);
    const found = new Map();

    const walk = (node, word, previous) => {
      for (const key in node) {
        if (!isChild(key)) {
          continue;
        }

        const row = [previous[0] + 1];
        for (let i = 1; i <= chars.length; i++) {
          row[i] = Math.min(
            row[i - 1] + 1,
            previous[i] + 1,
            previous[i - 1] + (chars[i - 1] === key ? 0 : 1)
          );
        }

        if (row[chars.length] <= typos) {
          this.#collect(node[key], word + key, found);
        } else if (Math.min(...row) <= typos) {
          walk(node[key], word + key, row);
        }
      }
    };

    walk(
      this.#root,
      "",
      Array.from({ length: chars.length + 1 }, (_, i) => i)
    );

    return found;
  }

  // The indexed words a term stands for, each with how well it matches. Typo
  // correction is a fallback: it runs only when nothing starts with the term.
  #lookup(term) {
    const matches = new Map();
    const node = this.#findNode(term);

    if (node) {
      for (const [word, wordNode] of this.#collect(node, term)) {
        const weight = word === term ? WEIGHT.exact : WEIGHT.prefix;
        matches.set(word, { node: wordNode, weight });
      }
      return matches;
    }

    const typos = maxTypos(term);
    if (typos === 0) {
      return matches;
    }

    for (const [word, wordNode] of this.#collectFuzzy(term, typos)) {
      matches.set(word, { node: wordNode, weight: WEIGHT.fuzzy });
    }

    return matches;
  }

  // Completions of the last term, best match first, then the most common.
  // Earlier terms are kept, so picking one replaces the whole query.
  #suggestions(terms, lookup) {
    const before = terms.slice(0, -1).join(" ");

    return Array.from(lookup)
      .sort(
        ([, a], [, b]) =>
          b.weight - a.weight || b.node.values.length - a.node.values.length
      )
      .slice(0, SUGGESTION_LIMIT)
      .map(([word]) => (before ? `${before} ${word}` : word));
  }

  // Completions for the word being typed, without ranking any results.
  suggest(query) {
    const terms = this.#terms(query);
    const last = terms[terms.length - 1];

    if (!last || last.length < this.min) {
      return [];
    }

    return this.#suggestions(terms, this.#lookup(last));
  }

  // Items that match every term (shorter terms than `min` are never indexed,
  // so they are skipped), best first. An item scores each matching word's
  // weight times the number of times the word occurs in it.
  search(query) {
    const terms = this.#terms(query);
    const lookups = new Map(
      terms
        .filter((term) => term.length >= this.min)
        .map((term) => [term, this.#lookup(term)])
    );

    if (!lookups.size) {
      return noResults();
    }

    const last = terms[terms.length - 1];
    const suggestions = lookups.has(last)
      ? this.#suggestions(terms, lookups.get(last))
      : [];

    // Per item: how many terms it has matched so far, and its score. Arrays
    // indexed by item stay fast when a common word matches most of the data,
    // where a Map of scores spends most of its time hashing.
    const size = this.data.length;
    const matched = new Uint16Array(size);
    const scores = new Uint32Array(size);
    const matches = new Set();
    let term = 0;
    let items = [];

    for (const lookup of lookups.values()) {
      // Items that have matched every term up to and including this one.
      const advanced = [];

      for (const [word, { node, weight }] of lookup) {
        matches.add(word);
        const { values, counts } = node;

        for (let i = 0; i < values.length; i++) {
          const index = values[i];

          if (matched[index] === term) {
            // First word of this term found in an item that matched all the
            // earlier terms.
            matched[index] = term + 1;
            advanced.push(index);
          } else if (matched[index] !== term + 1) {
            // Missed an earlier term: out.
            continue;
          }

          scores[index] += weight * counts[i];
        }
      }

      term++;
      items = advanced;
      if (!items.length) {
        break;
      }
    }

    return { suggestions, results: rankResults(items, scores), matches };
  }

  // Splits text into plain and matched segments for the words a search
  // matched, using the same rules that built the index.
  highlight(text, matches) {
    return markWords(text, matches, this.regex.replace);
  }

  get trie() {
    return this.#root;
  }
}
