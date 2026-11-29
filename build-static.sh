#!/bin/sh
# Build csTimer + X-Cross trainer and render a static, PHP-free copy.
#
#   ./build-static.sh [output-dir]      (default: docs, which GitHub Pages can serve)
#
# Needs: make, java (closure compiler in lib/), php (only at build time).
# The result is plain files: open index.html through any static web server.
set -e
cd "$(dirname "$0")"
out="${1:-docs}"

make

rm -rf "$out"
mkdir -p "$out/js" "$out/css"

# English page with the language strings inlined; drop the app-cache attribute
# and the upstream author's analytics snippet (this is a fork, not cstimer.net)
php -d include_path=dist dist/timer.php 2>/dev/null \
	| sed 's/<html manifest="cache.manifest">/<html>/' \
	| awk '
		/<script type="text\/javascript">/ { held = $0; holding = 1; next }
		holding && /var _hmt/ { skipping = 1; holding = 0; next }
		holding { print held; holding = 0 }
		skipping { if ($0 ~ /<\/script>/) skipping = 0; next }
		{ print }
	' \
	| awk -v shim=src/js/tools/xcross/storageshim.html '
		/js\/jquery.min.js/ { while ((getline line < shim) > 0) print line }
		{ print }
	' > "$out/index.html"

cp dist/js/jquery.min.js dist/js/cstimer.js dist/js/twisty.js "$out/js/"
cp dist/css/style.css "$out/css/"
cp dist/jstimer.webmanifest dist/jstimer512x512.png "$out/"
sed "s/'timer.php',/'index.html',/" dist/sw.js > "$out/sw.js"
touch "$out/.nojekyll"

echo "Static site written to $out/ ($(du -sh "$out" | cut -f1))"
