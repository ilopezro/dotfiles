# dotfiles

Personal dotfiles for macOS (Apple Silicon and Intel), managed with [GNU Stow](https://www.gnu.org/software/stow/), a Makefile, and a `dot` CLI written in TypeScript and compiled with [Bun](https://bun.com).

## Packages Overview

- [Homebrew](https://brew.sh) (packages: [Brewfile](./install/Brewfile))
- [Homebrew Cask](https://github.com/Homebrew/homebrew-cask) (apps: [Caskfile](./install/Caskfile))
- [mas](https://github.com/mas-cli/mas) for Mac App Store apps (apps: [Masfile](./install/Masfile))
- [Oh My Zsh](https://ohmyz.sh) with plugins
- [VS Code](https://code.visualstudio.com) (extensions: [Codefile](./install/Codefile))
- [asdf](https://asdf-vm.com) for runtime version management (nodejs, python, golang, ruby, air, uv)
- Global npm tools (packages: [Npmfile](./install/Npmfile))
- [Claude Code](https://claude.ai/claude-code) (settings, statusline, skills, MCP servers: [Mcpfile](./install/Mcpfile), plugins: [Pluginfile](./install/Pluginfile), external skill sources: [Skillfile](./install/Skillfile))
- macOS login items (apps: [Loginfile](./install/Loginfile))
- macOS preferences via `defaults` (settings: [Defaultsfile](./install/Defaultsfile))

## Fresh Install

On a sparkling fresh installation of macOS:

```sh
# 1. Install macOS updates and Xcode Command Line Tools
sudo softwareupdate -i -a
xcode-select --install
```

Then either install with `curl`:

```sh
bash <(curl -fsSL https://raw.githubusercontent.com/ilopezro/dotfiles/main/remote-install.sh)
cd ~/dotfiles && make
```

Or clone manually:

```sh
git clone https://github.com/ilopezro/dotfiles.git ~/dotfiles
cd ~/dotfiles && make
```

Running `make` is idempotent — it's safe to run multiple times, and re-running it after a failure picks up where it left off.

`make` runs each setup step in order and keeps going if one fails, then lists the failures at the end and exits non-zero. A single unreachable download or broken cask therefore can't stop `link`, `signers`, or the asdf runtimes from being set up. Fix the cause and run `make` again, or just the one step (`make cask-apps`).

Some steps need root — a few casks own symlinks outside the Homebrew prefix. `make` asks for your password once up front and keeps the credential warm for the whole run, so nothing stalls on a hidden prompt halfway through. With no terminal to prompt on (CI, cron, an unattended run), it says so and continues; run `sudo -v` beforehand if you want those steps to succeed.

The first step builds the `dot` CLI (installing Bun if needed), since later steps call it. This will install Homebrew packages, cask apps, Mac App Store apps, Oh My Zsh (with plugins), symlink configs, register this machine's SSH signing key, install asdf plugins and runtimes, install Go tools, install global npm tools, install VS Code extensions, link Claude Code settings and skills, and register Claude Code MCP servers.

## Post-Install

These steps can't be automated and need to be done manually:

```sh
# Create ~/.config/git/local with machine-specific git settings
cat > ~/.config/git/local << 'EOF'
[user]
	email = your@email.com
	signingkey = ~/.ssh/id_ed25519.pub
EOF
```

Commits and tags are signed with your SSH key. `config/git/allowed_signers` is the shared allowlist used to *verify* those signatures, so it needs the public key of every machine you sign from. `make signers` (part of `make`) appends this machine's key if it's missing — commit and push the change so your other machines trust it too:

```sh
make signers
git -C ~/dotfiles add config/git/allowed_signers
git -C ~/dotfiles commit -m "chore: trust <machine> signing key"
```

Populate a file for tokens and secrets (not committed):

```sh
touch ~/dotfiles/system/.exports
# Example: export GITHUB_TOKEN=abc
```

Sign into the Mac App Store (App Store → Sign In) before running `make mas-apps`, so `mas` can install Mac App Store apps like Amphetamine. `mas` can only install apps already associated with your Apple ID.

Log into apps: 1Password, Slack, Spotify, Docker, etc.

## Keeping Up to Date

On every new terminal, dotfiles will check for updates every 7 days and prompt:

```
[dotfiles] Updates available. Would you like to update? [Y/n]
```

You can also update manually at any time:

```sh
dot update
```

## Useful Commands

### `dot` CLI

```sh
dot install   # Install packages from Brewfile, Caskfile, Masfile, and Npmfile, login items, macOS defaults, MCP servers from Mcpfile, and plugins from Pluginfile (initial setup)
dot update    # Update dotfiles (and rebuild dot), Homebrew packages, Oh My Zsh, VS Code extensions, npm tools, and Claude Code plugins
dot health    # Check symlinks, commit signing, required tools, cask apps, macOS defaults, login items, Claude Code plugins (and unused ones), Claude Code skills, and asdf runtimes (--fix runs the fixes)
dot casks     # check | repair | extras | prune [--all]: verify cask apps are really on disk, fix broken ones, or handle casks not in Caskfile
dot plugins   # prune [--all]: uninstall Claude Code plugins that are not in Pluginfile or enabled in claude/settings.json
dot defaults  # check | apply: report or fix drift from Defaultsfile
dot branches  # setup | prune [-n] [--all]: choose which git branches stay, then delete the ones that are done (`git tidy`, `gtd`)
dot clean     # Clean up caches (Homebrew, gem)
dot edit      # Open dotfiles in VS Code
dot help      # Show available commands
```

`dot casks`, `dot plugins`, `dot defaults`, and `dot branches` with no subcommand list their own subcommands; `--help` (or `dot help <command>`) works on any command.

Output is colored when it goes to a terminal, using the standard ANSI colors so your terminal theme (Catppuccin in Ghostty) picks the shades and follows light/dark switches. Piped output is plain; set `NO_COLOR=1` to turn color off entirely.

When a check fails, `dot health` ends with the exact commands that fix it (e.g. `make -C ~/dotfiles link-files`, `dot casks repair`), which work from any directory, and exits 1, so scripts can use `dot health || ...`. `dot health --fix` runs those commands for you, then checks again.

![dot health output](docs/dot-health.gif)

### Tidying git branches

`git tidy` (alias `gtd`, same as `dot branches prune`) cleans up the local branches of whatever repo you are in:

```sh
gtd -n               # List what is kept, what is safe to delete, and what needs a decision
gtd                  # Same list, then delete: one prompt for the safe ones, one per branch for the rest
gtd --all            # One prompt for every branch that needs a decision
dot branches setup   # Choose which branches always stay
```

- **Kept:** the default branch, every branch checked out in a worktree, and anything matching a `.branchkeep` pattern.
- **Safe to delete:** a merged pull request exists whose head is the branch's exact commit (asked through `gh`, so squash merges count).
- **Needs a decision:** everything else, with the reason (never pushed, upstream gone with no merged PR, merged but the branch has other commits, upstream still alive).

`.branchkeep` holds one glob per line (`*` also matches `/`, `#` starts a comment). `~/.branchkeep` (`main`, `master`) applies everywhere; on top of it comes the nearest `.branchkeep` in the repo's directory or a parent, so one file in `~/Projects/team/` covers every repo below it and a repo with its own file uses that one instead. Worktrees use their main checkout's file. The files are globally git-ignored and stay on the machine. With no `.branchkeep` for a repo, `git tidy` says so and asks before deleting anything. Each deletion prints the commit, so `git branch <name> <commit>` brings a branch back.

### Developing `dot`

`dot` lives in `src/` (entry point `src/dot.ts`) and compiles to a standalone binary at `.build/dot` (gitignored). `bin/dot` is a small committed shim that rebuilds that binary whenever it is missing or older than `src/`, so after a pull or an edit the next `dot` call just works — there is no manual build step. Building installs Bun if needed and enables the pre-commit hook. To build or check explicitly:

```sh
make dot-bin      # Rebuild bin/dot
bun install       # Once, for Biome, editor types, and the typechecker
bun run check     # Lint (Biome), typecheck, and test together
bun run fix       # Apply formatting, import sorting, and safe lint fixes
bun test          # Unit tests (manifest parsing, cask artifacts, plugins, defaults, branches)
bun run typecheck # tsc --noEmit
```

Biome enforces the `@/` import alias and flags un-awaited promises. A pre-commit hook runs `bun run check` whenever a commit touches `src/`, `install/`, or the TypeScript config. One of its tests requires every `install/*file` to be in alphabetical order, so add new entries in sorted position. It is enabled automatically whenever `dot` is built, and `dot health` flags it if it is off.

### Makefile targets

```sh
make                    # Full setup (same as make macos)
make dot-bin            # Build the dot CLI from src/ into bin/dot (only when src/ changed)
make brew-packages      # Install Homebrew packages from Brewfile
make cask-apps          # Install cask apps from Caskfile, then repair any whose artifacts are missing
make mas-apps           # Install Mac App Store apps from Masfile (via mas)
make oh-my-zsh          # Install Oh My Zsh and plugins
make asdf-plugins       # Install asdf plugins and runtimes from .tool-versions
make go-tools           # Install Go tools (gopls)
make npm-tools          # Install global npm packages from Npmfile
make link               # Symlink all dotfiles via stow + individual links from Linkfile
make signers            # Add this machine's SSH signing key to config/git/allowed_signers
make link-files         # Create only the individual symlinks listed in Linkfile
make claude-mcp         # Register Claude Code MCP servers from Mcpfile
make claude-plugins     # Install Claude Code plugins from Pluginfile
make claude-skills      # Install Claude Code skills from Skillfile
make unlink             # Remove symlinked dotfiles
make test-link          # Round-trip link/unlink in a throwaway HOME and verify teardown is complete
make vscode-extensions  # Install VS Code extensions from Codefile
make login-items        # Register macOS login items from Loginfile
make macos-defaults     # Apply macOS preferences from Defaultsfile
make git-hooks          # Enable the repo's pre-commit hook (lint, typecheck, test dot's TypeScript)
make demo               # Re-record docs/dot-health.gif (the README demo) with VHS
```

## Customization

- **Brew packages**: Add to `install/Brewfile`, then run `make brew-packages`
- **Cask apps**: Add to `install/Caskfile`, then run `make cask-apps`. A cask whose app was deleted out from under Homebrew (usually by an upgrade that failed partway) still reads as installed to `brew bundle`, so `make cask-apps` follows the bundle with `dot casks repair`, which checks that each cask's App and Binary artifacts really exist and reinstalls the ones that don't. It also flags apps no longer owned by you (self-updating apps like Slack can leave theirs owned by root, which breaks `brew upgrade`) and gives them back to you with `sudo chown`. `dot update` runs the same repair before `brew upgrade`, then also upgrades casks that ship their own updater (Ghostty, Zoom, …), but only when the installed app is older than the cask. An app whose updater has already moved past Homebrew's version is left alone, so it is never downgraded. `dot health` reports the same check without changing anything, and `dot casks check` runs it on its own. `dot health` also lists casks installed on the machine but missing from `install/Caskfile` as a warning (not a failure); add them to the Caskfile to keep them, or run `dot casks prune` to uninstall them. It asks about each cask individually; `dot casks prune --all` asks once for the whole list. Repair asks for your password up front when it needs one — some casks own symlinks outside the Homebrew prefix — and is safe to interrupt and re-run: it re-derives what is still broken on every invocation
- **Mac App Store apps**: Add a `Name|id` line to `install/Masfile` (find the id with `mas search "Name"`), then run `make mas-apps`
- **VS Code extensions**: Add to `install/Codefile`, then run `make vscode-extensions`
- **asdf runtimes**: Edit `runcom/.tool-versions`, then run `make asdf-plugins`
- **Global npm tools**: Add to `install/Npmfile`, then run `make npm-tools`. `install/Npmfile` is also linked to `~/.default-npm-packages`, so every Node version installed by `asdf install nodejs` gets these packages too
- **Claude Code MCP servers**: Add a `name|command` line to `install/Mcpfile`, then run `make claude-mcp`
- **Claude Code plugins**: Add a `plugin@marketplace|source` line to `install/Pluginfile`, then run `make claude-plugins`. Removing a line does not uninstall the plugin: `dot health` warns about installed plugins that are neither in `install/Pluginfile` nor enabled, and `dot plugins prune` uninstalls them, asking about each, along with any marketplace nothing else uses
- **Claude Code skills** (third-party skill packages, installed via the [`skills` CLI](https://www.npmjs.com/package/skills)): Add a GitHub `owner/repo` line to `install/Skillfile`, then run `make claude-skills`. A source can install multiple skills at once — run `npx skills add -g -s '*' -l <source>` first to see what it would install. To pull updates for already-installed skills, run `npx skills update -g`
- **Login items** (apps that open at login): Add the app's full `.app` path to `install/Loginfile`, then run `make login-items`. Items are added via System Events (login items live in the Background Task Management database, which `defaults` can't write), so the first run prompts once for Automation permission. Apps not yet installed are skipped; `dot health` checks each entry
- **macOS defaults** (Dock, Finder, and other `defaults`-backed settings): Add a `domain|key|type|value|restart` line to `install/Defaultsfile` (e.g. `com.apple.dock|autohide|bool|true|Dock`), then run `make macos-defaults`. Only values that differ are written, and the restart app (`-` for none) is only killed when something changed. `dot health` reports drift via `dot defaults check`
- **Individual symlinks** (anything not stowed): Add a `source|destination` line to `install/Linkfile`, then run `make link-files`. `make link`, `make unlink`, `dot health`, and `make test-link` all read this file, so one line is all it takes
- **Aliases**: Edit `system/.alias`
- **Functions**: Edit `system/.function`
- **Environment variables**: Edit `system/.env`
- **PATH**: Edit `system/.path`
- **Claude Code settings**: Edit `claude/settings.json`
- **Claude Code skills**: Add to `claude/skills/`
- **Trusted signing keys**: Run `make signers` on a new machine, then commit `config/git/allowed_signers`
- **Ghostty terminal**: Edit `config/ghostty/config` (stowed to `~/.config/ghostty/config`); reload in-app with `Cmd+Shift+,`. Changes to window chrome (`macos-titlebar-style`, `window-title-font-family`) only take effect in windows opened after the reload. Any font named in that config must be installed system-wide via `install/Caskfile` — Ghostty resolves `font-family` for the terminal grid even when the font is not installed, but `window-title-font-family` goes through AppKit and silently falls back to the system font if the family name does not resolve

## Credits

Many thanks to the [dotfiles community](https://dotfiles.github.io).
