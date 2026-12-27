---
name: penpot-atomic-design
description: Structures a Penpot file as a working design system using Atomic Design — token sets and themes, page plan, naming, components, variants, shared libraries, annotations and handoff — and knows the Penpot behaviours that quietly turn a system back into a pile of boards. Use it whenever someone organises, audits, cleans up or migrates a Penpot file; asks where a component belongs or what to call it; builds a token hierarchy, light/dark themes or a type scale; turns loose boards into a library; builds components or screens from a prototype, mockup or written spec; splits a design-system file from product files; or changes any of this through the Penpot MCP server — load it before the first write through that server, even if nobody says "atomic design". Also use it when porting a Figma-shaped system into Penpot, because the two tools differ in more than vocabulary. For MCP connection setup or design-to-code export on their own, a general Penpot MCP skill fits better.
---

# Atomic Design in Penpot

Atomic Design gives you a vocabulary for *what* to build. This skill covers *where it goes*
in Penpot and *what Penpot does differently* — a file organised with Figma habits fights you
in three specific places, listed below.

## How to use this skill

Identify the task, then follow its path. Each path names the references to load; do not load
the others.

| Task | Path |
| --- | --- |
| **Build a new system** | Build order below → `03` tokens → `01` pages → `04` atoms → `05` → `06` → `07`. Use the build checklist. |
| **Build from a design source** (prototype, mockup, written spec) | `12`: map every value to a token, a type role, a component or a variant; ask once about what has no match; build with `scripts/atomic-build.js`; finish on its six checks. |
| **Audit an existing file** | File audit: inventory first (`09`, recipe "inventory"), then the checklist in `10`; for its token and component rows, board-audit every top-level board (stage 3 below). Report by section, worst first. |
| **Migrate or restructure** (Figma import, name-encoded states, page split) | `06` migration, then `11` before touching any main component that already has copies. |
| **Answer a single question** | The "Which reference to read" table at the end. |
| **Any write through MCP** | "Before and after every write" below, `09` before the first call, `11` before any structural edit, and `scripts/atomic-build.js` for whatever gets built. |

For a build or a migration, copy this checklist into your working notes and tick it off; each
step only references the steps above it:

```
- [ ] 1 Token sets + themes          (03)  values exist only here
- [ ] 2 Library colours/typographies (03)  derived from tokens
- [ ] 3 Icons                        (04)  one box size, colour bound
- [ ] 4 Atoms                        (04)  flex, tokens, variants as properties
- [ ] 5 Molecules                    (05)  instances of atoms, never detached
- [ ] 6 Organisms                    (05)  layout only, no restyling
- [ ] 7 Templates, then screens      (01)
- [ ] 8 Annotations + Foundations page (07)
- [ ] 9 File audit                   (10)  fix, re-run, repeat until a section passes
```

Close every write with a structural read-back (counts, bindings, names) in a *later* call —
Penpot reports success for writes that did not land, and some state only becomes readable
one call later.

## Before and after every write

Most damage to a system is not a wrong value but a right-looking board that should have been an
instance: a segmented control rebuilt by hand next to the library one, eleven tiles cloned
instead of one component with eleven copies. Both read as finished on the canvas. These steps
catch them while they are cheap.

**Before the first write — pre-flight, as a read-only call:**

1. Search the library for a component that already does the job:
   `penpot.library.local.components` by `name` and `path` (`segment`, `tab`, `chip`, `row`,
   `tile`, `card` …). Reuse it, or add a variant to it. Never build a lookalike.
2. Anything you are about to clone or repeat — a tile, a row, a tab — is a component candidate.
   Make one component (variants for state and density), then place copies.
3. Nested icons: compare the slot size with the icon component's main size. A copy resized into
   a smaller slot keeps the main's stroke width (`10`, traps). Prefer an icon component at the
   slot's size.

**While writing — bind, do not type values:**

