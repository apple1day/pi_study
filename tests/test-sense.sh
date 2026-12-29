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
python3 -m unittest discover -s tests/tf_mov -v
