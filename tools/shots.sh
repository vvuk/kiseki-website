#!/bin/sh
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

# Takes the web site's screenshots of the web interface and of Setup
# again, into site/img/, from a checkout of Kiseki: a simulated Sovol
# Zero (configs/printers/sovol-zero.kdl) in the middle of a print of
# data/test-data/orca-exclude-object.gcode.
#
#   KISEKI_REPO=/path/to/kiseki tools/shots.sh
#
# KISEKI_REPO is the Kiseki checkout; the default is ../kiseki beside
# this repository.
#
# It also draws the terminal interface's pictures (tui-*.webp), from the
# screens of `cargo run -p kiseki-tui --example screens` (tui.mjs).
#
# Starts its own daemon on a private socket, data directory and port
# (KISEKI_SITE_SHOTS_PORT, default 18795) and stops it on exit. Takes
# about three minutes, and longer when the example must be built first.
# Every picture is in the dark scheme.
#
# Needs, in the Kiseki checkout: the release builds of ks-printer, ks and
# ks-fw (cargo build --release --bin ks-printer --bin ks --bin ks-fw) and
# the web app built (web/dist and web/node_modules: `npm ci && npm run
# build` in web/). On this computer: Node 22, python3 with Pillow (the
# pictures are stored as WebP), the font DejaVu Sans Mono for the terminal
# screens, and a Chromium for playwright-core: $CHROMIUM, else Playwright's
# own download (the checkout's web/README.md, "Chromium"). shots.mjs and
# tui.mjs beside this script drive the browser. The touchscreen pictures
# are copies of the user guide's (docs/user/images/gui-*.png in the
# checkout, made there by docs/tools/gui-screenshots.sh).
set -eu

here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../site/img"
root="${KISEKI_REPO:-$here/../../kiseki}"
[ -f "$root/configs/printers/sovol-zero.kdl" ] || {
    printf 'shots: %s is not a Kiseki checkout: set KISEKI_REPO\n' "$root" >&2
    exit 1
}
root="$(cd "$root" && pwd)"
export KISEKI_REPO="$root"
bin="$root/target/release"
config="$root/configs/printers/sovol-zero.kdl"
gcode="$root/data/test-data/orca-exclude-object.gcode"
port="${KISEKI_SITE_SHOTS_PORT:-18795}"
# Simulated time runs at this many times real time.
pace=2

say() { printf 'shots: %s\n' "$*"; }
die() { say "$*" >&2; exit 1; }

for f in ks-printer ks ks-fw; do
    [ -x "$bin/$f" ] || die "$bin/$f is missing: cargo build --release --bin ks-printer --bin ks --bin ks-fw"
done
[ -f "$root/web/dist/index.html" ] || die "web/dist is missing: (cd web && npm ci && npm run build)"
[ -d "$root/web/node_modules/playwright-core" ] || die "web/node_modules is missing: (cd web && npm ci)"

# A short path: a Unix socket's path is limited to about 100 bytes.
work="$(mktemp -d /tmp/kiseki-site-shots.XXXXXX)"
sock="$work/k.sock"
daemon=""
cleanup() {
    if [ -n "$daemon" ] && kill -0 "$daemon" 2> /dev/null; then
        kill "$daemon" 2> /dev/null || true
        i=0
        while kill -0 "$daemon" 2> /dev/null && [ $i -lt 50 ]; do sleep 0.2; i=$((i + 1)); done
        kill -9 "$daemon" 2> /dev/null || true
    fi
    rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP

start=$(date +%s)
ks() { "$bin/ks" --socket "$sock" "$@"; }

# The config is a copy outside the repository: Setup opens a config in a
# directory Kiseki ships read only.
mkdir -p "$work/cfg" "$work/data/files" "$work/raw"
cp "$config" "$work/cfg/sovol-zero.kdl"
cp "$gcode" "$work/data/files/"
say "starting a simulated Sovol Zero on 127.0.0.1:$port"
"$bin/ks-printer" serve --config "$work/cfg/sovol-zero.kdl" --board-dir "$root/configs/boards" \
    --sim --sim-pace "$pace" --socket "$sock" --listen "127.0.0.1:$port" --data "$work/data" \
    --static "$root/web/dist" --fw-tool "$bin/ks-fw" > "$work/daemon.log" 2>&1 &
daemon=$!
i=0
until ks status > /dev/null 2>&1; do
    i=$((i + 1))
    [ $i -lt 100 ] || { cat "$work/daemon.log" >&2; die "the daemon did not come up"; }
    kill -0 "$daemon" 2> /dev/null || { cat "$work/daemon.log" >&2; die "the daemon exited"; }
    sleep 0.2
done

say "Setup, with the printer idle"
node "$here/shots.mjs" "http://127.0.0.1:$port/" "$work/raw" "$work/cfg" setup

say "homing, then printing $(basename "$gcode")"
ks enable > /dev/null
ks home > /dev/null
ks print "$(basename "$gcode")" --no-wait > /dev/null
i=0
while :; do
    pct=$(ks status | sed -n 's/^job .* running: \([0-9]*\)\..*/\1/p')
    [ -n "$pct" ] && [ "$pct" -ge 10 ] && break
    i=$((i + 1))
    [ $i -lt 200 ] || { ks status >&2; die "the print did not reach 10 % in 400 s"; }
    sleep 2
done

say "the printer page"
node "$here/shots.mjs" "http://127.0.0.1:$port/" "$work/raw" "$work/cfg" printing
ks status | grep -q 'running:' || { ks status >&2; die "the print ended before the last screenshot"; }

say "the terminal interface"
(cd "$root" && cargo run -q -p kiseki-tui --example screens -- "$work/tui") > "$work/tui.log" 2>&1 \
    || { cat "$work/tui.log" >&2; die "the screens example failed"; }
node "$here/tui.mjs" "$work/tui" "$work/raw"

say "the touchscreen pictures of the user guide"
mkdir -p "$out"
for n in medium-home large-home medium-move glance-printing small-home strip-home; do
    cp "$root/docs/user/images/gui-$n.png" "$out/"
done

say "storing as WebP"
python3 - "$work/raw" "$out" << 'EOF'
import pathlib, sys
from PIL import Image
raw, out = map(pathlib.Path, sys.argv[1:3])
for png in sorted(raw.glob('*.png')):
    dst = out / (png.stem + '.webp')
    Image.open(png).convert('RGB').save(dst, 'WEBP', quality=88 if png.stem.startswith('tui-') else 86, method=6)
    print(f'  {dst.stat().st_size:8d}  {dst.name}')
EOF
say "done in $(( $(date +%s) - start )) s"
