#!/bin/zsh
MOVE_ESTIMATE_DIR="$(cd -- "$(dirname -- "$0")" && pwd)"
cd -- "$MOVE_ESTIMATE_DIR" || exit 1
print 'Move Estimate: http://127.0.0.1:4174/'
print 'Keep this Terminal window open. Press Ctrl+C to stop the server.'
python3 -m http.server 4174 --bind 127.0.0.1 --directory "$MOVE_ESTIMATE_DIR"
