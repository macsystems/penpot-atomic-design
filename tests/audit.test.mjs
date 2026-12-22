// Offline tests for skills/penpot-atomic-design/scripts/atomic-audit.js against a mocked plugin API.
// Run: node tests/audit.test.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '../skills/penpot-atomic-design/scripts/atomic-audit.js'), 'utf8');

// --- a minimal Penpot plugin API -----------------------------------------------------------
let nextId = 1;
const shapes = new Map();

function shape(type, props = {}, children = []) {
  const s = {
    id: `s${nextId++}`, type, name: props.name ?? type, children, parent: null,
    fills: props.fills ?? [], strokes: props.strokes ?? [], tokens: {},
    flex: props.dir ? { dir: props.dir, rowGap: 0, columnGap: 0, topPadding: 0, rightPadding: 0, bottomPadding: 0, leftPadding: 0 } : null,
    grid: null, width: props.width ?? 100, height: props.height ?? 40, opacity: 1, borderRadius: 0,
    _main: false, _copyOf: null, _component: null,
    isComponentMainInstance() { return this._main; },
    isComponentCopyInstance() { return this._copyOf !== null; },
    isComponentHead() { return this._copyOf !== null; },
    isComponentRoot() { return this._main || this._copyOf !== null; },
    isVariantContainer() { return false; },
    component() { return this._main ? this._component : this._copyOf; },
  };
  for (const c of children) c.parent = s;
  shapes.set(s.id, s);
  return s;
}
const board = (props, children) => shape('board', props, children);
const text = name => shape('text', { name });
const icon = name => shape('path', { name });
const fill = [{ fillColor: '#123456' }];

function component(path, name, main) {
  const c = { id: `c${nextId++}`, path, name, annotation: 'documented', mainInstance: () => main };
  main._main = true;
  main._component = c;
  return c;
}
// A copy of a component: same structure as its main, flagged as a copy.
function copy(comp) {
  const s = board({ name: comp.name, width: comp.mainInstance().width }, comp.mainInstance().children.map(c => shape(c.type, { name: c.name })));
  s._copyOf = comp;
  return s;
}

function runAudit(scope, components, opts = { lookalikes: true, tokens: false }) {
  const code = source
    .replace(/^const SCOPE_ID = .*$/m, `const SCOPE_ID = ${JSON.stringify(scope.id)};`)
    .replace(/^const OPTS = .*$/m, `const OPTS = ${JSON.stringify({ maxFindings: 500, ...opts })};`);
  const penpot = {
    currentPage: { name: 'test', root: null, getShapeById: id => shapes.get(id) ?? null },
    library: { local: { components, tokens: { sets: [], themes: [] } } },
  };
  const penpotUtils = { findTokenByName: () => null };
  return new Function('penpot', 'penpotUtils', 'storage', code)(penpot, penpotUtils, {});
}

let pass = 0, fail = 0;
function expect(name, cond, detail) {
  if (cond) pass++; else { fail++; console.log(`FAIL ${name}\n${JSON.stringify(detail, null, 2)}`); }
}
const rules = (result, rule) => result.findings.filter(f => f.rule === rule);

// --- library: an item, a bar composed of four items, a tide marker, a stat card -------------
const item = component('nav', 'item', board({ name: 'nav / item', dir: 'column' }, [icon('icon'), text('label')]));
const bar = component('nav', 'bar', board({ name: 'nav / bar', dir: 'row', width: 412 }, [copy(item), copy(item), copy(item), copy(item)]));
const marker = component('data', 'tide-marker', board({ name: 'data / tide-marker', dir: 'column' }, [text('time'), text('height')]));
const stat = component('card', 'stat', board({ name: 'card / stat', dir: 'column' }, [text('title'), text('body'), board({ name: 'row', dir: 'row' }, [icon('a'), icon('b')])]));
const tileIcon = component('icon', 'wind', board({ name: 'icon / wind' }, [icon('glyph')]));
const tileIcon2 = component('icon', 'wave', board({ name: 'icon / wave' }, [icon('glyph')]));
const library = [item, bar, marker, stat, tileIcon, tileIcon2];

// 1. A row of copies of a *different* component is a composition, not a lookalike of nav/bar.
{
  const tide = board({ name: 'tide-markers', dir: 'row' }, [copy(marker), copy(marker), copy(marker), copy(marker)]);
  const scope = board({ name: 'card / tide' }, [tide]);
  const r = runAudit(scope, library);
  expect('composition of other components is not a lookalike', rules(r, 'lookalike').length === 0, rules(r, 'lookalike'));
}

// 2. Rebuilding nav/bar from the same item copies, outside a component, is still a lookalike.
{
  const rebuilt = board({ name: 'my-bar', dir: 'row' }, [copy(item), copy(item), copy(item), copy(item)]);
  const scope = board({ name: 'screen' }, [rebuilt]);
  const r = runAudit(scope, library);
  expect('rebuild from the same building blocks is a lookalike', rules(r, 'lookalike').some(f => f.name === 'my-bar'), r.findings);
}

// 3. A rebuild from loose shapes keeps being found.
{
  const loose = board({ name: 'stat-rebuild', dir: 'column' }, [text('t'), text('b'), board({ name: 'row', dir: 'row' }, [icon('a'), icon('b')])]);
  const scope = board({ name: 'screen' }, [loose]);
  const r = runAudit(scope, library);
  expect('rebuild from loose shapes is a lookalike', rules(r, 'lookalike').some(f => f.name === 'stat-rebuild'), r.findings);
}

// 4. Two layout-only rows arranging different components are not the same structure.
{
  const a = board({ name: 'row-a', dir: 'row' }, [copy(marker), copy(marker)]);
  const b = board({ name: 'row-b', dir: 'row' }, [copy(item), copy(item)]);
  const scope = board({ name: 'screen' }, [a, b]);
  const r = runAudit(scope, library);
  expect('layout rows of different components are not duplicates', rules(r, 'duplicate-structure').length === 0, rules(r, 'duplicate-structure'));
}

// 5. Framed tiles cloned around different icons stay a duplicate structure (the tile is the concept).
{
  const t1 = board({ name: 'tile-wind', fills: fill }, [copy(tileIcon)]);
  const t2 = board({ name: 'tile-wave', fills: fill }, [copy(tileIcon2)]);
  const scope = board({ name: 'screen' }, [t1, t2]);
  const r = runAudit(scope, library);
  expect('framed tiles around different icons are duplicates', rules(r, 'duplicate-structure').length === 1, r.findings);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
