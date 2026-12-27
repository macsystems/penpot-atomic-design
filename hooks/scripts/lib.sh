#!/usr/bin/env bash
# Shared helpers for the penpot-atomic-design hooks. Sourced, never executed.
#
# The hooks watch the Penpot MCP server's execute_code tool. They cannot reach Penpot themselves;
# all they do is tell the agent when to load the skill and when to run the audit script.
# Every failure path exits 0: a broken hook must never block design work.

# A call counts as a write when its code calls a mutating Plugin API method or assigns a shape
# property. Reads (findShapes, getShapeById, export, tokenOverview, …) do not match.
PAD_WRITE_RE='\.(clone|remove|appendChild|insertChild|instance|detach|swapComponent|switchVariant|resetOverrides|updateMain|createComponent|createColor|createTypography|createVariantFromComponents|createVariantContainer|combineAsVariants|setVariantProperty|addProperty|renameProperty|removeProperty|addToken|addSet|addTheme|toggleActive|applyToken|applyToShapes|applyTypography|resize|rotate|setParentXY|setParentIndex|addFlexLayout|addGridLayout|addInteraction|duplicate|restore)\(|penpot\.create[A-Za-z]*\(|storage\.[A-Za-z_]+\(|\.(fills|strokes|name|characters|x|y|hidden|visible|opacity|annotation|borderRadius[A-Za-z]*|align|growType|fontSize|fontFamily|fontWeight|rowGap|columnGap|[a-z]+Padding|[a-z]+Margin|alignItems|justifyContent|horizontalSizing|verticalSizing|absolute)[[:space:]]*=[^=]'

# Marker the audit script carries in its first line, and the key its result starts with.
PAD_AUDIT_MARK='atomic-audit'
PAD_AUDIT_RESULT_RE='audit[^A-Za-z0-9]{1,12}atomic-audit'

# A build receipt in a tool response (scripts/atomic-build.js): `receipt` names the script, `boards`
# lists the ids of the outermost boards the call created.
PAD_RECEIPT_RE='receipt[^A-Za-z0-9]{1,12}atomic-build'

# Stage-1 lint: style values written as literals into a write call. A literal is fine when the same
# call binds tokens (applyToken/applyToShapes), when it is zero, or when the code says why with an
# `atomic-ok:` comment (token foundations, deliberate exceptions).
PAD_RAW_COLOUR_RE='(fillColor|strokeColor)[[:space:]]*:[[:space:]]*["'"'"'`]#[0-9A-Fa-f]{3,8}["'"'"'`]?'
PAD_RAW_VALUE_RE='\.(fontSize|rowGap|columnGap|topPadding|rightPadding|bottomPadding|leftPadding|verticalPadding|horizontalPadding|borderRadius[A-Za-z]*|strokeWidth)[[:space:]]*=[[:space:]]*["'"'"']?(0*[1-9]|0?\.[0-9]*[1-9])|\.opacity[[:space:]]*=[[:space:]]*0?\.[0-9]*[1-9]|strokeWidth[[:space:]]*:[[:space:]]*(0*[1-9]|0?\.[0-9]*[1-9])'
PAD_BINDS_RE='\.(applyToken|applyToShapes)\(|atomic-ok:'
# shellcheck disable=SC2034 # read by track.sh
PAD_UUID_RE='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

# Prints one line per lint finding in the code; nothing when it is clean.
pad_lint() {
  local code=$1
  printf '%s' "$code" | grep -Eq "$PAD_BINDS_RE" && return 0
  printf '%s' "$code" | grep -Eq "$PAD_RAW_COLOUR_RE" &&
    printf '%s\n' "- a colour literal in fills/strokes ($(printf '%s' "$code" | grep -Eo "$PAD_RAW_COLOUR_RE" | head -3 | paste -sd ',' -))"
  printf '%s' "$code" | grep -Eq "$PAD_RAW_VALUE_RE" &&
    printf '%s\n' "- a spacing/radius/type/stroke/opacity literal ($(printf '%s' "$code" | grep -Eo "$PAD_RAW_VALUE_RE" | head -3 | paste -sd ',' -))"
  return 0
}

pad_has_jq() { command -v jq >/dev/null 2>&1; }

# pad_field <json> <jq path> — prints the value or nothing.
pad_field() { printf '%s' "$1" | jq -r "$2 // empty" 2>/dev/null; }

# Per-session state directory. CLAUDE_PLUGIN_DATA survives plugin updates; the fallback keeps the
# hooks usable when they run outside a plugin (tests, a project-level copy).
pad_state_dir() {
  local sid=$1 base
  base=${CLAUDE_PLUGIN_DATA:-${TMPDIR:-/tmp}/penpot-atomic-design}
  # Session ids are UUIDs; anything else is reduced to a safe file name.
  sid=$(printf '%s' "$sid" | tr -c 'A-Za-z0-9_-' '_')
  [ -n "$sid" ] || return 1
  mkdir -p "$base/sessions/$sid" 2>/dev/null || return 1
  printf '%s' "$base/sessions/$sid"
}

pad_is_write() { printf '%s' "$1" | grep -Eq "$PAD_WRITE_RE"; }
pad_is_audit() { printf '%s' "$1" | head -c 400 | grep -q "$PAD_AUDIT_MARK"; }
# True when a tool response carries the audit's result. A failed or timed-out audit call returns an
# error text instead, so it does not count as an audit.
pad_audit_succeeded() { printf '%s' "$1" | head -c 4000 | grep -Eq "$PAD_AUDIT_RESULT_RE"; }

# pad_receipt_boards <tool response> — the board ids a build receipt names, one per line; nothing
# when the response carries no receipt. A build usually runs code that is stored or loaded
# elsewhere, so the ids in the call's own code say little; the receipt says what was built.
pad_receipt_boards() {
  printf '%s' "$1" | head -c 60000 | grep -Eq "$PAD_RECEIPT_RE" || return 0
  printf '%s' "$1" | head -c 60000 | grep -Eo 'boards[^]]*\]' | head -n 1 | grep -Eo "$PAD_UUID_RE"
}

# True when the transcript shows the skill was loaded: a Skill call naming it, or a read of its
# SKILL.md. The transcript is written asynchronously, so a load in the current turn can be missing;
# the guard therefore only ever asks once per session.
pad_skill_loaded() {
  local transcript=$1
  [ -n "$transcript" ] && [ -f "$transcript" ] || return 1
  grep -Eq '"skill"[[:space:]]*:[[:space:]]*"([a-z-]+:)?penpot-atomic-design"|penpot-atomic-design/SKILL\.md' "$transcript"
}

# Numeric content of a state file, 0 when missing or malformed.
pad_read_num() {
  local v
  v=$(cat "$1" 2>/dev/null)
  case "$v" in '' | *[!0-9]*) printf '0' ;; *) printf '%s' "$v" ;; esac
}
