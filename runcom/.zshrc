# .env and .path must load before OMZ initializes plugins (e.g. asdf) and before fpath uses HOMEBREW_PREFIX/ASDF_DATA_DIR
for DOTFILE in "$HOME/dotfiles/system/.env" "$HOME/dotfiles/system/.path"; do
  [ -f "$DOTFILE" ] && source "$DOTFILE"
done

# Path to your Oh My Zsh installation.
export ZSH="$HOME/.oh-my-zsh"

ZSH_THEME="robbyrussell"

zstyle ':omz:update' mode disabled

COMPLETION_WAITING_DOTS="true"

plugins=(git asdf zsh-autosuggestions zsh-syntax-highlighting)

# fpath must be set before OMZ sources compinit
fpath=(
  "$HOME/dotfiles/completions"
  ${HOMEBREW_PREFIX:+"$HOMEBREW_PREFIX/share/zsh/site-functions"}
  "${ASDF_DATA_DIR:-$HOME/.asdf}/completions"
  "$HOME/.local/share/zsh/site-functions"
  $fpath
)

source $ZSH/oh-my-zsh.sh

zstyle ':completion:*' menu select
# `make <Tab>` offers only runnable targets, in any project. Without these, zsh also
# lists every variable (for `make VAR=value`) and every file, and it reads the
# Makefile as raw text, so a rule named `$(VAR):` shows up unexpanded. call-command
# asks make itself (`make -nsp`, a dry run) for the evaluated target list instead;
# path-like and dot-prefixed targets are build files and internals, not commands.
zstyle ':completion:*:*:make:*' tag-order 'targets'
zstyle ':completion:*:make:*:targets' call-command true
zstyle ':completion:*:*:make:*:targets' ignored-patterns '*/*' '.*'

# Source remaining dotfiles system config (.env and .path were already sourced above)
for DOTFILE in "$HOME/dotfiles/system"/.*; do
  [[ "${DOTFILE:t}" == ".env" || "${DOTFILE:t}" == ".path" ]] && continue
  [ -f "$DOTFILE" ] && source "$DOTFILE"
done

[ -f "$HOME/.safe-chain/scripts/init-posix.sh" ] && source "$HOME/.safe-chain/scripts/init-posix.sh"
