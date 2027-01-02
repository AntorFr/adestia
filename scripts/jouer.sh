#!/bin/sh
# Plays the test files of a list and nothing else: scripts/jouer.sh <liste> (AD-socle-2).
# <liste> holds one file per line: vitest files (packages/*/test), plugin tests (plugins/*/test,
# plugins/test), the web browser tests (plugins/web/test-navigateur) and the bench guards
# (bench/tests). Typecheck, build, then each kind on its own files; resultats.xml (JUnit) keeps
# the suite's own test names, and the steps are `etape > typecheck` and `etape > build`;
# a tool step (vitest, plugins, web-navigateur, guards) has no entry in it; a failed tool makes the run exit
# non-zero all the same.
# An EMPTY list plays and builds nothing: resultats.xml with zero test cases, the TAP plan `1..0`,
# exit 0, without touching node_modules. A line that is not a playable test file: exit 2.
# Each file played writes resultats-avancement.xml as it ends (AD-avancement-1).
# It ASSUMES the install is done (`tests.installation`), except the browser of the web plugin,
# installed here when a web-navigateur file is in the list. Exit status is non-zero if a step or a test is red.
set -u
root=$(cd "$(dirname "$0")/.." && pwd)
[ "$#" -eq 1 ] || { echo "usage: scripts/jouer.sh <liste>" >&2; exit 2; }
case $1 in /*) liste=$1 ;; *) liste="$PWD/$1" ;; esac
[ -f "$liste" ] || { echo "jouer.sh: no such list: $1" >&2; exit 2; }
cd "$root"

out="$root/.suite-attestee/jouer"   # inside the ignored .suite-attestee/
rm -rf "$out"
rm -f "$root/resultats-avancement.xml"
mkdir -p "$out"

node scripts/jouer-plan.mjs plan "$out" "$liste"
rc=$?
[ "$rc" -eq 0 ] || exit "$rc"

if ! cat "$out"/*.files | grep -q .; then
  printf '<?xml version="1.0" encoding="UTF-8"?>\n<testsuites>\n<testsuite name="adestia" tests="0" failures="0" skipped="0">\n</testsuite>\n</testsuites>\n' > "$root/resultats.xml"
  echo "1..0"
  exit 0
fi

: > "$out/steps.tsv"
failed=0

step() {
  name=$1; shift
  echo "::: $name"
  t0=$(date +%s)
  if "$@" > "$out/$name.log" 2>&1; then st=ok; else st=ko; failed=1; tail -n 40 "$out/$name.log"; fi
  printf '%s\t%s\t%s\n' "$name" "$st" "$(( $(date +%s) - t0 ))" >> "$out/steps.tsv"
  [ "$st" = ok ]
}

# suite-rapport.mjs reports a step that never ran as red; only typecheck, build (and the web
# browser install) are played here, so every "not run" case is dropped, the others are kept.
report() {
  node scripts/suite-rapport.mjs "$out" "$out/brut.xml"
  node -e '
    const fs = require("node:fs")
    const [src, dst] = process.argv.slice(1)
    const xml = fs.readFileSync(src, "utf8")
    const re = /<testcase\b[^>]*?(?:\/>|>[\s\S]*?<\/testcase>)/g
    const cases = (xml.match(re) ?? []).filter((c) => !/<failure message="step [a-z-]+ not run"/.test(c))
    const bad = cases.filter((c) => /<failure|<error/.test(c)).length
    const skipped = cases.filter((c) => /<skipped/.test(c)).length
    fs.writeFileSync(dst, `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites>\n<testsuite name="adestia" tests="${cases.length}" failures="${bad}" skipped="${skipped}">\n${cases.join("\n")}\n</testsuite>\n</testsuites>\n`)
  ' "$out/brut.xml" "$root/resultats.xml"
}

step typecheck npm run typecheck
# The browser suites drive the built server and shell: the build comes before the tests.
step build sh -c 'npm run build --workspace @antorfr/adestia-server && npm run build:web --workspace @antorfr/adestia-web' || { report; exit 1; }

workers=$(nproc)
if read -r quota period < /sys/fs/cgroup/cpu.max 2>/dev/null && [ "$quota" != max ]; then
  workers=$(( (quota + period - 1) / period ))
fi
jobs=$(( workers > 1 ? workers - 1 : 1 ))

if [ -s "$out/vitest.files" ]; then
  vfiles=$(cat "$out/vitest.files")
  # shellcheck disable=SC2086
  step vitest env BENCH_FULL_SWEEP=1 ADESTIA_PATIENCE=4 npx vitest run --maxWorkers=$workers --testTimeout=30000 --hookTimeout=60000 --exclude '**/*.real.test.ts' --exclude '**/node_modules/**' --reporter=junit --reporter=./scripts/avancement-vitest.mjs --outputFile="$out/vitest.xml" $vfiles
fi
if [ -s "$out/plugins.files" ]; then
  pfiles=$(cat "$out/plugins.files")
  # shellcheck disable=SC2086
  step plugins node scripts/avancement.mjs jouer --rapport "$out/plugins.xml" --concurrence "$jobs" $pfiles
fi
if [ -s "$out/web-navigateur.files" ]; then
  wfiles=$(cat "$out/web-navigateur.files")
  step install-web env PLAYWRIGHT_BROWSERS_PATH="$out/navigateur" sh -c 'cd plugins/web && npm ci --omit=dev --ignore-scripts && node node_modules/playwright-core/cli.js install chromium-headless-shell' &&
  # shellcheck disable=SC2086
  step web-navigateur env PLAYWRIGHT_BROWSERS_PATH="$out/navigateur" node scripts/avancement.mjs jouer --rapport "$out/web-navigateur.xml" --concurrence 1 $wfiles
fi
if [ -s "$out/guards.files" ]; then
  gfiles=$(cat "$out/guards.files")
  # shellcheck disable=SC2086
  step guards node scripts/avancement.mjs jouer --rapport "$out/guards.xml" --concurrence "$jobs" $gfiles
fi

report
exit "$failed"
