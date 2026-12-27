// atomic-audit — read-only structural audit for one board or page.
// Pass this whole file as the `code` of one penpot:execute_code call. Keep the first line: the
// plugin's hooks recognise an audit run by the word "atomic-audit".
//
// Set SCOPE_ID to the board or variant container you just changed (the id from your last write);
// null audits the whole current page, which can exceed the call timeout on a busy page. For a full
// audit, run it once per top-level board instead.
const SCOPE_ID = null;
// lookalikes reads the main instance of every library component — slow on a big library (it can
// stall the plugin). Leave it off for the per-change audit; switch it on for the stage-3 audit of every top-level board. The
// library signatures are cached in `storage` for the rest of the session.
// overrides compares every copy with its main (rule 5); geometry looks for content that overflows,
// is cut off or overlaps (rule 7). Both only read, and both look inside copies.
const OPTS = { lookalikes: false, tokens: true, overrides: true, geometry: true, maxFindings: 60 };

const page = penpot.currentPage;
const scope = SCOPE_ID ? page.getShapeById(SCOPE_ID) : page.root;
if (!scope) throw new Error(`scope ${SCOPE_ID} is not on the current page "${page.name}"`);

// A copy nested inside a main component is a head, not a root; accept either.
const isCopyRoot = s => s.isComponentCopyInstance() && (s.isComponentHead() || s.isComponentRoot());
const isMainRoot = s => s.isComponentMainInstance() && s.isComponentRoot() && !s.isComponentCopyInstance();
const kids = s => s.children || [];
const walk = (s, fn, depth = 0) => {
  if (fn(s, depth) === false) return;
  for (const c of kids(s)) walk(c, fn, depth + 1);
};

// Structural signature: shape types, layout kind and child structure, three levels deep. Text
// content, names and colours are ignored. Two boards with the same signature are the same thing
// built twice.
// A component copy is one opaque "C" — or, with `ident`, "C:" plus the component it copies
// (variants of one component share path and name, so a state change keeps the signature). With
// identity, a row of four tide markers no longer matches a row of four navigation items: both
// are compositions of their own components, a design choice, not a rebuild.
const compKey = s => { const c = s.component(); return c ? [c.path, c.name].filter(Boolean).join('/') : '?'; };
const sig = (s, d = 0, ident = false) => {
  if (isCopyRoot(s)) return ident ? 'C:' + compKey(s) : 'C';
  if (s.type === 'text') return 'T';
  const layout = s.flex ? 'f' + s.flex.dir[0] : s.grid ? 'g' : '';
  const inner = d < 3 ? kids(s).map(c => sig(c, d + 1, ident)) : [];
  return s.type[0] + layout + (inner.length ? '[' + inner.join(',') + ']' : '');
};

// Name path up to the nearest component root, so the same layer in sibling variants of one
// component counts once instead of once per variant.
const relPath = s => {
  const parts = [];
  for (let p = s; p && p !== scope.parent && !isMainRoot(p) && !isCopyRoot(p); p = p.parent) parts.unshift(p.name);
  return parts.join(' / ');
};

// Candidates: boards outside any copy and not a component root that either hold two or more
// children, or are a visible box (fill or stroke) around a single child — a tile holding one icon.
const visibleBox = s => (Array.isArray(s.fills) && s.fills.length > 0) || (s.strokes || []).length > 0;
const candidates = [];
walk(scope, s => {
  if (isCopyRoot(s)) return false;
  if (s.type !== 'board' || isMainRoot(s)) return;
  if (kids(s).length >= 2 || (kids(s).length === 1 && visibleBox(s))) candidates.push(s);
});

const findings = [];
const add = (rule, shape, detail) => findings.push({ rule, id: shape.id, name: shape.name, detail });

// 1. duplicate-structure: one structure built in two or more places instead of as a component.
// A visible box (fill or stroke) is judged by its own build: eleven tiles around eleven different
// icons are one tile built eleven times. A layout-only container is judged by what it arranges:
// a row of tide markers and a row of chips are two compositions, not one structure twice.
const bySig = new Map();
for (const s of candidates) {
  const k = sig(s, 0, !visibleBox(s));
  if (!bySig.has(k)) bySig.set(k, new Map());
  const paths = bySig.get(k);
  const rp = relPath(s);
  if (!paths.has(rp)) paths.set(rp, s);
}
for (const paths of bySig.values()) {
  if (paths.size < 2) continue;
  add('duplicate-structure', [...paths.values()][0],
    `${paths.size} places, no component: ${[...paths.keys()].slice(0, 12).join(' | ')}`);
}

