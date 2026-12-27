#!/usr/bin/env bash
# PreToolUse (Penpot execute_code), writes only — reads never trigger it.
# Stage 1, every write: refuse style literals that are not bound to tokens (pad_lint).
# Once per session: refuse the first write until the skill is loaded and the pre-flight was done;
# every later call of the session passes this part.
# shellcheck source-path=SCRIPTDIR
. "$(dirname "$0")/lib.sh"
pad_has_jq || exit 0

input=$(cat)
code=$(pad_field "$input" '.tool_input.code')
[ -n "$code" ] || exit 0
pad_is_audit "$code" && exit 0
pad_is_write "$code" || exit 0

deny() { jq -n --arg r "$1" '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: $r}}'; }

# Stage 1, every write: style literals without a token binding are refused.
lint=$(pad_lint "$code")
if [ -n "$lint" ]; then
  deny "Atomic Design, stage 1: this Penpot write sets style values as literals instead of binding tokens.
$lint

A component can only be themed and customised through values bound to tokens. Bind the matching
token instead (shape.applyToken(token, [property]) or token.applyToShapes); find it with
penpotUtils.findTokenByName. If no token fits, that is a decision for the user (new token or a
deliberate exception), not a literal. For token foundations or a deliberate exception, add a
comment '// atomic-ok: <reason>' to the code and send it again.

Building boards, texts or copies? scripts/atomic-build.js takes token names instead of values
and returns the boards to audit."
  exit 0
fi

dir=$(pad_state_dir "$(pad_field "$input" '.session_id')") || exit 0
[ -f "$dir/preflight" ] && exit 0
touch "$dir/preflight"

pad_skill_loaded "$(pad_field "$input" '.transcript_path')" && exit 0

root=${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "$0")/../.." && pwd)}
reason="First Penpot write of this session, and the penpot-atomic-design skill is not loaded.

Before you write:
1. Load the skill penpot-atomic-design (Skill tool) and follow its section \"Before and after every write\".
2. Pre-flight, as a read-only call: search the library for a component that already does this
   (penpot.library.local.components, by name and path). Reuse or extend it instead of building a
   lookalike. A board you are about to clone or repeat is a component candidate.
3. Building from a design source (prototype, mockup, written spec)? Read
   $root/skills/penpot-atomic-design/references/12-building-from-a-design-source.md first: map
   every value of the source to a token, a type role, a component or a variant, and ask once
   about whatever has no match, before anything is written.
4. Build with $root/skills/penpot-atomic-design/scripts/atomic-build.js rather than typing style
   values: it binds token names and returns the boards the call created.
5. Then send this same call again; it will pass.

After the writes, run the audit script on the boards you changed:
$root/skills/penpot-atomic-design/scripts/atomic-audit.js"

deny "$reason"
