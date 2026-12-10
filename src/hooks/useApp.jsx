import { useEffect, useState } from "react";
import { SearchService } from "../core/SearchService";

export const FETCH_ENDPOINTS = [
  "https://jsonplaceholder.typicode.com/posts",
  "https://jsonplaceholder.typicode.com/comments",
  "https://jsonplaceholder.typicode.com/todos",
];

export const useApp = () => {
  const [results, setResults] = useState();
  const [matches, setMatches] = useState(new Set());
  const [initialData, setInitialData] = useState();
  const [searchService, setSearchService] = useState();
  const [suggestions, setSuggestions] = useState([]);
  const [queryString, setQueryString] = useState("");
  const [searchFields, setSearchFields] = useState([]);
  const [searchFieldsOptions, setSearchFieldsOptions] = useState([]);
  const [minCharsCount, setMinCharsCount] = useState(2);
  const [endpoint, setEndpoint] = useState(FETCH_ENDPOINTS[0]);

  const onSearch = (term) => {
    if (!term.length) {
      return setResults(undefined);
    }
    setSuggestions(
      (searchService?.suggest(term) || []).map((value) => ({ value }))
    );
  };

  const onSubmit = () => {
    if (!queryString.length || !searchService) {
      return setResults(undefined);
    }

    const { results: searchResults, matches: searchMatches } =
      searchService.search(queryString);

    setResults(searchResults.map(({ index }) => initialData[index]));
    setMatches(searchMatches);
  };

  useEffect(() => {
    fetch(endpoint)
      .then((res) => res.json())
      .then((data) => {
        const fields = Object.keys(data[0]).filter(
          (field) => typeof data[0][field] === "string"
        );

        setSearchFieldsOptions(
          fields.map((field) => ({ label: field, value: field }))
        );
        setSearchFields(fields);
        setInitialData(data);
      });
  }, [endpoint]);

  useEffect(() => {
    if (initialData) {
      setSearchService(
        new SearchService(initialData, {
          fields: searchFields,
          min: minCharsCount,
        })
      );
      setResults(undefined);
      setSuggestions([]);
      setQueryString("");
    }
  }, [minCharsCount, searchFields, initialData, endpoint]);

  // Highlights are computed per rendered card, so a search that matches
  // thousands of items only does this work for the page on screen.
  const highlight = (text) =>
    results && searchService
      ? searchService.highlight(text, matches)
      : [{ text: String(text), match: false }];

  return {
    results,
    highlight,
    initialData,
    suggestions,
    searchFields,
    minCharsCount,
    endpoint,
    searchFieldsOptions,
    setEndpoint,
    onSearch,
    onSubmit,
    setQueryString,
    setSearchFields,
    setMinCharsCount,
    setResults,
  };
};
