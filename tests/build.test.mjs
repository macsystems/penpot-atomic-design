// Offline tests for skills/penpot-atomic-design/scripts/atomic-build.js against a mocked plugin API.
// The mock reproduces the Penpot behaviours the builder exists for: a binding reads back empty in
// the call that made it, writing fills or strokes removes every binding of the shape, and applying
// a token a shape already carries removes it.
// Run: node tests/build.test.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '../skills/penpot-atomic-design/scripts/atomic-build.js'), 'utf8');

let nextId = 1, pending = [], applications = [];
const shapes = new Map();
const dropNext = new Set();                      // shape names whose next binding does not land

function shape(type, extra = {}) {
  const s = {
    id: `s${nextId++}`, type, name: type, children: [], parent: null, tokens: {}, x: 0, y: 0, width: 100, height: 40,
    _fills: [{ fillColor: '#B1B2B5' }], _strokes: [], layoutChild: null, flex: null, clipContent: true, growType: 'fixed', _component: null,
    get fills() { return this._fills; }, set fills(v) { this._fills = v; this.tokens = {}; },
    get strokes() { return this._strokes; }, set strokes(v) { this._strokes = v; this.tokens = {}; },
    resize(w, h) { this.width = w; this.height = h; },
    appendChild(c) { c.parent = this; this.children.push(c); if (this.flex && !c._late) c.layoutChild = { horizontalSizing: 'fix', verticalSizing: 'fix' }; },
    addFlexLayout() { this.flex = { dir: 'row', horizontalSizing: 'fix', verticalSizing: 'fix' }; return this.flex; },
    component() { return this._component; },
    ...extra,
  };
  shapes.set(s.id, s);
  return s;
}
const token = (name, type = 'color', origin = 'base') => ({
  name, type,
  applyToShapes(list, props) {
    applications.push({ name, props, origin, shapes: list.map(s => s.name) });
    for (const s of list) {
      if (dropNext.delete(s.name)) continue;
      pending.push(() => { for (const p of props) { if (s.tokens[p] === name) delete s.tokens[p]; else s.tokens[p] = name; } });
    }
  },
});
const sets = [
  { name: 'semantic/dark', active: false, tokens: [token('color.surface', 'color', 'dark'), token('color.text', 'color', 'dark')] },
  { name: 'semantic/light', active: true, tokens: [token('color.surface', 'color', 'light'), token('color.text', 'color', 'light'), token('color.border'), token('color.on-primary')] },
  { name: 'base', active: true, tokens: [token('spacing.sm', 'spacing'), token('spacing.md', 'spacing'), token('radius.md', 'borderRadius'),
    token('type.label', 'typography'), token('border.sm', 'borderWidth'), token('opacity.disabled', 'opacity')] },
];
const components = [];
function libraryComponent(path, name, variantProps, build) {
  const c = { id: `c${nextId++}`, path, name, variantProps, annotation: null, variants: null,
    instance() { const s = build(); s._component = c; s.name = name; return s; } };
  components.push(c);
  return c;
}
const glyph = () => { const b = shape('board'); const p = shape('path'); p._strokes = [{ strokeColor: '#111111', strokeWidth: 2 }]; p.tokens = { strokeColor: 'color.border' }; b.appendChild(p); return b; };
const buttonCopy = () => { const b = shape('board'); const t = shape('text'); t.name = 'label'; t.characters = 'Button'; b.appendChild(t); return b; };
libraryComponent('icon', 'check', null, glyph);
const md = libraryComponent('button ', ' primary', { Size: 'md' }, buttonCopy);
const lg = { ...md, id: 'c-lg', variantProps: { Size: 'lg' }, instance() { const s = buttonCopy(); s.name = 'primary-lg'; return s; } };
md.variants = { variantComponents: () => [md, lg] };

const page = { id: 'p1', name: '03 Molecules', getShapeById: id => shapes.get(id) ?? null };
const penpot = {
  currentPage: page,
  createBoard: () => shape('board'), createRectangle: () => shape('rectangle'), createEllipse: () => shape('ellipse'),
  createText: characters => shape('text', { characters }),
  library: { local: { components, tokens: { sets },
    createComponent([s]) { const c = { id: `c${nextId++}`, path: '', name: '', annotation: null, instance: () => shape('board') }; s._component = c; components.push(c); return c; } }, connected: [] },
};
const storage = {};
// One execute_code call: the code runs, then Penpot applies what the call queued.
const call = body => { const r = new Function('penpot', 'penpotUtils', 'storage', body)(penpot, {}, storage); pending.splice(0).forEach(f => f()); return r; };
const run = fn => call(`return (${fn.toString()})(storage.atomicBuild, storage);`);

let pass = 0, fail = 0;
function expect(name, cond, detail) {
  if (cond) pass++; else { fail++; console.log(`FAIL ${name}\n${JSON.stringify(detail, null, 2)}`); }
}
const throws = fn => { try { run(fn); return ''; } catch (e) { return String(e.message); } };

