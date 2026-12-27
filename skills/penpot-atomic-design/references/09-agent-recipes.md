# Agent recipes

Recipes for building and auditing an atomic structure through the Penpot MCP server. They
assume a connected session: `penpot:execute_code` runs plugin-API JavaScript in the file that
is open in the browser, on the **focused page of the active tab**, and nowhere else.

This file covers what is specific to building a design system. Behaviour notes were observed on
self-hosted Penpot 2.18–2.20; re-probe one on your instance before you build a workaround on it,
because Penpot fixes plugin-API bugs in patch releases.

## Contents

1. Operating conditions
2. The loop
3. Recipe: inventory an existing file
4. Recipe: build the token foundation
5. Recipe: library colours from tokens
6. Recipe: register a component
7. Recipe: build a variant container
8. Recipe: bind tokens to shapes
9. Recipe: audit for unbound values
10. Recipe: read review comments
11. Recipe: move main components between pages
12. Working rules for the agent
13. What agents should not do unsupervised

## 1. Operating conditions

Most "the API is broken" moments are one of these:

- **The tab must be visible.** The plugin runs in the browser tab. A background tab, a minimised
  window, a sleeping display or browser energy saving throttles it; calls then time out or the
  bridge reports the tab as suspended. Ask the user to bring the tab to the front, then read
  state before doing anything else.
- **One plugin connection per user.** A second open tab or a second agent session competes for
  it, and commands can land in the wrong instance. Keep one Penpot tab connected. When two tabs
  of the same file are connected anyway, a call without a session id is refused; pass the
  session id, and remember that the active page and the selection belong to that one tab.
- **Writes only apply to the active page**, and the user can change the active page at any
  moment. Guard every write batch (see the loop).
- **Plugin storage is per connection.** Helpers kept in `storage` disappear after a tab reload;
  define them again rather than assuming they exist. They were seen to survive a switch to
  another file in the same tab (2.20), so whatever is cached there — a token index, a list of
  components — must be keyed by file.
- **Large files are slow files.** Response time grows with page size; a file that holds the
  system *and* all screens is slower to load, save and script than the same content split into
  a library file and product files (`08`).

## 2. The loop

```
READ    → inventory pages, assets, tokens. Do not write into a file you have not read.
PLAN    → state what will be created, in what order, before creating it.
WRITE   → small batches, one logical unit each.
VERIFY  → structural read in a LATER call. Not an export — a read.
```

**Write through the builder.** For boards, texts and copies, `scripts/atomic-build.js` is the
WRITE step: it takes token names instead of values, binds them last, and returns a receipt with
the boards the call created and the bindings a later call must confirm. API and loop are in
`12`, section 7. Hand-written calls remain for what it does not cover — token foundations,
variant containers, moving and repairing.

**Batch size.** Roughly 5–10 shape operations per call, fewer once a page is busy: batches that
were instant on an empty page take 30–45 s on a page with a dozen screens. Oversized batches
fail by timing out, which is the worst failure mode because the work usually completes anyway.

**Page switching is its own call.** `penpot.openPage(page)` takes effect after the call returns;
writes made in the same call are discarded silently. Open the page in one call; write in the
next, behind a guard:

```javascript
if (penpot.currentPage.name !== '02 Atoms') throw new Error('wrong page');
```

**After any failure, read before retrying.** Neither an exception nor a timeout tells you what
happened: a call that throws midway can leave the shapes it created before the throw, and a
call that times out has usually finished. Retrying blindly creates a duplicate board with the
same name, and the next find-by-name picks the wrong one. Read the page, remove leftovers,
then retry.

**Verify in a later call.** Some writes read back stale in the call that made them (token
bindings, positions inside flex boards), and proxies accept any property assignment without
complaint — `component.annotation = '…'` reads back in the same call even though nothing was
saved. A read in the next call is the only proof.

**Look shapes up by id on the current page.** `penpot.currentPage.getShapeById(id)` is fast;
helpers that search every page (`penpotUtils.findShapeById`) are slow enough that a loop over
a few hundred ids stalls the plugin. Compare shapes by `id`, never by object identity — every
access returns a new proxy, so `a === b` and `children.indexOf(shape)` fail.

## 3. Recipe: inventory an existing file

Run this before proposing any change.