// 2. lookalike: a board built like an existing library component's main. Small structures (a box
// with a label) match half the library, so only signatures of five shapes or more count.
// Signatures carry component identity: only a board built from the same building blocks as the
// main (or from the same loose shapes) is a lookalike; arranging other components is not.
const nodes = k => k.split(/[\[\],]/).filter(Boolean).length;
if (OPTS.lookalikes) {
  const comps = penpot.library.local.components;
  const cache = storage.atomicAuditLibSig;
  let libSig = cache && cache.v === 2 && cache.count === comps.length ? cache.map : null;
  if (!libSig) {
    libSig = new Map();
    for (const c of comps) {
      const m = c.mainInstance();
      if (!m || kids(m).length === 0) continue;
      const k = sig(m, 0, true);
      if (nodes(k) < 5) continue;
      if (!libSig.has(k)) libSig.set(k, []);
      libSig.get(k).push([c.path, c.name].filter(Boolean).join(' / '));
    }
    storage.atomicAuditLibSig = { v: 2, count: comps.length, map: libSig };
  }
  for (const s of candidates) {
    const hit = libSig.get(sig(s, 0, true));
    if (hit) add('lookalike', s, `built like library component ${hit.slice(0, 3).join(', ')}`);
  }
}

// 3. raw-fill / raw-stroke: a colour with no token behind it (copies inherit from their main).
// A variant container's own frame is Penpot's editing chrome, not part of the component.
const isChrome = s => typeof s.isVariantContainer === 'function' && s.isVariantContainer();
walk(scope, s => {
  if (isCopyRoot(s) && s !== scope) return false;
  if (isChrome(s)) return;
  const t = s.tokens || {};
  const fills = Array.isArray(s.fills) ? s.fills : [];
  if (fills.some(f => f.fillColor && !f.fillImage) && !t.fill) add('raw-fill', s, fills.map(f => f.fillColor).join(','));
  const strokes = s.strokes || [];
  if (strokes.some(st => st.strokeColor) && !t.strokeColor) add('raw-stroke', s, strokes.map(st => st.strokeColor).join(','));
});

// 4. no-annotation / deep-nesting on main components in scope.
const unannotated = new Set();
walk(scope, s => {
  if (!isMainRoot(s)) return;
  const c = s.component();
  // Variants of one container share one name: report the container once, not every variant.
  const owner = s.parent && isChrome(s.parent) ? s.parent : s;
  if (c && !c.annotation && !unannotated.has(owner.id)) {
    unannotated.add(owner.id);
    add('no-annotation', owner, [c.path, c.name].filter(Boolean).join(' / '));
  }
  let max = 0;
  walk(s, (x, d) => {
    if (d > 0 && isCopyRoot(x)) return false;
    max = Math.max(max, d);
  });
  if (max > 4) add('deep-nesting', s, `${max} levels below the main`);
});

