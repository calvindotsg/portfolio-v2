#!/usr/bin/env bash
# The command the hosted `gate / linux` job runs (.github/workflows/gate.yml passes it as gate-command). The
# shared workflow in calvindotsg/.github checks out the repository and nothing more, so this puts on PATH what
# ./gate needs, then runs it. Anywhere but a hosted Linux job it runs ./gate and nothing else: a Mac or a local
# run brings its own tools.
#
#   Node    the major in .nvmrc: the runner image's cached copy when it has one, else the newest release of that
#           major from nodejs.org, checked against the release's SHASUMS256.txt (setup-node's source in ci.yml)
#   pnpm    the version package.json's packageManager names, installed with npm
#   uv      for the dns rows, pinned below, through pipx (on the image)
#   Chromium  the Playwright headless shell, the build the Mac's a11y runs use (revision 1234, Chrome
#           151.0.7922.34, which Playwright 1.62.1 ships), with its system libraries (--with-deps)
#
# Each version below is a toolchain pin like WRANGLER_VERSION in ci.yml, not configuration.
set -euo pipefail
cd "$(dirname "$0")/../.."

if [ "${GATE_RUNNER:-}" != linux ] || [ "${GITHUB_ACTIONS:-}" != true ]; then exec ./gate; fi

UV_VERSION=0.14.0
PLAYWRIGHT_VERSION=1.62.1

t0=$SECONDS
major="$(tr -d ' \n' < .nvmrc)"
have="$(node -p 'process.versions.node.split(".")[0]' 2> /dev/null || echo none)"
if [ "$have" != "$major" ]; then
  dir="$(ls -d "${RUNNER_TOOL_CACHE:-/opt/hostedtoolcache}/node/$major".*/x64 2> /dev/null | sort -V | tail -1 || true)"
  if [ -z "$dir" ]; then
    base="https://nodejs.org/dist/latest-v$major.x"
    curl -fsSL --retry 3 -o "$RUNNER_TEMP/SHASUMS256.txt" "$base/SHASUMS256.txt"
    tarball="$(grep -Eo "node-v$major\.[0-9]+\.[0-9]+-linux-x64\.tar\.xz" "$RUNNER_TEMP/SHASUMS256.txt" | head -1)"
    curl -fsSL --retry 3 -o "$RUNNER_TEMP/$tarball" "$base/$tarball"
    (cd "$RUNNER_TEMP" && grep " $tarball\$" SHASUMS256.txt | sha256sum -c -)
    tar -xJf "$RUNNER_TEMP/$tarball" -C "$RUNNER_TEMP"
    dir="$RUNNER_TEMP/${tarball%.tar.xz}"
  fi
  export PATH="$dir/bin:$PATH"
fi
echo "hosted: node $(node --version) ($((SECONDS - t0)) s)"

t0=$SECONDS
pm="$(node -p 'require("./package.json").packageManager')"
npm install --global --silent --no-fund --no-audit "$pm"
echo "hosted: pnpm $(pnpm --version) ($((SECONDS - t0)) s)"

t0=$SECONDS
pipx install --quiet "uv==$UV_VERSION"
export PATH="$HOME/.local/bin:$PATH"
echo "hosted: $(uv --version) ($((SECONDS - t0)) s)"

t0=$SECONDS
npx --yes "playwright@$PLAYWRIGHT_VERSION" install --with-deps --only-shell chromium > "$RUNNER_TEMP/playwright.log" 2>&1 \
  || { cat "$RUNNER_TEMP/playwright.log"; exit 1; }
echo "hosted: Playwright $PLAYWRIGHT_VERSION headless shell ($((SECONDS - t0)) s)"

# Chromium's sandbox needs unprivileged user namespaces, which Ubuntu's AppArmor restricts from 24.04 on; with
# them refused the shell exits before it opens a debugging port. Playwright hides this by turning the sandbox
# off. a11y_check.mjs keeps it on, as on the Mac, so the restriction is lifted on this throwaway runner instead.
if [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2> /dev/null || echo 0)" = 1 ]; then
  sudo sysctl -q -w kernel.apparmor_restrict_unprivileged_userns=0
  echo "hosted: unprivileged user namespaces allowed, for Chromium's sandbox"
fi
# One launch before the gate, so a browser that cannot start says why here, not as a missing debugging port.
for c in "$HOME"/.cache/ms-playwright/chromium_headless_shell-*/chrome-*/chrome-headless-shell; do shell="$c"; done
if ! timeout 60 "$shell" --headless --dump-dom about:blank > "$RUNNER_TEMP/chrome-probe.log" 2>&1; then
  echo "hosted: $shell does not start:"; cat "$RUNNER_TEMP/chrome-probe.log"; exit 1
fi
echo "hosted: $("$shell" --version) starts"

exec ./gate