A component is only themeable and customisable through what is bound to tokens. Colours,
spacing (padding, gap), radius, type and opacity come from tokens via `applyToken`; a literal
in a write call is a value nobody can change from the token layer. Zero needs no token. When no
token fits, ask — new token or deliberate exception — instead of typing the value. Code that
builds the token foundation itself, or makes a deliberate exception, says so in a
`// atomic-ok: <reason>` comment.

`scripts/atomic-build.js` does the binding for you. Sent once, it installs `storage.atomicBuild`:
builders for boards, texts and copies that take token names instead of values, bind them last and
once per token, and end each call in a receipt naming the boards it created and the bindings a
later call must confirm (`12`, section 7). A copy placed on a screen carries content — its text,
which layers show, a variant, the colour token of its surface — and no style of its own
(`12`, section 6).

**Two audits.** Both only read and report; fixing is a separate, asked-for step.

| Term | What | Scope | Covers |
| --- | --- | --- | --- |
| **Board audit** | `scripts/atomic-audit.js`, one MCP call per board | one board or variant container | the rule table below: token bindings, themes, duplicates, annotations, depth, what copies changed against their mains, content that overflows or is cut |
| **File audit** | the checklist in `10`, worked through by reading | the whole file | everything, including what no script sees: page plan, archive, naming vocabulary, variant matrix, handoff, published library |

Stage 3 below runs the board audit on every top-level board — that is still a board audit,
not the file audit. The "Quick check" at the end is five questions to triage before a file audit.

**After the writes — board-audit the boards you touched:**

Send `scripts/atomic-audit.js` as the code of one `penpot:execute_code` call per changed board
or variant container, with `SCOPE_ID` set to its id. It reads only, and reports per rule:

| Rule | Means |
| --- | --- |
| `duplicate-structure` | The same structure built in two or more places, none of them a component. A layout-only container counts by which components it arranges, so two different compositions are not a duplicate (`10`) |
| `lookalike` | A board built from the same building blocks (or loose shapes) as an existing library component's main. A row of your own components is a composition, not a lookalike (stage 3 only: set `OPTS.lookalikes`; it reads every main and is slow) |
| `raw-fill`, `raw-stroke` | A colour with no token behind it |
| `raw-spacing`, `raw-radius`, `raw-type`, `raw-opacity` | Padding/gap, corner radius, text style or opacity with no token |
| `missing-token` | Bound to a token name no set defines (renamed or deleted) |
| `theme-gap` | Bound to a token that some theme does not switch on — the value does not resolve there |
| `primitive-binding` | A colour bound straight to a base/primitive set; it will not follow a theme switch |
| `no-annotation` | A main component without an annotation |
| `deep-nesting` | More than four levels below a main component |
| `scaled-copy`, `unscaled-stroke` | A copy scaled as a whole whose content, or whose stroke width, stayed at the main's size |
| `style-override` | A copy that changed style against its main: a raw colour, a binding the main has and the copy lost, another type role or font size, other spacing, radius, opacity or stroke width. Text, visibility, a swapped or switched nested copy, its size and another colour token are content and pass (`10`) |
| `overflow` | A flex board whose content does not fit it, or a text that needs more room than its fixed box |
| `clipped` | A text cut off by the board that clips it, or any shape lying entirely outside that board |
| `text-overlap` | Two visible texts on top of each other, with nothing painted between them |

The `raw-*` checks skip copies — those values come from the main, so audit the main. What a copy
itself changed is `style-override`, and the three geometry rules look inside copies too, because
a longer text in a copy is where a layout breaks. Scrolling content is skipped: a column that
fills its height, or a board named `scroll`, `carousel` or `viewport`. Fix what your change
caused; list what predates it for the user rather than fixing it unasked. Close with a structural
read-back in a later call.

**When to audit — three stages, because Penpot is slow:**

| Stage | When | Cost | Checks |
| --- | --- | --- | --- |
| 1 | Before each write call | none — reads the code being sent | style literals not bound to tokens |
| 2 | Once, at the end of a turn that wrote | one call per changed board | the full rule table, on those boards |
| 3 | After stage 2, if the user says yes | one call per top-level board | the full rule table, page or library wide (not the file audit) |

Ask the user before stage 3; it can take minutes on a large file.

