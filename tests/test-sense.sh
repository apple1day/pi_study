#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
for unit in shutter recorder; do
  "${CC:-cc}" -std=c11 -Wall -Wextra -Werror -pedantic \
    "tests/tf_${unit}/test_${unit}.c" -o "$work/$unit"
  "$work/$unit"
done
src=examples/xiao_tf_camera/main
"${CC:-cc}" -std=c11 -D_POSIX_C_SOURCE=200809L -Wall -Wextra -Werror -pedantic \
  -Itests/tf_frames -I"$src" tests/tf_frames/test_frames.c \
  "$src/frames.c" "$src/recorder.c" "$src/mov.c" -DTF_ROOT='"."' -o "$work/frames"
"$work/frames"
python3 -m unittest discover -s tests/tf_mov -v
