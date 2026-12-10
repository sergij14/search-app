import { SearchService, maxTypos } from "../core/SearchService";
import { markWords } from "../core/utils";

const data = [
  {
    title: "Adeel Solangi",
    id: "V59OF92YF627HFY0",
    text: "Donec lobortis eleifend condimentum. Cras dictum dolor lacinia lectus vehicula rutrum. Maecenas quis nisi nunc. Nam tristique feugiat est vitae mollis. Maecenas quis nisi nunc.",
  },
  {
    title: "Afzal Ghaffar",
    id: "ENTOCR13RSCLZ6KU",
    text: "Aliquam sollicitudin ante ligula, eget malesuada nibh efficitur et. Pellentesque massa sem, scelerisque sit amet odio id, cursus tempor urna. Etiam congue dignissim volutpat. Vestibulum pharetra libero et velit gravida euismod.",
  },
  {
    title: "Aamir Solangi",
    id: "IAKPO3R4761JDRVG",
    text: "Solangi Vestibulum pharetra libero et velit gravida euismod. Quisque mauris ligula, efficitur porttitor sodales ac, lacinia non ex. Fusce eu ultrices elit, vel posuere neque.",
  },
  {
    title: "Adeel Solangi",
    id: "V59OF92YF627HFY0",
    text: "Donec lobortis eleifend condimentum. Cras dictum dolor lacinia lectus vehicula rutrum. Maecenas quis nisi nunc. Nam tristique feugiat est vitae mollis. Maecenas quis nisi nunc.",
  },
];

