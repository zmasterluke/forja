#!/bin/sh
# Publica dist/ no branch gh-pages, com histórico linear. Uso: npm run build && sh scripts/publish.sh
set -e
root=$(git rev-parse --show-toplevel); url=$(git -C "$root" remote get-url origin); tmp=$(mktemp -d)
git clone -q --depth 1 -b gh-pages "$url" "$tmp" 2>/dev/null || { git init -q -b gh-pages "$tmp"; git -C "$tmp" remote add origin "$url"; }
find "$tmp" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
cp -R "$root/dist/." "$tmp/"; touch "$tmp/.nojekyll"
git -C "$tmp" add -A
git -C "$tmp" diff --cached --quiet && { echo "Nada mudou"; exit 0; }
git -C "$tmp" commit -q -m "Publica $(git -C "$root" rev-parse --short HEAD)" -m "${TRAILER:-}"
git -C "$tmp" push -q origin gh-pages && echo "Publicado"
