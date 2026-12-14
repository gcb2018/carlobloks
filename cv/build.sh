#!/bin/bash
# Makes the CV PDFs from cv.en.html and cv.nl.html. Needs Google Chrome on a Mac.
# Usage: ./cv/build.sh
set -euo pipefail
cd "$(dirname "$0")"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for lang in en nl; do
  out="$PWD/../static/docs/CV_Carlo_Bloks_$(echo "$lang" | tr a-z A-Z).pdf"
  "$chrome" --headless --disable-gpu --no-pdf-header-footer --print-to-pdf="$out" "file://$PWD/cv.$lang.html" 2>/dev/null
  echo "Made static/docs/$(basename "$out")"
done
