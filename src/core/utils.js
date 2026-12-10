export function sanitizeWords(string = "", replaceRegEx = "", splitRegEx = "") {
  return string
    .toLowerCase()
    .replace(replaceRegEx, "")
    .split(splitRegEx)
    .filter((word) => word);
}

export function wordToChars(words = []) {
  return words.split("");
}

// Leading punctuation, the word, trailing punctuation.
const WORD_EDGES = /^([\p{P}\p{S}]*)(.*?)([\p{P}\p{S}]*)$/su;

// Splits text into `{ text, match }` segments. A whitespace-separated word
// matches when its indexed form (lowercased, punctuation removed) is in
// `words`; only the word is marked, not the punctuation around it. The text is
// never parsed as HTML, so the caller can render it as plain text.
export function markWords(text = "", words = new Set(), replaceRegEx = /[\p{P}\p{S}]/gu) {
  const segments = [];

  const push = (part, match) => {
    if (!part) {
      return;
    }

    const last = segments[segments.length - 1];
    if (last && !last.match && !match) {
      last.text += part;
    } else {
      segments.push({ text: part, match });
    }
  };

  for (const chunk of String(text).split(/(\s+)/)) {
    const key = chunk.toLowerCase().replace(replaceRegEx, "");

    if (!key || !words.has(key)) {
      push(chunk, false);
      continue;
    }

    const [, lead, word, trail] = chunk.match(WORD_EDGES);
    push(lead, false);
    push(word, true);
    push(trail, false);
  }

  return segments;
}
