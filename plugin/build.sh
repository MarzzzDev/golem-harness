#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
server=${1:?usage: plugin/build.sh <paper server folder>}
classpath=$(find "$server/versions" "$server/libraries" -name '*.jar' ! -name 'server-*.jar' | paste -sd:)
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
javac -proc:none -cp "$classpath" -d "$out" $(find src -name '*.java')
jar --create --file ClaudeLogin.jar -C "$out" . -C res .
