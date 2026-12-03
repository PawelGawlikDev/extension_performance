import { expect, test } from "bun:test";
import { parseScenarios, selectBaseline } from "../src/profile/scenarios";
import { averageMetrics } from "../src/metrics";

const website = { testTitle: "Website", url: "https://example.org/" };
const popup = {
  testTitle: "Popup",
  extensionPage: "ui/popup.html",
  readySelector: "main",
};

test("page definitions can mix websites and extension pages", () => {
  expect(parseScenarios([website, popup])).toEqual([website, popup]);
});

test("rejects ambiguous targets and absolute extension paths", () => {
  for (const input of [
    [],
    [{ ...website, ...popup }],
    [{ testTitle: "Missing target" }],
    [{ ...popup, extensionPage: "//example.org/" }],
    [{ ...popup, extensionPage: "/popup.html" }],
  ]) {
    expect(() => parseScenarios(input)).toThrow();
  }
});

test("baseline follows the page type and build order", () => {
  expect(selectBaseline([website], ["current"])).toBe("no ext");
  expect(selectBaseline([website], ["previous", "current"])).toBe("previous");
  expect(selectBaseline([popup], ["current"])).toBe("current");
  expect(selectBaseline([website], ["previous", "current"], "current")).toBe(
    "current",
  );
  expect(() => selectBaseline([website, popup], ["current"], "no ext")).toThrow(
    "installed build",
  );
  expect(() => selectBaseline([website], ["current"], "missing")).toThrow(
    "Unknown BASE_EXT",
  );
});

test("averages each metric independently and rejects missing measurements", () => {
  const first = {
    taskDuration: 10,
    layoutDuration: 5,
    recalcStyleDuration: 0,
    scriptDuration: 2,
    pageLoadDuration: 20,
    subResourcesDuration: 4,
    jsHeapUsedSize: 1.5,
  };
  const second = { ...first, taskDuration: 20, jsHeapUsedSize: 2 };
  expect(averageMetrics([first, second])).toEqual({
    ...first,
    taskDuration: 15,
    jsHeapUsedSize: 1.75,
  });
  expect(first.taskDuration).toBe(10);
  expect(() => averageMetrics([])).toThrow();
  expect(() => averageMetrics([{ ...first, scriptDuration: NaN }])).toThrow(
    "scriptDuration",
  );
});
