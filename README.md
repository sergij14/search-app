# Case Study: Search App — Trie-Based Search Engine

## 1. Project Overview

**Search App** is a high-performance, client-side search engine built with JavaScript and React. It leverages a **Trie (prefix tree)** data structure to deliver instant prefix-based text searching, typo-tolerant matching, autocomplete suggestions, and results ranked by how often and how closely they match. The application preprocesses dataset fields into a trie at initialization time. On 100,000 generated records, a query that matches a few hundred records takes under 0.1 ms, against about 10 ms for a linear scan (see [Benchmarks](#6-benchmarks)).

### Key Features
- **Prefix-based search** using a Trie data structure
- **Multi-word queries**: a result must match every word
- **Typo tolerance**: up to one typo in words of 4–7 letters and two in longer words, found with a Levenshtein walk over the trie
- **Autocomplete suggestions** for the word being typed, most common first, with typo correction
- **Ranked results**: exact words outrank completions, which outrank typo corrections, weighted by how often each word occurs
- **Highlighted matches** rendered as React `<mark>` elements, never as HTML strings
- **Configurable minimum character threshold** for indexing
- **Dynamic data sources** — switchable API endpoints at runtime
- **Configurable search fields** — users choose which fields to index
- **Responsive UI** built with Ant Design

### Tech Stack
| Layer | Technology |
|---|---|
| UI Framework | React 18 |
| Component Library | Ant Design 5 |
| Build Tool | Vite 5 |
| Test Framework | Vitest |
| Language | JavaScript (ES2020+) |
| Data Sources | JSONPlaceholder REST API |

---

## 2. Problem Statement

Traditional text search approaches — such as iterating through arrays with `String.includes()` or `Array.filter()` — become increasingly slow as datasets grow. Each search requires scanning every record and every field, resulting in **O(n × m)** time complexity (where *n* is the number of records and *m* is the average field length).

The project aimed to solve:
1. **Performance**: Achieve near-instant search results, even on large datasets
2. **Autocomplete**: Provide real-time word suggestions as the user types
3. **Relevance**: Rank results by match quality (multi-term matches score higher)
4. **Flexibility**: Support searching across arbitrary fields and data sources

---

## 3. Solution Architecture

### 3.1 Trie Data Structure

The core of the application is a **Trie (prefix tree)** — a tree-like data structure where each node represents a character, and paths from root to leaf represent words. The trie is constructed once during initialization and then queried in **O(k)** time, where *k* is the length of the search term — independent of dataset size.

```
Root
├── a
│   ├── d
│   │   └── e
│   │       └── e
│   │           └── l → [indexes: 0, 3]
│   └── a
│       └── m
│           └── i
│               └── r → [indexes: 2]
├── s
│   └── o
│       └── l
│           ├── a
│           │   └── n
│           │       └── g
│           │           └── i → [indexes: 0, 2, 3]
│           └── l
│               └── i
│                   └── c
│                       └── i → ...
```

Each leaf node stores an array of **dataset indexes** pointing back to the original records that contain that word.

### 3.2 Module Architecture

```
src/
├── core/                    # Framework-agnostic search engine
│   ├── SearchService.js     # Trie construction, lookup, typo tolerance, ranking
│   └── utils.js             # Text sanitization & highlight segments
├── components/              # React UI layer
│   ├── App.jsx              # Root component
│   ├── SearchForm.jsx       # Search input with autocomplete
│   └── SearchResults.jsx    # Paginated result cards
├── hooks/
│   └── useApp.jsx           # Application state management hook
└── __tests__/
    ├── SearchService.test.js # Unit tests for the search engine
    ├── SearchResults.test.jsx # Rendering of highlights
    └── useApp.test.js        # Hook edge cases
bench/
└── search.bench.js          # Trie vs linear scan on generated data
```

**Key design decision**: The search engine (`core/`) is completely decoupled from the UI layer. `SearchService` is a plain JavaScript class with no React dependencies, making them reusable in any JavaScript environment (Node.js, other frameworks, etc.).

### 3.3 Data Flow

```
[API Endpoint] → fetch() → [Raw Data]
                                │
                                ▼
                    ┌──────────────────────┐
                    │   SearchService       │
                    │   constructor()       │
                    │                      │
                    │  1. Iterate records   │
                    │  2. Extract fields    │
                    │  3. Sanitize words    │
                    │  4. Build trie nodes  │
                    └──────────┬───────────┘
                               │
                    ┌──────────▼───────────┐
                    │   search(query)       │
                    │                      │
                    │  1. Sanitize query    │
                    │  2. Look up each term │
                    │     (prefix, or typo  │
                    │      fallback)        │
                    │  3. Keep items that   │
                    │     match every term  │
                    │  4. Score & rank      │
                    └──────────┬───────────┘
                               │
                    ┌──────────▼───────────┐
                    │   highlight(text)     │
                    │                      │
                    │  Text → plain/marked  │
                    │  segments, only for   │
                    │  the cards on screen  │
                    └──────────────────────┘
```

---

## 4. Development Timeline & Commit History

The project was developed iteratively over multiple phases, each adding a distinct layer of functionality.

### Phase 1: Core Trie Engine (Jun 14, 2024)

| Commit | Description |
|---|---|
| `init` | Project scaffolding with Vite + React |
| `added sample data` | Introduced test dataset for development |
| `getting sanitized words from data fields` | Text preprocessing — lowercase, strip punctuation, split into tokens |
| `added mapping method to map word chars into trie` | Initial trie insertion logic |
| `created recursive mapWordChars` | Refactored trie insertion to use recursion for cleaner traversal |
| `adding item indexes into mapped chars` | Stored dataset indexes at trie leaf nodes for reverse lookup |
| `added minimum length constraint on word to map` | Configurable `min` threshold to skip short/common words |
| `finding item index with the search term` | Implemented trie navigation to locate matching node |
| `aggregating nodes until it reaches to the index value` | Recursive subtree traversal to collect all matching indexes |
| `supporting indexing & searching multiple nodes` | Extended to handle multiple fields per record |
| `removed redundant trim call` | Code cleanup |
| `handling node not found case` | Graceful handling when search term has no trie match |

**Key technical decisions in this phase:**
- **Recursive trie insertion** (`#mapWordChars`) — each character is consumed from an array via `shift()`, and the method recurses until the array is empty, at which point the dataset index is stored.
- **Private class fields** (`#root`, `#mapWordChars`, `#addData`, etc.) — used JavaScript private fields for encapsulation.
- **Configurable regex** — punctuation removal and word splitting patterns are configurable via constructor options.

### Phase 2: Result Processing & Highlighting (Jun 14–16, 2024)

| Commit | Description |
|---|---|
| `added express server for handling query requests` | Initial server-side approach (later removed) |
| `added demo front-end app` | Basic React UI for testing the engine |
| `extracted core modules` | Separated search logic from UI into `core/` directory |
| `created separated ResultService` | Dedicated class for result ranking and formatting |
| `generating field values with highlighted matches` | HTML `<mark>` tag injection for matched terms |
| `added results priorities according to multiple/single word matches` | Multi-term queries rank higher when all terms appear together |
| `using replacement pattern for highlights` | Switched to regex replacement pattern (`$&`) for cleaner highlighting |

**Key technical decisions in this phase:**
- **ResultService separation** — extracted result processing into its own class, applying Single Responsibility Principle.
- **Priority scoring** — results where multiple search terms appear together in a field receive a higher priority score, enabling relevance-based sorting.
- **Regex-based highlighting** — uses `String.replace()` with a dynamic `RegExp` and the `$&` backreference to wrap matched text in `<mark>` tags.

### Phase 3: Unit Testing (Jun 17, 2024)

| Commit | Description |
|---|---|
| `added unit tests` | Comprehensive test suite for SearchService |

**Test coverage includes:**
- Trie structure verification (node existence at expected paths)
- Index assignment validation (correct dataset indexes at leaf nodes)
- Search result correctness (returns expected indexes for given queries)
- Minimum character constraint enforcement
- Suggestion generation accuracy

### Phase 4: Autocomplete & UI Overhaul (Jun 29, 2024)

| Commit | Description |
|---|---|
| `added auto-complete feature to the trie` | Extended `#aggregateNodes` to collect word completions |
| `modified tests` | Updated tests for new API shape |
| `restructured demo app` | Component decomposition (SearchForm, SearchResults) |
| `added Antd Design & integrated auto-complete functionality` | Ant Design UI with `AutoComplete` component |
| `added selection of search fields in demo app` | Multi-select for choosing which fields to search |
| `added test case for suggestions` | Test coverage for autocomplete suggestions |
| `showing search results total count` | Result count display in UI |
| `reusing aggregateNodes method for suggestions` | Unified node traversal for both results and suggestions |
| `added selection of min chars count in demo app` | UI control for minimum character threshold |
| `added clear results button` | UX improvement for resetting search state |
| `combined search & suggest methods` | Single `search()` method returns both results and suggestions |
| `returning both results & suggestions from search method` | Finalized unified API |

**Key technical decisions in this phase:**
- **Unified search API** — rather than separate `search()` and `suggest()` methods, a single `search()` call returns both `{ results, suggestions }`, reducing trie traversal to one pass.
- **Suggestion generation** — during node aggregation, each node with stored values contributes its accumulated character path as a suggestion, collected in a `Set` for deduplication.
- **Component decomposition** — UI split into `SearchForm` (input + configuration) and `SearchResults` (display + pagination), with shared state managed by the `useApp` custom hook.

### Phase 5: Dynamic Data Sources (Jun 30, 2024)

| Commit | Description |
|---|---|
| `fetching endpoints data/choosing search fields dynamically` | Runtime switching between JSONPlaceholder endpoints |
| `binding onSubmit on enter press` | Keyboard accessibility improvement |
| `rerendering search form on endpoint change` | Force re-render via `key` prop on endpoint/config change |

**Key technical decisions in this phase:**
- **Dynamic field detection** — on endpoint change, the app inspects the first record's keys, filters for string-typed fields, and auto-populates the field selector.
- **Trie rebuild on config change** — changing endpoint, search fields, or min character count triggers a full trie rebuild via `useEffect`, ensuring the index stays in sync with the configuration.
- **Component key trick** — `key={JSON.stringify({ minCharsCount, endpoint })}` on the `AutoComplete` component forces React to remount it when config changes, clearing stale suggestions.

### Phase 6: Responsive Design & Documentation (Jul 28, 2024 – Oct 19, 2025)

| Commit | Description |
|---|---|
| `feat: added responsive css` | CSS media queries for mobile/desktop layouts |
| `chore: updated README with improved project description` | Enhanced project documentation |

### Phase 7: Multi-Word, Typo-Tolerant Search & Benchmarks (Dec 2026)

**Key technical decisions in this phase:**
- **Highlights without HTML** — results used to be built as HTML strings and rendered with `dangerouslySetInnerHTML`, so markup in the data would run in the page. Highlighting now returns `{ text, match }` segments that React renders as text and `<mark>` elements, and it runs only for the cards on screen.
- **Every word must match** — only the first word of a query used to go through the trie; the rest only nudged the ranking. Each word is now looked up and a result must match all of them.
- **Term frequencies in the index** — each word's node stores the items it occurs in and how many times (`values` and `counts`). Items are indexed in order, so a repeat is always the last entry: insertion no longer scans the list (`includes`) for every word.
- **Typo tolerance as a fallback** — when nothing starts with a term, a Levenshtein walk over the trie finds words within one or two edits. Prefix matches are never mixed with corrections.
- **Ranking without a comparison sort** — scores are small integers, so results are ordered with a counting sort over typed arrays.

---

## 5. Core Algorithm Deep Dive

### 5.1 Trie Construction (`SearchService.#addData`)

```javascript
// For each record in the dataset:
data.forEach((item, index) => {
  // For each configured field (e.g., "title", "body"):
  fields.forEach((field) => {
    const words = sanitizeWords(fieldValue, replaceRegex, splitRegex);
    words.forEach((word) => {
      if (word.length >= min) {
        addWord(word, index); // walk/create one node per character
      }
    });
  });
});
```

The node where a word ends stores `values` (the items it occurs in, ascending) and `counts` (how many times in each). Records are indexed in order, so a second occurrence in the same record is always the last entry and only bumps its count.

**Time complexity**: O(N × F × W × C) where N = records, F = fields, W = words per field, C = characters per word.  
**Space complexity**: O(total unique character paths + postings) — shared prefixes are stored once, plus one entry per (word, record) pair.

### 5.2 Search (`SearchService.search`)

1. **Sanitize** the query using the same regex rules as indexing; words shorter than `min` are skipped, since they were never indexed
2. **Look up** each term: walk to its node and collect every word below it; if there is no node, fall back to typo tolerance (5.4)
3. **Intersect**: an item stays only if it matched every earlier term
4. **Score** each item: for every matching word, its weight × the number of times it occurs in the item
5. **Rank** and return `{ suggestions, results: { index, score }[], matches }`

**Search time complexity**: O(k + w + p) where k = query length, w = words below the matched node and p = postings of those words (one per item a word occurs in). It grows with how many records match, not with the size of the dataset.

### 5.3 Result Ranking

| Match | Weight |
|---|---|
| The word as typed (`sol` → `sol`) | 3 |
| A completion (`sol` → `solangi`) | 2 |
| A typo correction (`solangy` → `solangi`) | 1 |

An item's score is the sum, over every matching word, of the weight × the number of occurrences. Results are ordered by score, ties in data order. Scores are small integers, so the order comes from a counting sort, not a comparison sort: it stays fast when a common word matches most of the dataset.

### 5.4 Typo Tolerance

A term with no prefix match is compared with the trie using the Levenshtein distance. The walk carries one row of the edit-distance table per node: when the row's last cell is within the allowed typos, every word below that node matches; when every cell is over, the branch is dropped. One walk covers the whole vocabulary, and pruned branches are never visited.

| Term length | Typos allowed |
|---|---|
| 1–3 | 0 |
| 4–7 | 1 |
| 8+ | 2 |

---

## 6. Benchmarks

`npm run bench` builds the index over 100,000 generated records (title and body, 20,000-word vocabulary, skewed word frequencies, fixed seed) and compares `search()` with a linear scan that lowercases each record once and checks every term with `includes`. Median of 25 runs, Node 24, on a laptop:

| Query | Matches | Trie | Linear scan |
|---|---|---|---|
| Prefix of the most common word | 75,833 | 3.7 ms | 8.0 ms |
| Most common word | 72,577 | 3.1 ms | 7.9 ms |
| Mid-frequency word | 262 | 0.05 ms | 9.4 ms |
| Rare word | 68 | 0.04 ms | 10 ms |
| Two words | 29 | 0.08 ms | 10 ms |
| One typo | 1,402 | 0.38 ms | 10 ms (finds 0) |

Building the index takes about 2 s for 100,000 records, so it pays off once a dataset is searched more than a few hundred times. The scan only filters: it does not rank, does not tolerate typos, and matches inside words, so it finds more than the trie for the rare word (204 against 68).


---

## 7. Testing Strategy

The project uses **Vitest** with the following test structure:

| Test Case | What It Validates |
|---|---|
| `should build a map of nodes` | Trie structure exists at expected character paths |
| `should assign item indexes to the node value` | Correct dataset indexes stored at leaf nodes |
| `should search through the trie, aggregate nodes and return item indexes` | Partial prefix search returns all matching records |
| `should search through the trie and return item indexes` | Full word search returns exact matches |
| `should not index certain words when min prop is provided` | Minimum character threshold is enforced |
| `should suggest words` | Autocomplete returns expected word completions |
| `multi-word queries` | Every word must match; prefixes; earlier words kept in suggestions |
| `ranking` | Frequency and exact-over-completion ordering, ties in data order |
| `typo tolerance` | Substitutions, insertions, deletions; no correction for short words or when a prefix matches |
| `markWords` / `SearchResults` | Highlight segments, punctuation, and markup in the data rendered as text |

Test data uses a small, controlled dataset of 4 records to validate all edge cases without external dependencies.

---

## 8. Trade-offs & Design Decisions

| Decision | Rationale | Trade-off |
|---|---|---|
| **Client-side trie** (removed initial Express server) | Eliminates network latency for searches; works offline | Higher memory usage on client; dataset must fit in browser memory |
| **Full trie rebuild on config change** | Simplest correct approach; avoids complex incremental updates | Brief rebuild delay when changing fields or min-char setting |
| **Private class fields (`#`)** | Strong encapsulation; prevents external mutation of trie state | Not supported in older browsers (requires ES2022+) |
| **Highlights as text segments** | Data is never parsed as HTML, so it can't inject markup | Matches are marked per word, not per matched prefix |
| **Typed arrays sized to the dataset per query** | Fast scoring and intersection, even for words in most records | Each search allocates ~6 bytes per record |
| **Typo tolerance only as a fallback** | Corrections never crowd out exact and prefix matches | A typo that happens to be a prefix of another word isn't corrected |
| **Ant Design** | Provides production-ready `AutoComplete`, `Select`, `List`, `Card` components | Large bundle size (~1MB); overhead for a focused search demo |
| **JSONPlaceholder as data source** | Free, reliable, no API key required; multiple entity types for testing | Limited dataset size; string fields only (no numeric search) |

---

## 9. Potential Improvements

1. **Web Worker indexing** — move trie construction to a Web Worker; at 100,000 records it blocks for about 2 s
2. **Persistent trie** — cache the built trie in `IndexedDB` to avoid rebuilding on page reload
3. **Field weights** — let a match in a title count for more than one in a body
4. **Virtualized list** — replace Ant Design's `List` pagination with virtual scrolling for smoother rendering of large result sets
5. **TypeScript migration** — add static typing for better maintainability and IDE support

---

## 10. Conclusion

The Search App demonstrates how a well-chosen data structure — the Trie — can dramatically improve search performance compared to naive linear scanning. By preprocessing text into a prefix tree, a lookup costs time in proportion to the records it matches rather than the size of the dataset: on 100,000 records, selective queries run 100–250× faster than a scan. The same tree serves autocomplete and typo correction with no additional data structures.

The project followed an iterative development approach: starting with the raw algorithm, layering on result processing and highlighting, adding comprehensive tests, and finally building a polished UI with configurable search parameters. The clean separation between the core engine (`SearchService`) and the React UI layer ensures the search logic remains reusable and testable independently of any framework.
