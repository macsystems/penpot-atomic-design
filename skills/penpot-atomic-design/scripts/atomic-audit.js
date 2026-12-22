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
const OPTS = { lookalikes: false, tokens: true, maxFindings: 60 };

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

// 5. scaled-copy / unscaled-stroke: a copy resized against its main (typically an icon put into a
// smaller slot). Its content must follow the resize, and so must its stroke widths — Penpot scales
// neither on its own when a copy is resized through the API.
const firstStroked = x => {
  let hit = null;
  walk(x, y => { if (hit) return false; if (y.type !== 'board' && (y.strokes || []).length) { hit = y; return false; } });
  return hit;
};
walk(scope, s => {
  if (!isCopyRoot(s) || s.type !== 'board') return;
  const main = s.component() && s.component().mainInstance();
  if (!main || !main.width) return;
  const f = s.width / main.width;
  if (Math.abs(f - 1) < 0.05) return;
  const child = kids(s)[0], mainChild = kids(main)[0];
  if (child && mainChild && kids(s).length === 1 && Math.abs(child.width - mainChild.width) < 1) {
    add('scaled-copy', s, `copy ${Math.round(s.width)} px of a ${Math.round(main.width)} px main, content stayed ${Math.round(child.width)} px`);
    return;
  }
  const a = firstStroked(s), b = firstStroked(main);
  const wa = a && a.strokes[0].strokeWidth, wb = b && b.strokes[0].strokeWidth;
  if (wa && wb && Math.abs(wa - wb) < 0.01) {
    add('unscaled-stroke', s, `copy at ${Math.round(f * 100)} % of its main, stroke still ${wb}`);
  }
});

// 6. Token checks — a component is only customisable through what is bound to tokens.
//    Values of copies come from their main; copies are skipped so each finding appears once.
if (OPTS.tokens) {
  const cat = penpot.library.local.tokens;
  const themes = cat.themes || [];
  // Which sets define a token name, and which sets each theme switches on.
  const setsOf = new Map();
  for (const set of cat.sets) for (const t of set.tokens) {
    if (!setsOf.has(t.name)) setsOf.set(t.name, []);
    setsOf.get(t.name).push(set.name);
  }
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
    const sets = setsOf.get(name) || [];
    // 6e. missing-token: bound to a name no set defines (renamed or deleted token).
    if (!sets.length) { add('missing-token', shape, name); continue; }
    // 6f. theme-gap: some theme switches on none of the sets that define the token, so the value
    //     does not resolve there.
    const gaps = sets.some(n => alwaysOn.has(n)) ? []
      : themeSets.filter(th => !sets.some(n => th.sets.has(n))).map(th => th.name);
    if (themeSets.length && gaps.length) add('theme-gap', shape, `${name} undefined in theme ${gaps.join(', ')}`);
    // 6g. primitive-binding: a colour bound straight to a primitive/base set. It will not follow a
    //     theme switch; bind a semantic token that references it instead.
    const tok = penpotUtils.findTokenByName(name);
    if (tok && tok.type === 'color' && sets.every(n => PRIMITIVE_SET.test(n)) && themeSets.length > 1) {
      add('primitive-binding', shape, `${name} (set ${sets.join(', ')})`);
    }
  }
}

const counts = {};
for (const f of findings) counts[f.rule] = (counts[f.rule] || 0) + 1;
return { audit: 'atomic-audit', scope: scope.name, page: page.name, counts, findings: findings.slice(0, OPTS.maxFindings) };
