#!/bin/bash
# Build the game as a plain static site, ready to put online — and, only when asked, put it there.
#   tools/release.sh                 build out/site (+ out/unstained-city-itch.zip for an itch.io HTML5 page)
#   tools/release.sh --cloudflare    the same, then upload out/site to Cloudflare Pages (needs `npx wrangler login` once;
#                                    the project is created on first upload; the address is printed at the end)
# What goes online is only out/site: the page, the code, the compact assets (assets/pack) and the small json/textures they
# need — never the sources, the bake, or anyone's save. Nothing is uploaded unless --cloudflare is given.
set -e
C="$(cd "$(dirname "$0")/.." && pwd)"; cd "$C"
PROJECT="${PROJECT:-unstained-city}"

echo "· building out/site"
node tools/pack.js --site=out/site
mkdir -p out/site/assets/fonts && cp public/assets/fonts/* out/site/assets/fonts/      # (the bundled type: style.css)

# Caching for a static host (Cloudflare Pages and Netlify read _headers): what carries a content hash is kept a year;
# the page and its code are checked again on every visit (a cheap 304 when nothing changed), so an update shows at once.
cat > out/site/_headers <<'EOF'
/assets/pack/*
  Cache-Control: public, max-age=31536000, immutable
/assets/pack/*.gz
  Content-Type: application/octet-stream
/assets/fonts/*
  Cache-Control: public, max-age=2592000
/
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/js/*
  Cache-Control: no-cache
/style.css
  Cache-Control: no-cache
/*
  X-Content-Type-Options: nosniff
EOF

FILES=$(find out/site -type f | wc -l | tr -d ' '); SIZE=$(du -sh out/site | cut -f1)
BIG=$(find out/site -type f -size +24M | head -1)
echo "· out/site: $FILES files, $SIZE"
if [ -n "$BIG" ]; then echo "  ! larger than Cloudflare's 25 MiB per file: $BIG"; fi

# itch.io: an HTML5 project takes a zip with index.html at its top (at most 1000 files)
rm -f out/unstained-city-itch.zip
if [ -z "$CF_PAGES" ] && command -v zip >/dev/null 2>&1; then      # (not on Cloudflare's build machine: only out/site goes online there)
  (cd out/site && zip -qr ../unstained-city-itch.zip . -x '_headers')
  echo "· out/unstained-city-itch.zip: $(du -h out/unstained-city-itch.zip | cut -f1) (for itch.io: Kind of project → HTML, upload, tick “This file will be played in the browser”)"
else echo "· no zip on this machine: the itch.io zip is skipped"; fi

if [ "$1" = "--cloudflare" ]; then
  echo "· uploading to Cloudflare Pages, project $PROJECT"
  npx wrangler pages deploy out/site --project-name="$PROJECT" --branch=main --commit-dirty=true
fi
