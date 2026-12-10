import { renderToString } from "react-dom/server";
import SearchResults from "../components/SearchResults";
import { markWords } from "../core/utils";

function render(item, words) {
  return renderToString(
    <SearchResults
      searchFieldsOptions={[{ label: "title", value: "title" }]}
      results={[item]}
      initialData={[item]}
      setResults={() => {}}
      highlight={(text) => markWords(text, new Set(words))}
    />
  );
}

describe("SearchResults", () => {
  it("should render markup in the data as text, not HTML", () => {
    const html = render({ title: '<img src=x onerror="alert(1)"> solangi' }, [
      "solangi",
    ]);

    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x");
  });

  it("should wrap matched words in mark elements", () => {
    const html = render({ title: "Adeel Solangi" }, ["solangi"]);

    expect(html).toContain("<mark>Solangi</mark>");
  });
});
