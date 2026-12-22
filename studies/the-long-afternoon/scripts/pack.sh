#!/bin/sh
# Regenerate the delivery images with libwebp. Keep the full PNG masters.
set -eu
cd "$(dirname "$0")/.."
mkdir -p src/packed
pack() {
  name=$1
  shift
  cwebp -quiet -sharp_yuv -q 94 -m 6 -mt "$@" -o "src/packed/$name.webp"
}
pack open-bank src/open-bank.png
pack ridge src/ridge.png
pack 07-rest references/character/07-rest.png
pack lookout src/lookout.png
# Only these two rectangles are sampled from the old character sheet.
pack gear -crop 1298 700 286 180 references/character/04-bucket.png
pack balloon -crop 1008 94 52 62 references/character/04-bucket.png
cwebp -quiet -q 86 -sharp_yuv -m 6 art/arrival.png -o src/packed/arrival.webp
