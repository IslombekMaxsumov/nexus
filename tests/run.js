const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const store = {};
const ctx = {
  console, Math, JSON, Date,
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
};
vm.createContext(ctx);
for (const f of ['util', 'i18n', 'config', 'world', 'sim', 'events', 'speech', 'show']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
}
vm.runInContext('Object.assign(globalThis, { U, I18N, t, CFG, BUILDINGS, World, Sim, Events, cityName, SPEECH, Scenario })', ctx);
const { I18N, World, Sim, Events, SPEECH, Scenario, CFG } = ctx;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ok   ${name}`); } catch (e) { failed++; console.log(`  FAIL ${name}\n       ${e.message}`); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

function run(s, days, choose = (ev, d) => 0) {
  const seen = [];
  for (let i = 0; i < days; i++) {
    const r = Sim.advanceDay(s);
    const ev = Events.check(s, r.stats);
    if (ev) {
      seen.push(ev.id);
      const def = Events.DEFS[ev.id];
      let c = choose(ev, def) % def.choices.length;
      if (def.choices[c].cost && s.money < def.choices[c].cost) c = def.choices.findIndex((x) => !x.cost || s.money >= x.cost);
      Events.resolve(s, c);
    }
    sane(s);
  }
  return seen;
}

function sane(s) {
  const st = Sim.analyze(s);
  for (const k of ['powerCap', 'waterCap', 'powerDemand', 'waterDemand', 'income', 'expenses', 'happinessTarget', 'employment']) {
    assert(Number.isFinite(st[k]), `${k} is not finite on day ${s.day}`);
    assert(st[k] >= 0, `${k} is negative on day ${s.day}: ${st[k]}`);
  }
  assert(Number.isFinite(s.money), `money not finite on day ${s.day}`);
  assert(Number.isInteger(s.pop) && s.pop >= 0, `population invalid on day ${s.day}: ${s.pop}`);
  assert(s.happiness >= 0 && s.happiness <= 100, `happiness out of range on day ${s.day}`);
  assert(st.employment <= 1.0001, `employment above 100% on day ${s.day}`);
}

const BUILDINGS_KEYS = vm.runInContext('BUILDINGS', ctx);

console.log('Translations');
test('every language has every key', () => {
  const { en, ru, uz } = I18N.dict;
  for (const [name, d] of [['ru', ru], ['uz', uz]]) {
    const missing = Object.keys(en).filter((k) => !(k in d));
    const extra = Object.keys(d).filter((k) => !(k in en));
    assert(!missing.length, `${name} missing: ${missing.join(', ')}`);
    assert(!extra.length, `${name} has unknown keys: ${extra.join(', ')}`);
  }
});
test('placeholders match across languages', () => {
  const { en, ru, uz } = I18N.dict;
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  const bad = [];
  for (const k of Object.keys(en)) for (const [n, d] of [['ru', ru], ['uz', uz]]) {
    const a = new Set(en[k].match(/\{\w+\}/g) || []), b = new Set(d[k].match(/\{\w+\}/g) || []);
    if ([...a].some((x) => !b.has(x)) || [...b].some((x) => !a.has(x))) bad.push(`${n}:${k}`);
  }
  assert(!bad.length, `mismatched placeholders: ${bad.join(', ')}`);
});
test('every key used in source exists', () => {
  const src = ['ui.js', 'main.js', 'coach.js', 'events.js', 'sim.js', 'world.js', 'config.js', 'show.js', 'presenter.js'].map((f) => fs.readFileSync(path.join(root, 'js', f), 'utf8')).join('\n')
    + fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const keys = new Set();
  for (const m of src.matchAll(/\bt\('([a-z][\w.-]*)'/g)) keys.add(m[1]);
  for (const m of src.matchAll(/data-i18n(?:-tip|-title)?="([\w.-]+)"/g)) keys.add(m[1]);
  for (const m of src.matchAll(/key: '([\w.]+)'/g)) if (m[1].includes('.')) keys.add(m[1]);
  for (const m of src.matchAll(/reason: '(r\.\w+)'/g)) keys.add(m[1]);
  for (const m of src.matchAll(/'(sh\.[a-z][\w.]*[a-z])'/g)) keys.add(m[1]);
  for (let i = 1; i <= 6; i++) keys.add(`sh.ch${i}`);
  for (const p of ['cf.showRestart', 'cf.showExit']) for (const x of ['title', 'text', 'yes']) keys.add(`${p}.${x}`);
  const missing = [...keys].filter((k) => !(k in I18N.dict.en));
  assert(!missing.length, `missing keys: ${missing.join(', ')}`);
});
test('dynamic event, building and modifier keys exist', () => {
  const en = I18N.dict.en;
  const missing = [];
  for (const [id, d] of Object.entries(Events.DEFS)) {
    for (const k of ['title', 'text']) if (!en[`ev.${id}.${k}`]) missing.push(`ev.${id}.${k}`);
    d.choices.forEach((_, i) => { if (!en[`ev.${id}.c${i}`]) missing.push(`ev.${id}.c${i}`); if (!en[`ev.${id}.d${i}`]) missing.push(`ev.${id}.d${i}`); });
    if (!en[`tag.${d.tag}`]) missing.push(`tag.${d.tag}`);
  }
  for (const type of Object.keys(BUILDINGS_KEYS)) for (const s of ['', '.tip', '.desc', '.place']) if (!en[`b.${type}${s}`]) missing.push(`b.${type}${s}`);
  const s = World.createDemo();
  for (const id of Object.keys(Events.DEFS)) {
    Events.DEFS[id].choices.forEach((c, i) => {
      const before = s.modifiers.length;
      s.money = 99999;
      s.pendingEvent = { id, params: {}, day: s.day };
      Events.resolve(s, i);
    });
  }
  for (const m of s.modifiers) if (!en[`mod.${m.key}`]) missing.push(`mod.${m.key}`);
  assert(!missing.length, `missing: ${missing.join(', ')}`);
});
test('language switching changes text and persists', () => {
  I18N.set('ru');
  assert(I18N.t('stat.pop') === 'Население', 'Russian text not returned');
  assert(store['nexus.lang'] === 'ru', 'language not stored');
  I18N.set('en');
  assert(I18N.t('stat.pop') === 'Population', 'English text not returned');
  I18N.set('uz');
  assert(I18N.t('stat.pop') === 'Aholi', 'Uzbek text not returned');
});

console.log('Simulation');
test('demo starts in a sensible state', () => {
  const s = World.createDemo();
  const st = Sim.analyze(s);
  assert(s.day === 6 && s.pop === 230, 'unexpected demo start');
  assert(st.inactive === 0, `${st.inactive} demo buildings lack road access`);
  assert(st.pr === 1 && st.wr === 1, 'demo starts with a shortage');
  assert(st.powerDemand / st.powerCap > 0.85, 'demo power is not close to its limit');
});
test('demo raises a power shortage within 6 days', () => {
  const s = World.createDemo();
  const seen = run(s, 6);
  assert(seen.includes('power'), `events seen: ${seen.join(', ') || 'none'}`);
});
test('events keep at least two quiet days between them', () => {
  const s = World.createDemo();
  const days = [];
  for (let i = 0; i < 40; i++) {
    const r = Sim.advanceDay(s);
    const ev = Events.check(s, r.stats);
    if (ev) { days.push(s.day); Events.resolve(s, Events.DEFS[ev.id].choices.length - 1); }
  }
  for (let i = 1; i < days.length; i++) assert(days[i] - days[i - 1] >= 3, `events too close together: ${days.join(', ')}`);
});
test('120 demo days stay within sensible limits for every choice style', () => {
  for (let style = 0; style < 3; style++) run(World.createDemo(), 120, () => style);
});
test('demo shows several different kinds of events in 30 days', () => {
  const seen = new Set(run(World.createDemo(), 30, (ev, d) => 0));
  assert(seen.size >= 4, `only ${seen.size} kinds: ${[...seen].join(', ')}`);
});
test('different seeds produce different event sequences', () => {
  const seqs = new Set();
  for (const seed of [11, 23, 57, 91]) {
    const s = World.createFresh(seed);
    s.buildings.length = 0; World.deserialize(World.serialize(s));
    const demo = World.createDemo();
    demo.seed = seed;
    seqs.add(run(demo, 40).join(','));
  }
  assert(seqs.size >= 2, 'all seeds gave the same sequence');
});
test('a city losing money receives a budget decision', () => {
  const s = World.createDemo();
  s.money = 900;
  s.modifiers.push({ id: 'drain', key: 'loan', days: 30, fx: { dailyCost: 220 } });
  const seen = run(s, 20, (ev) => (ev.id === 'budget' ? 2 : 0));
  assert(seen.includes('budget'), `no budget event: ${seen.join(', ')}`);
  assert(Number.isFinite(s.money), 'money became invalid');
});
test('temporary effects expire and permanent ones remain', () => {
  const s = World.createDemo();
  s.modifiers.push({ id: 'a', key: 'calm', days: 2, fx: { happiness: 3 } }, { id: 'b', key: 'wells', days: null, fx: { waterCap: 25 } });
  for (let i = 0; i < 3; i++) Sim.advanceDay(s);
  assert(!s.modifiers.some((m) => m.id === 'a'), 'temporary effect did not expire');
  assert(s.modifiers.some((m) => m.id === 'b'), 'permanent effect was removed');
});
test('effects change the simulation', () => {
  const s = World.createDemo();
  const base = Sim.analyze(s);
  s.modifiers.push({ id: 'x', key: 'solarTech', days: null, fx: { solarMult: 1.3, commerceMult: 1.5, waterCap: 25 } });
  const st = Sim.analyze(s);
  assert(st.powerCap > base.powerCap, 'solar upgrade did not raise capacity');
  assert(st.commerceIncome > base.commerceIncome, 'commerce multiplier had no effect');
  assert(st.waterCap === base.waterCap + 25, 'water capacity bonus missing');
});
test('history records charts data every day', () => {
  const s = World.createDemo();
  run(s, 10);
  const h = s.history;
  assert(h.length === 10, `history has ${h.length} entries`);
  for (const k of ['pop', 'money', 'happiness', 'pd', 'pc', 'wd', 'wc']) assert(h.every((e) => Number.isFinite(e[k])), `history field ${k} missing`);
  assert(h[h.length - 1].day === s.day, 'history is not up to date');
});
test('save and load keep the city intact', () => {
  const s = World.createDemo();
  run(s, 5);
  const copy = World.deserialize(World.serialize(s));
  assert(copy.day === s.day && copy.pop === s.pop && copy.buildings.length === s.buildings.length, 'state changed after reload');
  assert(Sim.analyze(copy).powerCap === Sim.analyze(s).powerCap, 'derived stats changed after reload');
});

console.log('Guided presentation');
test('speech script has six complete Uzbek chapters of about five to six minutes', () => {
  const ch = SPEECH.chapters;
  assert(ch.length === 6 && Scenario.count === 6, 'expected six chapters');
  for (const c of ch) {
    assert(c.title && c.paras.length >= 3 && c.short && c.screen && c.demos && c.advance, `chapter ${c.id} is incomplete`);
    const all = [c.title, ...c.paras, c.short, c.screen, c.demos, c.advance].join(' ');
    assert(!/['`]/.test(all), `chapter ${c.id} uses a straight apostrophe instead of ‘ or ’`);
    assert(!/[Ѐ-ӿ]/.test(all), `chapter ${c.id} contains Cyrillic text`);
  }
  assert(SPEECH.total >= 270 && SPEECH.total <= 390, `estimated length ${SPEECH.total}s`);
});
test('every demonstration step is anchored inside its chapter speech', () => {
  for (let n = 0; n < 6; n++) {
    const c = SPEECH.chapters[n];
    for (const st of Scenario.CH[n]) {
      assert(c.paras[st.p], `chapter ${n + 1} step points at missing paragraph ${st.p}`);
      if (st.w) assert(c.paras[st.p].indexOf(st.w) > 0, `chapter ${n + 1}: word "${st.w}" not found`);
    }
    const steps = Scenario.compile(n);
    assert(steps.every((s, i) => i === 0 || s.time >= steps[i - 1].time), 'steps out of order');
    assert(steps[steps.length - 1].time <= c.dur, `chapter ${n + 1} demonstration outlasts its speech`);
  }
});
test('the speech matches the demonstration city', () => {
  const s = Scenario.build(0);
  const n = (type) => s.buildings.filter((b) => b.type === type).length;
  assert(s.pop === 230 && SPEECH.chapters[1].paras[0].includes('230'), 'population quoted in speech differs');
  assert(n('coal') === 1 && n('solar') === 1 && n('pump') === 1 && n('tower') === 1 && n('park') > 0, 'speech describes buildings the city does not have');
});
test('presentation scenario is identical every time it is rebuilt', () => {
  for (let n = 0; n <= 6; n++) {
    const a = World.serialize(Scenario.build(n)), b = World.serialize(Scenario.build(n));
    assert(a === b, `chapter ${n} state differs between runs`);
  }
});
test('scenario shows growth, a real shortage, one event and a real recovery', () => {
  const at = (n) => { const s = Scenario.build(n); return { s, st: Sim.analyze(s) }; };
  const c3 = at(3), c4 = at(4), c5 = at(5);
  assert(c3.s.pop > 230 && c3.st.powerDemand <= c3.st.powerCap && c3.st.powerDemand / c3.st.powerCap > 0.95, 'chapter 3 should end with the grid nearly full');
  assert(c4.st.powerDemand > c4.st.powerCap, 'chapter 4 should end with a power shortage');
  assert(c4.s.pendingEvent && c4.s.pendingEvent.id === 'power', 'chapter 4 should end with the power event waiting');
  assert(c4.st.waterCap < c3.st.waterCap, 'power shortage should reduce water capacity');
  assert(!c5.s.pendingEvent && c5.st.powerCap > c5.st.powerDemand, 'decision should end the shortage');
  assert(c5.st.waterCap >= c3.st.waterCap, 'water should recover once power returns');
  assert(c5.s.buildings.filter((b) => b.type === 'solar').length === 2, 'solar farm was not built');
  assert(c5.s.decisions === 1 && c5.s.money < c4.s.money, 'decision and construction should cost money');
  const evs = Scenario.build(6).log.filter((e) => e.k === 'n.event').map((e) => e.p.ev);
  assert(evs.length === 1 && evs[0] === 'power', `unexpected events: ${evs.join(', ')}`);
});
test('presentation never touches the saved city', () => {
  store[CFG.saveKey] = 'saved-city';
  for (let i = 0; i < 3; i++) Scenario.build(6);
  assert(store[CFG.saveKey] === 'saved-city', 'saved city was changed');
  delete store[CFG.saveKey];
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
