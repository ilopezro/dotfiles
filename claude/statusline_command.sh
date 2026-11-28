#!/bin/bash
# Claude Code status line: robbyrussell-themed context window usage

input=$(cat)

used=$(echo "$input" | jq -r '.context_window.used_percentage // empty')
remaining=$(echo "$input" | jq -r '.context_window.remaining_percentage // empty')
model=$(echo "$input" | jq -r '.model.display_name // empty')
cost=$(echo "$input" | jq -r '.cost.total_cost_usd // empty')
rate_5h=$(echo "$input" | jq -r '.rate_limits.five_hour.used_percentage // empty')
rate_7d=$(echo "$input" | jq -r '.rate_limits.seven_day.used_percentage // empty')
reset_5h=$(echo "$input" | jq -r '.rate_limits.five_hour.resets_at // empty')
reset_7d=$(echo "$input" | jq -r '.rate_limits.seven_day.resets_at // empty')

# Colors (robbyrussell theme)
GREEN='\033[1;32m'
RED='\033[1;31m'
CYAN='\033[0;36m'
BLUE='\033[1;34m'
YELLOW='\033[0;33m'
RESET='\033[0m'

# Build progress bar (20 chars wide)
build_bar() {
  local pct="$1"
  local width=20
  local filled=$(( pct * width / 100 ))
  local empty=$(( width - filled ))
  local bar=""
  local i
  for (( i=0; i<filled; i++ )); do bar="${bar}#"; done
  for (( i=0; i<empty; i++ )); do  bar="${bar}-"; done
  echo "$bar"
}

cost_fmt=$(printf '$%.2f' "${cost:-0}")

# Build rate limit string with color thresholds (same as context: <=20 green, <=50 yellow, else red)
rate_color() {
  local pct="$1"
  if [ "$pct" -le 20 ]; then echo "$GREEN"
  elif [ "$pct" -le 50 ]; then echo "$YELLOW"
  else echo "$RED"
  fi
}

# Format seconds-until-reset as a compact countdown (e.g. 3d4h, 2h13m, 45m)
fmt_until() {
  local target="$1"
  local now diff d h m
  now=$(date +%s)
  diff=$(( target - now ))
  [ "$diff" -lt 0 ] && diff=0
  d=$(( diff / 86400 ))
  h=$(( (diff % 86400) / 3600 ))
  m=$(( (diff % 3600) / 60 ))
  if [ "$d" -gt 0 ]; then printf '%dd%dh' "$d" "$h"
  elif [ "$h" -gt 0 ]; then printf '%dh%dm' "$h" "$m"
  else printf '%dm' "$m"
  fi
}

rate_info=""
if [ -n "$rate_5h" ]; then
  r5=$(printf "%.0f" "$rate_5h")
  c=$(rate_color "$r5")
  rate_info="${rate_info}${BLUE}5h:${RESET}${c}${r5}%${RESET}"
  [ -n "$reset_5h" ] && rate_info="${rate_info} ${CYAN}($(fmt_until "$reset_5h"))${RESET}"
fi
if [ -n "$rate_7d" ]; then
  r7=$(printf "%.0f" "$rate_7d")
  c=$(rate_color "$r7")
  [ -n "$rate_info" ] && rate_info="${rate_info} "
  rate_info="${rate_info}${BLUE}7d:${RESET}${c}${r7}%${RESET}"
  [ -n "$reset_7d" ] && rate_info="${rate_info} ${CYAN}($(fmt_until "$reset_7d"))${RESET}"
fi

