#!/usr/bin/env bash
set -euo pipefail

SOURCE="https://github.com/ilopezro/dotfiles"
TARBALL="$SOURCE/tarball/main"
TARGET="$HOME/dotfiles"

if [ -d "$TARGET" ]; then
  echo "Dotfiles already installed at $TARGET"
  exit 1
fi

echo "Installing dotfiles..."
if command -v git &>/dev/null; then
  git clone "$SOURCE" "$TARGET"
elif command -v curl &>/dev/null; then
  mkdir -p "$TARGET"
  curl -fsSL "$TARBALL" | tar -xzv -C "$TARGET" --strip-components=1
elif command -v wget &>/dev/null; then
  mkdir -p "$TARGET"
  wget -qO - "$TARBALL" | tar -xzv -C "$TARGET" --strip-components=1
else
  echo "No git, curl, or wget available. Aborting."
  exit 1
fi

echo "Done! Now run:"
echo "  cd ~/dotfiles && make"
