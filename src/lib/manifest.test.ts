import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { parseCaskfile, parseFields, parseLines, parseToolVersions, readLines } from "@/lib/manifest.ts";
import { installFile } from "@/lib/paths.ts";

test("keeps the last entry without a trailing newline and skips blank lines", () => {
  expect(parseLines("a\n\nb\r\n  \nc")).toEqual(["a", "b", "c"]);
});

test("splits pipe-delimited manifests", () => {
  expect(parseFields("com.apple.dock|autohide|bool|true|Dock\n")).toEqual([
    ["com.apple.dock", "autohide", "bool", "true", "Dock"],
  ]);
});

test("reads cask tokens, ignoring options and comments", () => {
  expect(parseCaskfile('cask "1password"\n# cask "nope"\ncask "foo", args: { "x" => 1 }\n')).toEqual([
    "1password",
    "foo",
  ]);
});

test("reads .tool-versions", () => {
  expect(parseToolVersions("nodejs 24.13.0\npython  3.14.3")).toEqual([
    { name: "nodejs", version: "24.13.0" },
    { name: "python", version: "3.14.3" },
  ]);
});

// Entries are compared by their first field, so `foo|…` sorts ahead of `foo-bar|…`.
const sortKey = (line: string) => [line.toLowerCase().split("|")[0], line.toLowerCase()].join("\n");

test("every install manifest is in alphabetical order", () => {
  const dir = installFile("");
  for (const name of readdirSync(dir)) {
    const lines = readLines(join(dir, name)).filter((line) => !line.startsWith("#"));
    const sorted = lines.toSorted((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0));
    expect(lines, `install/${name} is not sorted`).toEqual(sorted);
  }
});
