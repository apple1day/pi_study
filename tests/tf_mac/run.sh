#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
src=../../examples/xiao_tf_camera/main
export MACOSX_DEPLOYMENT_TARGET=13.0
cc -std=c11 -Wall -Wextra -Werror -c "$src/mov.c" -o "$work/mov.o"
swiftc -swift-version 5 -parse-as-library -import-objc-header "$src/mov.h" \
    SmokeTest.swift "$work/mov.o" -o "$work/check"
"$work/check" "$work/synthetic.MOV"
