# Building from a design source

A prototype, a mockup or a written spec says what a screen looks like. It does not say which of
its values are the system's. Rebuilt value by value, the result matches the source on the canvas
and is still not part of the system: colours without a token, a button assembled next to the
library one, type sizes that exist nowhere in the scale. The audit finds that afterwards, and the
repair takes longer than the build did.

This chapter moves the work to the front: translate the source into the system's terms first,
settle what does not translate with one question, build from tokens and copies only, and check
the result in the call that made it.

## Contents

1. A faithful copy is the wrong goal
2. Read the source as data
3. Map before the first write
4. One question, before building
5. Differences between form factors
6. What a copy may change
7. Build with the token-bound builder
8. Done means these checks pass
9. Checklist

## 1. A faithful copy is the wrong goal

The source and the system disagree in small ways, always: a gap of 14 where the scale has 12 and
16, a grey one step off, a headline scaled by a factor for the tablet. Each of those is a
decision — follow the system, extend the system, or keep a deliberate exception. Rebuilding the
pixel answers every one of them the same way, silently: with a raw value.

The goal is the screen **as the system would build it**, plus a short list of the places where
that differs from the source and who decided.

```mermaid
flowchart LR
  subgraph Before
    direction LR
    A["Source"] --> B["Rebuild<br/>the values"] --> C["Audit finds<br/>raw values"] --> D["Repair<br/>rounds"]
  end
  subgraph After
    direction LR
    E["Source"] --> F["Map values to<br/>tokens and components"] --> G["Ask once about<br/>what has no match"] --> H["Build bound,<br/>check per call"]
  end
  Before ~~~ After
```

## 2. Read the source as data

Reading values off a picture is where the first errors enter. Get them as data, per element, for
every form factor and state the source shows:

| Source | How to read it |
| --- | --- |
| HTML prototype | Load it headless and record, per element: bounding box, font family, size, weight and line height, colours, radius, border width, gap and padding (`getBoundingClientRect`, `getComputedStyle`). Freeze animations first. |
| Exported design file or tokens | Read the values from the file; they are already data. |
| Image mockup | Measure what can be measured (boxes, colours); everything else is a question, not a guess. |
| Written spec | The values are in the text; list the ones it leaves out. |

Record three more things while reading, because they decide the structure later:

- **What repeats.** An element that occurs on several screens, or several times on one, is a
  component, not a group of shapes.
- **What differs between form factors**, and how the source produces the difference: other
  layout, other values, or one layout scaled by a factor (section 5).
- **What the source does not show.** The other themes, the states (focus, disabled, error,
  empty, loading), the longest text and other languages, touch targets. A source in dark mode
  only says nothing about light mode; it does not say there is none.

## 3. Map before the first write

Every distinct value and every element of the source gets one row, and each row ends in one of
three results:

| Result | Means | What happens |
| --- | --- | --- |
| **match** | A token, a component or a variant already is this | Use it |
| **near** | The system has a close one; the difference is stated | Goes into the question (section 4), with the nearest as the default |
| **none** | Nothing in the system does this | Goes into the question: new token or variant, or a deliberate exception |

What each kind of value maps to:

| In the source | Maps to | Not to |
| --- | --- | --- |
| Colour | A semantic colour token, chosen by the element's role | A primitive that happens to have the same hex |
| Font family, size, weight, line height | One `typography` token (a role) | Single values on the text |
| Gap, padding | A spacing token | A typed number |
| Radius, border width, opacity | A radius, border-width or opacity token | A typed number |
| Element that the library has | That component, with its variant properties | A rebuild that looks the same |
| Element the library has in another state or size | A new variant of that component | A second component |
| Icon | The icon component, at the size the slot needs | A drawn copy |
| Width, height, position | Layout: fill, hug, fixed size where the source means one | Coordinates |

Finding the tokens is one read-only call. It answers which token names resolve to each value in
the active theme, and which values have none:

```javascript
const want = {
  color: ['#1A1A1A', '#0066FF'],                 // every distinct colour of the source
  spacing: [8, 12, 14, 16, 24], borderRadius: [12],
  typography: [[14, 500], [22, 700]],            // [font size, weight]
};
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const hits = {};
for (const set of penpot.library.local.tokens.sets.filter(s => s.active)) for (const t of set.tokens) {
  const v = t.resolvedValue, list = want[t.type];
  if (!list || v == null) continue;
  for (const w of list) {
    const match = t.type === 'typography'
      ? (Array.isArray(v) ? v : [v]).some(x => Number(x.fontSizes) === w[0] && Number(x.fontWeights) === w[1])
      : same(v, w);
    if (match) (hits[`${t.type} ${w}`] = hits[`${t.type} ${w}`] || []).push(t.name);
  }
}
const open = Object.entries(want).flatMap(([type, list]) => list.map(w => `${type} ${w}`)).filter(k => !hits[k]);
return { hits, open };
```