```javascript
const pages = penpotUtils.getPages().map(p => {
  const page = penpotUtils.getPageByName(p.name);
  return { name: p.name, boards: page ? page.findShapes({ type: 'board' }).length : 0 };
});

const lib = penpot.library.local;
// A variant group is listed as ONE entry; count its variants through the container.
// isVariant() is a type guard since 2.16.
const variantCount = c => (c.isVariant?.() && c.variants)
  ? c.variants.variantComponents().length : 1;

return {
  pages,
  componentEntries: lib.components.length,
  componentsInclVariants: lib.components.reduce((n, c) => n + variantCount(c), 0),
  componentPaths: [...new Set(lib.components.map(c => (c.path || c.name).split('/')[0].trim()))].sort(),
  colorCount: lib.colors.length,
  typographyCount: lib.typographies.length,
  tokenSets: lib.tokens.sets.map(s => ({ name: s.name, active: s.active, tokens: s.tokens.length })),
  tokenThemes: lib.tokens.themes.map(t => ({ group: t.group, name: t.name, sets: t.activeSets.length })),
};
```

`penpotUtils.tokenOverview()` gives the same picture for tokens alone, grouped by set and type.
On a large file, inventory page by page rather than in one call.

## 4. Recipe: build the token foundation

Idempotent helpers, because calls get retried:

```javascript
const cat = penpot.library.local.tokens;

const ensureSet = name =>
  cat.sets.find(s => s.name === name) || cat.addSet({ name });

const addToken = (set, type, name, value) =>
  set.tokens.find(t => t.name === name && t.type === type) ||
  set.addToken({ type, name, value: String(value) });

const ensureTheme = (group, name, sets) => {
  const theme = cat.themes.find(t => t.group === group && t.name === name)
    || cat.addTheme({ group, name });
  sets.forEach(s => { if (!theme.activeSets.some(a => a.name === s.name)) theme.addSet(s); });
  return theme;
};

const base = ensureSet('base/color');
addToken(base, 'color', 'color.base.neutral.900', '#1A1A1A');
addToken(base, 'color', 'color.base.brand.500',   '#0066FF');

const light = ensureSet('semantic/light');
addToken(light, 'color', 'color.text.primary', '{color.base.neutral.900}');
addToken(light, 'color', 'color.action.primary', '{color.base.brand.500}');

if (!base.active)  base.toggleActive();
if (!light.active) light.toggleActive();

ensureTheme('Mode', 'Light', [base, light]);

return { sets: cat.sets.map(s => ({ name: s.name, active: s.active, n: s.tokens.length })) };
```

Things that look like bugs and are not:

- **A reference resolves to nothing while its source set is inactive.** Newly created sets
  start inactive. Toggling a set directly deactivates all themes (the UI shows "Custom").
- **The creation calls take one object**: `addToken({ type, name, value })`, `addSet({ name })`,
  `addTheme({ group, name })`. Called positionally, older versions failed quietly.
- **A token group silently stops resolving** when any token name contains a path segment
  `value`, `name` or `type` (`button.label.type`). Penpot reads the group as a token and
  rejects it; bindings into it store nothing. Rename (`token.name` is writable).

Keep to ~15 tokens per call.

## 5. Recipe: library colours from tokens

The Assets panel needs library colours; the tokens hold the truth. Derive one from the other:

```javascript
const lib = penpot.library.local;
const norm = s => (s || '').split('/').map(p => p.trim()).filter(Boolean).join('/');
const ensureColor = (fullName, hex) => {
  const found = lib.colors.find(c => norm([c.path, c.name].join('/')) === norm(fullName));
  if (found) return found;
  const c = lib.createColor();
  c.name = fullName;          // 'brand/navy' — path is derived from the slashes
  c.color = hex;
  return c;
};
```

A library colour stores only the **last** path segment in `name`, the rest in `path` (read back
with spaces around the slash). Matching on `name` alone creates duplicates on every run. Hex
reads back lowercase; compare case-insensitively. For typographies, set the font with
`typography.setFont(font, variant)` rather than assigning `fontFamily`, or the stored font id
drifts from the visible family.

## 6. Recipe: register a component

```javascript
const shape = penpotUtils.findShape(s => s.name === 'button-primary-draft');
const comp  = penpot.library.local.createComponent([shape]);
comp.path = 'button';     // set path and name SEPARATELY
comp.name = 'primary';
```

Setting `comp.name = 'button/primary'` **appends** to the existing path — run it twice and the
path grows to `button/button/primary`. Registering also derives the path from a slash in the
source shape's name and prepends the path to it; rename the shape afterwards if it matters.

## 7. Recipe: build a variant container

```javascript
const [def, hov, dis] = ['btn-default', 'btn-hover', 'btn-disabled']
  .map(n => penpotUtils.findShape(s => s.name === n));

const container = penpotUtils.createVariantContainer([
  { shape: def, properties: { State: 'default'  } },
  { shape: hov, properties: { State: 'hover'    } },
  { shape: dis, properties: { State: 'disabled' } },
]);
container.name = 'button/primary';
return { id: container.id, name: container.name, props: container.variants.properties };
```