// 5. Copies against their mains: scaled-copy, unscaled-stroke, style-override.
// A copy exists to carry content: its text, which layers show, a swapped or switched nested copy,
// its size, and the colour token of the surface it sits on. Any other difference is a second
// definition of the component that nobody sees on the component's page, and one a library update
// can undo: a raw colour, a token binding the main has and the copy lost, another type role or font
// size, other spacing, radius, opacity or stroke width. Such a difference belongs in a variant or
// in a token of the main.
// Each copy is compared with the shape Penpot links it to (componentRefShape): for a copy on a
// screen that is the component's main, for a copy nested in another copy the nested copy inside
// the outer main. A copy nested directly in a main has no such link; it is compared with the main
// of its own component, layer by layer.
if (OPTS.overrides) {
  const refOf = s => { try { return typeof s.componentRefShape === 'function' ? s.componentRefShape() : null; } catch (e) { return null; } };
  const mains = new Map();
  const mainOf = s => {
    const c = s.component();
    if (!c) return null;
    if (!mains.has(c.id)) { let m = null; try { m = c.mainInstance(); } catch (e) { m = null; } mains.set(c.id, m); }
    return mains.get(c.id);
  };
  // A copy scaled as a whole (an icon in a smaller slot) keeps its proportions; a stretched one (a
  // button made wider) does not. Only the first kind is expected to scale its strokes.
  const scaleOf = (copy, ref) => {
    if (!ref || !ref.width || !ref.height) return 1;
    const fw = copy.width / ref.width, fh = copy.height / ref.height;
    return Math.abs(fw - fh) <= 0.03 * Math.max(fw, fh) && Math.abs(fw - 1) >= 0.05 ? fw : 1;
  };
  const near = (a, b, tol = 0.01) => Math.abs((a || 0) - (b || 0)) <= tol;
  const round = v => Math.round(v * 100) / 100;
  const solid = list => {
    const f = (Array.isArray(list) ? list : []).find(x => x.fillColor && !x.fillImage);
    return f ? `${String(f.fillColor).toLowerCase()} ${f.fillOpacity ?? 1}` : '';
  };
  const strokeColour = list => {
    const st = (list || [])[0];
    return st && st.strokeColor ? `${String(st.strokeColor).toLowerCase()} ${st.strokeOpacity ?? 1}` : '';
  };
  // Re-binding a colour to another token is the context colour a copy is allowed to take. A size
  // token goes when a copy is resized, and its size is the copy's own business.
  const COLOUR = new Set(['fill', 'strokeColor']);
  const SIZE = new Set(['width', 'height', 'x', 'y', 'layoutItemMinW', 'layoutItemMaxW', 'layoutItemMinH', 'layoutItemMaxH']);
  const GAPS = ['rowGap', 'columnGap'];
  const PADDING = [['paddingTop', 'topPadding'], ['paddingRight', 'rightPadding'], ['paddingBottom', 'bottomPadding'], ['paddingLeft', 'leftPadding']];
  // The four sides of a padding, a radius or a stroke width are one decision: report them once.
  const family = prop => ['strokeWidth', 'borderRadius', 'padding', 'margin'].find(k => prop.startsWith(k)) || prop;

  // What one shape of a copy changed against its counterpart in the main; f is the copy's scale.
  const diff = (s, r, f, acc) => {
    const out = [], ts = s.tokens || {}, tr = r.tokens || {};
    const dropped = new Map(), rebound = new Map();
    const note = (map, prop, text) => { const k = family(prop); if (!map.has(k)) map.set(k, new Set()); map.get(k).add(text); };
    for (const [prop, name] of Object.entries(tr)) {
      if (SIZE.has(prop) || ts[prop] === name) continue;
      if (!ts[prop]) note(dropped, prop, name);
      else if (!COLOUR.has(prop)) note(rebound, prop, `${ts[prop]} instead of ${name}`);
    }
    for (const [k, names] of dropped) {
      const size = k === 'typography' && String(s.fontSize) !== String(r.fontSize) ? `, font size ${s.fontSize} instead of ${r.fontSize}` : '';
      out.push(`${k}: token ${[...names].join(', ')} dropped${size}`);
    }
    for (const [k, texts] of rebound) out.push(`${k}: ${[...texts].join(', ')}`);
    const free = prop => !ts[prop] && !tr[prop];
    if (free('fill') && solid(s.fills) !== solid(r.fills)) out.push(`fill: ${solid(s.fills) || 'none'}, main ${solid(r.fills) || 'none'}`);
    if (free('strokeColor') && strokeColour(s.strokes) !== strokeColour(r.strokes)) out.push(`stroke: ${strokeColour(s.strokes) || 'none'}, main ${strokeColour(r.strokes) || 'none'}`);
    const ws = (s.strokes || [])[0] && s.strokes[0].strokeWidth, wr = (r.strokes || [])[0] && r.strokes[0].strokeWidth;
    if (ws && wr && free('strokeWidth')) {
      const want = wr * f;
      if (Math.abs(ws - want) > Math.max(0.05, want * 0.1)) {
        if (f !== 1 && near(ws, wr)) acc.unscaled = acc.unscaled || { f, width: wr, want };
        else out.push(`stroke width: ${round(ws)}, expected ${round(want)}`);
      }
    }
    if (s.type === 'text' && free('typography')) {
      for (const prop of ['fontSize', 'fontFamily', 'fontWeight']) {
        if (free(prop) && String(s[prop]) !== String(r[prop])) out.push(`${prop}: ${s[prop]}, main ${r[prop]}`);
      }
    }
    const ls = s.flex || s.grid, lr = r.flex || r.grid;
    if (ls && lr) {
      for (const prop of GAPS) if (free(prop) && !near(ls[prop], lr[prop])) out.push(`${prop}: ${round(ls[prop] || 0)}, main ${round(lr[prop] || 0)}`);
      if (PADDING.some(([prop, key]) => free(prop) && !near(ls[key], lr[key]))) {
        const sides = l => PADDING.map(([, key]) => round(l[key] || 0)).join('/');
        out.push(`padding: ${sides(ls)}, main ${sides(lr)} (top/right/bottom/left)`);
      }
    }
    const radiusFree = !Object.keys(ts).concat(Object.keys(tr)).some(k => k.startsWith('borderRadius'));
    if (radiusFree && s.type !== 'text' && s.type !== 'path' && !near(s.borderRadius, r.borderRadius)) out.push(`radius: ${round(s.borderRadius || 0)}, main ${round(r.borderRadius || 0)}`);
    if (free('opacity') && !near(s.opacity ?? 1, r.opacity ?? 1)) out.push(`opacity: ${round(s.opacity ?? 1)}, main ${round(r.opacity ?? 1)}`);
    return out;
  };

  const compare = (s, r, f, acc) => {
    for (const d of diff(s, r, f, acc)) acc.list.push(`${s.name} (${d})`);
    const ks = kids(s), kr = kids(r);
    ks.forEach((c, i) => {
      if (c.hidden === true) return;                    // hiding a layer is a content choice
      if (isCopyRoot(c)) { head(c, acc); return; }
      const cr = refOf(c) || (ks.length === kr.length && kr[i] && kr[i].type === c.type ? kr[i] : null);
      if (cr) compare(c, cr, f, acc);
    });
  };
  // A copy head: find its counterpart, then compare the whole copy. Nested heads report into the
  // outermost copy, so one copy on a screen is one finding.
  const head = (h, outer) => {
    const ref = refOf(h) || mainOf(h);
    if (!ref) return;
    const f = scaleOf(h, ref);
    const acc = outer || { list: [], unscaled: null };
    if (!outer && f !== 1 && h.type === 'board') {
      const child = kids(h)[0], mainChild = kids(ref)[0];
      if (child && mainChild && kids(h).length === 1 && Math.abs(child.width - mainChild.width) < 1) {
        add('scaled-copy', h, `copy ${Math.round(h.width)} px of a ${Math.round(ref.width)} px main, content stayed ${Math.round(child.width)} px`);
        return;
      }
    }
    compare(h, ref, f, acc);
    if (outer) return;
    if (acc.unscaled) add('unscaled-stroke', h, `copy at ${Math.round(acc.unscaled.f * 100)} % of its main, stroke still ${round(acc.unscaled.width)} (expected ${round(acc.unscaled.want)})`);
    if (acc.list.length) add('style-override', h, `${acc.list.length} against ${compKey(h)}: ${acc.list.slice(0, 4).join('; ')}${acc.list.length > 4 ? '; …' : ''}`);
  };
  walk(scope, s => {
    if (!isCopyRoot(s)) return;
    head(s, null);
    return false;
  });
}

