#!/usr/bin/env bash
# Runs a command against a throwaway AWS Emulator in Docker (docs/testing-emulator.md):
#
#   hack/emulator/run.sh go test -tags=emulator ./test/emulator/
#
# Builds the pinned image if this Docker has not got it yet, starts one container with
# telemetry off on a free local port, waits for its health check, points the AWS SDK at it
# through the environment (AWS_ENDPOINT_URL, AWS_CA_BUNDLE, the run's own credentials), runs
# the command, and stops and removes the container whatever the command did. State lives in the
# container's memory only, so every run starts from an empty emulator.
#
# EMULATOR_VERSION and EMULATOR_RPM_SHA256 pin the package (the Makefile sets both).
set -euo pipefail

: "${EMULATOR_VERSION:?set EMULATOR_VERSION (make test-emulator does)}"
: "${EMULATOR_RPM_SHA256:?set EMULATOR_RPM_SHA256 (make test-emulator does)}"
IMAGE="${EMULATOR_IMAGE:-aso-aws-emulator:${EMULATOR_VERSION}-${EMULATOR_RPM_SHA256:0:12}}"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  echo "Building $IMAGE (AWS Emulator $EMULATOR_VERSION)"
  docker build -q -t "$IMAGE" \
    --build-arg EMULATOR_VERSION="$EMULATOR_VERSION" --build-arg EMULATOR_RPM_SHA256="$EMULATOR_RPM_SHA256" \
    "$here" >/dev/null
fi

# A free port. The emulator's port inside and outside the container must be the same, and two
# runs on one host (CI runs two jobs at a time) must not share one.
port=""
for _ in $(seq 50); do
  p=$((20000 + RANDOM % 20000))
  if ! (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null; then port=$p; break; fi
done
[ -n "$port" ] || { echo "no free port found" >&2; exit 1; }

state="$(mktemp -d)"
name="aso-emulator-$$-$port"
cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    echo "--- emulator log (last 50 lines)"; docker logs --tail 50 "$name" 2>&1 || true
  fi
  docker rm -f "$name" >/dev/null 2>&1 || true
  rm -rf "$state"
  exit "$status"
}
trap cleanup EXIT

# --telemetry off and EMULATOR_TELEMETRY=off: telemetry is on by default, and stays off here
# whatever the image or a config file says (--telemetry off always wins).
docker run -d --name "$name" --user "$(id -u):$(id -g)" \
  -e HOME=/home/emulator -e EMULATOR_TELEMETRY=off \
  --memory=2g --memory-swap=2g \
  -p "127.0.0.1:$port:$port" -v "$state:/home/emulator/.aws/emulator" \
  "$IMAGE" --telemetry off -p "$port" >/dev/null

files="$state/$port"
for _ in $(seq 60); do
  if [ -f "$files/ca.pem" ] && curl -sf --cacert "$files/ca.pem" "https://127.0.0.1:$port/__admin/health" >/dev/null; then
    break
  fi
  sleep 1
done
curl -sf --cacert "$files/ca.pem" "https://127.0.0.1:$port/__admin/health" >/dev/null ||
  { echo "the emulator did not become healthy within 60 s" >&2; exit 1; }
docker logs "$name" 2>&1 | grep -i telemetry | head -1 || true

# The SDK reads everything from here; nothing of the caller's own AWS setup is used.
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN AWS_PROFILE AWS_DEFAULT_PROFILE
: >"$state/config"
export AWS_ENDPOINT_URL="https://127.0.0.1:$port"
export AWS_CA_BUNDLE="$files/ca.pem"
export AWS_SHARED_CREDENTIALS_FILE="$files/emulator_credentials"
export AWS_CONFIG_FILE="$state/config"
export AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1
export AWS_EC2_METADATA_DISABLED=true

"$@"