describe("SearchService", () => {
  let searchService;

  beforeEach(() => {
    searchService = new SearchService(data, {
      fields: ["title", "text"],
    });
  });

  it("should build a map of nodes", () => {
    expect(searchService.trie["a"]).toBeDefined();
    expect(searchService.trie["a"]["d"]).toBeDefined();
    expect(searchService.trie["a"]["d"]["e"]).toBeDefined();
    expect(searchService.trie["a"]["d"]["e"]["e"]).toBeDefined();
  });

  it("should assign item indexes to the node value", () => {
    expect(searchService.trie["a"]["d"]["e"]["e"]["l"].values).toEqual([0, 3]);
    expect(searchService.trie["a"]["a"]["m"]["i"]["r"].values).toEqual([2]);
  });

  it("should search through the trie, aggregate nodes and return item indexes", () => {
    expect(
      searchService.search("ade").results.map((item) => item.index)
    ).toEqual([0, 3]);
    expect(
      searchService.search("aam").results.map((item) => item.index)
    ).toEqual([2]);
  });

  it("should search through the trie and return item indexes", () => {
    expect(
      searchService.search("adeel").results.map((item) => item.index)
    ).toEqual([0, 3]);
    expect(
      searchService.search("aamir").results.map((item) => item.index)
    ).toEqual([2]);
  });

  it("should not index certain words when min prop is provided", () => {
    searchService = new SearchService(data, {
      fields: ["title", "text"],
      min: 4,
    });

    expect(searchService.search("ade").results).toEqual([]);
    expect(searchService.search("aam").results).toEqual([]);
  });

  it("should suggest words", () => {
    expect(searchService.search("sol").suggestions).toEqual([
      "solangi",
      "sollicitudin",
    ]);
  });

  it.each([
    ["an empty string", ""],
    ["only spaces", "   "],
    ["only whitespace characters", " \t\n "],
    ["only punctuation", ".,!"],
    ["spaces and punctuation", " ... --- "],
    ["other punctuation and symbols", "??? @ [+]"],
  ])("should return nothing for a query of %s", (_, query) => {
    expect(searchService.search(query)).toEqual({
      suggestions: [],
      results: [],
      matches: new Set(),
    });
  });

  it.each([
    "sol?",
    "[sol]",
    "<sol>",
    "+sol|",
    "@sol",
    "“sol”",
    "sol.,/#!$%^&*;:{}=-_`~()'\"",
  ])("should ignore punctuation and symbols in the query %s", (query) => {
    expect(searchService.search(query).suggestions).toEqual([
      "solangi",
      "sollicitudin",
    ]);
  });

  it.each(["sol [", "sol \\"])(
    "should not throw on regex characters in the query %s",
    (query) => {
      expect(searchService.search(query)).toEqual(searchService.search("sol"));
    }
  );

  it("should strip punctuation and symbols from indexed words", () => {
    searchService = new SearchService([{ title: "Why? [Because]" }], {
      fields: ["title"],
    });

    expect(searchService.search("why").suggestions).toEqual(["why"]);
    expect(searchService.search("because").suggestions).toEqual(["because"]);
  });

  it("should keep non-Latin and accented letters", () => {
    searchService = new SearchService([{ title: "გამარჯობა Café" }], {
      fields: ["title"],
    });

    expect(searchService.search("გამ").suggestions).toEqual(["გამარჯობა"]);
    expect(searchService.search("caf").suggestions).toEqual(["café"]);
  });

  it("should count how often a word occurs in each item", () => {
    // "maecenas" appears twice in item 0's text and twice in item 3's.
    const node = "maecenas"
      .split("")
      .reduce((node, char) => node[char], searchService.trie);

    expect(node.values).toEqual([0, 3]);
    expect(node.counts).toEqual([2, 2]);
  });

  describe("multi-word queries", () => {
    it("should only return items that match every word", () => {
      // Every item has "solangi" except 1; only 2 also has "pharetra" and 1
      // has "pharetra" but not "solangi".
      expect(
        searchService.search("solangi pharetra").results.map((r) => r.index)
      ).toEqual([2]);
    });

    it("should match every word as a prefix", () => {
      expect(
        searchService.search("sola phar").results.map((r) => r.index)
      ).toEqual([2]);
    });

    it("should return nothing when one word matches nothing", () => {
      expect(searchService.search("solangi zzzzzz").results).toEqual([]);
    });

    it("should skip words shorter than the minimum", () => {
      expect(searchService.search("aamir of").results.map((r) => r.index)).toEqual([
        2,
      ]);
    });

    it("should keep earlier words in suggestions for the last one", () => {
      expect(searchService.search("adeel sol").suggestions).toEqual([
        "adeel solangi",
        "adeel sollicitudin",
      ]);
    });
  });

  describe("ranking", () => {
    it("should rank items where a word occurs more often first", () => {
      // Item 2 has "solangi" in its title and its text; items 0 and 3 only in
      // the title. Ties keep the order of the data.
      expect(
        searchService.search("solangi").results.map((r) => r.index)
      ).toEqual([2, 0, 3]);
    });

    it("should rank a word typed in full above a completion of it", () => {
      searchService = new SearchService(
        [{ title: "solar panels" }, { title: "sol invictus" }],
        { fields: ["title"] }
      );

      expect(searchService.search("sol").results.map((r) => r.index)).toEqual([
        1, 0,
      ]);
    });
  });

  describe("typo tolerance", () => {
    it("should allow no typos in short words, then one, then two", () => {
      expect(maxTypos("sol")).toBe(0);
      expect(maxTypos("sola")).toBe(1);
      expect(maxTypos("solangii")).toBe(2);
    });

    it.each([
      ["a substituted letter", "solangy"],
      ["a missing letter", "solngi"],
      ["an extra letter", "sollangi"],
      ["a swapped pair, as two edits", "vestibulmu"],
    ])("should find a word with %s", (_, query) => {
      expect(searchService.search(query).results.length).toBeGreaterThan(0);
    });

    it("should find what the corrected word would find", () => {
      expect(
        searchService.search("solangy").results.map((r) => r.index)
      ).toEqual(searchService.search("solangi").results.map((r) => r.index));
    });

    it("should suggest the corrected word", () => {
      expect(searchService.suggest("solangy")).toEqual(["solangi"]);
    });

    it("should not correct words that already match as a prefix", () => {
      // "pell" starts "pellentesque", so words one edit away aren't added.
      expect(searchService.search("pell").matches).toEqual(
        new Set(["pellentesque"])
      );
    });

    it("should not correct short words", () => {
      expect(searchService.search("sxl").results).toEqual([]);
    });
  });

  describe("suggest", () => {
    it("should return the same suggestions as search", () => {
      expect(searchService.suggest("sol")).toEqual(
        searchService.search("sol").suggestions
      );
    });

    it("should suggest nothing for a last word below the minimum", () => {
      expect(searchService.suggest("solangi so")).toEqual([]);
    });

    it("should rank suggestions by how many items contain them", () => {
      searchService = new SearchService(
        [{ title: "carp" }, { title: "cart" }, { title: "cart" }],
        { fields: ["title"] }
      );

      expect(searchService.suggest("car")).toEqual(["cart", "carp"]);
    });

    it("should put a word typed in full before its completions", () => {
      searchService = new SearchService(
        [{ title: "cart" }, { title: "carts" }, { title: "carts" }],
        { fields: ["title"] }
      );

      expect(searchService.suggest("cart")).toEqual(["cart", "carts"]);
    });
  });
});

describe("markWords", () => {
  it("should mark matched words and leave punctuation around them plain", () => {
    expect(markWords("Maecenas quis nisi nunc.", new Set(["nunc"]))).toEqual([
      { text: "Maecenas quis nisi ", match: false },
      { text: "nunc", match: true },
      { text: ".", match: false },
    ]);
  });

  it("should match words case-insensitively and keep their original case", () => {
    expect(markWords("Adeel Solangi", new Set(["solangi"]))).toEqual([
      { text: "Adeel ", match: false },
      { text: "Solangi", match: true },
    ]);
  });

  it("should match words with punctuation inside them by their indexed form", () => {
    expect(markWords("don't stop", new Set(["dont"]))).toEqual([
      { text: "don't", match: true },
      { text: " stop", match: false },
    ]);
  });

  it("should return markup in the text as plain text", () => {
    const text = '<img src=x onerror="alert(1)"> solangi';

    expect(markWords(text, new Set(["solangi"]))).toEqual([
      { text: '<img src=x onerror="alert(1)"> ', match: false },
      { text: "solangi", match: true },
    ]);
  });

  it("should return the whole text as one plain segment when nothing matches", () => {
    expect(markWords("Adeel Solangi", new Set())).toEqual([
      { text: "Adeel Solangi", match: false },
    ]);
  });
});
