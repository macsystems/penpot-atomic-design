# Pitfalls and audit

## Contents

The mistakes that cost the most (ten) · Penpot-specific traps · How the board audit judges structure · File audit checklist · Scoring

## The mistakes that cost the most

### 1. Components before tokens

Build 50 components, then change the brand colour, and you edit 50 components. This is the
classic mistake and it never stops being true — it just gets more expensive.

**Fix:** tokens, then library assets, then icons, then atoms. If components already exist,
build the token layer anyway and re-bind component by component, starting with the ones with
the most instances.

### 2. Painting the foundations instead of binding them

A Foundations page full of rectangles with hex fills looks like a design system and is a
picture of one. Nothing binds to it; nothing updates when a value changes; two weeks later
it disagrees with the tokens and nobody notices.

**Fix:** every swatch, sample and specimen on that page is bound to the token it documents.
Then the page maintains itself and breaks visibly when a reference breaks.

### 3. Encoding variant axes in the name

`button/primary/hover` gives you three components in a folder, no swap UI, and a matrix that
only grows. This is the single most common import from older files.

**Fix:** `Combine as variants`, then axes as properties. Migration steps in
`references/06-variants.md`.

### 4. Building every combination

Five types × three sizes × five states is 75 variants. Nobody needs 75. A variant container
with 40 boards is unusable in the swap menu and a maintenance tax on every future change.

**Fix:** build the combinations the product uses. Add on demand.

### 5. Detaching

One detached instance is invisible. Twenty are a second design system that nobody maintains
and that drifts silently from the first.

**Fix:** never detach in a molecule or organism. If the atom does not fit, the atom needs a
variant, or the difference belongs in a token.

### 6. Organisms restyling their children

A nav bar that overrides its button's colour has created a second definition of that button
— one that is invisible from the button's own page.

**Fix:** the difference becomes a variant of the button.

### 7. One file for everything

System and product in one file destroys the boundary between "this is the system" and "this
is an exploration", and makes every scratch board a library event.

**Fix:** two files, one shared library.

### 8. Undocumented deprecation

Replacing a component without a note leaves both live. Six months later, half the product
uses each.

**Fix:** annotate, prefix, archive, announce — in that order.

### 9. Names that mean nothing to developers

`Card / Special Version` cannot be mapped to code, searched or discussed.

**Fix:** name what it is; keep design names mechanically derivable from code names.

### 10. Restructuring a component after it spread

Re-parenting children, adding or removing a child, or switching a widely used main component
to a grid costs every existing copy its overrides or its geometry — across every consuming
file. It looks like a small edit on the component page and turns into a repair job on every
screen.

**Fix:** settle structure while a component is new; later, treat a structural change as a
migration with a snapshot, a copy count and a restore plan (`references/11-changing-a-live-system.md`).

## Penpot-specific traps

These are behaviours, not opinions. Each one has cost somebody an afternoon.

| Trap | What actually happens |
| --- | --- |
| Deleting a page with main components on it | The components die with the page, and every copy in every connected file loses its main |
| Moving a main component to another page | No API or menu for it. Cut and paste keeps the component id and its copies; rebuilding on the target page orphans every copy (`09`, section 11) |
| Editing a component whose main sits on another page | Refused outright. Open that page first |
| A new token set that seems to do nothing | Sets start inactive, and references into an inactive set resolve to nothing |
| Two sets defining the same token name | The set later in the list wins. Silent, and hard to spot |
| Partial opacity plus a token binding | Binding forces full opacity. Put transparency on the shape, not the fill |
| Writing a fill after binding a token | Removes the binding |
| Recolouring outline icons by setting fills | Outline icons paint through strokes; the change does nothing visible |
| Scaling an icon and expecting the stroke to scale | Stroke width does not scale with a resize |
| Importing SVG with gradients or clip paths | They are dropped; the shape may import invisible |
| Removing a layer inside a component copy | It is hidden, not removed — it leaves the layout flow and siblings collapse |
| Matching library colours by `name` | Only the last path segment lives there; the rest is in `path` |
| Setting a component name that includes its path | The path is appended, not replaced |
| Renaming variant components inside their container | Can deregister them from the Assets panel while they stay on canvas |
| Counting components in the Assets list | A variant group is one entry; its variants are not counted |
| A token path with a `value`, `name` or `type` segment | The whole group is rejected; bindings into it store no value |
| Binding a single text token after a typography token | Replaces the typography binding instead of overriding one property |
| Re-applying a token the shape is already bound to | Can remove the binding, like a second click in the Tokens panel |
| Binding a typography token whose font is not loaded yet | Bindings fail silently until the font has been used once |
| Changing a token value by script | Only the open page updates at once; other pages may need opening and re-binding |
| Adding flex by script to a board with children | Visual order reverses; full-size backgrounds end up on top |
| Text with fixed sizing inside a flex layout | Copies with longer text wrap or sit off-centre |
| Converting a used main component to grid | Existing copies lose their cell placement |
| Switching a variant or swapping a component by script | Size, name and text/icon overrides of the copy were reset |
| Accepting the library update banner | Takes every pending change, not only yours, and re-lays out screens |
| A token and partial opacity on the same fill and stroke | Not expressible; use shape opacity or two shapes |
| Counting usage from an exported file | Exports may not carry component references; count instances in the live files |

## How the board audit judges structure

