#!/bin/bash
set -euo pipefail

# Puts screenshots in a pull request description, uploaded the way GitHub
# uploads an image pasted into a comment (a user-attachments URL), with
# `gh pr edit --attach`. Replaces the description's "## Screenshots" section,
# or adds it at the end, with each caption followed by its image.
#
# Usage: scripts/pr_screenshots.sh <pr-number> '<screenshot.png>#<caption>'...

: "${1:?Usage: scripts/pr_screenshots.sh <pr-number> '<screenshot.png>#<caption>'...}"
PR="$1"
shift
if [ "$#" -eq 0 ]; then
  echo "No screenshots given" >&2
  exit 1
fi

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
# gh finds the pull request from the repository, wherever the screenshots are.
repo_gh() { (cd "$PROJECT_DIR" && gh "$@"); }

body="$(mktemp)"
trap 'rm -f "$body"' EXIT

# The description without its old "## Screenshots" section (up to the next
# "## " heading). Command substitution drops the trailing blank lines.
description="$(repo_gh pr view "$PR" --json body --jq .body |
  awk '/^## Screenshots[[:space:]]*$/ { skip = 1; next } /^## / { skip = 0 } !skip')"
printf '%s\n\n## Screenshots\n' "$description" > "$body"

attach=()
for screenshot in "$@"; do
  file="${screenshot%%#*}"
  caption="${screenshot#*#}"
  if [ "$caption" = "$screenshot" ]; then
    echo "No caption for $file: pass '<screenshot.png>#<caption>'" >&2
    exit 1
  fi
  if [ ! -f "$file" ]; then
    echo "No such file: $file" >&2
    exit 1
  fi
  path="$(realpath "$file")"
  # gh rewrites this local path to the uploaded image's URL.
  printf '\n%s\n\n![%s](%s)\n' "$caption" "$caption" "$path" >> "$body"
  attach+=(--attach "$path")
done

repo_gh pr edit "$PR" --body-file "$body" "${attach[@]}"
