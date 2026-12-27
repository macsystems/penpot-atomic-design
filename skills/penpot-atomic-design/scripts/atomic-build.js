// atomic-build — token-bound builders for Penpot, installed once per plugin connection.
// Pass this whole file as the `code` of one penpot:execute_code call. It installs
// `storage.atomicBuild` and changes nothing in the file. `storage` is empty again after a tab reload
// or a file switch: send it again then.
//
// Every build call afterwards starts with a builder and returns its receipt:
//
//   const B = storage.atomicBuild({ page: '03 Molecules' });        // throws on any other page
//   const card = B.flex('stat', 'column', { w: 240, fill: 'color.bg.raised', radius: 'radius.md',
//                                           pad: 'spacing.md', gap: 'spacing.sm' }, [
//     B.text('title', 'Wind', { type: 'typography.label', fill: 'color.text.secondary' }),
//     B.instance('button/primary', { Size: 'md' }),
//   ]);
//   B.component(card, 'card/stat', 'One figure with its label. Use in dashboards, not in lists.');
//   return B.done();
//
// A builder cannot type a style value. Colour, type, gap, padding, radius, stroke and opacity each
// take a token *name* and bind it; a name no set defines throws, which is the moment to ask for a
// new token or a deliberate exception instead of typing the number. Sizes and positions are
// geometry and stay numbers. A deliberate raw value is set by hand and declared with B.exception,
// so it shows in the receipt instead of hiding in a comment.
//
// The receipt names the boards the call created (the ones to audit) and what it bound. Bindings can
// read back empty in the call that made them, so they are checked in a later call: each new builder
// checks what earlier calls bound, and `return storage.atomicBuild.verify()` closes the last batch.
// `storage.atomicBuild.rebind()` applies again whatever did not land.
const VERSION = '1.3.0';
const RADIUS = ['borderRadiusTopLeft', 'borderRadiusTopRight', 'borderRadiusBottomRight', 'borderRadiusBottomLeft'];
const PAD = { top: 'paddingTop', right: 'paddingRight', bottom: 'paddingBottom', left: 'paddingLeft' };
const norm = s => String(s || '').split('/').map(p => p.trim()).filter(Boolean).join('/');
const kids = s => s.children || [];
const walk = (s, fn) => { for (const c of kids(s)) { fn(c); walk(c, fn); } };

// Token and component lookups by name. Reading a whole catalogue or library is slow, so both
// indexes are kept in `storage`, per file, and read again only when a name is missing. `storage` can
// outlive a switch to another file in the same tab; an index of the previous file must not.
const fileId = () => (penpot.currentFile ? penpot.currentFile.id : '');
const index = (slot, read, again) => {
  const kept = storage[slot];
  if (!again && kept && kept.file === fileId()) return kept.map;
  const map = read();
  storage[slot] = { file: fileId(), map };
  return map;
};
const readTokens = () => {
  const map = new Map();
  // Several sets define the same name (one per theme); the one from an active set is taken.
  const sets = [...penpot.library.local.tokens.sets].sort((a, b) => Number(b.active === true) - Number(a.active === true));
  for (const set of sets) for (const t of set.tokens) if (!map.has(t.name)) map.set(t.name, t);
  return map;
};
const token = name => {
  const t = index('atomicTokenIndex', readTokens).get(name) || index('atomicTokenIndex', readTokens, true).get(name);
  if (!t) throw new Error(`token missing: ${name} — ask for a new token or a deliberate exception, do not type the value`);
  return t;
};
const readComponents = () => {
  const map = new Map();
  for (const lib of [penpot.library.local, ...(penpot.library.connected || [])]) {
    for (const c of lib.components) { const k = norm([c.path, c.name].join('/')); if (!map.has(k)) map.set(k, c); }
  }
  return map;
};
const component = (name, props) => {
  const key = norm(name);
  const c = index('atomicComponentIndex', readComponents).get(key) || index('atomicComponentIndex', readComponents, true).get(key);
  if (!c) throw new Error(`component missing: ${key} — search the library for the right name, or build and register it first`);
  if (!props || !Object.keys(props).length) return c;
  // A variant group is listed once; its members come from the container.
  const all = c.variants ? c.variants.variantComponents() : [];
  const hit = all.find(v => Object.entries(props).every(([k, value]) => v.variantProps && v.variantProps[k] === value));
  if (!hit) throw new Error(`variant missing: ${key} ${JSON.stringify(props)} — the difference belongs in a new variant of that component`);
  return hit;
};

