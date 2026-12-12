#!/bin/bash
# Copies the three image sets into public/images as 1024x600 WebP.
# Safe to re-run: files that already exist are skipped.
#   dall-e-3       <- Drive: Mode 1: Open AI – DALL-E/Low-Res
#   nano-banana    <- Drive: Mode 2: Google – Imagen & Nano Banana/final
#   nano-banana-3  <- ../ai-art-box-generator/generated-images/nano-banana-3/2-subjects
set -e
cd "$(dirname "$0")/.."
DRIVE="${DRIVE:-$HOME/Library/CloudStorage/GoogleDrive-leo@leomancinidesign.com/My Drive/🎨 Design/Design Play/AI Art Box/Images (1)}"
NB3="${NB3:-../ai-art-box-generator/generated-images/nano-banana-3/2-subjects}"

sync() { # name, source dir
  mkdir -p "public/images/$1"
  for src in "$2"/[0-5]-[0-5]-[0-5].*; do
    [ -e "$src" ] || continue
    base=$(basename "$src"); out="public/images/$1/${base%.*}.webp"
    [ -e "$out" ] && continue
    magick "$src" -resize '1024x600^' -gravity center -extent 1024x600 -quality 80 "$out"
  done
  echo "$1: $(ls "public/images/$1" | wc -l | tr -d ' ') / 216"
}
sync dall-e-3 "$DRIVE/Mode 1: Open AI – DALL-E/Low-Res"
sync nano-banana "$DRIVE/Mode 2: Google – Imagen & Nano Banana/final"
sync nano-banana-3 "$NB3"