- The variants land **on top of each other**; arrange them (or give the container a flex
  layout) in the next call.
- Rename the **container**, not the variant components inside it: renaming children can
  deregister them from the library listing — they stay on canvas and disappear from Assets.
- Adding a variant later: `variantComponent.addVariant()` duplicates cleanly but grows the
  container; resize it to its content afterwards.

## 8. Recipe: bind tokens to shapes

For shapes you are building, the builder (`12`, section 7) applies every rule below on its own.
This recipe is for binding what already exists.

```javascript
const token = penpotUtils.findTokenByName('color.action.primary');
const shapes = penpotUtils.findShapes(s => s.name === 'background', board);  // your selection
const unbound = shapes.filter(s => s.tokens?.fill !== token.name);
token.applyToShapes(unbound, ['fill']);   // one call for all shapes
return { bound: unbound.length };          // verify in the NEXT call
```

- **Guard before applying.** Applying a token to a shape that already carries the same binding
  is not reliably a no-op — it has been observed to remove the binding, like a second click in
  the Tokens panel. Filter first, as above.
- **Bind in one `applyToShapes` call per token**, not one call per shape, and keep to roughly
  75 bindings per `execute_code` call. Every application makes the editor recompute; hundreds
  in one call stall the tab.
- **Binding sets the fill or stroke to full opacity.** Partial transparency belongs on
  `shape.opacity`. A shape whose fill and stroke need *different* alpha cannot be expressed
  with bindings — use two shapes.
- **Writing `shape.fills`/`shape.strokes` afterwards removes the binding.** Bind last, and
  re-bind after any later fill or stroke edit.
- **A composite `typography` token and single text tokens exclude each other.** Binding
  `fontWeight` after `typography` replaces the typography binding. There is no "role plus a
  weight override"; make a second typography token.
- **Load a font before binding a token that uses it.** If a typography token names a font the
  browser has not loaded yet, bindings fail silently — even unrelated ones. Apply the font to a
  throwaway text first, wait a few seconds, remove it, then bind.
- **Bindings on a main component propagate to its copies** on other pages; do not bind the
  copies separately.

## 9. Recipe: audit for unbound values

