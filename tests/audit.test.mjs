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
    fills: props.fills ?? [], strokes: props.strokes ?? [], tokens: props.tokens ?? {},
    flex: props.dir ? { dir: props.dir, rowGap: props.gap ?? 0, columnGap: 0, topPadding: 0, rightPadding: 0, bottomPadding: 0, leftPadding: 0,
      horizontalSizing: 'fix', verticalSizing: 'fix' } : null,
    grid: null, x: props.x ?? 0, y: props.y ?? 0, width: props.width ?? 100, height: props.height ?? 40,
    opacity: props.opacity ?? 1, borderRadius: props.radius ?? 0, hidden: props.hidden ?? false,
    clipContent: props.clip ?? false, growType: props.growType, textBounds: props.textBounds, layoutChild: props.layoutChild ?? null,
    fontSize: props.fontSize, fontFamily: props.fontFamily, fontWeight: props.fontWeight,
    _main: false, _copyOf: null, _component: null, _ref: null,
    componentRefShape() { return this._ref; },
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

function runAudit(scope, components, opts = { lookalikes: true, tokens: false }, catalog = { sets: [], themes: [] }, storage = {}, currentFile = null) {
  const code = source
    .replace(/^const SCOPE_ID = .*$/m, `const SCOPE_ID = ${JSON.stringify(scope.id)};`)
    .replace(/^const OPTS = .*$/m, `const OPTS = ${JSON.stringify({ maxFindings: 500, ...opts })};`);
  const penpot = {
    currentFile,
    currentPage: { name: 'test', root: null, getShapeById: id => shapes.get(id) ?? null },
    library: { local: { components, tokens: catalog } },
  };
  const penpotUtils = {};
  return new Function('penpot', 'penpotUtils', 'storage', code)(penpot, penpotUtils, storage);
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

// --- copies against their mains ---------------------------------------------------------------
// A linked copy: same structure as the main, every shape linked to its counterpart, the main's
// values and bindings taken over. `change(copy)` then applies what the copy overrides.
function clone(src, link = true) {
  const s = shape(src.type, {
    name: src.name, dir: src.flex?.dir, gap: src.flex?.rowGap, fills: src.fills, strokes: src.strokes, tokens: { ...src.tokens },
    width: src.width, height: src.height, x: src.x, y: src.y, opacity: src.opacity, radius: src.borderRadius,
    fontSize: src.fontSize, fontFamily: src.fontFamily, fontWeight: src.fontWeight,
  }, src.children.map(c => clone(c, link)));
  if (link) s._ref = src;
  if (src._copyOf) s._copyOf = src._copyOf;             // a copy nested in the main stays a copy
  return s;
}
function linked(comp, change = () => {}, link = true) {
  const s = clone(comp.mainInstance(), link);
  s._copyOf = comp;
  change(s);
  return s;
}
const on = { overrides: true, lookalikes: false, tokens: false };
const stroke = (width, colour = '#111111') => [{ strokeColor: colour, strokeWidth: width }];
const label = (tokens = { typography: 'type.label', fill: 'color.on-surface' }) =>
  shape('text', { name: 'label', tokens, fontSize: '14', fontFamily: 'Inter', fontWeight: '500', fills: [{ fillColor: '#111111' }] });
const glyphIcon = component('icon', 'check', board({ name: 'icon / check', width: 48, height: 48 },
  [shape('path', { name: 'glyph', width: 40, height: 40, strokes: stroke(3), tokens: { strokeColor: 'color.on-surface' } })]));
const button = component('action', 'button', board({ name: 'action / button', dir: 'row', gap: 8, width: 120, height: 48,
  fills: [{ fillColor: '#0044cc' }], strokes: stroke(1, '#002266'), tokens: { fill: 'color.primary', rowGap: 'spacing.sm' } }, [label()]));

// 6. An untouched copy, and the overrides a copy exists for: text, visibility, its own size.
{
  const untouched = linked(button);
  const content = linked(button, c => { c.children[0].characters = 'Save changes'; c.width = 300; c.name = 'save'; });
  const r = runAudit(board({ name: 'screen' }, [untouched, content]), [button], on);
  expect('content, size and name are not style overrides', r.findings.length === 0, r.findings);
}

// 7. A binding the main has and the copy lost is found, even when the value still looks the same.
{
  const lost = linked(button, c => { delete c.tokens.fill; });
  const r = runAudit(board({ name: 'screen' }, [lost]), [button], on);
  const f = rules(r, 'style-override');
  expect('dropped binding is a style override', f.length === 1 && /fill: token color\.primary dropped/.test(f[0].detail), r.findings);
}

// 8. Another colour token is the context colour a copy may take; another type role is not.
{
  const tinted = linked(glyphIcon, c => { c.children[0].tokens.strokeColor = 'color.on-primary'; });
  const role = linked(button, c => { c.children[0].tokens.typography = 'type.title'; c.children[0].fontSize = '22'; });
  const r = runAudit(board({ name: 'screen' }, [tinted, role]), [glyphIcon, button], on);
  const f = rules(r, 'style-override');
  expect('context colour through a token is allowed', !f.some(x => x.name === 'icon / check'), r.findings);
  expect('another type role is a style override', f.some(x => /type\.title instead of type\.label/.test(x.detail)), r.findings);
}

// 9. Raw values against the main: font size without its role, spacing, opacity.
{
  const sized = linked(button, c => { delete c.children[0].tokens.typography; c.children[0].fontSize = '18.9'; });
  const spaced = linked(button, c => { delete c.tokens.rowGap; c.flex.rowGap = 6.12; });
  const faded = linked(button, c => { c.opacity = 0.4; });
  const r = runAudit(board({ name: 'screen' }, [sized, spaced, faded]), [button], on);
  const d = rules(r, 'style-override').map(x => x.detail).join(' | ');
  expect('font size without its role is found', /typography: token type\.label dropped, font size 18\.9 instead of 14/.test(d), d);
  expect('spacing without its token is found', /rowGap: token spacing\.sm dropped/.test(d), d);
  expect('raw opacity is found', /opacity: 0\.4, main 1/.test(d), d);
  expect('one finding per copy', rules(r, 'style-override').length === 3, r.findings);
}

// 9b. The four sides of a padding or a stroke width are reported as one difference.
{
  const sides = { paddingTop: 'spacing.sm', paddingRight: 'spacing.md', paddingBottom: 'spacing.sm', paddingLeft: 'spacing.md' };
  const padded = component('card', 'note', board({ name: 'card / note', dir: 'column', tokens: sides }, [label()]));
  const loose = linked(padded, c => { c.tokens = {}; c.flex.topPadding = 10; });
  const r = runAudit(board({ name: 'screen' }, [loose]), [padded], on);
  const f = rules(r, 'style-override');
  expect('padding sides are one difference', f.length === 1 && /^1 against card\/note: card \/ note \(padding: token spacing\.sm, spacing\.md dropped\)$/.test(f[0].detail), r.findings);
}

// 10. Stroke width: a copy scaled as a whole scales its stroke; a stretched copy keeps it.
{
  const half = (w) => linked(glyphIcon, c => { c.width = 24; c.height = 24; c.children[0].width = 20; c.children[0].height = 20; c.children[0].strokes = stroke(w); });
  const scope = board({ name: 'screen' }, [half(3), half(1.5), linked(button, c => { c.width = 320; })]);
  const r = runAudit(scope, [glyphIcon, button], on);
  expect('unscaled stroke on a scaled copy', rules(r, 'unscaled-stroke').length === 1 && /expected 1\.5/.test(rules(r, 'unscaled-stroke')[0].detail), r.findings);
  expect('scaled stroke and stretched button are clean', r.findings.length === 1, r.findings);
}

// 11. A copy scaled while its content stayed at the main's size.
{
  const stuck = linked(glyphIcon, c => { c.width = 24; c.height = 24; });
  const r = runAudit(board({ name: 'screen' }, [stuck]), [glyphIcon], on);
  expect('content that stayed at the main size', rules(r, 'scaled-copy').length === 1 && r.findings.length === 1, r.findings);
}

// 12. A copy nested in a main has no link to follow: it is compared with its own component, layer
//     by layer. Seen from a screen, the same nested copy is compared with the one in the outer main.
{
  const nested = linked(glyphIcon, c => { c.width = 24; c.height = 24; c.children[0].width = 20; c.children[0].height = 20;
    c.children[0].strokes = stroke(1.5, '#fafafa'); delete c.children[0].tokens.strokeColor; }, false);
  const chip = component('input', 'chip', board({ name: 'input / chip', dir: 'row', width: 90, height: 32 }, [nested, label()]));
  const inLibrary = runAudit(chip.mainInstance(), [glyphIcon, chip], on);
  const f = rules(inLibrary, 'style-override');
  expect('raw colour on a copy nested in a main', f.length === 1 && /strokeColor: token color\.on-surface dropped/.test(f[0].detail), inLibrary.findings);
  expect('its scaled stroke is accepted', rules(inLibrary, 'unscaled-stroke').length === 0, inLibrary.findings);
  const onScreen = runAudit(board({ name: 'screen' }, [linked(chip)]), [glyphIcon, chip], on);
  expect('the copy of that main adds no finding of its own', onScreen.findings.length === 0, onScreen.findings);
}

// --- geometry ---------------------------------------------------------------------------------
const geo = { geometry: true, lookalikes: false, tokens: false };
const at = (s, x, y, w, h) => Object.assign(s, { x, y, width: w, height: h });
const para = (name, x, y, w, h, extra = {}) => at(shape('text', { name, ...extra }), x, y, w, h);

// 13. A fixed flex board smaller than its content; a row named as scrolling is designed that way.
{
  const card = at(board({ name: 'card', dir: 'column' }, [para('title', 0, 0, 200, 24), para('body', 0, 24, 200, 60)]), 0, 0, 200, 45);
  const scroller = at(board({ name: 'chips-scroll', dir: 'row' }, [para('a', 0, 100, 300, 20), para('b', 300, 100, 300, 20)]), 0, 100, 360, 20);
  const fits = at(board({ name: 'row', dir: 'row' }, [para('a', 0, 200, 100, 20)]), 0, 200, 360, 20);
  const r = runAudit(at(board({ name: 'screen' }, [card, scroller, fits]), 0, 0, 360, 800), [], geo);
  const f = rules(r, 'overflow');
  expect('content higher than its fixed flex board', f.length === 1 && f[0].name === 'card' && /39 px higher/.test(f[0].detail), r.findings);
}

// 13b. What a board that is too small cuts off is the same fact: one finding, not one per child.
//      A scrolling viewport that clips reports nothing, and a difference of a few pixels is no defect.
{
  const small = at(board({ name: 'list', dir: 'column', clip: true }, [para('one', 0, 0, 200, 30), para('two', 0, 30, 200, 30), para('three', 0, 60, 200, 30)]), 0, 0, 200, 40);
  const viewport = at(board({ name: 'gallery-viewport', dir: 'row', clip: true }, [para('a', 0, 100, 300, 20), para('b', 300, 100, 300, 20), para('c', 600, 100, 300, 20)]), 0, 100, 360, 20);
  const nearly = at(board({ name: 'label', dir: 'row' }, [para('text', 0, 200, 104, 20)]), 0, 200, 100, 20);
  const r = runAudit(at(board({ name: 'screen', clip: true }, [small, viewport, nearly]), 0, 0, 360, 800), [], geo);
  expect('too small a board is one finding', r.findings.length === 1 && r.findings[0].rule === 'overflow' && r.findings[0].name === 'list', r.findings);
}

// 13c. A column that fills the height it is given and holds more than fits is a scrolling region.
//      The same column with a fixed height is too small, and a row never scrolls unless it is named.
{
  const rows = x => [para('one', x, 0, 200, 300), para('two', x, 300, 200, 300), para('three', x, 600, 200, 300)];
  const region = at(board({ name: 'content', dir: 'column', clip: true }, rows(0)), 0, 0, 200, 400);
  region.flex.verticalSizing = 'fill';
  const fixed = at(board({ name: 'panel', dir: 'column', clip: true }, rows(300)), 300, 0, 200, 400);
  const row = at(board({ name: 'tabs', dir: 'row' }, [para('a', 600, 0, 150, 20), para('b', 750, 0, 150, 20)]), 600, 0, 200, 20);
  row.flex.horizontalSizing = 'fill';
  const r = runAudit(at(board({ name: 'screen' }, [region, fixed, row]), 0, 0, 1000, 800), [], geo);
  const found = r.findings.filter(f => f.rule !== 'duplicate-structure').map(f => `${f.rule}:${f.name}`).join();
  expect('a filling column scrolls, a fixed one and a row overflow', found === 'overflow:panel,overflow:tabs', r.findings);
}

// 14. Cut off by, or entirely outside, the board that clips.
{
  const cut = para('headline', 300, 10, 100, 24);
  const gone = at(board({ name: 'nav' }, [para('home', 10, 810, 40, 20)]), 0, 800, 360, 56);
  const decor = at(shape('ellipse', { name: 'glow' }), -80, -80, 520, 520);
  const nearly = para('nearly', 262, 60, 100, 24);
  const screen = at(board({ name: 'screen', clip: true }, [cut, gone, decor, nearly]), 0, 0, 360, 800);
  const r = runAudit(screen, [], geo);
  const f = rules(r, 'clipped');
  expect('text cut by its clipping board', f.some(x => x.name === 'headline' && /40 % cut off/.test(x.detail)), r.findings);
  expect('a text two pixels over the edge is not cut off', !f.some(x => x.name === 'nearly'), r.findings);
  expect('shape outside is reported once, without its children', f.filter(x => /entirely outside/.test(x.detail)).length === 1 && f.length === 2, r.findings);
}

// 15. Two texts on top of each other. Anything painted where they meet lies between them: a sheet
//     with its own fill, a surface laid next to its content as a sibling, a card above a caption.
//     The ground both stand on does not: the screen's fill, or a background shape across a card.
{
  const a = para('subtitle', 20, 730, 200, 20), b = para('legal', 20, 738, 200, 20);
  const listRow = para('list-row', 20, 104, 200, 20);
  const sheet = at(board({ name: 'sheet', fills: fill }, [para('sheet-title', 20, 100, 200, 20)]), 0, 90, 360, 300);
  const hiddenText = para('ghost', 20, 100, 200, 20, { hidden: true });
  const surface = at(shape('rectangle', { name: 'dialog-surface', fills: fill }), 0, 400, 360, 200);
  const content = at(board({ name: 'dialog-content' }, [para('dialog-title', 20, 420, 200, 20)]), 0, 400, 360, 200);
  const under = para('row-under-dialog', 20, 425, 200, 20);
  const backdrop = at(shape('rectangle', { name: 'backdrop', fills: fill }), 0, 600, 360, 100);
  const card = at(board({ name: 'card' }, [backdrop, para('card-title', 20, 620, 200, 20), para('card-value', 20, 628, 200, 20)]), 0, 600, 360, 100);
  const screen = at(board({ name: 'screen', fills: fill }, [a, b, listRow, sheet, hiddenText, under, surface, content, card]), 0, 0, 360, 800);
  const r = runAudit(screen, [], geo);
  const f = rules(r, 'text-overlap').map(x => `${x.name}>${x.detail}`).join(' | ');
  expect('texts with nothing painted between them overlap', rules(r, 'text-overlap').length === 2 && /subtitle>.*legal/.test(f) && /card-title>.*card-value/.test(f), r.findings);
}

// 16. A fixed text box that needs clearly more height; a tight line height is not an overflow.
{
  const wrapped = para('wrapped', 0, 0, 80, 20, { growType: 'fixed', textBounds: { x: 0, y: 0, width: 80, height: 40 } });
  const tight = para('tight', 0, 40, 80, 36, { growType: 'fixed', textBounds: { x: 0, y: 40, width: 60, height: 42 } });
  const r = runAudit(at(board({ name: 'screen' }, [wrapped, tight]), 0, 0, 360, 800), [], geo);
  const f = rules(r, 'overflow');
  expect('text needs more than its fixed box', f.length === 1 && f[0].name === 'wrapped', r.findings);
}

// --- tokens -----------------------------------------------------------------------------------
// 17. Token definitions are read once and kept; a token added since is found without a false alarm.
{
  let reads = 0;
  const set = (name, tokens) => ({ name, active: true, get tokens() { reads++; return tokens; } });
  const base = set('base/color', [{ name: 'color.base.blue', type: 'color' }]);
  const light = set('semantic/light', [{ name: 'color.primary', type: 'color' }]);
  const dark = set('semantic/dark', [{ name: 'color.primary', type: 'color' }]);
  const catalog = { sets: [base, light, dark], themes: [
    { group: 'Mode', name: 'Light', activeSets: [base, light] }, { group: 'Mode', name: 'Dark', activeSets: [base, dark] }] };
  const tok = { tokens: true, lookalikes: false };
  const box = tokens => shape('rectangle', { name: 'box', fills: fill, tokens });
  const storage = {};
  const r1 = runAudit(board({ name: 'a' }, [box({ fill: 'color.primary' }), box({ fill: 'color.base.blue' }), box({ fill: 'color.gone' })]), [], tok, catalog, storage);
  expect('primitive binding and missing token', rules(r1, 'primitive-binding').length === 1 && rules(r1, 'missing-token').length === 1, r1.findings);
  const after = reads;
  const r2 = runAudit(board({ name: 'b' }, [box({ fill: 'color.primary' })]), [], tok, catalog, storage);
  expect('the next board reuses the token definitions', reads === after && r2.findings.length === 0, { reads, after, f: r2.findings });
  light.tokens.push({ name: 'color.accent', type: 'color' }); dark.tokens.push({ name: 'color.accent', type: 'color' });
  const r3 = runAudit(board({ name: 'c' }, [box({ fill: 'color.accent' })]), [], tok, catalog, storage);
  expect('a token added since is not reported missing', rules(r3, 'missing-token').length === 0 && reads > after, r3.findings);
  const now = reads;
  const r4 = runAudit(board({ name: 'd' }, [box({ fill: 'color.primary' })]), [], tok, catalog, storage, { id: 'another-file' });
  expect('another file reads its own tokens', reads > now && r4.findings.length === 0, { reads, now });
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