# Line 2's label is resolved up front so both lines pad to the same width and their first | lines up
dir=$(echo "$input" | jq -r '.workspace.current_dir // .cwd // empty')
[ -z "$dir" ] && dir="$PWD"
rel=""
if toplevel=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null); then
  name=$(basename "$toplevel")
  rel=${dir#"$toplevel"}
  [ "$rel" = "$dir" ] && rel=""
else
  toplevel=""
  name=$(basename "$dir")
fi
label="${name}${rel}"
width=$(( ${#model} > ${#label} ? ${#model} : ${#label} ))
model_pad=$(printf '%*s' $(( width - ${#model} )) '')
label_pad=$(printf '%*s' $(( width - ${#label} )) '')

if [ -n "$used" ] && [ -n "$remaining" ]; then
  used_int=$(printf "%.0f" "$used")
  remaining_int=$(printf "%.0f" "$remaining")

  # Color-code used percentage: 0-20 green, 21-50 yellow, 51-100 red
  if [ "$used_int" -le 20 ]; then
    USED_COLOR="$GREEN"
  elif [ "$used_int" -le 50 ]; then
    USED_COLOR="$YELLOW"
  else
    USED_COLOR="$RED"
  fi

  # Color-code remaining percentage (inverse of used): 80-100 green, 50-79 yellow, 0-49 red
  if [ "$remaining_int" -ge 80 ]; then
    REMAINING_COLOR="$GREEN"
  elif [ "$remaining_int" -ge 50 ]; then
    REMAINING_COLOR="$YELLOW"
  else
    REMAINING_COLOR="$RED"
  fi

  bar=$(build_bar "$used_int")
  printf "${GREEN}➜${RESET}  ${CYAN}%s${RESET}%s  ${BLUE}|${RESET}  ${BLUE}[${USED_COLOR}%s${BLUE}]${RESET} ${USED_COLOR}%s%%${RESET} used / ${REMAINING_COLOR}%s%%${RESET} remaining  ${BLUE}|${RESET}  ${YELLOW}%s${RESET}" \
    "$model" "$model_pad" "$bar" "$used_int" "$remaining_int" "$cost_fmt"
  if [ -n "$rate_info" ]; then
    printf "  ${BLUE}|${RESET}  "
    printf "%b" "$rate_info"
  fi
else
  printf "${GREEN}➜${RESET}  ${CYAN}%s${RESET}%s  ${BLUE}|${RESET}  ${BLUE}[${YELLOW}-------------------${BLUE}]${RESET} no usage yet  ${BLUE}|${RESET}  ${YELLOW}%s${RESET}" "$model" "$model_pad" "$cost_fmt"
  if [ -n "$rate_info" ]; then
    printf "  ${BLUE}|${RESET}  "
    printf "%b" "$rate_info"
  fi
fi

# Second line: repo (or folder) name and git branch, prefixed with the same arrow as line 1 (Claude Code strips leading spaces)
MAGENTA='\033[1;35m'
BOLD_CYAN='\033[1;36m'
DIM='\033[2m'
if [ -n "$toplevel" ]; then
  branch=$(git -C "$dir" --no-optional-locks branch --show-current 2>/dev/null)
  hash=$(git -C "$dir" --no-optional-locks rev-parse --short HEAD 2>/dev/null)
  [ -z "$branch" ] && branch="$hash"

  # Mid-rebase HEAD is detached; name the branch being rebased and the step instead
  state=""
  gitdir=$(git -C "$dir" rev-parse --absolute-git-dir 2>/dev/null)
  for r in rebase-merge rebase-apply; do
    [ -d "$gitdir/$r" ] || continue
    head_name=$(cat "$gitdir/$r/head-name" 2>/dev/null)
    [ -n "$head_name" ] && branch=${head_name#refs/heads/}
    step=$(cat "$gitdir/$r/msgnum" "$gitdir/$r/next" 2>/dev/null | head -1)
    total=$(cat "$gitdir/$r/end" "$gitdir/$r/last" 2>/dev/null | head -1)
    state=" ${RED}rebasing${step:+ $step/$total}${RESET}"
  done
  [ -f "$gitdir/MERGE_HEAD" ] && state=" ${RED}merging${RESET}"
  [ -f "$gitdir/CHERRY_PICK_HEAD" ] && state=" ${RED}cherry-picking${RESET}"

  [ -n "$(git -C "$dir" --no-optional-locks status --porcelain 2>/dev/null | head -1)" ] && state="${state} ${YELLOW}●${RESET}"
  if counts=$(git -C "$dir" --no-optional-locks rev-list --left-right --count '@{upstream}...HEAD' 2>/dev/null); then
    behind=${counts%%[[:space:]]*}
    ahead=${counts##*[[:space:]]}
    [ "$ahead" -gt 0 ] && state="${state} ${GREEN}↑${ahead}${RESET}"
    [ "$behind" -gt 0 ] && state="${state} ${RED}↓${behind}${RESET}"
  fi

  # Skip the hash when it is already standing in for the branch name (detached HEAD)
  hash_info=""
  [ -n "$hash" ] && [ "$hash" != "$branch" ] && hash_info=" ${DIM}@${hash}${RESET}"
  upstream=$(git -C "$dir" --no-optional-locks rev-parse --abbrev-ref '@{upstream}' 2>/dev/null)
  upstream_hash=$(git -C "$dir" --no-optional-locks rev-parse --short '@{upstream}' 2>/dev/null)
  [ -n "$upstream_hash" ] && [ "$upstream_hash" != "$hash" ] && hash_info="${hash_info} ${DIM}${upstream}@${upstream_hash}${RESET}"

  printf "\n${GREEN}➜${RESET}  ${BOLD_CYAN}%s${RESET}${DIM}%s${RESET}%s  ${BLUE}|${RESET}  ${MAGENTA}⎇ %s${RESET}%b%b" \
    "$name" "$rel" "$label_pad" "$branch" "$hash_info" "$state"
else
  printf "\n${GREEN}➜${RESET}  ${BOLD_CYAN}%s${RESET}" "$name"
fi