When the plugin's hooks are active (Claude Code), they run this loop on their own: stage 1
refuses a write call with unbound literals, the first write of a session is refused until the
skill is loaded, stage 2 is requested before the agent finishes, and stage 3 is offered to the
user once per session. Stage 1 reads only the code of the call, so it sees nothing of a build
that runs stored or loaded code; stage 2 therefore takes the boards to audit from the build
receipts, and the audit of those boards is the check that counts.

## Version baseline

The design-system guidance was verified against **Penpot 2.18**. Agent-side behaviour notes in
`09`–`11` were observed on self-hosted **2.18–2.20** and carry their version where it matters.
Two capabilities decide how a system is organised — tokens and variants — and both arrived in
stages:

| Capability | Since | Why it matters here |
| --- | --- | --- |
| Design tokens: colour, spacing, sizing, radius, stroke, opacity, rotation | 2.6 | Tokens, not colour styles, are the foundation layer |
| Type-related token types (font family, size, weight, letter spacing, case, decoration, number) | 2.10 | A type scale can live in tokens rather than in components |
| Component variants (property axes, variant container) | 2.10 | The third segment of a component name is now a *property*, not a name |
| Shadow tokens | 2.13 | Elevation joins the token layer |
| Import tokens from a linked library | 2.16 | Token distribution stops being a manual file copy |
| A file can take its tokens *from* a connected library | 2.19 (observed) | One token source for many files instead of snapshots |

Anything older than 2.10 needs the migration note in `references/06-variants.md`. On a
self-hosted instance, check the version before promising a token type.

## The three things Penpot does not do like Figma

**1. Tokens are file-wide, not a page.** Token sets, themes and values live in the file's
Tokens tab, not on a canvas. A "Foundations" page is a *rendered view* of the token system for
humans — never its storage. Swatch rectangles painted on a page are a drawing; nothing binds
to them.

**2. A main component is a real shape on a real page.** Delete the page and the components go
with it. Page structure is therefore load bearing, which is why deprecated work gets *moved*
to an archive page rather than deleted, and why main instances for one level all belong on
that level's page.

**3. Variants are a construct, not a naming convention.** `Button / Primary / Hover` as a name
produces a flat list of three-deep folders. In Penpot, related components are combined into a
**variant container** — a board holding every variant — and the differences become named
property axes (`Type`, `Size`, `State`). Keep naming `category/component`; put the rest in
properties.

## Build order

Each stage may only reference stages above it. Building out of order is the most expensive
mistake in a design system, because every skipped foundation becomes a find-and-replace across
finished components.

```
1. Token sets + themes      → the only place raw values exist
2. Library colours + typographies → the assets Penpot's UI surfaces, driven by tokens
3. Icons                    → the most reused atom; everything else references them
4. Atoms                    → button, input, checkbox, badge, avatar, divider
5. Molecules                → atoms in a layout with one job (field with label + error)
6. Organisms                → navbar, form, card grid, data table
7. Templates                → page-level layout, no real content
8. Screens                  → templates with real content; the deliverable
```

**Settle a component's structure before it spreads.** Changing the child structure of a main
component (re-parenting children, adding or removing a child, switching to a grid) costs
existing copies their overrides or their geometry. Restyling is cheap later; restructuring is
not. Details in `references/11-changing-a-live-system.md`.

## Page plan

A design-system file and its product files are separate files (see
`references/08-libraries-and-publishing.md`). Inside the system file:

| # | Page | Holds |
| --- | --- | --- |
| 1 | `00 Foundations` | A rendered view of tokens: palette ramps, type scale, spacing rhythm, elevation. Documentation, not storage. |
| 2 | `01 Icons` | Icon main components, one grid, uniform box size |
| 3 | `02 Atoms` | Atom main components and their variant containers |
| 4 | `03 Molecules` | Molecule main components |
| 5 | `04 Organisms` | Organism main components |
| 6 | `05 Templates` | Content-free page layouts |
| 7 | `06 Screens` | Real content; the deliverable |
| 8 | `99 Archive` | Deprecated main components, kept alive on purpose |