// 6. Token checks — a component is only customisable through what is bound to tokens.
//    Values of copies come from their main; copies are skipped so each finding appears once.
if (OPTS.tokens) {
  const cat = penpot.library.local.tokens;
  const themes = cat.themes || [];
  // Which sets define a token name, and of which type. Reading every token costs about half a
  // second on a large catalogue, so the answer is kept in `storage` for the boards that follow. The
  // key notices another file and switched sets; a name the cache does not know (a token added or
  // renamed since) reads the catalogue again, once; five minutes bound whatever else changed.
  const catKey = [penpot.currentFile ? penpot.currentFile.id : '', ...cat.sets.map(x => `${x.name}:${x.active}`)].join('|');
  const readDefs = () => {
    const map = new Map();
    for (const set of cat.sets) for (const t of set.tokens) {
      if (!map.has(t.name)) map.set(t.name, { sets: [], type: t.type });
      map.get(t.name).sets.push(set.name);
    }
    storage.atomicAuditTokens = { v: 1, key: catKey, at: Date.now(), map };
    return map;
  };
  const kept = storage.atomicAuditTokens;
  let fresh = !(kept && kept.v === 1 && kept.key === catKey && Date.now() - kept.at < 300000);
  let defs = fresh ? readDefs() : kept.map;
  // Which sets each theme switches on.
  const themeSets = themes.map(th => ({ name: `${th.group}/${th.name}`, sets: new Set((th.activeSets || []).map(x => x.name)) }));
  // Sets no theme manages but that are switched on count as on in every theme.
  const themed = new Set(themeSets.flatMap(th => [...th.sets]));
  const alwaysOn = new Set(cat.sets.filter(x => x.active && !themed.has(x.name)).map(x => x.name));
  const PRIMITIVE_SET = /(^|\/)(base|core|primitive|primitives|global|palette|ref|reference)(\/|$)/i;
  const bound = new Map(); // token name -> first shape bound to it

  const nonZero = v => typeof v === 'number' && Math.abs(v) > 0.01;
  walk(scope, s => {
    if (isCopyRoot(s) && s !== scope) return false;
    const t = s.tokens || {};
    for (const name of Object.values(t)) if (!bound.has(name)) bound.set(name, s);

    // 6a. raw-spacing: layout gaps and paddings without a token.
    const lay = s.flex || s.grid;
    if (lay) {
      const spacing = { rowGap: lay.rowGap, columnGap: lay.columnGap, paddingTop: lay.topPadding,
        paddingRight: lay.rightPadding, paddingBottom: lay.bottomPadding, paddingLeft: lay.leftPadding };
      const raw = Object.entries(spacing).filter(([k, v]) => nonZero(v) && !t[k]).map(([k, v]) => `${k} ${v}`);
      if (raw.length) add('raw-spacing', s, raw.join(', '));
    }
    // 6b. raw-radius: a corner radius without a token.
    if (!isChrome(s) && s.type !== 'text' && s.type !== 'path' && nonZero(s.borderRadius) && !Object.keys(t).some(k => k.startsWith('borderRadius'))) {
      add('raw-radius', s, String(s.borderRadius));
    }
    // 6c. raw-type: text with neither a typography token nor a font-size token.
    if (s.type === 'text' && !t.typography && !t.fontSize) add('raw-type', s, `${s.fontFamily} ${s.fontSize}/${s.fontWeight}`);
    // 6d. raw-opacity: a shape made translucent without an opacity token.
    if (typeof s.opacity === 'number' && s.opacity < 0.999 && !t.opacity) add('raw-opacity', s, String(s.opacity));
  });

  for (const [name, shape] of bound) {
    if (!defs.has(name) && !fresh) { defs = readDefs(); fresh = true; }
    const def = defs.get(name);
    const sets = def ? def.sets : [];
    // 6e. missing-token: bound to a name no set defines (renamed or deleted token).
    if (!sets.length) { add('missing-token', shape, name); continue; }
    // 6f. theme-gap: some theme switches on none of the sets that define the token, so the value
    //     does not resolve there.
    const gaps = sets.some(n => alwaysOn.has(n)) ? []
      : themeSets.filter(th => !sets.some(n => th.sets.has(n))).map(th => th.name);
    if (themeSets.length && gaps.length) add('theme-gap', shape, `${name} undefined in theme ${gaps.join(', ')}`);
    // 6g. primitive-binding: a colour bound straight to a primitive/base set. It will not follow a
    //     theme switch; bind a semantic token that references it instead.
    if (def.type === 'color' && sets.every(n => PRIMITIVE_SET.test(n)) && themeSets.length > 1) {
      add('primitive-binding', shape, `${name} (set ${sets.join(', ')})`);
    }
  }
}

