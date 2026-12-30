# penpot-atomic-design

An agent skill for structuring a
**[Penpot](https://penpot.app)** file as a real design system, using Atomic Design as the
organising model.

It answers the questions that come up while a file is being built: where does this component
live, what is it called, what belongs in a token, when is something a variant, what gets
documented, and what does Penpot do differently from the tool the team came from.

The skill follows the open `SKILL.md` convention — a directory with a Markdown entry point
and reference files — so it works with any agent that reads that format.

## Is it for you?

| Good fit | Look elsewhere |
| --- | --- |
| You build or maintain a design system **in Penpot** (tokens, components, variants, libraries) | You only need the Penpot MCP connection set up |
| A file has grown into loose boards and you want structure, names and tokens back | You want design-to-code export on its own |
| An agent changes Penpot through the MCP server and should not break the system while doing it | You work in Figma and stay there |
| You move a Figma-shaped system into Penpot | |
| You have a prototype, a mockup or a spec and want it built **as part of the system**, not next to it | |

Without a Penpot MCP connection the skill still answers questions and reviews what you
describe; with one, the agent can read the file and run the checks below itself.

## First run

1. **Install** it — [as a plugin or a plain folder](#installation).
2. **Connect Penpot** (optional) — [Penpot MCP](https://help.penpot.app/mcp/), the file open
   in one browser tab.
3. **Check before you change anything.** These only read, cheapest first:

   | Check | Ask the agent | Takes | Tells you |
   | --- | --- | --- | --- |
   | **Quick check** | "Run the quick check on this file." | a minute, no Penpot call needed | whether this is a design system or a pile of boards |
   | **Inventory** | "Take an inventory of this file." | one MCP call | pages, components, token sets, themes, libraries |
   | **Board audit** | "Board-audit the button and one screen." | one MCP call per board | unbound colours/spacing, theme gaps, duplicates, missing annotations, what copies changed against their mains, content that overflows or is cut off |
   | **File audit** | "Do a file audit, worst section first." | long on a large file | the whole checklist in `10`, including pages, naming, variants, handoff |

   Start with the first two; run board audits on two or three typical boards; leave the
   file audit for when the worst findings are fixed.

4. **Pick the next step** from what the checks found:

   | Finding | Means | Next step | Read |
   | --- | --- | --- | --- |
   | Empty file, or no token sets at all | No system yet | Follow the build checklist in `SKILL.md`, tokens first | `03`, then `01`, `04` |
   | Tokens exist, boards show `raw-fill`, `raw-spacing`, … | Values are typed, not bound | Bind tokens, board by board | `03`, `09` §8 |
   | `theme-gap`, `primitive-binding` | Dark mode or a second brand will break | Fix the semantic tier, then rebind | `03` (tiers, themes) |
   | Several buttons, `duplicate-structure`, `lookalike` | The same building blocks assembled twice (a composition of your own components is not flagged) | Merge into one component; count copies first | `05`, `10`, `11` |
   | Names like `Button Primary Hover`, `Rectangle 23` | State encoded in names | Rename sweep — highest return per hour | `02` |
   | States as separate components (often a Figma import) | Not yet variants | Variant migration | `06` |
   | Main components on the wrong pages, no page plan | Structure | Page plan; move mains by cut and paste | `01`, `09` §11 |
   | System and product designs in one file | No reusable library | Split and publish a library; back up with libraries | `08` |
   | `style-override`, `unscaled-stroke` | Copies carry style of their own: a raw colour, a lost binding, another size or spacing | Move the difference into a variant or a token of the main | `10`, `12` §6 |
   | `overflow`, `clipped`, `text-overlap` | Content does not fit its board, is cut off or lies on other text | Sizing: hug or fill instead of fixed; name what is meant to scroll | `05`, `10` |
   | A prototype, mockup or spec to build | The values are not the system's yet | Map them first, ask once, build with the builder | `12` |
   | `no-annotation` | Works, but will be misused | Annotations, starting with the most used | `07` |
   | Quick check and board audits clean | Probably healthy | File audit to confirm | `10` |

   Before any change to a library whose components already have copies, read `11` and set a
   restore point — MCP writes have no undo.

## What it covers

| File | Topic |
| --- | --- |
| `SKILL.md` | Task router, build checklist, build order, page plan, naming formula, non-negotiables, quick check |
| `01-file-and-page-structure.md` | Teams → projects → files → pages → boards; the page plan; why main components pin the structure |
| `02-naming-conventions.md` | The naming formula, slash grouping, layer names, aligning with code, what Penpot does to names |
| `03-tokens-first.md` | Token types, sets, themes and theme groups, the three tiers, references and maths, DTCG import/export |
| `04-atoms-and-icons.md` | Icon set contract, stroke vs fill, SVG import losses, the button atom, the first atom set |
| `05-molecules-and-organisms.md` | Where the line runs, composition rules, nesting depth, editing inside component copies |
| `06-variants.md` | Variant containers, properties and values, what Penpot has no equivalent for, migrating from name-encoded states |
| `07-documentation-and-handoff.md` | Annotations, documentation boards, the Foundations page as a living spec, deprecation |
| `08-libraries-and-publishing.md` | Publishing, consuming, token import vs. token source, library updates, splitting by size, versioning, multi-brand |
| `09-agent-recipes.md` | MCP operating conditions and recipes: inventory, token foundation, library colours, component registration, variant containers, token binding, audits, review comments |
| `10-pitfalls-and-audit.md` | The ten expensive mistakes, a table of Penpot-specific traps, how the board audit judges structure, copies and geometry, and the file audit checklist |
| `11-changing-a-live-system.md` | What changes to a main component do to existing copies, and how to change a system that is in use |
| `12-building-from-a-design-source.md` | From a prototype, mockup or spec to components and screens: reading the source as data, the mapping table, one question for what has no match, form-factor differences as variants, what a copy may change, the six checks that mean done |
| `scripts/atomic-audit.js` | Read-only audit for one board, sent as one MCP call: duplicate structures, library lookalikes, unbound values, theme gaps, primitive bindings, missing annotations, depth, copies that changed style against their main, scaled copies, content that overflows, is cut off or overlaps |
| `scripts/atomic-build.js` | Token-bound builders, installed once per connection: boards, texts and copies take token names instead of values; every call ends in a receipt with the boards it created and the bindings to confirm |
| `hooks/` (plugin only) | Claude Code hooks: refuse unbound literals, load the skill before the first write, request the audit of the boards that build receipts and write calls named, offer the board audit of every top-level board |

## Why a Penpot-specific skill

Most Atomic Design guidance was written for a different tool, and three of Penpot's design
decisions make that guidance actively wrong:

1. **Tokens are file-wide, not a page.** A "Foundations" page is a rendered view of the token
   system, never its storage. Swatches painted on a canvas bind to nothing.
2. **A main component is a real shape on a real page.** Delete the page and the components go
   with it — which is why page structure is load bearing and why deprecation means archiving.
3. **Variants are a construct, not a naming convention.** Since 2.10, `button/primary/hover`
   is the old way; the state belongs in a property axis on a variant container.

The skill also carries the behaviours that are easy to mistake for bugs: references that stay
unresolved while their set is inactive, token bindings that reset partial opacity, outline
icons that ignore fill changes, SVG imports that silently drop gradients, and structural edits
to a main component that cost every existing copy its overrides.

## Version baseline

Design-system guidance verified against **Penpot 2.18**; agent-side behaviour notes observed
on self-hosted 2.18–2.20. Design tokens require 2.6 or newer (the type-related token types
landed in 2.10, shadows in 2.13); component variants require 2.10. The variant and MCP
chapters age fastest —
check the [release notes](https://penpot.app/release-notes) before relying on anything
version-specific.

## Installation

### As a plain folder (any agent)

A skill is a directory. Copy or symlink it into wherever your agent looks for skills.

```bash
# per user — available in every project
ln -s "$PWD/skills/penpot-atomic-design" <your-agent-skills-dir>/penpot-atomic-design

# or per project, committed and shared with the team
cp -r skills/penpot-atomic-design <project>/<agent-skills-dir>/
```

Agents disagree on where that directory lives (`~/.config/…/skills`, `.gemini/skills/`,
`.agent/skills/`, a project-local `skills/`). The folder itself is tool-agnostic — symlink
it wherever your setup expects skills, and a `git pull` keeps it current.

### As a plugin

This repository is also a plugin marketplace, so agents that support that format can install
it and keep it up to date:

```shell
/plugin marketplace add macsystems/penpot-atomic-design
/plugin install penpot-atomic-design@penpot-atomic-design
```

CLI equivalents:

```bash
claude plugin marketplace add macsystems/penpot-atomic-design
claude plugin install penpot-atomic-design@penpot-atomic-design
```

`/plugin marketplace update penpot-atomic-design` refreshes the catalog;
`/plugin update penpot-atomic-design` then applies a new release. Because the plugin declares
an explicit `version`, installed copies only move when that number changes — so **bump
`version` in both `.claude-plugin/plugin.json` and the marketplace entry** whenever the
content changes materially, for example a new Penpot baseline. `claude plugin tag` creates a
matching git tag and checks that the two manifests agree.

No authentication is needed — the repository is public.

To try it without installing:

```bash
claude --plugin-dir /path/to/penpot-atomic-design
```

## Building from a prototype or mockup

The most common request is not "build a system" but "here is the design, put it into Penpot".
Rebuilt value by value, the result looks right and fails the first audit: raw colours, type
sizes outside the scale, a second button next to the library one, copies scaled per device.
`12-building-from-a-design-source.md` moves that work to the front, and `scripts/atomic-build.js`
makes the build itself unable to type a style value.

```mermaid
flowchart TD
    src["Design source:<br/>prototype, mockup, spec"] --> read["Read it as data:<br/>values per element,<br/>form factor, state"]
    read --> map["Mapping table:<br/>value to token, role,<br/>component, variant"]
    map --> open{"Rows without<br/>a match?"}
    open -- "yes" --> ask["One question:<br/>nearest, new<br/>or exception"]
    ask --> map
    open -- "no" --> mains["Builder:<br/>mains first"]
    mains --> screens["Builder: screens<br/>from copies"]
    screens --> receipt["Receipt: boards<br/>and bindings"]
    receipt --> verify{"Bindings<br/>landed?"}
    verify -- "no" --> rebind["Apply the<br/>missing ones"]
    rebind --> verify
    verify -- "yes" --> audit{"Board audit<br/>clean?"}
    audit -- "no" --> fix["Variant or token<br/>of the main,<br/>layout sizing"]
    fix --> audit
    audit -- "yes" --> rest["Every theme,<br/>longest text,<br/>handoff"]
    rest --> done["Done"]
```

- **Map before the first write.** Every colour, type style, spacing and element of the source
  becomes a token, a type role, a component or a variant — or a row in one question to you.
- **Differences between phone and tablet are variants or layout**, never a scaled copy: style
  written on a copy has no token and was seen to be reset by a library update.
- **A copy carries content.** Text, visibility, a variant and the colour token of its surface;
  everything else the board audit reports as `style-override`.
- **Done is six checks, not one**: matches the source, bindings confirmed, boards audited, every
  theme, the longest text, ready for handoff.

## Using it with the Penpot MCP server

`09-agent-recipes.md` assumes a connected Penpot MCP session: the server acts on the focused
page of the active browser tab, through the Penpot MCP plugin. Setup instructions are in
[Penpot's MCP documentation](https://help.penpot.app/mcp/). The recipes are written to be
idempotent and to verify structurally, because MCP writes are immediate and have no undo.

Installed as a Claude Code plugin, it also ships hooks on the server's `execute_code` tool
(any MCP server whose name contains `penpot`):

```mermaid
flowchart TD
    ask["You ask for<br/>a Penpot change"] --> load["Agent loads<br/>the skill"]
    load --> exec{"execute_code:<br/>read or write?"}
    exec -- "read" --> run["Runs in<br/>Penpot"]
    exec -- "write" --> first{"First write,<br/>skill not loaded?"}
    first -- "yes" --> pre["Refused once:<br/>load skill, search<br/>library, resend"]
    pre --> exec
    first -- "no" --> lint{"Stage 1:<br/>literal values<br/>in the code?"}
    lint -- "yes" --> fix["Refused:<br/>bind a token or<br/>mark atomic-ok"]
    fix --> exec
    lint -- "no" --> run
    run --> track["Hook notes boards:<br/>build receipt, else<br/>ids in the code"]
    track --> more{"More<br/>work?"}
    more -- "yes" --> exec
    more -- "no" --> audit{"Stage 2:<br/>unaudited<br/>writes?"}
    audit -- "yes" --> scoped["Agent confirms bindings,<br/>audits those boards,<br/>fixes its findings"]
    scoped --> more
    audit -- "no" --> full{"Stage 3:<br/>all-boards audit<br/>offered yet?"}
    full -- "no" --> q["Agent asks you:<br/>run all-boards audit?"]
    q -- "yes" --> report["Findings by rule,<br/>worst first"]
    q -- "no" --> done["Done"]
    report --> done
    full -- "yes" --> done
```

- **Stage 1, before every write:** a call that sets colours, spacing, radius, type or opacity
  as literals instead of binding tokens is refused. Costs no Penpot call. It reads the code of
  the call only: a build that runs stored or loaded code passes it unseen, which is why the
  boards are audited afterwards.
- **Before the first write of a session** the call is refused once, with the instruction to
  load the skill and search the library for an existing component first. Later calls pass.
- **Stage 2, after writes:** when the agent is about to finish, it is asked to run
  `scripts/atomic-audit.js` on the boards it changed and to report the findings. The boards come
  from the receipts of `scripts/atomic-build.js`; for hand-written calls, from the ids in their
  code.
- **Stage 3:** after that, the agent asks the user once per session whether to run the slow
  board audit on every top-level board. It is not the file audit, the checklist in `10`.

Reads never trigger the hooks, and any hook failure lets the work continue. State lives per
session in the plugin's data directory. To switch the hooks off, disable the plugin.

## Verifying it loaded

Ask the agent something only the skill would know, for example *"why would a new token set
appear to do nothing?"* — the answer should mention that new sets start inactive and that a
reference into an inactive set resolves to nothing rather than breaking.

## Testing it

`skills/penpot-atomic-design/evals/` holds four test cases in the layout `claude plugin eval`
reads. From the skill directory, `claude plugin eval .` runs each case with and without the
skill (real, billed model runs). `tests/hooks.test.sh` runs the hook scenarios offline
(needs `bash` and `jq`); `node tests/audit.test.mjs` and `node tests/build.test.mjs` run
`atomic-audit.js` and `atomic-build.js` against a mocked plugin API.

## Contributing

Corrections welcome, especially where Penpot has moved on. Two ground rules:

1. **Cite the source.** Prefer Penpot's own documentation, release notes, plugin API docs, or
   a reproducible observation over recollection.
2. **Keep it product-neutral.** The skill describes Penpot and Atomic Design, not any
   particular product built with them.

## Credits

Atomic Design is Brad Frost's model — the
[original article](https://bradfrost.com/blog/post/atomic-web-design/) (2013) and the
[book](https://atomicdesign.bradfrost.com/), which is free to read online. Penpot is
© Kaleidos and is not affiliated with this repository.

## License

Apache-2.0.
