# Changelog

## 1.2.1 — 2026-12-22

Corrections from moving main components in a live library with several hundred copies in
connected files.

- Moving main components between pages: the skill advised rebuilding them on the target page
  (instantiate → detach → re-register), which creates new components and orphans every copy.
  Cut and paste keeps the component id and the main-instance id; copies stay linked. New
  recipe in `09` (section 11), with checks before and after, browser-automation steps and UI
  traps (Shift-click selects a range; typing with the layer search closed fires canvas
  shortcuts). `01`, `10` and the "unsupervised" list in `09` are corrected.
- Backups (`08`): an export without libraries detaches every library copy, so a restore
  brings back boards, not instances. Export with libraries and prove the restore once.
- Counting copies (`07`, `11`): an export carries component references only when exported
  with its libraries.
- Two connected tabs of the same file need an explicit session id; active page and selection
  belong to that one tab (`09`, operating conditions).
- Audit terms: "audit" meant four things. Now: *board audit* (`scripts/atomic-audit.js`, one
  board per call; stages 2 and 3), *file audit* (the checklist in `10`, whole file, by reading)
  and *quick check* (the five triage questions, formerly "quick audit"). Stage 3 says it is a
  board audit of every top-level board, not the file audit (`SKILL.md`, `10`, `README.md`, hook).
- Board audit, `lookalike` and `duplicate-structure`: every component copy counted as one
  anonymous block, so any row of four copies looked like a navigation bar — six false alarms
  in a live library (tide markers, UV slots, pollen days, documentation rows). A copy now counts
  as the component it copies (variants of one component count as one). A layout-only container
  is compared by which components it arranges; a visible box (tile, chip) by its own build, so
  cloned tiles around different icons are still found. A row of your own components is a
  design choice and is not flagged. Diagram and examples in `10`; offline test
  `tests/audit.test.mjs`. The lookalike cache in `storage` is versioned and rebuilds once.
- README: "Is it for you?" and "First run" for first-time users — which checks to run first,
  cheapest first, and a decision matrix from finding to next step and reference.

## 1.2.0 — 2026-12-21

The skill now acts during MCP work instead of waiting to be asked, in three stages sized for a
slow Penpot.

- `scripts/atomic-audit.js`: a read-only audit for one board, sent as one `execute_code` call.
  Structure: structures built twice instead of as a component, boards built like an existing
  library component, main components without an annotation, nesting deeper than four levels,
  resized copies whose content kept the main's size. Tokens: colours, spacing, radius, type and
  opacity without a token; bindings to token names no set defines; tokens a theme does not
  switch on; colours bound straight to a primitive set.
- `hooks/`: Claude Code hooks shipped with the plugin.
  Stage 1 refuses a write call that sets style values as literals instead of binding tokens
  (no Penpot call; `// atomic-ok: <reason>` for foundations and deliberate exceptions).
  The first write of a session is refused once until the skill is loaded (pre-flight: search the
  library first). Stage 2 asks the agent, before it finishes, to audit the boards its writes
  named. Stage 3 then asks the user once per session whether to run the full audit.
  Reads never trigger anything; every hook failure lets the work continue.
- `SKILL.md`: new section "Before and after every write" (pre-flight, binding rule, audit rules,
  the three stages); the description asks for the skill before the first MCP write.
- `tests/hooks.test.sh`: scenario tests for the hooks.

## 1.1.0 — 2026-12-17

Skill-authoring conformance and lessons from building and maintaining larger systems.

- `SKILL.md`: description in third person with explicit triggers and a boundary to general
  Penpot MCP skills; a task router ("How to use this skill") and a copyable build checklist;
  version baseline without calendar dates; MCP tools named as `penpot:<tool>`; non-negotiables
  explain their reason.
- New `references/11-changing-a-live-system.md`: what a change to a main component does to
  existing copies, a pre-flight checklist for structural changes, stale layouts, variant
  switches and swaps, library updates, and counting usage before removal.
- `09-agent-recipes.md`: operating conditions (visible tab, one plugin connection, per-page
  writes), corrected failure handling (read state after any failure), guarded and batched token
  binding, variant-aware inventory, variant container layout, comment reading, extended audits
  (unbound spacing, non-hugging text, absolute children), reasoned working rules instead of a
  terse prompt preamble.
- `03`/`02`: token path segments `value`/`name`/`type` collide; composite typography tokens
  exclude single text tokens; token value changes propagate per page.
- `08`: tokens can come from a connected library as the token source (observed on 2.19+); taking
  library updates; splitting files by size; versions as restore points and repository backups.
- `04`–`07`, `10`: icon live area and scaling, flex/grid choice and child order, variant
  counting, annotation length and API caveat, design/code conflict rule, a tenth costly
  mistake, thirteen new traps and new audit items.
- Contents lists in every reference over 100 lines; `evals/` with three test cases in the
  `claude plugin eval` layout.

## 1.0.0 — 2026-09-21

Initial release.

- `SKILL.md`: build order, page plan, naming formula, non-negotiables, quick audit, and the
  three places Penpot's model differs from other design tools.
- Ten references covering file and page structure, naming, tokens, atoms and icons,
  molecules and organisms, variants, documentation and handoff, shared libraries, MCP agent
  recipes, and a pitfalls/audit checklist.
- Verified against Penpot 2.18 (September 2026). Variants assume 2.10 or newer; design
  tokens assume 2.6 or newer, with the type-related token types from 2.10 and shadows
  from 2.13.
