import { expect, test } from "bun:test";
import { findExtras, findUnusedMarkets } from "@/commands/plugins.ts";

const plugin = (id: string, enabled = false, scope = "user") => ({ id, scope, enabled });

test("flags only disabled plugins that neither Pluginfile nor the settings want", () => {
  const installed = [
    plugin("unused@market"),
    plugin("off@market"),
    plugin("listed@market"),
    plugin("in-settings@market"),
    plugin("in-use@market", true),
  ];
  expect(findExtras(installed, ["listed@market"], { "in-settings@market": true, "off@market": false })).toEqual([
    "off@market",
    "unused@market",
  ]);
});

test("ignores built-in and project-scoped plugins", () => {
  expect(findExtras([plugin("x@builtin"), plugin("y@market", false, "project")], [], {})).toEqual([]);
});

test("removes a marketplace only when nothing else uses it", () => {
  const unused = (installed: ReturnType<typeof plugin>[], pluginfile: string[] = [], settings = {}) =>
    findUnusedMarkets(["a@market"], installed, pluginfile, settings);
  expect(unused([plugin("x@other")])).toEqual(["market"]);
  expect(unused([plugin("b@market", false, "project")])).toEqual([]);
  expect(unused([], ["b@market"])).toEqual([]);
  expect(unused([], [], { enabledPlugins: { "b@market": false } })).toEqual([]);
  expect(unused([], [], { extraKnownMarketplaces: { market: {} } })).toEqual([]);
  expect(findUnusedMarkets(["a@claude-plugins-official"], [], [], {})).toEqual([]);
});