Numeric prefixes keep the order readable: Penpot appends new pages at the end and offers no API
to reorder them. Emoji in page names work — put them *after* the number (`00 🎨 Foundations`).

## Naming

One formula, lowercase, no spaces around the separator — Penpot's own guidance, and it maps
cleanly onto code:

```
category/component        → button/primary, form/input, nav/top-bar
```

`/` creates real folders in the Assets panel. The variant axis does **not** belong in the
name. Token names are dot-paths and must not contain the segments `value`, `name` or `type`.
Full rules, including what Penpot silently does to names set through the API, are in
`references/02-naming-conventions.md`.

## Non-negotiables

Each rule exists because breaking it creates a second source of truth that nobody sees.

1. **No raw values in components.** Every colour, radius, spacing, font size and weight
   resolves from a token. A hardcoded hex is a future migration.
2. **Never detach an instance inside a molecule or organism.** Detaching is how a system
   quietly becomes a folder of pictures. If an atom does not fit, the atom needs a variant —
   or the difference belongs in a token.
3. **Organisms define layout, never style.** If a button must look different inside a navbar,
   that is a new variant of the button, not an override in the navbar. The same holds for every
   copy on a screen: it carries content, and a library update can undo the style written on it.
4. **Depth of 3–4 nesting levels, maximum.** Deeper trees are slow to render, painful to
   override and unreadable in the Layers panel.
5. **Layout comes from flex/grid**, never from invisible rectangles or manual coordinates.
6. **One concept, one name, one source of truth.** Two components that mean the same thing is
   the failure Atomic Design exists to prevent.
7. **Every main component carries an annotation** (≤ 300 characters). It shows on every copy
   and in Inspect. Write it in the UI or verify it in a later call — see `07`.
8. **Deprecate by archiving, never by deleting**, and only after counting the copies in every
   consuming file. Deleting a main component breaks every copy.

## Quick check

Five questions that separate a design system from a pile of boards — triage before a file
audit, not a substitute for it:

1. Does every page have a single stated purpose, and do main components live on the page
   matching their level?
2. Can you change the brand's primary colour in one place and see it everywhere?
3. Does the Assets panel read as folders, or as a flat list of thumbnails?
4. Do the component names survive being read out loud to a developer?
5. Is there exactly one button component — or five that all render a button?

## Which reference to read

| Question | File |
| --- | --- |
| Where do pages, boards and main components go? | `references/01-file-and-page-structure.md` |
| What exactly do I call this? | `references/02-naming-conventions.md` |
| How do I build the token layer, themes, tiers? | `references/03-tokens-first.md` |
| How do I build icons and the first atoms? | `references/04-atoms-and-icons.md` |
| When is something a molecule vs. an organism? | `references/05-molecules-and-organisms.md` |
| How do variants and properties actually work? | `references/06-variants.md` |
| How do I document components and hand off? | `references/07-documentation-and-handoff.md` |
| How do I publish and consume a shared library? | `references/08-libraries-and-publishing.md` |
| How do I do all this through an MCP agent? | `references/09-agent-recipes.md` |
| Why did that not work / is this file healthy? | `references/10-pitfalls-and-audit.md` |
| What happens to copies when I change a main component? | `references/11-changing-a-live-system.md` |
| How do I turn a prototype, mockup or spec into components and screens? | `references/12-building-from-a-design-source.md` |

The MCP tools referred to are `penpot:execute_code` (runs plugin-API JavaScript in the open
file), `penpot:export_shape` and `penpot:high_level_overview`. Connection setup is out of scope
here; a general Penpot MCP skill or <https://help.penpot.app/mcp/> covers it.

## Sources

- Brad Frost, *Atomic Web Design* (2013): <https://bradfrost.com/blog/post/atomic-web-design/>
- Brad Frost, *Atomic Design* (full book, free online): <https://atomicdesign.bradfrost.com/>
- Penpot design systems guide: <https://help.penpot.app/user-guide/design-systems/>
- Penpot file-structure best practices: <https://help.penpot.app/mcp/design-file-structure-best-practices/>