- **One value, several names** is normal: a primitive and the semantic tokens that reference it.
  Take the semantic one that fits the element's role; a text on a surface is not `brand.500`
  because the hex agrees.
- **A match in the active theme only** is half a match. A colour that resolves correctly in
  light mode through a primitive will not switch (`primitive-binding` in the audit).
- **Components**: search the library by name and path before deciding that something is new
  (`SKILL.md`, pre-flight). Compare structure, not looks: same parts in the same layout is the
  same component in another state.

Keep the table. It is the build plan, and afterwards the record of every difference between
source and system (`07`, design and code).

## 4. One question, before building

Collect every **near** and **none** row and everything the source does not show (section 2), and
ask once, before the first write. Per row, offer what the system can do:

| Open row | Choices to offer |
| --- | --- |
| Value close to a token (gap 14, scale has 12 and 16) | The nearest token, named with the difference — or a new token |
| Value with no token (a size the scale lacks) | A new token, or a deliberate exception with its reason |
| Element close to a component | A new variant of it — or use it as it is |
| Something the source does not show (the other theme, a state) | Build it from the tokens, or leave it out and say so |
| A contradiction inside the source | Which side is right |

Building starts when no row is open. A row that is still open during the build gets answered by
typing a value, and that answer is the one nobody reviews. A long list is a finding in itself:
the source was designed outside the system, and that is worth saying before a hundred boards
exist.

## 5. Differences between form factors

Sources often produce the tablet or the small phone by **scaling**: a CSS scale factor, `clamp`
and viewport units, or a comp resized as a whole. Rebuilt literally, that scales a copy of a
component and writes the results onto it — font sizes such as 10.8 px, paddings such as 21.6.
Those values have no token, exist in no codebase, and sit on the copy as overrides.

They also do not last. On 2.20, accepting a library update re-applied the main's typography
tokens to copies and reset the sizes written on them; a variant switch on the same copies
survived the update.

Express the difference in what the system already has:

| The source does | In Penpot |
| --- | --- |
| Rearranges, stretches or wraps the same content | Layout: fill and hug sizing, wrap, a grid — one component, no variant |
| Uses larger or smaller type and spacing on some sizes | A variant axis on the component (`Size`, `Density`), each variant bound to roles and tokens from the scale |
| Scales one illustration | A graphic built to scale (`04`, icons), resized as a whole |
| Scales everything by a factor | Not a system statement: map each scaled value to the nearest role and token, and put the difference into the question |
| Changes the whole interface between sizes | A token set per density, in a theme group (`03`) |

The test for the result: every text on every form factor carries a typography token, and no copy
carries a size, a role or a spacing of its own.

## 6. What a copy may change

A copy exists to carry content. Anything else it changes is a second definition of the component
that nobody sees on the component's page.

| A copy may change | It may not change — that is a variant or a token of the main |
| --- | --- |
| Text | The type role or font size of a text |
| Which layers show | Gap, padding, radius, opacity |
| A nested copy: swapped, or switched to another variant | A colour as a raw value |
| Its own size, where the main is built to resize | A binding the main has: dropping it leaves a raw value |
| The colour token of the surface it sits on (an icon on a filled button) | Stroke width — except following a copy that is scaled as a whole |

The board audit reports the right column as `style-override`, per copy, and it looks inside
nested copies (`10`). A copy that needs one of them is telling you which variant is missing.

## 7. Build with the token-bound builder

`scripts/atomic-build.js` builds boards, texts and copies from **token names**. It has no way to
type a colour, a type size, a gap, a padding, a radius, a stroke or an opacity; a name no set
defines throws before anything is created, which is the moment to go back to section 4.

Send the file once per plugin connection as the code of one `penpot:execute_code` call; it
installs `storage.atomicBuild` and changes nothing in the file. Then, per call:

```javascript
const B = storage.atomicBuild({ page: '03 Molecules' });          // throws on any other page
const card = B.flex('stat', 'column', { w: 240, fill: 'color.bg.raised', radius: 'radius.md',
                                        pad: 'spacing.md', gap: 'spacing.sm' }, [
  B.text('title', 'Wind', { type: 'typography.label', fill: 'color.text.secondary' }),
  B.instance('button/primary', { Size: 'md' }),
]);
B.component(card, 'card/stat', 'One figure with its label. Use in dashboards, not in lists.');
return B.done();
```

