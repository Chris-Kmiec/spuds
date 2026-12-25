#!/usr/bin/env bash
# Copy a variant overlay (evals/variants/<name>/) over the repo root, so its
# CLAUDE.md, .claude/, scripts and package.json become the live rules.
# Commit the result to evaluate it; `git checkout -- . && git clean -fd`
# puts things back.
set -euo pipefail
name="${1:?usage: apply-variant.sh <variant>}"
root="$(git rev-parse --show-toplevel)"
src="$root/evals/variants/$name"
[ -d "$src" ] || { echo "no variant at $src"; exit 1; }
(cd "$src" && find . -type f) | while read -r f; do
  mkdir -p "$root/$(dirname "$f")"; cp "$src/$f" "$root/$f"
done
echo "applied variant '$name':"; (cd "$src" && find . -type f | sed 's#^\./#  #')
