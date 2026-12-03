export type Scenario = {
  testTitle: string;
  url?: string;
  extensionPage?: string;
  readySelector?: string;
};

export function parseScenarios(input: unknown): Scenario[] {
  if (!Array.isArray(input) || !input.length)
    throw new Error("Expected a non-empty array of test pages.");
  for (const page of input) {
    if (
      !page ||
      typeof page.testTitle !== "string" ||
      (page.url !== undefined) === (page.extensionPage !== undefined) ||
      (page.url !== undefined &&
        (typeof page.url !== "string" || !URL.canParse(page.url))) ||
      (page.readySelector !== undefined &&
        typeof page.readySelector !== "string")
    )
      throw new Error(
        "Each page needs testTitle and exactly one of url or extensionPage.",
      );
    if (
      page.extensionPage !== undefined &&
      (typeof page.extensionPage !== "string" ||
        !page.extensionPage ||
        new URL(page.extensionPage, "https://extension.invalid/").origin !==
          "https://extension.invalid" ||
        /^[a-z][\w+.-]*:|^[/\\]/i.test(page.extensionPage))
    )
      throw new Error(
        "extensionPage must be a path relative to the build root.",
      );
  }
  return input;
}

export function selectBaseline(
  pages: Scenario[],
  labels: string[],
  requested?: string,
) {
  const internal = pages.some((page) => page.extensionPage !== undefined);
  const baseline =
    requested || (internal || labels.length > 1 ? labels[0] : "no ext");
  if (baseline === "no ext") {
    if (internal)
      throw new Error(
        "Extension pages require an installed build as BASE_EXT.",
      );
  } else if (!labels.includes(baseline)) {
    throw new Error(`Unknown BASE_EXT: ${baseline}`);
  }
  return baseline;
}
