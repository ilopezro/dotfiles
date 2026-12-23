import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stowedStatus, walkFiles } from "@/commands/health.ts";

test("stowedStatus accepts direct symlinks and Stow-folded parent directories", () => {
  const dir = mkdtempSync(join(tmpdir(), "dot-health-"));
  try {
    const src = join(dir, "repo");
    const home = join(dir, "home");
    const config = join(home, ".config");
    mkdirSync(join(src, "ghostty"), { recursive: true });
    mkdirSync(config, { recursive: true });
    writeFileSync(join(src, ".zshrc"), "");
    writeFileSync(join(src, "ghostty/config"), "");

    symlinkSync(join(src, ".zshrc"), join(home, ".zshrc"));
    symlinkSync(join(src, "ghostty"), join(config, "ghostty"));

    expect(stowedStatus(join(home, ".zshrc"), home)).toBe(true);
    expect(stowedStatus(join(config, "ghostty/config"), config)).toBe(true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("stowedStatus flags unlinked files and dangling symlinks", () => {
  const dir = mkdtempSync(join(tmpdir(), "dot-health-"));
  try {
    const home = join(dir, "home");
    mkdirSync(home, { recursive: true });
    writeFileSync(join(home, ".zshrc"), "");
    symlinkSync(join(dir, "missing"), join(home, ".asdfrc"));

    expect(stowedStatus(join(home, ".zshrc"), home)).toBe("not linked");
    expect(stowedStatus(join(home, ".missing"), home)).toBe("not linked");
    expect(stowedStatus(join(home, ".asdfrc"), home)).toBe("dangling link");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("walkFiles lists nested files sorted and skips .DS_Store", () => {
  const dir = mkdtempSync(join(tmpdir(), "dot-health-"));
  try {
    mkdirSync(join(dir, "git"), { recursive: true });
    mkdirSync(join(dir, "ghostty"), { recursive: true });
    writeFileSync(join(dir, ".DS_Store"), "");
    writeFileSync(join(dir, "git/config"), "");
    writeFileSync(join(dir, "ghostty/config"), "");

    expect(walkFiles(dir)).toEqual(["ghostty/config", "git/config"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