// 1. Installing changes nothing in the file and leaves the builder in storage.
{
  const r = call(source);
  expect('installs into storage', r.installed === 'atomic-build' && typeof storage.atomicBuild === 'function' && shapes.size === 0, r);
}

// 2. Guards: the page, the tokens a text needs, a token no set defines, a half stroke.
{
  expect('wrong page throws', /wrong page/.test(throws(build => build({ page: '02 Atoms' }))), null);
  expect('text needs type and fill', /typography token/.test(throws(build => build().text('t', 'x', { fill: 'color.text' }))), null);
  const before = shapes.size;
  const msg = throws(build => build().flex('card', 'column', { fill: 'color.surface', gap: 'spacing.xxl' }));
  expect('missing token throws before anything is created', /token missing: spacing\.xxl/.test(msg) && shapes.size === before, { msg, created: shapes.size - before });
  expect('a stroke takes two tokens', /two tokens/.test(throws(build => build().rect('r', { stroke: { color: 'color.border' } }))), null);
}

// 3. A flex card: bound last, once per token, with the right properties; the receipt names the
//    outermost board only.
let cardId;
{
  applications = [];
  const r = run(build => {
    const B = build({ page: '03 Molecules' });
    const card = B.flex('card', 'column', { w: 240, fill: 'color.surface', radius: 'radius.md', pad: { x: 'spacing.md', y: 'spacing.sm' }, gap: 'spacing.sm',
      stroke: { color: 'color.border', width: 'border.sm' } }, [
      B.text('title', 'Wind', { type: 'type.label', fill: 'color.text' }),
      B.text('value', '22', { type: 'type.label', fill: 'color.text' }),
    ]);
    return { receipt: B.done(), card: card.id };
  });
  cardId = r.card;
  const card = shapes.get(cardId);
  const by = name => applications.filter(a => a.name === name);
  expect('receipt names the outermost board', r.receipt.receipt === 'atomic-build' && r.receipt.boards.join() === cardId && r.receipt.created === 3, r.receipt);
  expect('one application per token and property group', by('color.text').length === 1 && by('color.text')[0].shapes.length === 2 && by('type.label').length === 1, applications);
  expect('padding sides grouped by token', by('spacing.md').some(a => a.props.join() === 'paddingRight,paddingLeft') && by('spacing.sm').some(a => a.props.join() === 'paddingTop,paddingBottom'), applications);
  expect('unequal padding sides keep four values', card.flex.paddingType === 'multiple', card.flex);
  expect('a column binds the row gap', by('spacing.sm').some(a => a.props.join() === 'rowGap') && !applications.some(a => a.props.includes('columnGap')), applications);
  expect('radius goes to the four corners', by('radius.md')[0].props.length === 4, by('radius.md'));
  expect('stroke written before the bindings', card.tokens.fill === 'color.surface' && card.tokens.strokeColor === 'color.border' && card.tokens.strokeWidth === 'border.sm', card.tokens);
  expect('hugs unless a size is given', card.flex.horizontalSizing === 'fix' && card.flex.verticalSizing === 'auto' && card.children[0].growType === 'auto-width', card.flex);
  expect('the receipt counts the bindings', r.receipt.bindings === 11, r.receipt);
  expect('the token of the active set is applied', by('color.surface')[0].origin === 'light' && by('color.text')[0].origin === 'light', applications);
}

// 4. Bindings are confirmed in a later call; one that did not land is listed and can be applied
//    again without touching the ones that did.
{
  const ok = run(build => build.verify());
  expect('later call confirms the bindings', ok.receipt === 'atomic-verify' && ok.checked === 3 && ok.ok === 3 && ok.missing.length === 0, ok);
  dropNext.add('lost');
  run(build => { const B = build(); B.rect('lost', { w: 10, h: 10, fill: 'color.surface' }); B.rect('kept', { w: 10, h: 10, fill: 'color.surface' }); return B.done(); });
  const second = run(build => { const B = build(); B.rect('next', { fill: 'color.text' }); return B.done(); });
  expect('the next receipt reports what did not land', second.earlier.checked === 2 && second.earlier.ok === 1 && second.earlier.missing[0].name === 'lost' && second.earlier.missing[0].bindings.fill === 'color.surface', second.earlier);
  applications = [];
  const again = run(build => build.rebind());
  expect('rebind applies only what is absent', again.applied === 1 && applications.length === 1 && applications[0].shapes.join() === 'lost', applications);
  const closed = run(build => build.verify());
  expect('then everything is confirmed', closed.missing.length === 0 && Object.keys(storage.atomicLedger).length === 0, closed);
}

