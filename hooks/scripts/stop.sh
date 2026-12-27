#!/usr/bin/env bash
# Stop, after Penpot writes in this session:
# Stage 2 — writes since the last successful audit: ask once per write state for the audit of the
#           boards those writes named. Runs autonomously; only the changed boards, so it stays cheap.
# Stage 3 — once the stage-2 audit is done: ask once per session whether the user wants the board
#           audit of every top-level board of the page or library. It is slow, so the user decides.
# A stop that follows a block (stop_hook_active) skips stage 2, so a chain cannot loop; stage 3
# still comes then, because it is guarded by its own once-per-session file. Any error lets the
# agent stop.
# shellcheck source-path=SCRIPTDIR
. "$(dirname "$0")/lib.sh"
pad_has_jq || exit 0

input=$(cat)
chained=$(pad_field "$input" '.stop_hook_active')
dir=$(pad_state_dir "$(pad_field "$input" '.session_id')") || exit 0

writes=$(pad_read_num "$dir/writes")
audited=$(pad_read_num "$dir/audited")
asked=$(pad_read_num "$dir/asked")
[ "$writes" -gt 0 ] || exit 0
script="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "$0")/../.." && pwd)}/skills/penpot-atomic-design/scripts/atomic-audit.js"
block() { jq -n --arg r "$1" '{decision: "block", reason: $r}'; }

if [ "$writes" -gt "$audited" ]; then
  [ "$chained" != "true" ] && [ "$writes" -gt "$asked" ] || exit 0
  printf '%s' "$writes" >"$dir/asked"
  built=$(sed 's/^/   - /' "$dir/built" 2>/dev/null)
  touched=$(sed 's/^/   - /' "$dir/touched" 2>/dev/null)
  if [ -n "$built" ]; then
    ids="Boards your build receipts named:
$built"
    [ -n "$touched" ] && ids="$ids
   Ids named in other write calls (not every id is a board):
$touched"
    confirm="
   First confirm that the bindings landed: return storage.atomicBuild.verify() — and
   storage.atomicBuild.rebind() for whatever it lists as missing, then verify again."
  else
    ids="Ids named in your write calls:
${touched:-   (none recorded — use the ids of the boards you changed)}
   Not every id is a board; use the outermost board or variant container you worked on."
    confirm=""
  fi
  block "Atomic Design, stage 2: Penpot was changed in this session ($((writes - audited)) write call(s) since the last audit) and the result has not been audited.

Audit the boards you changed before you finish:
1. Read $script and send it as the code of one execute_code call per changed board or variant
   container, with SCOPE_ID set to its id. $ids$confirm
2. Fix what your change caused: duplicate structures, raw values, theme gaps, primitive bindings,
   style overrides on copies, scaled copies, content that overflows, is cut off or overlaps.
   Findings that predate your change: list them for the user, do not fix them unasked.
3. Report the counts per rule in your answer.

If Penpot is not connected right now, say that the audit is still open instead."
  exit 0
fi

[ -f "$dir/full-asked" ] && exit 0
touch "$dir/full-asked"
block "Atomic Design, stage 3: the changed boards are audited. The board audit of every top-level board
(of the page, or of every component page) is slow in Penpot, so the user decides whether it runs.
It is not the file audit (checklist in references/10); say so if the user asks whether the file is healthy.

Ask the user now with one question (AskUserQuestion): run the board audit of every top-level board now, or skip it for this
session? If yes: run $script once per top-level board (SCOPE_ID per board, not the whole page in
one call, OPTS.lookalikes = true), collect the findings, and report them grouped by rule, worst first. Change nothing
unasked. If no: finish normally."
