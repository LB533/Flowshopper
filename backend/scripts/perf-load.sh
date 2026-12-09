#!/usr/bin/env bash
# Development only (#54, docs/ARCHITECTURE.md § Performance): CPU and RAM of each container of the
# stack during a simulator run. `docker stats` is sampled every 2 s while the simulator runs, then
# the mean and the peak of each container are printed. The simulator's options come after `--`.
#   npm run perf:load -- --sessions 200 --concurrency 20 --speed fast
set -euo pipefail
cd "$(dirname "$0")/.."
samples=$(mktemp)
trap 'rm -f "$samples"' EXIT

sample() {
  while true; do
    docker stats --no-stream --format '{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}' >>"$samples"
    sleep 2
  done
}

sample &
sampler=$!
status=0
npm run --silent simulate -- "$@" || status=$?
kill "$sampler" 2>/dev/null || true
wait "$sampler" 2>/dev/null || true

# MemUsage reads "99.86MiB / 7.751GiB": only the used part, in MiB.
printf '\n%-24s %8s %8s %10s %10s\n' container 'cpu avg' 'cpu max' 'ram avg' 'ram max'
awk -F'\t' '
  function mib(v) { if (v ~ /GiB/) return v * 1024; if (v ~ /KiB/) return v / 1024; return v + 0 }
  {
    split($3, mem, " / "); cpu = $2 + 0; ram = mib(mem[1])
    n[$1]++; cpuSum[$1] += cpu; ramSum[$1] += ram
    if (cpu > cpuMax[$1]) cpuMax[$1] = cpu
    if (ram > ramMax[$1]) ramMax[$1] = ram
  }
  END {
    for (c in n) printf "%-24s %7.1f%% %7.1f%% %7.0fMiB %7.0fMiB\n", c, cpuSum[c] / n[c], cpuMax[c], ramSum[c] / n[c], ramMax[c]
  }' "$samples" | sort
exit "$status"
