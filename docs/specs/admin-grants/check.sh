#!/usr/bin/env bash
# Runs TLC on every configuration and compares each result with the expected one.
# Usage: TLA2TOOLS=/path/to/tla2tools.jar ./check.sh
# Needs Docker. Get the jar (v1.8.0) from https://github.com/tlaplus/tlaplus/releases
set -euo pipefail

: "${TLA2TOOLS:?set TLA2TOOLS to the path of tla2tools.jar}"
jar="$(cd "$(dirname "$TLA2TOOLS")" && pwd)/$(basename "$TLA2TOOLS")"
spec="$(cd "$(dirname "$0")" && pwd)"
failed=0

expect() {
	local config="$1" want="$2" output got
	output=$(docker run --rm --network none -v "$spec":/spec:ro -v "$jar":/tla2tools.jar:ro -w /spec \
		eclipse-temurin:21-jre java -XX:+UseParallelGC -cp /tla2tools.jar tlc2.TLC \
		-metadir /tmp/states -config "$config.cfg" AdminGrants.tla 2>&1) || true
	if grep -q "No error has been found" <<<"$output"; then
		got="holds"
	else
		got=$(sed -n 's/^Error: Invariant \(.*\) is violated.*/\1/p' <<<"$output" | head -1)
	fi
	if [[ "$got" == "$want" ]]; then
		echo "ok    $config: $want"
	else
		echo "FAIL  $config: expected $want, got ${got:-an error}"
		echo "$output" | tail -30
		failed=1
	fi
}

expect role-lock holds
expect broken-count-outside AtLeastOneAdmin
expect row-lock-two-callers holds
expect row-lock-grant-check holds
expect row-lock-three-callers AtLeastOneAdmin
expect row-lock-stale-grantor GrantorStillAdmin
exit "$failed"