For a full audit of one board — duplicate structures, lookalikes of library components, unbound
values, missing annotations, depth, what copies changed against their mains, content that
overflows or is cut off — send `scripts/atomic-audit.js` as one call (see SKILL.md, "Before and
after every write"). The snippets below are the narrower checks to run by hand.

Auditing many boards, send the script's text once and run it per board from a loop inside one
call, with a time budget (stop after about twenty seconds and continue in the next call): a call
that computes for a minute starves the plugin's heartbeat and is reported as a suspended tab.
The token definitions are read once and kept in `storage` for the boards that follow.

The check that tells you whether the system is real:

```javascript
const shapes = penpotUtils.findShapes(() => true, penpot.currentPage.root);
const offenders = shapes
  .filter(s => s.fills?.length && !s.tokens?.fill)
  .map(s => ({ name: s.name, type: s.type, fill: s.fills[0]?.fillColor }))
  .filter(o => o.fill);

return { total: shapes.length, unbound: offenders.length, sample: offenders.slice(0, 20) };
```

Variations worth running on a component page:

- **Spacing without tokens**: boards with a layout whose gap or padding has no token
  (`s.tokens` lacks `rowGap`/`columnGap`/`paddingLeft` …). Split the result into values that sit
  on the spacing scale (bind them — no geometry changes) and values that do not (a decision:
  new token, or a deliberate exception).
- **Text that will not reflow**: text children of flex boards with fixed horizontal sizing
  (`s.type === 'text' && s.layoutChild?.horizontalSizing === 'fix'`). They break in copies
  with longer text.
- **Absolute children**: `s.layoutChild?.absolute`. Overlays and full-size backgrounds are fine;
  anything else has left the layout flow, often by accident.
- **Spacer rectangles**: invisible or transparent rectangles inside flex boards.
- **Unnamed layers**: `s.name.match(/^(Rectangle|Board|Group|Path|Ellipse)\s*\d*$/i)`
- **Depth**: walk `shapeStructure(board, 6)` and flag anything past four levels.
- **Naming**: component names that do not match `^[a-z0-9-]+(\/[a-z0-9-]+)*$` after trimming
  the spaces Penpot adds around `/`.

On a large page, scope the search to one board at a time; a page-wide search can exceed the
call timeout.

## 10. Recipe: read review comments

Reviewers often leave change requests as comments on the canvas. Reading them is safe;
acting on them is the user's decision.

```javascript
const threads = await penpot.currentPage.findCommentThreads({ onlyYours: false, showResolved: false });
const mine = threads.filter(t => t.board);   // the call can return threads from every page
return Promise.all(mine.map(async t => ({
  board: t.board.name, position: t.position,
  comments: (await t.findComments()).map(c => c.content),
})));
```

Map a thread to its element by hit-testing `position` against the shapes on that page and
taking the smallest match.

## 11. Recipe: move main components between pages

Archiving, or putting a component on the page of its level, means moving a main component.
The plugin API cannot move a shape to another page, and Penpot has no "move to page" menu.
Cut and paste can: when a main component is cut, its component is marked deleted; pasting the
main on another page of the same file restores that component under the **same component id
and main-instance id** (observed on 2.20, source `generate-duplicate-component-change` →
`prepare-restore-component`). Copies in every connected file keep their link.

| Moved shape | After paste |
| --- | --- |
| Main component | Same component id and main-instance id |
| Variant container | New container id; each variant keeps its component id |
| Plain board (not a component) | New id |

The rebuild route (instantiate → detach → re-register) is the wrong tool here: it creates new
component ids, and every existing copy loses its main.

**Before:** count the copies per component in every consuming file (`11`, section 7) and set a
restore point (`08`, Versioning).

**Moving:**

1. Select the mains. Through MCP: open the source page, then `penpot.selection = shapes` —
   the user only presses the keys. Selection is per tab: if several tabs are connected, set it
   in each.
2. Cut, open the target page, paste. With browser automation (an agent driving its own tab of
   the file) this runs without the user: layer search → click the hit → Cmd/Ctrl+X → click the
   target page in the page list → Cmd/Ctrl+V. No clipboard permission prompt was observed.
3. Paste lands at the page origin (0, 0), on top of whatever is there. Place the pasted
   boards afterwards (positions only, through MCP) and check for overlaps.

Traps when driving the UI:

- **Shift-click in the layers panel selects a range**, everything between two rows. Use
  Cmd/Ctrl-click to add single rows, and check the selection before cutting.
- **Typing while the layer search is closed** sends the letters to the canvas as tool
  shortcuts. The search icon toggles, and the search stays open across page switches: look
  before typing.

**After:** read the file back, not the canvas. Through the backend (`get-file`) each component
must keep its id, `deleted` must be empty, `mainInstancePage` must name the target page, and a
variant's main must sit inside a variant container. Then count the copies again in every
consuming file — the numbers must not change. `component.mainInstance()` across pages is slow
enough to time out on a large file; the backend read is not.

## 12. Working rules for the agent

Give a session these rules up front. Each one prevents a specific failure described above.

- Read before writing, and verify every batch with a structural read in the next call —
  writes can report success without landing.
- Keep to about eight shape operations per call, and never switch page and write in the same
  call — the write is discarded.
- Guard every write with a current-page check — the user can switch pages at any time.
- Use idempotent helpers (`ensureSet`, `addToken`, `ensureColor`) — calls get retried.
- Do not invent colours, fonts or weights that are not in the file — an invented value is a
  raw value with no token behind it.
- Do not detach a component copy — the link to the main is the system.
- Build boards, texts and copies with `scripts/atomic-build.js` and return its receipt — a typed
  style value is a raw value, and a build without a receipt names no board to audit.
- On a copy, change content only: text, visibility, a variant, the colour token of its surface.
  Another size, role or spacing is a variant of the main (`12`, section 6).
- Name components lowercase `category/component`; variant axes are properties, not names.
- Return structured data in a stable order, without narration — it is easier to compare
  between runs.

## 13. What agents should not do unsupervised

- **Delete anything.** A deleted main component breaks every copy in every connected file.
  Count usage first (`11`), propose, let a human confirm.
- **Bulk rename published assets.** Renames ripple into every consuming file.
- **Restructure main components that already have copies.** See `11`; it needs a plan.
- **Rebuild main components to move them between pages.** Instantiate → detach → re-register
  creates new components and orphans every copy. Move by cut and paste (section 11).
- **Accept library updates in a consuming file.** The update takes all pending changes, not
  only the agent's.
- **Trust an export as verification.** Export is best-effort, fails for unrelated reasons and
  can omit gradients in PNG. Verify by reading structure.
- **Write component annotations without checking.** On 2.18.5 the plugin API accepted the
  assignment and saved nothing; verify in a later call or ask the user to write it in the UI.

## Sources

- <https://help.penpot.app/mcp/>
- <https://help.penpot.app/mcp/design-file-structure-best-practices/>
- <https://help.penpot.app/mcp/good-prompting-practices-design/>
- <https://help.penpot.app/plugins/api/>
