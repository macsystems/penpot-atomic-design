#!/usr/bin/env bash
# Scenario tests for hooks/scripts/*.sh. Run: tests/hooks.test.sh
set -u
here=$(cd "$(dirname "$0")" && pwd)
scripts="$here/../hooks/scripts"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export CLAUDE_PLUGIN_DATA="$work/data"
export CLAUDE_PLUGIN_ROOT="$here/.."

pass=0 fail=0
check() { # check <name> <expected: deny|block|pass> <actual output>
  local name=$1 want=$2 out=$3 got=pass
  printf '%s' "$out" | grep -q '"permissionDecision": *"deny"' && got=deny
  printf '%s' "$out" | grep -q '"decision": *"block"' && got=block
  if [ "$got" = "$want" ]; then pass=$((pass + 1)); else fail=$((fail + 1)); printf 'FAIL %s: want %s, got %s\n%s\n' "$name" "$want" "$got" "$out"; fi
}
has() { # has <name> <pattern> <output> — the output contains the pattern
  if printf '%s' "$3" | grep -q "$2"; then pass=$((pass + 1)); else fail=$((fail + 1)); printf 'FAIL %s: no "%s" in\n%s\n' "$1" "$2" "$3"; fi
}
hasnt() { # hasnt <name> <pattern> <output> — the output does not contain the pattern
  if printf '%s' "$3" | grep -q "$2"; then fail=$((fail + 1)); printf 'FAIL %s: "%s" in\n%s\n' "$1" "$2" "$3"; else pass=$((pass + 1)); fi
}
call() { # call <session> <code> [transcript] [response text]
  jq -n --arg s "$1" --arg c "$2" --arg t "${3:-}" --arg r "${4:-}" \
    '{session_id: $s, transcript_path: $t, tool_name: "mcp__penpot__execute_code", tool_input: {code: $c},
      tool_response: [{type: "text", text: $r}]}'
}
stop() { jq -n --arg s "$1" --argjson a "${2:-false}" '{session_id: $s, stop_hook_active: $a}'; }

read_code='return penpotUtils.findShapes(s => s.type === "board", penpot.root).length;'
write_code='const c = board.clone(); c.name = "card";'
assign_code='shape.fills = [{ fillColor: "#FF0000" }];'
compare_code='if (shape.name == "x") return 1;'
audit_code=$(cat "$here/../skills/penpot-atomic-design/scripts/atomic-audit.js")
helper_code='return storage.replaceTiles("abc", "normal");'
bound_code='shape.fills = [{ fillColor: "#FF0000" }]; shape.applyToken(tok, ["fill"]);'
pad_code='board.flex.topPadding = 10;'
zero_code='board.flex.leftPadding = 0; board.opacity = 1;'
alpha_code='shape.opacity = 0.5;'
ok_code='// atomic-ok: building the token foundation
shape.fills = [{ fillColor: "#FF0000" }];'
ids_code='penpot.currentPage.getShapeById("1e1a8431-3833-8070-8008-fdd7cf042b32").name = "tabs";'
builder_code=$(cat "$here/../skills/penpot-atomic-design/scripts/atomic-build.js")
build_code='const B = storage.atomicBuild({ page: "02 Atoms" }); B.flex("card", "column", { w: 240, fill: "color.surface", gap: "spacing.sm" }); return B.done();'
# A build that runs code loaded elsewhere: the only id in the call is not a board (here: a file id).
loader_code='return await storage.run("screens.js", { library: "f11e0000-0000-4000-8000-00000000f11e" });'
# What the MCP server returns for a build receipt.
receipt_ok=$(printf '{\n  "result": {\n    "receipt": "atomic-build",\n    "page": "02 Atoms",\n    "boards": [\n      "b0a2d000-0000-4000-8000-000000000001",\n      "b0a2d000-0000-4000-8000-000000000002"\n    ],\n    "names": [\n      "card",\n      "list [draft]"\n    ],\n    "created": 7,\n    "earlier": { "missing": [ { "id": "5aa9e000-0000-4000-8000-000000000009" } ] }\n  },\n  "log": ""\n}')
# What the MCP server returns for a finished audit, and for a call that failed.
audit_ok=$(printf '{\n  "result": {\n    "audit": "atomic-audit",\n    "scope": "card",\n    "counts": {}\n  }\n}')
audit_err='Tool execution failed: PluginTaskError: waitForLayoutUpdate timeout'

