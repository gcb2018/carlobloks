#!/bin/bash
# Makes the CV PDFs from cv.en.html and cv.nl.html. Needs Google Chrome on a Mac.
# Usage: ./cv/build.sh
#
# The PDFs for the website (static/docs/) have no phone number. If cv/private/phone.txt exists, this
# also makes a version with the number in cv/private/, to send by hand. Git ignores that folder.
set -euo pipefail
cd "$(dirname "$0")"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
pdf() { "$chrome" --headless --disable-gpu --no-pdf-header-footer --print-to-pdf="$2" "file://$1" 2>/dev/null; echo "Made ${2#"$PWD/"}"; }
for lang in en nl; do
  name="CV_Carlo_Bloks_$(echo "$lang" | tr a-z A-Z)"
  pdf "$PWD/cv.$lang.html" "$(cd .. && pwd)/static/docs/$name.pdf"
  if [ -f private/phone.txt ]; then
    phone="$(head -1 private/phone.txt)"
    sed -e "s|<!-- phone -->|<a href=\"tel:${phone// /}\">$phone</a> \&nbsp;·\&nbsp; |" -e 's|"cv.css"|"../cv.css"|' -e 's|"../static/|"../../static/|' "cv.$lang.html" > "private/cv.$lang.html"
    pdf "$PWD/private/cv.$lang.html" "$PWD/private/${name}_phone.pdf"
    rm "private/cv.$lang.html"
  fi
done
