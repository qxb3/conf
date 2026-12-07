#!/bin/bash

# welp keeps its own daemon and stores no state, so the last wallpaper picked in the
# bar is remembered here and restored on login (awww did this from its own cache).
last="$HOME/.cache/welp/last-wallpaper"

welp ping >/dev/null 2>&1 && exit 0

if [ -f "$last" ] && [ -f "$(cat "$last")" ]; then
  welp daemon --wallpaper "$(cat "$last")" &
else
  welp daemon &
fi