`duplicate-structure` and `lookalike` compare *structure*: shape types, layout direction and
children, three levels deep. Text, colour and names are ignored. A copy of a component counts as
one building block, and which component it copies is part of the comparison. Arranging your own
components is a design decision; the audit respects it.

```mermaid
flowchart TD
  B["Board outside any component"] --> Q1{"Built from copies<br/>of components?"}
  Q1 -- "no, loose shapes" --> R1["Compared by its shapes"]
  Q1 -- yes --> Q2{"Visible box<br/>(fill or stroke)?"}
  Q2 -- "yes — a tile, a chip" --> R2["Compared by its own build.<br/>11 tiles around 11 different icons<br/>= one tile built 11 times<br/><b>duplicate-structure</b>"]
  Q2 -- "no — layout only" --> R3["Compared by WHICH components it arranges"]
  R3 --> Q3{"Same building blocks<br/>as a library main?"}
  Q3 -- "yes: 4 × nav/item" --> L["<b>lookalike</b> of nav/bar —<br/>use the component"]
  Q3 -- "no: 4 × tide-marker" --> OK["Composition. No finding:<br/>the design choice is respected"]
  R1 --> Q4{"Same shapes as a main<br/>or as another board?"}
  Q4 -- yes --> L2["<b>lookalike</b> or <b>duplicate-structure</b>"]
  Q4 -- no --> N["No finding"]
```

| Board | Built from | Finding |
| --- | --- | --- |
| A row of 4 × `data/tide-marker` | its own component | none — a composition, not a navigation bar |
| A row of 4 × `nav/item` outside `nav/bar` | the bar's own building blocks | `lookalike` of `nav/bar` |
| Title, text and a row of two paths, like `card/stat` | loose shapes | `lookalike` of `card/stat` |
| 11 filled tiles, each around a different icon copy | one frame built 11 times | `duplicate-structure` |
| A row of chips and a row of day tiles, both layout only | different components | none |

Variants of one component count as the same building block, so a selected and an unselected
tile still match. Before 1.2.1 every copy counted as an anonymous block, and any row of four
copies looked like a navigation bar.

## File audit checklist

The file audit: the whole file, by reading. The board audit (`scripts/atomic-audit.js`) answers
only the token and component rows that live on boards; pages, naming vocabulary, variant
matrices, documentation and handoff need this list. Run top to bottom. Each section is worthless if the one above it fails.

### Tokens

- [ ] A token exists for every colour, spacing step, radius, font size and weight in use
- [ ] Base, semantic and component tiers are distinguishable by name
- [ ] Semantic sets define the **same token names** across themes
- [ ] Every set that should resolve is active; no unresolved references
- [ ] No token path contains a `value`, `name` or `type` segment
- [ ] No duplicate token names across active sets (unless the override is intended)
- [ ] Themes are grouped; no combinatorial explosion of individual themes
- [ ] The token JSON has been exported and is available to developers

### Structure

- [ ] Pages follow the level plan and carry numeric prefixes
- [ ] Main components live on the page matching their level
- [ ] Foundations page is bound to tokens, not painted
- [ ] An archive page exists and contains only deprecated work
- [ ] System and product live in separate files
- [ ] Nesting stays within 3–4 levels

### Naming

- [ ] Every component matches `category/component`, lowercase, no spaces
- [ ] No state, size or style encoded in a component name
- [ ] No appearance-based names
- [ ] Layers named by function; no `Rectangle 23`
- [ ] Layer names consistent across variants of the same component
- [ ] Names map onto what developers call these things

### Components

- [ ] One component per concept — no duplicates that render the same thing
- [ ] Every atom instance inside molecules and organisms is an instance, not a rebuild
- [ ] Nothing is detached
- [ ] Organisms contain no style overrides of their children
- [ ] Layout comes from flex/grid; no invisible spacer rectangles
- [ ] Gaps and paddings are bound to spacing tokens; values off the scale are decided, not accidental
- [ ] Text children of flex layouts hug their content
- [ ] Absolute children are overlays or full-size backgrounds, nothing else
- [ ] Sizing and constraints defined, so components survive a resize
- [ ] Touch targets meet 44 px / 48 dp

### Variants

- [ ] Properties are named meaningfully (no `Property 1`)
- [ ] Value vocabularies are consistent across components
- [ ] Boolean axes use `true/false`, `on/off` or `yes/no`
- [ ] No duplicate combinations flagged
- [ ] The matrix reflects real usage, not the cartesian product

### Documentation

- [ ] Every main component has an annotation (≤ 300 characters) with usage and a critical rule
- [ ] Do/Don't examples exist for components with a history of misuse
- [ ] Accessibility notes recorded: contrast, keyboard, screen-reader label
- [ ] Deprecated components are annotated, prefixed and archived

### Handoff

- [ ] Boards named for handoff (`screens/…`, `components/…`)
- [ ] Inspect shows tokens, not raw values
- [ ] Export settings set where assets are needed
- [ ] The library is published and consumers know which version they hold
- [ ] Every known difference between design and code is a tracked issue

## Scoring

Fix the worst failing section, re-run the checklist from the top, and repeat until each section
passes — a fix in one section often reveals the next problem below it.

- **Tokens and structure failing** → not a design system yet. Start at build order.
- **Naming failing, everything else fine** → one rename sweep, highest return per hour in
  this list.
- **Variants failing only** → a migration, mechanical and safe.
- **Documentation failing only** → the system works and will be misused. Annotations first.
