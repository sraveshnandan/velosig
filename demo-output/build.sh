#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$ROOT/frames" "$ROOT/audio" "$ROOT/clips"
TTS_BIN="${TTS_BIN:-/tmp/velosig-demo-venv/bin/edge-tts}"
CHROME="${CHROME:-/usr/bin/chromium}"
for scene in "$ROOT"/scenes/*.html; do
  id="$(basename "$scene" .html)"
  "$CHROME" --headless --no-sandbox --disable-gpu --hide-scrollbars --window-size=1920,1080 --screenshot="$ROOT/frames/$id.png" "file://$scene" >/dev/null 2>&1
  "$TTS_BIN" --voice en-US-AndrewNeural --file "$ROOT/narration/$id.txt" --write-media "$ROOT/audio/$id.mp3" >/dev/null
done

durations=(4 7 7 6 6 5)
i=0
for frame in "$ROOT"/frames/*.png; do
  id="$(basename "$frame" .png)"
  d="${durations[$i]}"
  ffmpeg -y -hide_banner -loglevel error -loop 1 -i "$frame" -vf "zoompan=z='min(zoom+0.0008,1.04)':d=$((d*30)):s=1920x1080:fps=30,rotate='0.004*sin(2*PI*t/4)':fillcolor=0x080d12,crop=1920:1080,format=yuv420p" -t "$d" -c:v libx264 -preset medium -crf 19 "$ROOT/clips/$id.mp4"
  i=$((i+1))
done
printf "file '%s'\n" "$ROOT"/audio/*.mp3 > "$ROOT/audio-concat.txt"
ffmpeg -y -hide_banner -loglevel error -f concat -safe 0 -i "$ROOT/audio-concat.txt" -c:a aac -b:a 160k "$ROOT/audio-full.m4a"
ffmpeg -y -hide_banner -loglevel error \
  -i "$ROOT/clips/01-hook.mp4" -i "$ROOT/clips/02-discover.mp4" -i "$ROOT/clips/03-score.mp4" -i "$ROOT/clips/04-enrich.mp4" -i "$ROOT/clips/05-draft.mp4" -i "$ROOT/clips/06-cta.mp4" -i "$ROOT/audio-full.m4a" \
  -filter_complex "[0:v][1:v]xfade=transition=zoomin:duration=0.45:offset=3.55[v01];[v01][2:v]xfade=transition=zoomin:duration=0.45:offset=10.10[v02];[v02][3:v]xfade=transition=circleopen:duration=0.45:offset=16.65[v03];[v03][4:v]xfade=transition=zoomin:duration=0.45:offset=22.20[v04];[v04][5:v]xfade=transition=diagtl:duration=0.45:offset=27.75[v]" \
  -map "[v]" -map 6:a -t 32.75 -c:v libx264 -preset medium -crf 19 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart "$ROOT/velosig-demo-35s.mp4"
ffprobe -v error -show_entries format=duration:stream=codec_type,width,height -of default=noprint_wrappers=1 "$ROOT/velosig-demo-35s.mp4"