// 5. Copies: by name and variant properties, with the overrides a copy exists for.
{
  applications = [];
  const r = run(build => {
    const B = build();
    const big = B.instance('button/primary', { Size: 'lg' });
    B.setText(big, 'label', 'Save');
    const icon = B.tint(B.instance('icon/check'), 'color.on-primary');
    const same = B.tint(B.instance('icon/check'), 'color.border');     // the colour its main already has
    return { receipt: B.done(), big: big.id, icon: icon.id, same: same.id };
  });
  expect('variant by its properties', shapes.get(r.big).name === 'primary-lg' && shapes.get(r.big).children[0].characters === 'Save', shapes.get(r.big).name);
  expect('context colour binds the stroke of a glyph', applications.length === 1 && applications[0].props.join() === 'strokeColor' && shapes.get(r.icon).children[0].tokens.strokeColor === 'color.on-primary', applications);
  expect('a token the shape already carries is not applied again', shapes.get(r.same).children[0].tokens.strokeColor === 'color.border' && r.receipt.bindings === 1, { tokens: shapes.get(r.same).children[0].tokens, receipt: r.receipt });
  expect('missing variant says where the difference belongs', /new variant/.test(throws(build => build().instance('button/primary', { Size: 'xl' }))), null);
  expect('missing component asks to search first', /component missing: nav\/bar/.test(throws(build => build().instance('nav / bar'))), null);
}

// 6. Registering a main: path and name apart, the annotation checked later, reusable at once.
{
  const r = run(build => { const B = build(); const chip = B.flex('chip', 'row', { fill: 'color.surface' }); const c = B.component(chip, 'input / chip', 'A filter chip.'); return { r: B.done(), path: c.path, name: c.name, id: chip.id }; });
  expect('path and name are set apart', r.path === 'input' && r.name === 'chip', r);
  shapes.get(r.id)._component.annotation = null;      // the annotation was accepted but not saved
  const v = run(build => build.verify());
  expect('an annotation that was not saved is reported', v.missing.length === 1 && v.missing[0].bindings.annotation === 'not saved', v);
  shapes.get(r.id)._component.annotation = 'A filter chip.';
  expect('registered component is found by the next instance', run(build => { const B = build(); B.instance('input/chip'); return B.done().earlier.missing.length; }) === 0, null);
  expect('annotation limit', /limit is 300/.test(throws(build => { const B = build(); B.component(B.board('x'), 'a/b', 'x'.repeat(301)); })), null);
}

// 7. Sizing a layout child that has no layoutChild yet is applied by the next call; a deliberate
//    raw value is listed in the receipt.
{
  const r = run(build => {
    const B = build();
    const row = B.flex('row', 'row', {});
    const cell = B.board('cell', { w: 20, h: 20 });
    cell._late = true;
    B.add(row, cell);
    B.sizing(cell, 'fill', 'auto');
    const glow = B.exception(B.ellipse('glow', { w: 40, h: 40 }), 'gradient, no token type');
    return { receipt: B.done(), cell: cell.id, glow: glow.id };
  });
  expect('exception is listed in the receipt', r.receipt.exceptions.length === 1 && r.receipt.exceptions[0].reason === 'gradient, no token type' && shapes.get(r.glow).fills.length === 0, r.receipt);
  expect('sizing waits for the layout child', storage.atomicDeferred.length === 1 && shapes.get(r.cell).layoutChild === null, storage.atomicDeferred);
  run(build => build().done());
  expect('and keeps waiting while there is none', storage.atomicDeferred.length === 1, storage.atomicDeferred);
  shapes.get(r.cell).layoutChild = { horizontalSizing: 'fix', verticalSizing: 'fix' };
  run(build => build().done());
  expect('and is applied by the next call', storage.atomicDeferred.length === 0 && shapes.get(r.cell).layoutChild.horizontalSizing === 'fill' && shapes.get(r.cell).layoutChild.verticalSizing === 'auto', shapes.get(r.cell).layoutChild);
}

// 7b. What is added to a board that already existed is audited through that board.
{
  const root = shape('root');
  const existing = shape('board'); existing.name = 'existing-screen'; root.appendChild(existing);
  storage.existingId = existing.id;
  const r = run((build, storage) => {
    const B = build();
    const screen = penpot.currentPage.getShapeById(storage.existingId);
    B.add(screen, B.text('caption', 'New', { type: 'type.label', fill: 'color.text' }));
    B.add(screen, B.rect('divider', { w: 100, h: 1, fill: 'color.border' }));
    return B.done();
  });
  expect('receipt names the existing board once', r.boards.join() === existing.id && r.names.join() === 'existing-screen' && r.created === 2, r);
}

// 8. `storage` can outlive a switch to another file: the indexes of the previous file are not used.
{
  const other = token('color.surface', 'color', 'other-file');
  penpot.currentFile = { id: 'file-b' };
  const kept = sets.splice(0, sets.length, { name: 'semantic/light', active: true, tokens: [other] });
  applications = [];
  run(build => { const B = build(); B.rect('in-b', { fill: 'color.surface' }); return B.done(); });
  expect('token index is per file', applications.length === 1 && applications[0].origin === 'other-file', applications);
  sets.splice(0, sets.length, ...kept); delete penpot.currentFile;
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
