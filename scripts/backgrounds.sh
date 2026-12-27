#!/bin/sh
# Match the original 12 fps canvas: scale to a ~333px grid, flatten transparency
# against black and vary the threshold by +/-10. Store the light theme directly.
set -eu
cd "$(dirname "$0")/.."
mkdir -p public/backgrounds
encode() {
  base="public/backgrounds/$1"
  still=$2
  shift 2
  ffmpeg -nostdin -v error -y "$@" -an -filter_complex \
    "[0:v]fps=12,scale=334:188:flags=neighbor,format=yuva420p[fg];color=black:s=334x188:r=12[bg];[bg][fg]overlay=shortest=1,scale=out_range=full,format=gray,geq=lum='if(lt(lum(X,Y),118+20*random(1)),255,0)',setsar=1" \
    -c:v libx264 -preset slow -crf 12 -pix_fmt yuv420p -movflags +faststart "$base.mp4"
  ffmpeg -nostdin -v error -y -ss "$still" -i "$base.mp4" -vf format=monob -frames:v 1 "$base.png"
}
# The native VP9 decoder discards alpha. Use libvpx for the comet.
encode home 3.1 -c:v libvpx-vp9 -i "${HOME_CLIP:-https://wh9xsi1isi.ufs.sh/f/3pCuYtORE70iQcTd1tzKQmgchpDLvW6HRVeJosuUikOnjwbf}"
encode writing 21 -i "${WRITING_CLIP:-https://wh9xsi1isi.ufs.sh/f/3pCuYtORE70iFh1vC2kQTmgCPNMpYynkzK4WXJelbq527Zjo}"
