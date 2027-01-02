#!/bin/sh
# The suite Adestia declares in .sdlc.yaml and has attested (`attester --publier`).
# It plays what ci.yml used to play, from a clean checkout, in this order:
# install, typecheck, lint, builds, tests, plugins, documentation/bench guards, boot.
# The builds come before the tests (ci.yml built after the guards) because the
# browser suites drive the built server and shell.
# It writes ONE JUnit report, resultats.xml: every test under its own name, and
# each step (install, typecheck, lint, build, boot) as a case of its own.
# It needs no secret. Exit status is non-zero if any step or test is red.
# Each test file also writes resultats-avancement.xml as it ends (AD-avancement-1).
# --faits <list>: the test files listed (one path per line) were played by a cut attempt and are
# left out, not skipped; the steps always replay (AD-avancement-3).
set -u
faits=""
while [ "$#" -gt 0 ]; do
  case $1 in
    --faits) faits=${2:-}; shift; [ "$#" -gt 0 ] && shift ;;
    *) echo "usage: scripts/suite-attestee.sh [--faits <liste>]" >&2; exit 2 ;;
  esac
done
case $faits in "" | /*) ;; *) faits="$PWD/$faits" ;; esac
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
out="$root/.suite-attestee"
rm -rf "$out"
rm -f "$root/resultats-avancement.xml"
mkdir -p "$out"
: > "$out/steps.tsv"
failed=0

# step <name> <command…>: run, log, record "name<TAB>status<TAB>seconds".
step() {
  name=$1; shift
  echo "::: $name"
  t0=$(date +%s)
  if "$@" > "$out/$name.log" 2>&1; then st=ok; else st=ko; failed=1; tail -n 40 "$out/$name.log"; fi
  printf '%s\t%s\t%s\n' "$name" "$st" "$(( $(date +%s) - t0 ))" >> "$out/steps.tsv"
  [ "$st" = ok ]
}

report() {
  node scripts/suite-rapport.mjs "$out" "$root/resultats.xml"
}

# The version guard reads git tags; a clean extraction may not carry them.
if [ -z "$(git tag --list 'v*' 2>/dev/null)" ]; then
  git fetch --tags --quiet origin 2>/dev/null || true
fi

# `ci`, never `install`: the lockfile is the version set that was tested.
step install npm ci || { report; exit 1; }
# The web plugin's one dependency and its browser (AD-web-2, AD-web-3): the browser of the
# plugin's own `playwright-core`, in a folder of the run (no root needed), which the browser
# tests below read through PLAYWRIGHT_BROWSERS_PATH, set on these two steps only: the root
# playwright of packages/ keeps its own browser. A failure here is red, never a skip.
step install-web env PLAYWRIGHT_BROWSERS_PATH="$out/navigateur" sh -c 'cd plugins/web && npm ci --omit=dev --ignore-scripts && node node_modules/playwright-core/cli.js install chromium-headless-shell' || { report; exit 1; }
step typecheck npm run typecheck
step lint npm run lint
# Proves the shipped artefact still builds (the tests read TypeScript sources). It comes
# BEFORE the tests because the browser suites drive the built server and shell
# (bench/launch.mjs); with Playwright present they are not skipped, they need the build.
step build sh -c 'npm run build --workspace @antorfr/adestia-server && npm run build:web --workspace @antorfr/adestia-web'

# vitest then the plugins' node --test (what `npm test` plays), each writing JUnit.
# BENCH_FULL_SWEEP=1 plays the 2 x 124-picture sweep, which a skip would turn red.
# The real-SDK probe (claude-lost-session.real) needs CLAUDE_CODE_OAUTH_TOKEN, a secret
# an attested extraction never has: it is not played here, not skipped (see the task discussion).
# Workers = the CPUs the cgroup grants, not the cores the host shows (12 against a quota of 3):
# oversubscribed, the browser and jsdom suites exceed their timeouts. Even at the quota a
# browser test takes ~5 s here, the vitest default: the timeout is raised on the command line.
# ADESTIA_EXCLURE_ECRANS (set by `scripts/niveaux.mjs fiche`): screen-test files left out of the
# vitest step, space-separated. A file left out is not run, never skipped. Unset or empty: unchanged.
exclusions=""
for f in ${ADESTIA_EXCLURE_ECRANS:-}; do
  exclusions="$exclusions --exclude $f"
done

# The listed vitest files are left out like the screen tests above; all of them left out, vitest
# would exit 1 without --passWithNoTests.
vide=""
if [ -n "$faits" ] && [ -f "$faits" ]; then
  while IFS= read -r f || [ -n "$f" ]; do
    f=${f#./}
    case $f in packages/*.test.ts | packages/*.test.tsx) ;; *) continue ;; esac
    [ -f "$f" ] || continue
    exclusions="$exclusions --exclude $f"
    vide="--passWithNoTests"
  done < "$faits"
fi

workers=$(nproc)
if read -r quota period < /sys/fs/cgroup/cpu.max 2>/dev/null && [ "$quota" != max ]; then
  workers=$(( (quota + period - 1) / period ))
fi
jobs=$(( workers > 1 ? workers - 1 : 1 ))
# shellcheck disable=SC2086
step vitest env BENCH_FULL_SWEEP=1 ADESTIA_PATIENCE=4 npx vitest run --maxWorkers=$workers --testTimeout=30000 --hookTimeout=60000 --exclude '**/*.real.test.ts' --exclude '**/node_modules/**' $exclusions $vide --reporter=junit --reporter=./scripts/avancement-vitest.mjs --outputFile="$out/vitest.xml"
# The node --test files, one process each (AD-avancement-2); the globs are those of `test:plugins`.
step plugins node scripts/avancement.mjs jouer --rapport "$out/plugins.xml" --concurrence "$jobs" --faits "$faits" plugins/*/test/*.test.js plugins/test/*.test.js
# The relay against the real @playwright/mcp and browser (outside plugins/*/test, so not in `npm test`).
step web-navigateur env PLAYWRIGHT_BROWSERS_PATH="$out/navigateur" node scripts/avancement.mjs jouer --rapport "$out/web-navigateur.xml" --concurrence 1 --faits "$faits" plugins/web/test-navigateur/*.test.js
step guards node scripts/avancement.mjs jouer --rapport "$out/guards.xml" --concurrence "$jobs" --faits "$faits" bench/tests/doc-besoin.test.mjs bench/tests/bench-once.test.mjs

boot() {
  dir=$(mktemp -d)
  ( cd "$dir" && exec node "$root/packages/server/bin/adestia.js" ) > "$out/server.log" 2>&1 &
  pid=$!
  ok=1
  for _ in $(seq 1 30); do
    if curl -sf http://127.0.0.1:8730/api/health > /dev/null; then ok=0; break; fi
    kill -0 "$pid" 2>/dev/null || break
    sleep 1
  done
  # A server that answers health is one whose whole boot path ran.
  [ "$ok" = 0 ] && curl -sf http://127.0.0.1:8730/api/health
  rc=$?
  kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null
  rm -rf "$dir"
  tail -n 20 "$out/server.log"
  return $rc
}
step boot boot

report
exit "$failed"