no_skill="$work/plain.jsonl"; printf '{"type":"user"}\n' >"$no_skill"
with_skill="$work/skill.jsonl"
printf '{"type":"tool_use","name":"Skill","input":{"skill":"penpot-atomic-design:penpot-atomic-design"}}\n' >"$with_skill"

# Guard
check 'read passes'            pass  "$(call s1 "$read_code" "$no_skill" | "$scripts/guard.sh")"
check 'comparison is no write' pass  "$(call s1 "$compare_code" "$no_skill" | "$scripts/guard.sh")"
check 'first write denied'     deny  "$(call s1 "$write_code" "$no_skill" | "$scripts/guard.sh")"
check 'second write passes'    pass  "$(call s1 "$write_code" "$no_skill" | "$scripts/guard.sh")"
check 'stored helper is a write' deny "$(call s5 "$helper_code" "$no_skill" | "$scripts/guard.sh")"
out=$(call s2 "$assign_code" "$with_skill" | "$scripts/guard.sh")
check 'raw colour blocked'     deny  "$out"
has   'raw colour says stage 1' 'stage 1' "$out"
check 'raw colour every time'  deny  "$(call s2 "$assign_code" "$with_skill" | "$scripts/guard.sh")"
check 'bound colour passes'    pass  "$(call s2 "$bound_code" "$with_skill" | "$scripts/guard.sh")"
check 'raw padding blocked'    deny  "$(call s2 "$pad_code" "$with_skill" | "$scripts/guard.sh")"
check 'zero and opacity 1 ok'  pass  "$(call s2 "$zero_code" "$with_skill" | "$scripts/guard.sh")"
check 'raw opacity blocked'    deny  "$(call s2 "$alpha_code" "$with_skill" | "$scripts/guard.sh")"
check 'atomic-ok passes'       pass  "$(call s2 "$ok_code" "$with_skill" | "$scripts/guard.sh")"
check 'skill loaded passes'    pass  "$(call s3 "$write_code" "$with_skill" | "$scripts/guard.sh")"
check 'audit never denied'     pass  "$(call s4 "$audit_code" "$no_skill" | "$scripts/guard.sh")"
check 'builder install passes' pass  "$(call s2 "$builder_code" "$with_skill" | "$scripts/guard.sh")"
check 'build call passes'      pass  "$(call s2 "$build_code" "$with_skill" | "$scripts/guard.sh")"
out=$(call s6 "$build_code" "$no_skill" | "$scripts/guard.sh")
check 'first build call denied' deny "$out"
has   'pre-flight names the builder' 'atomic-build.js' "$out"
has   'pre-flight names the design source' '12-building-from-a-design-source' "$out"
check 'no session passes'      pass  "$(jq -n --arg c "$write_code" '{tool_input:{code:$c}}' | "$scripts/guard.sh")"
check 'broken input passes'    pass  "$(printf 'not json' | "$scripts/guard.sh")"

