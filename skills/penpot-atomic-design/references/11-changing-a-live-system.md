# Changing a live system

A design system is cheap to change before its components are used and expensive afterwards.
This chapter covers what a change to a main component does to the copies that already exist —
in the same file and in every file that consumes the library. Behaviour here was observed on
self-hosted Penpot 2.18–2.20, mostly while changing components through the plugin API (MCP);
the update banner was observed in the UI. Re-check a row after an upgrade, and expect the UI
to cover some of these cases more gracefully than a script does.

## Contents

1. Restyle freely, restructure deliberately
2. What each kind of change does to existing copies
3. Before a structural change
4. Copies that keep stale geometry
5. Switching variants and swapping components
6. How library changes reach consuming files
7. Removing a component

## 1. Restyle freely, restructure deliberately

Changes to *values* — a token, a fill, a radius, a text style — propagate to every copy that
has not overridden that property. That is the point of a component and it works reliably.

Changes to *structure* — which children exist, where they sit in the tree, which layout model
the board uses — are where copies lose information. Penpot matches a copy's overrides to the
main component's layers; move or replace the layer, and the override has nothing to attach to.

So: settle the child structure of a component before it spreads across screens, and treat
every later structural change as a migration with a plan, not as an edit.

## 2. What each kind of change does to existing copies

| Change to the main component | What existing copies do |
| --- | --- |
| Value change (fill, token, radius, text style) | Follow, unless the copy overrides that property |
| Token *value* changed by script | Shapes on the active page update at once; on other pages stale shapes may need opening the page and re-binding |
| Board resized | Copies without their own size follow; copies with a size override keep it — note their sizes first |
| Child added | Arrives in copies, but at the main's scale: a scaled-down copy shows the new child too large |
| Child removed | Flex copies can fall back to the main's geometry, overrides such as padding survive |
| Children moved into a new sub-board | Copies lose the overrides on those children (text, visibility) and any prototype interactions attached to them |
| Flex layout added by script to a board that already has children | Visual order comes out reversed (it follows the layer order); full-size background shapes end up above the content |
| Board converted to grid | Existing copies get the grid without cell placement; fresh instances lay out correctly |
| Sizing rule of a child changed (fixed → fill) | Copies take the rule but keep the old geometry until something triggers a re-layout |

Two consequences worth stating as rules:

- **Add a layout before adding children**, then append children in their visual order.
  Retrofitting flex onto a populated board means re-ordering or reversing the direction.
- **Prefer flex over grid for components that already have copies.** A grid on a main that is
  already instanced leaves every existing copy to be replaced; a grid is fine on a component
  that is still new.

## 3. Before a structural change

```
- [ ] Label a file version (or take a snapshot) — this is the only undo for a scripted change
- [ ] Count the copies in every consuming file (section 7), not only in this one
- [ ] Record per copy what will be lost: text, visibility, size, chosen variant, interactions
- [ ] Make the change on the main component, on its own page
- [ ] Re-open each page that holds copies and re-apply the recorded overrides
- [ ] Verify by reading geometry and overrides back, page by page
```

When a copy carries so many overrides that restoring them costs more than placing it again,
replace it with a fresh instance and re-enter the content. A fresh instance is the most
reliable way to get the main's current structure.

## 4. Copies that keep stale geometry

A copy whose main changed size or layout rules often keeps its old geometry until something
makes Penpot lay it out again. Symptoms: a label stuck to one side, a fill child at the main's
width, children at old coordinates.

- **Open the page.** Copies on pages that are not open are not recomputed.
- **Nudge the layout** without changing it: switch a child's sizing to fixed and straight back
  to fill, or change a gap by one and back. Resizing the copy by one pixel also works but has
  side effects — resizing a flex child resets its sizing to fixed.
- **Text in flex boards should hug.** A text child with fixed sizing keeps its old box when a
  copy changes the text; it wraps or sits off-centre. Give text children `auto` (hug) sizing in
  the main component, or fill plus auto-height for multi-line text.
- **`resetOverrides()` on a nested copy resets the outer copy too** — size, variant choice and
  all. Use it only when you intend to rebuild that outer copy.

## 5. Switching variants and swapping components

Both operations replace the copy's content with another component's. Done by script
(`switchVariant`, `swapComponent`), both were observed to be lossy:

| Operation | What was lost |
| --- | --- |
| Switch variant | The copy's own size and name reset to the variant's; text overrides did not always carry over; it failed on copies nested inside other copies |
| Swap component | Text and icon overrides of the swapped copy; the new copy arrived at the target component's original size |

Re-apply what was lost afterwards, and do not swap the same copy twice in a row — the second
swap can distort nested content. Overrides survive a switch best when layers match by name,
type and hierarchy level across variants (`06`).

## 6. How library changes reach consuming files

- **Consumers take updates through the update banner** in the editor; there is no plugin API
  for it (2.20). Accepting the banner takes **all** pending library changes, not only yours —
  check what else is pending before accepting on someone else's behalf.
- **Accepting triggers a re-layout**, and stale renders become visible: a screen that looked
  right may jump. Read geometry before and compare after, relative to each screen.
- **Structural changes may still not arrive** in existing copies after the update; a fresh
  instance or a deliberate `resetOverrides()` is the remaining path.
- **Style written on a copy may not survive it.** On 2.20, accepting an update re-applied the
  main's typography tokens to copies and reset the font sizes written on them; copies that had
  been switched to another variant kept their choice. A difference that must hold belongs in a
  variant (`12`, section 5), and `style-override` in the board audit finds the copies at risk
  before the update does.

## 7. Removing a component

Count first, through instances, in every file that consumes the library:

- Count copies by the component they point at (`shape.component()` in the plugin API, the
  component id in the file data) — never by layer name. An exported file carries component
  references only if it was exported **with** its libraries (see `08`, Backups); one exported
  without them has every library copy detached and counts zero.
- The library listing shows a variant group as one entry; count each variant through the
  container (`variants.variantComponents()`).
- Then deprecate as described in `07`: annotate, prefix, archive, announce — and remove only
  when the count is zero.
