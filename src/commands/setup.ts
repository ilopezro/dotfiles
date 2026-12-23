// install, update, clean, and edit: the commands that change the machine.

import * as casks from "@/commands/casks.ts";
import * as defaults from "@/commands/defaults.ts";
import { fail, note, pass, step, success, warn } from "@/lib/colors.ts";
import { readFields, readLines } from "@/lib/manifest.ts";
import { DOTFILES_DIR, HOME, installFile } from "@/lib/paths.ts";
import { has, make, run, succeeds } from "@/lib/proc.ts";
import { spin } from "@/lib/spinner.ts";

// For per-item updates that need no terminal: a spinner while each runs, then one
// line per item instead of the tool's own chatter.
async function updateEach(items: string[], cmd: (item: string) => string[]) {
  for (const item of items) {
    if (await spin(item, () => succeeds(cmd(item)))) {
      pass(item);
    } else {
      fail(`${item} (run \`${cmd(item).join(" ")}\` to see why)`);
    }
  }
}

export async function install() {
  step("Installing Homebrew packages...");
  await make("brew-packages");

  step("Installing cask apps...");
  await run(["brew", "bundle", `--file=${installFile("Caskfile")}`]);
  await casks.repair();

  step("Installing Mac App Store apps...");
  await make("mas-apps");

  step("Installing global npm tools...");
  await make("npm-tools");

  step("Installing VS Code extensions...");
  await make("vscode-extensions");

  step("Configuring Claude Code MCP servers...");
  await make("claude-mcp");

  step("Installing Claude Code plugins...");
  await make("claude-plugins");

  step("Installing Claude Code skills...");
  await make("claude-skills");

  step("Registering login items...");
  await make("login-items");

  step("Applying macOS defaults...");
  await defaults.apply();
}

export async function update() {
  const steps: { name: string; run: () => Promise<void> }[] = [
    {
      name: "dotfiles",
      run: async () => {
        const clean =
          (await succeeds(["git", "-C", DOTFILES_DIR, "diff", "--quiet"])) &&
          (await succeeds(["git", "-C", DOTFILES_DIR, "diff", "--cached", "--quiet"]));
        if (clean) {
          await run(["git", "-C", DOTFILES_DIR, "pull"]);
          // Rebuilds only when src/ changed. The rest of this run still uses the binary
          // already in memory; the new one takes effect on the next `dot` call.
          await make("dot-bin");
          await make("link");
        } else {
          warn(`Skipping: you have local changes in ${DOTFILES_DIR}`);
        }
      },
    },
    {
      name: "Homebrew",
      run: async () => {
        // Self-updating casks (Slack) leave their app root-owned, so upgrading them needs
        // sudo. Without a cached credential brew's prompt fails mid-upgrade and strands a
        // backup in the Caskroom that breaks every later upgrade of that cask.
        if (!(await succeeds(["sudo", "-n", "true"])) && process.stdin.isTTY) {
          await run(["sudo", "-v"]);
        }
        setInterval(() => void succeeds(["sudo", "-n", "true"]), 60_000).unref();
        await run(["brew", "update"]);
        // Reclaim root-owned apps and restore missing artifacts first, or the upgrade
        // trips over them.
        await casks.repair();
        // Homebrew 7 upgrades auto_updates casks by default, judging them from its receipt
        // rather than the app on disk, so it can install an older release over an app that
        // updated itself. Leave those to upgradeSelfUpdating, which checks the app first.
        await run(["env", "HOMEBREW_NO_UPGRADE_AUTO_UPDATES_CASKS=1", "brew", "upgrade"]);
        await casks.upgradeSelfUpdating();
      },
    },
    {
      name: "Mac App Store apps",
      run: async () => {
        if (has("mas")) {
          await run(["mas", "upgrade"]);
        } else {
          note("mas not installed, skipping.");
        }
      },
    },
    {
      name: "Oh My Zsh",
      run: async () => {
        await run([`${process.env.ZSH ?? `${HOME}/.oh-my-zsh`}/tools/upgrade.sh`]);
      },
    },
    {
      name: "VS Code extensions",
      run: () =>
        updateEach(readLines(installFile("Codefile")), (ext) => ["code", "--install-extension", ext, "--force"]),
    },
    {
      name: "global npm tools",
      run: () => updateEach(readLines(installFile("Npmfile")), (pkg) => ["npm", "install", "-g", pkg]),
    },
    {
      name: "Claude Code plugins",
      run: async () => {
        const plugins = readFields(installFile("Pluginfile")).map(([plugin = ""]) => plugin);
        if (plugins.length === 0) {
          note("No plugins in Pluginfile.");
        } else {
          await updateEach(plugins, (plugin) => ["claude", "plugin", "update", plugin]);
        }
      },
    },
    {
      name: "Claude Code skills",
      run: async () => {
        const skillSources = readLines(installFile("Skillfile"));
        if (skillSources.length === 0) {
          note("No skill sources in Skillfile.");
        } else if (!has("npx")) {
          warn("npx not found, skipping skills.");
        } else {
          await run(["npx", "--yes", "skills", "update", "-g"]);
        }
      },
    },
  ];

  for (const [i, item] of steps.entries()) {
    step(`[${i + 1}/${steps.length}] Updating ${item.name}...`);
    await item.run();
  }

  success("Done!");
}

export async function clean() {
  step("Cleaning Homebrew cache...");
  await run(["brew", "cleanup"]);

  step("Cleaning gem cache...");
  await run(["gem", "cleanup"], { quietErrors: true });
}

export async function edit() {
  await run(["code", DOTFILES_DIR]);
}