# Track + Stop
check 'stop without writes'    pass  "$(stop t1 | "$scripts/stop.sh")"
call t1 "$read_code" | "$scripts/track.sh"
check 'stop after reads only'  pass  "$(stop t1 | "$scripts/stop.sh")"
call t1 "$write_code" | "$scripts/track.sh"
check 'stop after write'       block "$(stop t1 | "$scripts/stop.sh")"
check 'asks once per state'    pass  "$(stop t1 | "$scripts/stop.sh")"
call t1 "$assign_code" | "$scripts/track.sh"
check 'stop_hook_active'       pass  "$(stop t1 true | "$scripts/stop.sh")"
check 'new write asks again'   block "$(stop t1 | "$scripts/stop.sh")"
call t2 "$write_code" | "$scripts/track.sh"
call t2 "$audit_code" "" "$audit_err" | "$scripts/track.sh"
check 'failed audit keeps gate' block "$(stop t2 | "$scripts/stop.sh")"
call t4 "$ids_code" | "$scripts/track.sh"
out=$(stop t4 | "$scripts/stop.sh")
has   'stage 2 names the ids'  '1e1a8431-3833-8070-8008-fdd7cf042b32' "$out"
call t4 "$audit_code" "" "$audit_ok" | "$scripts/track.sh"
out=$(stop t4 | "$scripts/stop.sh")
check 'audit done asks full'   block "$out"
has   'full audit is stage 3'  'stage 3' "$out"
has   'stage 3 asks the user'  'AskUserQuestion' "$out"
check 'full audit asked once'  pass  "$(stop t4 | "$scripts/stop.sh")"
# The stop right after the stage-2 block carries stop_hook_active; stage 3 must still come then.
call t5 "$write_code" | "$scripts/track.sh"
check 'stage 2 blocks'         block "$(stop t5 | "$scripts/stop.sh")"
call t5 "$audit_code" "" "$audit_ok" | "$scripts/track.sh"
out=$(stop t5 true | "$scripts/stop.sh")
has   'stage 3 after stage 2'  'stage 3' "$out"
check 'then it lets go'        pass  "$(stop t5 true | "$scripts/stop.sh")"
call t6 "$write_code" | "$scripts/track.sh"
check 'stage 2 not in a chain' pass  "$(stop t6 true | "$scripts/stop.sh")"
call t4 "$write_code" | "$scripts/track.sh"
out=$(stop t4 | "$scripts/stop.sh")
check 'write after audit'      block "$out"
has   'write after is stage 2' 'stage 2' "$out"
check 'audit is no write'      pass  "$(stop t3 | "$scripts/stop.sh")"

# Build receipts: the boards to audit come from what the call returned, not from ids in its code.
call t7 "$loader_code" "" "$receipt_ok" | "$scripts/track.sh"
out=$(stop t7 | "$scripts/stop.sh")
check 'receipt write asks stage 2' block "$out"
has   'stage 2 names receipt boards' 'b0a2d000-0000-4000-8000-000000000001' "$out"
has   'stage 2 names every receipt board' 'b0a2d000-0000-4000-8000-000000000002' "$out"
hasnt 'ids in the code are not boards' 'f11e0000-0000-4000-8000-00000000f11e' "$out"
hasnt 'only the boards of a receipt' '5aa9e000-0000-4000-8000-000000000009' "$out"
has   'stage 2 asks to confirm bindings' 'atomicBuild.verify' "$out"
call t8 "$loader_code" "" "$audit_err" | "$scripts/track.sh"
out=$(stop t8 | "$scripts/stop.sh")
has   'without a receipt the code ids stay' 'f11e0000-0000-4000-8000-00000000f11e' "$out"
hasnt 'and no builder step is asked' 'atomicBuild.verify' "$out"

# The audit script must stay recognisable and read-only.
if printf '%s' "$audit_code" | head -c 400 | grep -q atomic-audit; then pass=$((pass + 1)); else fail=$((fail + 1)); echo 'FAIL audit marker missing'; fi
# shellcheck source-path=SCRIPTDIR/../hooks/scripts source=lib.sh
. "$scripts/lib.sh"
if pad_is_write "$audit_code"; then fail=$((fail + 1)); echo 'FAIL audit script matches the write pattern'; else pass=$((pass + 1)); fi

printf '%d passed, %d failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