// What earlier calls bound and has not been confirmed yet: shape id -> { page, name, expect }.
const ledger = () => (storage.atomicLedger = storage.atomicLedger || {});
const verify = () => {
  const page = penpot.currentPage, book = ledger();
  const out = { receipt: 'atomic-verify', page: page.name, checked: 0, ok: 0, missing: [], gone: [], otherPages: 0 };
  for (const [id, entry] of Object.entries(book)) {
    if (entry.page !== page.id) { out.otherPages++; continue; }
    const shape = page.getShapeById(id);
    out.checked++;
    if (!shape) { out.gone.push({ id, name: entry.name }); delete book[id]; continue; }
    const tokens = shape.tokens || {};
    const lost = Object.entries(entry.expect).filter(([prop, name]) => tokens[prop] !== name);
    if (entry.annotation && !(shape.component() && shape.component().annotation)) lost.push(['annotation', 'not saved']);
    if (!lost.length) { out.ok++; delete book[id]; continue; }
    out.missing.push({ id, name: entry.name, bindings: Object.fromEntries(lost) });
  }
  return out;
};
// Applies again what did not land, only where the binding is absent: applying a token a shape
// already carries can remove it.
const rebind = () => {
  const page = penpot.currentPage, groups = new Map();
  for (const [id, entry] of Object.entries(ledger())) {
    const shape = entry.page === page.id ? page.getShapeById(id) : null;
    if (!shape) continue;
    const tokens = shape.tokens || {};
    for (const [prop, name] of Object.entries(entry.expect)) {
      if (tokens[prop] === name) continue;
      const key = `${name}|${prop}`;
      if (!groups.has(key)) groups.set(key, { name, prop, shapes: [] });
      groups.get(key).shapes.push(shape);
    }
  }
  let applied = 0;
  for (const g of groups.values()) { token(g.name).applyToShapes(g.shapes, [g.prop]); applied += g.shapes.length; }
  return { receipt: 'atomic-rebind', page: page.name, applied, next: 'verify in a later call' };
};

