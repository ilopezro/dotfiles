// Finds Claude Code plugins that are installed but no longer wanted. Installing only
// ever adds, so dropping a plugin from Pluginfile or the settings leaves it on disk.
import { join } from "node:path";
import { error, fail, note, pass, print, STDERR, section, step, success, warn } from "@/lib/colors.ts";
import { readFields, readText } from "@/lib/manifest.ts";
import { DOTFILES_DIR, installFile } from "@/lib/paths.ts";
import { capture, run } from "@/lib/proc.ts";
import { confirm } from "@/lib/prompt.ts";
import { spin } from "@/lib/spinner.ts";

export type Plugin = { id: string; scope: string; enabled: boolean };
type Settings = { enabledPlugins?: Record<string, unknown>; extraKnownMarketplaces?: Record<string, unknown> };

const UNREADABLE = "could not read the plugin list or claude/settings.json";

const marketOf = (id: string) => id.slice(id.lastIndexOf("@") + 1);

// Pluginfile alone is not the full list: most plugins are only enabled in
// claude/settings.json. A plugin Claude Code reports as enabled is in use even when
// neither file names it, so it is kept too. Built-in plugins cannot be uninstalled,
// and project-scoped ones belong to their project.
export function findExtras(installed: Plugin[], pluginfile: string[], enabledPlugins: Record<string, unknown>) {
  const wanted = new Set(pluginfile);
  return installed
    .filter(({ id, scope, enabled }) => scope === "user" && !id.endsWith("@builtin") && !enabled && !wanted.has(id))
    .map(({ id }) => id)
    .filter((id) => !enabledPlugins[id])
    .sort();
}

// Marketplaces left without a purpose once `removed` is uninstalled. Removing one also
// uninstalls every plugin that came from it, in any project, so a plugin of any scope
// keeps its marketplace. Only the removed plugins' marketplaces are considered: others
// may have been added just to browse, and Claude Code's official one always stays.
export function findUnusedMarkets(removed: string[], installed: Plugin[], pluginfile: string[], settings: Settings) {
  const used = new Set([
    "claude-plugins-official",
    ...[...installed.map(({ id }) => id), ...pluginfile, ...Object.keys(settings.enabledPlugins ?? {})].map(marketOf),
    ...Object.keys(settings.extraKnownMarketplaces ?? {}),
  ]);
  return [...new Set(removed.map(marketOf))].filter((market) => !used.has(market)).sort();
}

// null when either list cannot be read: guessing from half the picture could offer to
// uninstall a plugin that is in use.
async function readState() {
  try {
    const { ok, out } = await capture(["claude", "plugin", "list", "--json"]);
    if (!ok) return null;
    const installed: Plugin[] = JSON.parse(out);
    const settings: Settings = JSON.parse(readText(join(DOTFILES_DIR, "claude/settings.json")));
    const pluginfile = readFields(installFile("Pluginfile")).map(([plugin = ""]) => plugin);
    return { installed, pluginfile, settings };
  } catch {
    return null;
  }
}

async function extras() {
  const state = await spin("Looking for unused plugins", readState);
  return state && findExtras(state.installed, state.pluginfile, state.settings.enabledPlugins ?? {});
}

async function removeUnusedMarkets(removed: string[]) {
  const state = await spin("Looking for unused marketplaces", readState);
  if (!state) {
    warn(`marketplaces not cleaned up: ${UNREADABLE}`);
    return false;
  }
  let ok = true;
  for (const market of findUnusedMarkets(removed, state.installed, state.pluginfile, state.settings)) {
    step(`Removing marketplace ${market} (nothing else uses it)...`);
    if (!(await run(["claude", "plugin", "marketplace", "remove", market]))) {
      fail(`failed to remove it (retry with \`claude plugin marketplace remove ${market}\`)`);
      ok = false;
    }
  }
  return ok;
}

// Reported, never treated as failures, same as casks outside Caskfile.
export async function reportExtras() {
  const list = await extras();
  if (list === null) {
    warn(`unused plugins not checked: ${UNREADABLE}`);
    return;
  }
  if (list.length === 0) {
    pass("no unused plugins");
    return;
  }
  for (const plugin of list) warn(`${plugin} (installed but not in Pluginfile or enabled)`);
  note("Enable them in claude/settings.json to keep them, or run `dot plugins prune` to uninstall them.");
}

// Prompts per plugin by default; --all asks once for the whole list.
export async function prune(all: boolean) {
  const list = await extras();
  if (list === null) {
    error(`dot: ${UNREADABLE}; nothing was uninstalled.`, STDERR);
    return false;
  }
  if (list.length === 0) {
    success("No unused plugins.");
    return true;
  }

  if (!process.stdin.isTTY) {
    error("dot: prune needs a terminal to confirm; nothing was uninstalled.", STDERR);
    return false;
  }

  section("These plugins are installed but not in install/Pluginfile or enabled:");
  for (const plugin of list) warn(plugin);
  print();

  if (all && !confirm("Uninstall all of them?")) {
    note("Nothing uninstalled.");
    return true;
  }

  let ok = true;
  const removed: string[] = [];
  for (const plugin of list) {
    if (!all && !confirm(`Uninstall ${plugin}?`)) {
      note(`keeping ${plugin}`);
      continue;
    }
    step(`Uninstalling ${plugin}...`);
    if (await run(["claude", "plugin", "uninstall", "--scope", "user", plugin])) {
      removed.push(plugin);
    } else {
      fail(`failed to uninstall ${plugin}`);
      ok = false;
    }
  }
  if (removed.length > 0 && !(await removeUnusedMarkets(removed))) ok = false;
  return ok;
}
