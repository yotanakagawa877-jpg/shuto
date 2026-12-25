#!/bin/sh
# v6.13 try-and-error loop: build -> (optional deck re-solve) -> snapshot -> scorecard compared with the last run.
# usage: sh tools/v6/loop.sh [deck]   ; exits 1 when a metric got worse than the last run (list printed)
cd "$(dirname "$0")/../.."
VERSION=v6dev sh tools/bundle.sh > /tmp/loop_build.log 2>&1 || { cat /tmp/loop_build.log; exit 2; }
grep -q ERROR /tmp/loop_build.log && { head -20 /tmp/loop_build.log; exit 2; }
if [ "$1" = deck ]; then
  cp /tmp/world_before_dk.json data/world.json && python3 tools/b64parts.py > /dev/null 2>&1
  sh test/play/snap.sh > /dev/null; node tools/v6/deck.mjs && python3 tools/v6/deck_merge.py && python3 tools/b64parts.py > /dev/null 2>&1
fi
sh test/play/snap.sh > /dev/null
node test/play/check.mjs || exit 2
node -e '
const a = require("/tmp/check.json"), b = (() => { try { return require("/tmp/check.prev.json"); } catch (e) { return null; } })();
if (!b) process.exit(0);
const worse = ["step","air","grade","gapMax","gapN","onroad","clash","low","railDeck","railRail","isolated","deadEnds","errors"].filter((k) => a[k] > b[k] * 1.02 + 0.01);
worse.length && console.log("WORSE:", worse.join(" ")); process.exit(worse.length ? 1 : 0);'
