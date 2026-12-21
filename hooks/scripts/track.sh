#!/usr/bin/env bash
# PostToolUse (Penpot execute_code): count writes and remember the write count at the last audit.
# State per session: `writes` (number of write calls so far) and `audited` (that number when the
# audit script last ran). The Stop hook compares the two.
# shellcheck source-path=SCRIPTDIR
. "$(dirname "$0")/lib.sh"
pad_has_jq || exit 0

input=$(cat)
code=$(pad_field "$input" '.tool_input.code')
[ -n "$code" ] || exit 0
dir=$(pad_state_dir "$(pad_field "$input" '.session_id')") || exit 0

writes=$(pad_read_num "$dir/writes")
if pad_is_audit "$code"; then
  # Only an audit that returned its result counts; an error or timeout leaves the gate open.
  pad_audit_succeeded "$(printf '%s' "$input" | jq -c '.tool_response // empty' 2>/dev/null)" &&
    printf '%s' "$writes" >"$dir/audited"
elif pad_is_write "$code"; then
  printf '%s' "$((writes + 1))" >"$dir/writes"
  # Shape ids named in the write: the boards the stage-2 audit should look at.
  { cat "$dir/touched" 2>/dev/null; printf '%s' "$code" | grep -Eo "$PAD_UUID_RE"; } | awk '!seen[$0]++' | tail -n 20 >"$dir/touched.tmp" &&
    mv "$dir/touched.tmp" "$dir/touched"
fi
exit 0
