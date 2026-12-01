#!/bin/bash
# One hidden browser on this machine at a time (several at once brought the user's computer to its knees).
#   tools/chrome-lock.sh <command …>      e.g.  tools/chrome-lock.sh bash my-session.sh
# Waits its turn (the lock is a directory under out/), runs the command, lets go. The command must START its browser,
# do its captures and STOP the browser, all inside: keep a turn under five minutes. A lock older than eight minutes is
# taken to be abandoned.
L="$(cd "$(dirname "$0")/.." && pwd)/out/.chrome-lock"
mkdir -p "$(dirname "$L")"
while ! mkdir "$L" 2>/dev/null; do
  if [ -d "$L" ] && [ $(( $(date +%s) - $(stat -f %m "$L") )) -gt 480 ]; then rm -rf "$L"; continue; fi
  sleep 4
done
trap 'rm -rf "$L"' EXIT
"$@"
