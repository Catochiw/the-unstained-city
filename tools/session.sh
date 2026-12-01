#!/bin/bash
# One short session with a hidden Chrome: wait for the machine-wide turn (tools/chrome-lock.sh), start Chrome on <port>
# with the game as its first tab (a page opened later is a background page and never draws), run the commands, stop Chrome.
#   tools/session.sh <port> '<extra url query, or empty>' '<shell commands, run from the project folder>'
#   tools/session.sh 9334 '' 'node tools/blow.js out/shots/x --port=9334 --enc=court --blows=a,b'
# Keep a session under five minutes (WATCHDOG seconds, default 290, stops the browser regardless). The profile is the
# tool's own (out/.chrome-<port>): nothing here touches the save of the person playing.
C="$(cd "$(dirname "$0")/.." && pwd)"; PORT="$1"; Q="$2"; CMD="$3"
if [ -z "$CITADEL_LOCKED" ]; then CITADEL_LOCKED=1 exec "$C/tools/chrome-lock.sh" "$0" "$@"; fi
PROF="$C/out/.chrome-$PORT"; mkdir -p "$PROF"
URL="http://localhost:8790/?cam=0,3,171,0,0&px=1000000&shot=1${Q:+&$Q}"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --remote-debugging-port="$PORT" --user-data-dir="$PROF" --window-size=1280,720 --enable-gpu --use-angle=metal --ignore-gpu-blocklist --no-first-run --no-default-browser-check --hide-scrollbars --mute-audio --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --disable-features=CalculateNativeWinOcclusion --autoplay-policy=no-user-gesture-required "$URL" > "$PROF.log" 2>&1 &
CPID=$!
( sleep "${WATCHDOG:-290}"; kill "$CPID" 2>/dev/null ) & WD=$!
for i in $(seq 1 80); do curl -s "http://127.0.0.1:$PORT/json/list" 2>/dev/null | grep -q "localhost:8790" && break; sleep 0.5; done
cd "$C"; bash -c "$CMD"; RC=$?
kill "$CPID" 2>/dev/null; sleep 0.5; pkill -f "user-data-dir=$PROF" 2>/dev/null; kill "$WD" 2>/dev/null
exit $RC