// 7. Geometry: overflow, clipped, text-overlap. What a screenshot review finds, read from the
// boxes instead. Looks inside copies too: a longer text in a copy is where layouts break.
//   overflow      a flex board whose content does not fit it (a fixed height below what the
//                 children need), or a text that needs clearly more room than its fixed box
//   clipped       a text cut by the board that clips it, or any shape that lies entirely outside
//                 that board and is therefore invisible
//   text-overlap  two visible texts on top of each other, with nothing painted between them
// Content that scrolls past an edge is the one overflow that is designed, and it is skipped with
// everything inside it: a column that fills the height it is given and holds more than fits, and any
// board named after what it does (scroll, carousel, viewport, marquee, ticker). A row is never
// assumed to scroll; name it. Differences up to 4 px are below what a reviewer calls a defect.
if (OPTS.geometry) {
  const SCROLLS = /scroll|carousel|viewport|marquee|ticker/i;
  const SLACK = 4;
  const box = s => { const b = s.bounds || s; return { x: b.x, y: b.y, w: b.width, h: b.height }; };
  const shown = s => s.hidden !== true && s.visible !== false && s.opacity !== 0;
  const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const filled = s => Array.isArray(s.fills) && s.fills.length > 0;
  const covers = (a, b) => a.x <= b.x + 0.5 && a.y <= b.y + 0.5 && a.x + a.w >= b.x + b.w - 0.5 && a.y + a.h >= b.y + b.h - 0.5;
  const apart = (a, b) => a.x > b.x + b.w + 0.5 || a.x + a.w < b.x - 0.5 || a.y > b.y + b.h + 0.5 || a.y + a.h < b.y - 0.5;
  const texts = [], paints = [], boxes = new Map();
  const visit = (s, clip, path) => {
    if (!shown(s)) return;
    const b = box(s);
    if (clip && s !== scope) {
      const c = box(clip);
      const area = b.w * b.h;
      if (area > 1 ? overlap(b, c) < 1 : apart(b, c)) {
        add('clipped', s, `entirely outside "${clip.name}", which clips its content`);
        return;                                         // its children are outside as well
      }
      const beyond = Math.max(c.x - b.x, b.x + b.w - (c.x + c.w), c.y - b.y, b.y + b.h - (c.y + c.h));
      if (s.type === 'text' && beyond > SLACK) add('clipped', s, `${Math.round(100 - 100 * overlap(b, c) / area)} % cut off by "${clip.name}"`);
    }
    boxes.set(s.id, b);
    if (s.type !== 'text' && filled(s) && b.w * b.h > 1) paints.push({ id: s.id, b, parent: s.parent ? s.parent.id : null });
    if (s.type === 'text') {
      texts.push({ s, b, path });
      const tb = s.textBounds;
      if (tb && s.growType === 'fixed' && tb.height > b.h * 1.35 + 1) add('overflow', s, `text needs ${Math.round(tb.height)} px, its fixed box is ${Math.round(b.h)} px high`);
    }
    // Below a scrolling board, or one already reported as too small, the cut content is the same
    // fact once more: its children are not checked against it.
    let settled = SCROLLS.test(s.name);
    if (s.flex && !settled) {
      const flow = kids(s).filter(k => shown(k) && !(k.layoutChild && k.layoutChild.absolute)).map(box);
      if (flow.length) {
        const dx = Math.max(Math.max(...flow.map(k => k.x + k.w)) - (b.x + b.w), b.x - Math.min(...flow.map(k => k.x)));
        const dy = Math.max(Math.max(...flow.map(k => k.y + k.h)) - (b.y + b.h), b.y - Math.min(...flow.map(k => k.y)));
        const scrolls = dy > SLACK && String(s.flex.dir).startsWith('column') && s.flex.verticalSizing === 'fill';
        const over = scrolls ? '' : [dx > SLACK ? `${Math.round(dx)} px wider` : '', dy > SLACK ? `${Math.round(dy)} px higher` : ''].filter(Boolean).join(' and ');
        if (scrolls) settled = true;
        if (over) {
          add('overflow', s, `content is ${over} than the board (sizing ${s.flex.horizontalSizing || 'fix'}/${s.flex.verticalSizing || 'fix'})`);
          settled = true;
        }
      }
    }
    const nextClip = settled ? null : s.type === 'board' && s.clipContent === true ? s : clip;
    if (!kids(s).length) return;
    const inner = new Set(path); inner.add(s.id);
    for (const c of kids(s)) visit(c, nextClip, inner);
  };
  visit(scope, null, new Set());
  // Two texts lie on top of each other when nothing is painted between them. Without a reliable
  // paint order, anything painted that covers the place where they meet counts as lying between
  // them (a sheet above a list, a card above a caption) — unless it is the ground both stand on:
  // an ancestor of both, or a background shape laid across one.
  const ground = (p, a, c) => (a.path.has(p.id) && c.path.has(p.id)) ||
    (p.parent && a.path.has(p.parent) && c.path.has(p.parent) && overlap(p.b, boxes.get(p.parent)) >= 0.9 * boxes.get(p.parent).w * boxes.get(p.parent).h);
  if (texts.length <= 400) for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], c = texts[j];
    if (overlap(a.b, c.b) <= 0.2 * Math.min(a.b.w * a.b.h, c.b.w * c.b.h)) continue;
    const x = Math.max(a.b.x, c.b.x), y = Math.max(a.b.y, c.b.y);
    const meet = { x, y, w: Math.min(a.b.x + a.b.w, c.b.x + c.b.w) - x, h: Math.min(a.b.y + a.b.h, c.b.y + c.b.h) - y };
    if (!paints.some(p => covers(p.b, meet) && !ground(p, a, c))) add('text-overlap', a.s, `overlaps the text "${c.s.name}"`);
  }
}

const counts = {};
for (const f of findings) counts[f.rule] = (counts[f.rule] || 0) + 1;
return { audit: 'atomic-audit', scope: scope.name, page: page.name, counts, findings: findings.slice(0, OPTS.maxFindings) };
