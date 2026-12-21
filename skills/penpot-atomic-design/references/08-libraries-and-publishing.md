# Libraries and publishing

## Contents

What a shared library is · Publishing · Consuming · How tokens reach consuming files ·
Taking library updates · Splitting by size · Versioning · Multi-brand and multi-platform

## What a shared library is

Any Penpot file can be published as a **shared library**. Its components, colours and
typographies then become available to other files **in the same team**. Tokens travel too,
but on a separate path (below).

The team boundary is absolute: a library cannot be consumed across teams. If two product
teams need the same system, they either share a team or maintain a copy — decide this before
the system has 200 components, not after.

## Publishing

Publish from the file menu or from the **Libraries** dialog in the Assets tab. The file keeps
working normally; publishing only makes its assets visible elsewhere.

**Before you publish, the file should pass this bar:**

- Every asset named to convention (`references/02-naming-conventions.md`)
- No `Component 12`, no `Board 4`, no leftover exploration on a component page
- Every main component annotated
- Tokens complete enough that a consumer is not tempted to hardcode
- One name per concept — publishing duplicates propagates them

## Consuming

In the product file: Assets tab → **Libraries** → pick the library. Its assets appear in the
sidebar under their own section, grouped by their slash paths.

Two things to know:

- **Updates are pull, not push.** When the library changes, consuming files show an update
  indicator; someone chooses when to take it. That is your release valve.
- **Disconnecting does not delete.** Already-used assets stay in the file, unlinked. Useful
  for a controlled migration; dangerous as an accident, because the file then looks fine and
  is no longer part of the system.

## How tokens reach consuming files

Tokens travel on a different path from components, and there are two of them:

**Import (2.16+): a snapshot.** The Libraries dialog offers **Import tokens**, which *copies*
sets and themes into the current file. An imported set does not update when the library
changes, so import at a known point, record which version you took, and treat a re-import as a
change worth reviewing rather than a silent sync.

**Token source (observed on 2.19+): a link.** A file can name a connected library as its token
source and then reads that library's sets and themes instead of holding its own (plugin API:
`penpot.library.tokensSource = connectedLibrary`). One token catalogue then serves every
product file, which is what a split into library and product files needs. Check on your
version how theme activation behaves per file before relying on it, and verify a theme switch
by looking at the page: a switch made in the same scripted call as a page change has been seen
to recolour only part of the page.

If tokens must also reach code, the exported DTCG JSON in a repository stays the reliable path
for that side, whichever of the two you use inside Penpot.

## Taking library updates

- **Updates are pulled through the banner** that appears in a consuming file when its library
  changed. There is no plugin API for it (2.20).
- **The banner takes every pending change at once**, including other people's. Look at what is
  pending before accepting in a file you do not own.
- **Accepting triggers a re-layout.** Screens whose stored render was stale can visibly jump.
  Compare geometry before and after on important screens. What updates do and do not carry
  into existing copies is in `references/11-changing-a-live-system.md`.

## Splitting by size

The system/product split pays off in performance too. A single file holding the library and
every screen grows to the point where loading, saving and scripting slow down for everyone; the
same content split into one library file and several product files (by product area or
platform) loaded and saved several times faster in a measured case. Split when a file takes
noticeably long to open, and keep main components in the library file. Move pages in a way
that keeps component links: in the measured case, pages were moved as a scripted file-package
import of the selected pages, which kept shape ids and library references. Check links after
any other route before deleting the source pages.

## Backups

A backup that cannot be restored is a picture. An export of a product file **without its
libraries** (`export-binfile` with `includeLibraries: false`) detaches every copy of a library
component: no component references, an empty `relations` list in `manifest.json`. Restored,
the file holds look-alike boards and no instances. Observed on 2.20.

- Export each file **with** its libraries. The package then also holds the library, and the
  import recreates both with the copies linked. The library part is byte-identical between
  exports, so a Git-based backup stores it once.
- Prove it once: import a backup into a throwaway project (`import-binfile`, multipart `name`,
  `project-id`, `file` — the `version` field is rejected as a string), count component
  references in the imported file, compare with the live file, then delete the project.
- Counting copies offline (`11`, section 7) works only on such an export.

## Versioning

Penpot keeps file versions, and a label on a version is the closest thing to a release tag.
Label before anything structural: a rename sweep, a variant migration, a token restructure.
Scripted changes have no undo, so a labelled version is also the restore point for an agent
session; confirm it appears in the version list before starting.

Penpot's history lives inside the instance. For a history you can diff and keep independently,
export the files on a schedule into a repository — design files only, never a database dump or
an access token.

For consumers, communicate changes in three buckets:

| Change | Consumer impact |
| --- | --- |
| **Additive** — new component, new token, new variant value | Safe. Take the update. |
| **Behavioural** — changed spacing, restyled state, retuned token value | Review. Screens may shift. |
| **Breaking** — renamed or removed component, removed variant axis | Coordinate. Copies will detach or lose overrides. |

Breaking changes are the reason for the archive page: deprecate, wait, then remove — never
rename-and-hope.

## Multi-brand and multi-platform

Two shapes that work:

**One file, themed.** One system file, brand differences expressed as token sets and theme
groups (`Brand: core | partner`). Best when the brands share structure and differ in values.
It is also the cheapest to maintain, because there is one component to fix.

**Core plus extension files.** A core system file publishes the shared foundation; a
brand file connects to it, imports its tokens and adds brand-specific components. Best when
the brands genuinely diverge in components, not just values.

What does not work is a copied file. Two copies drift within weeks, and nothing signals when
they have.

## Sources

- <https://help.penpot.app/user-guide/design-systems/libraries/>
- <https://help.penpot.app/user-guide/design-systems/assets/>
- <https://help.penpot.app/user-guide/design-tokens/>