const build = (opts = {}) => {
  const page = penpot.currentPage;
  if (opts.page && page.name !== opts.page) throw new Error(`wrong page: "${page.name}" is open, expected "${opts.page}"`);
  const earlier = verify();                       // a later call than the one that bound them
  const queue = [], made = [], exceptions = [], notes = [];
  // Sizing that an earlier call could not set yet: a board has no layoutChild in the call that
  // puts it into a layout.
  const waiting = storage.atomicDeferred || [];
  storage.atomicDeferred = waiting.filter(d => {
    if (d.page !== page.id) return true;            // another page: keep for the call that opens it
    const s = page.getShapeById(d.id);
    if (!s) return false;                           // removed since
    if (!s.layoutChild) return true;                // still not a layout child: keep waiting
    if (d.h) s.layoutChild.horizontalSizing = d.h;
    if (d.v) s.layoutChild.verticalSizing = d.v;
    return false;
  });

  const B = {}, annotated = new Map();
  const keep = s => { made.push(s); return s; };
  B.bind = (shape, name, props) => { token(name); queue.push([shape, name, props]); return shape; };
  // Every token an element names is looked up before anything is created, so a missing one leaves
  // no half-built shape behind.
  const names = v => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(names) : []);
  const need = (name, o, keys) => {
    if (o.stroke && !(o.stroke.color && o.stroke.width)) throw new Error(`${name}: a stroke takes two tokens, { color, width }`);
    for (const k of keys) for (const n of names(k === 'stroke' && o.stroke ? [o.stroke.color, o.stroke.width] : o[k])) token(n);
  };
  const BOX = ['fill', 'radius', 'opacity', 'stroke'];
  const style = (s, o) => {
    if (o.stroke) {
      // Writing strokes removes every binding the shape has, so this comes before all of them.
      s.strokes = [{ strokeColor: '#808080', strokeOpacity: 1, strokeStyle: 'solid', strokeWidth: 1, strokeAlignment: o.stroke.alignment || 'inner' }];
      B.bind(s, o.stroke.color, ['strokeColor']);
      B.bind(s, o.stroke.width, ['strokeWidth']);
    }
    if (o.fill) B.bind(s, o.fill, ['fill']); else s.fills = [];
    if (o.radius) B.bind(s, o.radius, RADIUS);
    if (o.opacity) B.bind(s, o.opacity, ['opacity']);
    return s;
  };
  const sized = (s, o) => { if (o.w || o.h) s.resize(o.w || s.width, o.h || s.height); return s; };

  B.board = (name, o = {}) => {
    need(name, o, BOX);
    const b = keep(penpot.createBoard());
    b.name = name;
    b.clipContent = o.clip === true;
    return style(sized(b, o), o);
  };
  // A flex board. The layout comes first and the children after it, in visual order: adding a
  // layout to a board that already has children reverses what you see.
  B.flex = (name, dir, o = {}, children = []) => {
    need(name, o, [...BOX, 'gap', 'pad']);
    const b = B.board(name, o), f = b.addFlexLayout();
    f.dir = dir;
    f.alignItems = o.align || 'start';
    f.justifyContent = o.justify || 'start';
    if (o.wrap) f.wrap = 'wrap';
    if (o.gap) {
      const gap = typeof o.gap === 'string' ? { row: o.gap, column: o.gap } : o.gap;
      const column = String(dir).startsWith('column');
      if (gap.row && (column || o.wrap)) B.bind(b, gap.row, ['rowGap']);
      if (gap.column && (!column || o.wrap)) B.bind(b, gap.column, ['columnGap']);
    }
    if (o.pad) {
      const p = typeof o.pad === 'string' ? { top: o.pad, right: o.pad, bottom: o.pad, left: o.pad }
        : { top: o.pad.top || o.pad.y, right: o.pad.right || o.pad.x, bottom: o.pad.bottom || o.pad.y, left: o.pad.left || o.pad.x };
      const sides = new Map();
      for (const [side, name] of Object.entries(p)) if (name) { if (!sides.has(name)) sides.set(name, []); sides.get(name).push(PAD[side]); }
      // Unequal sides need the padding type that keeps four values; with "simple" the layout slips.
      if (sides.size > 1 || [...sides.values()][0].length < 4) f.paddingType = 'multiple';
      for (const [name, props] of sides) B.bind(b, name, props);
    }
    for (const c of children) b.appendChild(c);
    f.horizontalSizing = o.w ? 'fix' : 'auto';      // hugs its content unless a size is given
    f.verticalSizing = o.h ? 'fix' : 'auto';
    return b;
  };
  B.text = (name, characters, o = {}) => {
    if (!o.type || !o.fill) throw new Error(`text "${name}": needs a typography token (type) and a colour token (fill)`);
    need(name, o, ['type', 'fill']);
    const t = keep(penpot.createText(characters || ' '));
    t.name = name;
    t.growType = 'auto-width';                     // hugs: a longer text in a copy must not wrap
    if (o.w) { t.resize(o.w, t.height); t.growType = 'auto-height'; }
    if (o.align) t.align = o.align;
    B.bind(t, o.type, ['typography']);
    B.bind(t, o.fill, ['fill']);
    return t;
  };
  B.rect = (name, o = {}) => { need(name, o, BOX); const s = keep(penpot.createRectangle()); s.name = name; return style(sized(s, o), o); };
  B.ellipse = (name, o = {}) => { need(name, o, BOX); const s = keep(penpot.createEllipse()); s.name = name; return style(sized(s, o), o); };

  // A copy of a library component, by `category/name` and variant properties. Reuse before build:
  // if this throws, the answer is a new variant or a registered component, not a lookalike.
  B.instance = (name, props) => keep(component(name, props).instance());
  // The overrides a copy exists for: its text, and the colour token of the surface it sits on.
  B.setText = (copy, layer, characters) => {
    let hit = copy.type === 'text' && copy.name === layer ? copy : null;
    walk(copy, c => { if (!hit && c.type === 'text' && c.name === layer) hit = c; });
    if (!hit) throw new Error(`no text layer "${layer}" in ${copy.name}`);
    hit.characters = characters;
    return copy;
  };
  B.tint = (copy, name) => {
    walk(copy, c => {
      if (kids(c).length || c.type === 'text') return;
      if ((c.strokes || []).length) B.bind(c, name, ['strokeColor']);
      else if ((c.fills || []).some(f => f.fillColor && !f.fillImage)) B.bind(c, name, ['fill']);
    });
    return copy;
  };

  // Append in visual order. `at` positions a child of a board without layout, relative to it.
  B.add = (parent, child, at) => {
    parent.appendChild(child);
    if (at) { child.x = parent.x + (at.x || 0); child.y = parent.y + (at.y || 0); }
    return child;
  };
  // How a layout child takes its space: 'fix' | 'auto' (hug) | 'fill'.
  B.sizing = (shape, h, v) => {
    if (shape.layoutChild) {
      if (h) shape.layoutChild.horizontalSizing = h;
      if (v) shape.layoutChild.verticalSizing = v;
    } else storage.atomicDeferred.push({ id: shape.id, page: page.id, h, v });
    return shape;
  };
  // Registers a main component. Path and name are set separately: a name with a slash is appended
  // to the path instead of replacing it.
  B.component = (shape, name, annotation) => {
    const key = norm(name), cut = key.lastIndexOf('/');
    if (cut < 1) throw new Error(`component name "${name}": use category/component`);
    if (annotation && annotation.length > 300) throw new Error(`annotation of ${key}: ${annotation.length} characters, the limit is 300`);
    const c = penpot.library.local.createComponent([shape]);
    c.path = key.slice(0, cut);
    c.name = key.slice(cut + 1);
    if (annotation) { c.annotation = annotation; annotated.set(shape.id, shape.name); }
    index('atomicComponentIndex', readComponents).set(key, c);
    return c;
  };
  // A raw value set by hand on purpose (a gradient, a blur): it has no token and says why.
  B.exception = (shape, reason) => { exceptions.push({ id: shape.id, name: shape.name, reason }); return shape; };

  // Binds everything in one application per token, last, and writes the receipt.
  B.done = () => {
    const groups = new Map(), book = ledger();
    let bindings = 0;
    for (const [shape, name, props] of queue) {
      const key = `${name}|${props.join()}`;
      if (!groups.has(key)) groups.set(key, { name, props, shapes: [] });
      // Applying a token a shape already carries can remove it: skip those.
      if (!(shape.tokens && props.every(p => shape.tokens[p] === name))) groups.get(key).shapes.push(shape);
      const entry = book[shape.id] = book[shape.id] || { page: page.id, name: shape.name, expect: {} };
      for (const p of props) entry.expect[p] = name;
    }
    for (const g of groups.values()) if (g.shapes.length) { token(g.name).applyToShapes(g.shapes, g.props); bindings += g.shapes.length; }
    for (const [id, name] of annotated) (book[id] = book[id] || { page: page.id, name, expect: {} }).annotation = true;
    if (bindings > 75) notes.push(`${bindings} bindings in one call: keep to about 75, the editor recomputes after each`);
    // The boards to audit: the outermost shapes this call created. A text or a shape added to a
    // board that already existed is audited through that board.
    const own = new Set(made.map(s => s.id));
    const scopeOf = s => (s.type === 'board' || !s.parent || !s.parent.parent ? s : s.parent);
    const tops = [...new Map(made.filter(s => !(s.parent && own.has(s.parent.id))).map(scopeOf).map(s => [s.id, s])).values()];
    queue.length = 0;
    return {
      receipt: 'atomic-build', page: page.name,
      boards: tops.map(s => s.id), names: tops.map(s => s.name),
      created: made.length, bindings, exceptions, notes,
      earlier: { checked: earlier.checked, ok: earlier.ok, missing: earlier.missing, gone: earlier.gone },
      next: 'audit the boards; confirm the bindings in a later call with storage.atomicBuild.verify()',
    };
  };
  return B;
};
build.verify = verify;
build.rebind = rebind;
build.version = VERSION;
storage.atomicBuild = build;
storage.atomicDeferred = storage.atomicDeferred || [];
return { installed: 'atomic-build', version: VERSION, use: 'const B = storage.atomicBuild({ page }); …; return B.done();' };