| Call | Does |
| --- | --- |
| `B.board(name, o)` · `B.flex(name, dir, o, children)` | A board; a flex board that gets its layout first and its children after, in visual order, and hugs unless `w`/`h` is given. `o`: `w`, `h`, `fill`, `radius`, `stroke: { color, width }`, `opacity`, `clip`; flex adds `gap`, `pad` (one token, `{ x, y }` or four sides), `align`, `justify`, `wrap` |
| `B.text(name, characters, o)` | A text that hugs. `o.type` (typography token) and `o.fill` are required; `w` makes it wrap at that width |
| `B.rect(name, o)` · `B.ellipse(name, o)` | Shapes, same style options as a board |
| `B.instance('category/name', { Prop: 'value' })` | A copy of a library component, local or connected, by name and variant properties. Throws when there is none: the answer is a variant or a registered component, not a lookalike |
| `B.setText(copy, layer, characters)` · `B.tint(copy, token)` | The two overrides a copy exists for: its text, and the colour token of the surface it sits on |
| `B.add(parent, child, at)` · `B.sizing(shape, h, v)` | Append in visual order, optionally at a position in a board without layout; `fix`, `auto` or `fill` as a layout child |
| `B.component(shape, 'category/name', annotation)` | Registers a main, path and name set separately, annotation checked later |
| `B.bind(shape, token, props)` | Any other binding |
| `B.exception(shape, reason)` | Declares a raw value set by hand on purpose (a gradient, a blur); it appears in the receipt |
| `B.done()` | Binds everything, last and once per token, and returns the receipt |

The **receipt** is what makes the call checkable:

```
{ receipt: 'atomic-build', page, boards: [ids of the outermost boards created], names,
  created, bindings, exceptions, earlier: { checked, ok, missing, gone }, notes }
```

- `boards` are the boards to audit. The plugin's hooks read them from the receipt, because a
  build that runs stored or loaded code names no board in the call itself.
- `earlier` is the check of what previous calls bound. A binding can read back empty in the call
  that made it, so each builder confirms the bindings of the calls before it; after the last
  batch, `return storage.atomicBuild.verify()` does the same.
- `missing` lists bindings that did not land (a font not loaded yet, a tab that slept).
  `return storage.atomicBuild.rebind()` applies exactly those again — never the ones that
  landed, because applying a token a shape already carries can remove it.

The order that keeps the work small:

1. **Mains first**, with every variant the mapping table needs. One call per component; register
   it in the same call so the next call can instance it.
2. **Screens from copies only**: `instance`, `setText`, variant properties, layout sizing. A
   screen that needs a shape of its own is a row missing from the table.
3. **One screen per call** when there are many, driven by data: keep your own build function in
   `storage`, pass it the screen's content, and let it end in `B.done()` so every screen returns
   a receipt.

The builder knows the traps listed in `09` and `10` so the build does not have to: strokes are
written before any binding, tokens are applied once per token and never twice to the same shape,
unequal padding sides switch the padding type, a layout comes before its children, and lookups
are kept per file.

## 8. Done means these checks pass

"Looks like the source" is the first check of six. The others are what the later audit rounds
would have found.

| # | Check | How |
| --- | --- | --- |
| 1 | It matches the source | Compare boxes per element against the data from section 2, then look at source and export side by side, per form factor. The export is best-effort; the boxes are the proof |
| 2 | Every binding landed | `storage.atomicBuild.verify()` returns no `missing` |
| 3 | The boards are clean | Board audit on every board the receipts named: no `raw-*`, no `style-override`, no `overflow`, `clipped` or `text-overlap` — or each remaining one explained |
| 4 | Every theme holds | Switch each theme once and look at the boards again. Whatever was raw or bound to a primitive shows now. A theme the source did not show was decided in section 4 |
| 5 | Text can grow | Put the longest real text, or another language, into the copies that carry text. Nothing wraps unplanned, overlaps or is cut |
| 6 | It can be handed over | Touch targets of interactive components (`04`), an annotation on every new main, the mapping table with its decisions attached to the handoff (`07`) |

Checks 2 and 3 run in the turn that built the boards, not later. A finding is cheapest in the
call after the one that caused it.

## 9. Checklist

Copy into the working notes for a build from a source.

```
- [ ] Source read as data: per element, per form factor, per state
- [ ] Listed: what repeats, what differs between form factors, what the source does not show
- [ ] Mapping table: every value and element is match, near or none
- [ ] One question asked; no row open
- [ ] Form-factor differences are layout, variants or token sets — no scaled copy
- [ ] Builder installed; mains built and registered first
- [ ] Screens built from copies; each call returned a receipt
- [ ] verify(): nothing missing
- [ ] Board audit on every receipt board: clean, or each finding explained
- [ ] Every theme looked at; longest text tried
- [ ] Mapping table and decisions kept for the handoff
```

## Sources

- <https://help.penpot.app/user-guide/design-systems/design-tokens/>
- <https://help.penpot.app/user-guide/design-systems/components/>
- <https://help.penpot.app/mcp/good-prompting-practices-design/>
- Behaviour of copies under a library update, token lookups and the builder: observed on
  self-hosted Penpot 2.20
