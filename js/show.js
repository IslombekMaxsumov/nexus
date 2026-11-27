const Scenario = (() => {
  function log(s, k, p, kind = 'info') {
    s.log = s.log || [];
    s.log.push({ d: s.day, k, p: p || null, kind });
    while (s.log.length > CFG.logLength) s.log.shift();
  }

  function mark(s) {
    const st = Sim.analyze(s);
    s.start = { day: s.day, pop: s.pop, money: Math.round(s.money), happiness: Math.round(s.happiness), built: s.buildings.filter((b) => b.type !== 'road').length, decisions: s.decisions || 0, levelUps: s.levelUps || 0, milestones: [...s.milestones], pc: st.powerCap, wc: st.waterCap };
  }

  function site(s, type) {
    const anchor = s.buildings.find((b) => b.type === 'coal') || { x: CFG.N / 2, y: CFG.N / 2 };
    let best = null, bd = Infinity;
    for (let y = 0; y < CFG.N; y++) for (let x = 0; x < CFG.N; x++) {
      const c = World.check(s, type, x, y, false);
      if (!c.ok || c.warn) continue;
      const d = (x - anchor.x) ** 2 + (y - anchor.y) ** 2;
      if (d < bd) { bd = d; best = { x, y }; }
    }
    return best;
  }

  const SIM = {
    day(s) {
      const r = Sim.advanceDay(s);
      for (const n of r.notices) log(s, n.key, n.p, n.kind);
      return r;
    },
    event(s, id) {
      const ev = Events.raise(s, id, Sim.analyze(s));
      if (ev) {
        const tone = Events.DEFS[id].tone;
        log(s, 'n.event', { ev: id }, tone === 'good' ? 'good' : tone === 'bad' ? 'bad' : 'warn');
      }
      return ev;
    },
    choose(s, i) {
      const r = Events.resolve(s, i);
      if (r) log(s, 'n.choice', { ev: r.ev, choice: r.choice }, 'info');
      return r;
    },
    build(s, type) {
      const p = site(s, type);
      const r = p && World.place(s, type, p.x, p.y, false);
      if (r) log(s, 'n.built', { bt: type }, 'good');
      return r ? r.b : null;
    },
  };

  const CH = [
    [
      { p: 0, do: [['cine', true], ['title', 'open'], ['wide']], l: 'sh.d.title' },
      { p: 2, do: [['title', null], ['glide']], l: 'sh.d.city' },
      { p: 4, w: 'Ekranda', do: [['call', 'live']], l: 'sh.d.live' },
    ],
    [
      { p: 0, do: [['cine', true], ['glide'], ['call', 'city']], l: 'sh.d.overview' },
      { p: 2, do: [['tiles', ['residential', 'commercial']], ['call', 'homes']], l: 'sh.d.homes' },
      { p: 3, do: [['tiles', ['coal', 'solar']], ['call', 'power']], l: 'sh.d.power' },
      { p: 4, do: [['tiles', ['pump', 'tower', 'park']], ['call', 'water']], l: 'sh.d.water' },
      { p: 5, do: [['tiles', null], ['call', null], ['cine', false], ['reveal']], l: 'sh.d.kpis' },
    ],
    [
      { p: 0, do: [['cine', false], ['spot', ['pop'], ['pop']]], l: 'sh.d.growth' },
      { p: 0, o: 2.5, do: [['day']], l: 'sh.d.day' },
      { p: 1, o: 2, do: [['day']], l: 'sh.d.day' },
      { p: 2, do: [['spot', ['pop', 'power'], ['pop', 'power']], ['call', 'growth']], l: 'sh.d.growth' },
      { p: 3, do: [['spot', ['power', 'water'], ['power', 'water']], ['tiles', ['pump', 'tower', 'coal']], ['call', 'links']], l: 'sh.d.links' },
      { p: 4, w: 'Demak', do: [['day']], l: 'sh.d.day' },
      { p: 5, do: [['tiles', null], ['spot', ['power', 'jobs', 'happy'], ['power']]], l: 'sh.d.load' },
      { p: 6, do: [['call', 'load']], l: 'sh.d.load' },
    ],
    [
      { p: 0, do: [['cine', false], ['call', null], ['spot', ['power'], ['power']]], l: 'sh.d.load' },
      { p: 0, o: 0.5, do: [['day']], l: 'sh.d.day' },
      { p: 1, do: [['spot', ['power', 'water'], ['power', 'water']], ['call', 'short']], l: 'sh.d.short' },
      { p: 2, do: [['tiles', ['coal', 'solar', 'pump', 'tower']], ['day']], l: 'sh.d.short' },
      { p: 3, do: [['day']], l: 'sh.d.day' },
      { p: 4, do: [['call', null], ['tiles', null], ['event', 'power']], l: 'sh.d.event' },
    ],
    [
      { p: 0, do: [['cine', false], ['spot', ['power'], ['power']], ['open']], l: 'sh.d.event' },
      { p: 2, do: [['pick', 0]], l: 'sh.d.option', lp: { n: 1 } },
      { p: 3, do: [['pick', 1]], l: 'sh.d.option', lp: { n: 2 } },
      { p: 4, do: [['pick', 2]], l: 'sh.d.option', lp: { n: 3 } },
      { p: 5, do: [['pick', 0]], l: 'sh.d.option', lp: { n: 1 } },
      { p: 5, o: 1.8, do: [['choose', 0], ['call', 'choice'], ['spot', ['power', 'water', 'money'], ['power', 'water']]], l: 'sh.d.choose' },
      { p: 6, w: 'qaytgach', do: [['day']], l: 'sh.d.day' },
      { p: 7, do: [['day']], l: 'sh.d.day' },
      { p: 8, do: [['build', 'solar'], ['call', 'solar'], ['spot', ['power', 'money'], ['power']]], l: 'sh.d.build' },
      { p: 8, w: 'Bu', do: [['day']], l: 'sh.d.day' },
      { p: 9, do: [['day'], ['tiles', null], ['call', 'result'], ['spot', ['power', 'water', 'happy', 'money'], ['power', 'water']]], l: 'sh.d.result' },
    ],
    [
      { p: 0, do: [['call', null], ['tiles', null], ['spot', null, null], ['cine', true], ['glide'], ['final', true]], l: 'sh.d.final' },
      { p: 7, w: 'E’tiboringiz', do: [['final', false], ['title', 'end']], l: 'sh.d.thanks' },
    ],
  ];

  function compile(n) {
    return CH[n].map((st, i) => ({ ...st, i, time: SPEECH.at(n, st.p, st.w) + (st.o || 0) })).sort((a, b) => a.time - b.time || a.i - b.i);
  }

  function start() {
    const s = World.createDemo();
    mark(s);
    if (!s.history.length) Sim.record(s, Sim.analyze(s));
    return s;
  }

  function runSim(s, step) {
    let out = null;
    for (const [a, v] of step.do) if (SIM[a]) out = SIM[a](s, v) || out;
    return out;
  }

  function build(n) {
    const s = start();
    for (let k = 0; k < n; k++) for (const step of compile(k)) runSim(s, step);
    return s;
  }

  const isSim = (step) => step.do.some(([a]) => SIM[a]);

  return { CH, SIM, compile, build, start, runSim, isSim, site, count: CH.length };
})();

const Show = (() => {
  const N = Scenario.count;
  const SKY = [
    [[0, 0.02], [1, 0.17]],
    [[0, 0.17], [1, 0.2]],
    [[0, 0.2], [1, 0.4]],
    [[0, 0.42], [0.2, 0.62], [1, 0.67]],
    [[0, 0.67], ['choose', 0.7], ['build', 0.93], [1, 1.04]],
    [[0, 1.17], [1, 1.2]],
  ];

  function skyAt() {
    const dur = SPEECH.chapters[ch].dur;
    const keys = SKY[ch].map(([r, v]) => {
      if (typeof r === 'number') return [r * dur, v];
      const st = steps.find((x) => x.do.some(([a]) => a === r));
      return [st ? st.time : dur, v];
    });
    if (time <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
      if (time <= t1) return v0 + (v1 - v0) * (t1 > t0 ? (time - t0) / (t1 - t0) : 1);
    }
    return keys[keys.length - 1][1];
  }
  let game = null;
  let active = false, ch = 0, time = 0, idx = 0, steps = [], paused = false;
  let base = null, label = null, spot = null, tiles = null, call = null, pick = null, title = null, final = false, cine = false, notes = false;
  let win = null, chan = null, sendAt = 0, revealTimer = 0, msgTimer = 0, bound = false;

  const $ = (id) => document.getElementById(id);
  const MW = () => t('u.mw'), M3 = () => t('u.m3');
  const mw = (v) => `${U.num(v)} ${MW()}`;
  const m3 = (v) => `${U.num(v)} ${M3()}`;
  const pc = (v) => `${Math.round(v)}%`;
  const count = (...types) => game.state.buildings.filter((b) => types.includes(b.type)).length;

  function snap() {
    const s = game.state, st = game.stats;
    return { day: s.day, pop: s.pop, money: Math.round(s.money), hap: Math.round(s.happiness), pd: Math.round(st.powerDemand), pc: Math.round(st.powerCap), wd: Math.round(st.waterDemand), wc: Math.round(st.waterCap), emp: Math.round(st.employment * 100) };
  }

  function bind(g) {
    game = g;
    if (bound) return;
    bound = true;
    window.addEventListener('message', (e) => {
      const d = e.data;
      if (!d || d.type !== 'nexus-show') return;
      if (d.kind === 'hello' && e.source) { win = e.source; post(true); }
      if (d.kind === 'cmd') command(d.cmd, d.arg);
    });
    try {
      chan = new BroadcastChannel('nexus-show');
      chan.onmessage = (e) => {
        const d = e.data;
        if (!d || d.type !== 'nexus-show') return;
        if (d.kind === 'hello') post(true);
        if (d.kind === 'cmd') command(d.cmd, d.arg);
      };
    } catch (e) { chan = null; }
    window.addEventListener('resize', () => { if (active) layout(false); });
  }

  function start() {
    active = true;
    ch = -1;
    document.body.classList.add('show');
    Render.cam.ease = 0.22;
    game.playing = false;
    game.load(Scenario.build(0));
    game.inMenu = false;
    UI.hideIntro();
    UI.hideDaily();
    game.setPresenting(true);
    go(0, true);
    openPresenter();
  }

  function stop() {
    if (!active) return;
    clear();
    active = false;
    document.body.classList.remove('show', 'sh-cine', 'sh-reveal');
    $('shNotes').classList.add('hidden');
    notes = false;
    Render.cam.ease = 1;
    Render.sky(null);
    post(true, 'ended');
    game.toTitle();
  }

  function clear() {
    label = spot = tiles = call = pick = title = null;
    final = false;
    game.spotTiles = null;
    clearTimeout(revealTimer);
    document.body.classList.remove('sh-reveal');
  }

  function go(n, force) {
    if (!active) return;
    n = U.clamp(n, 0, N - 1);
    const cont = !force && n === ch + 1 && idx >= steps.length;
    clear();
    UI.hideEvent();
    $('confirm').classList.add('hidden');
    if (!cont) {
      game.load(Scenario.build(n));
      Coach.start(game.state);
      game.state.coach.done = true;
    }
    ch = n;
    time = 0;
    idx = 0;
    paused = false;
    steps = Scenario.compile(n);
    const c0 = steps[0].do.find(([a]) => a === 'cine');
    if (!cont && c0) { cine = c0[1]; document.body.classList.toggle('sh-cine', cine); }
    base = snap();
    if (game.state.pendingEvent) game.openEvent();
    if (!cont) layout(true);
    chapterCard();
    advance();
    paint();
    game.refresh();
    post(true);
  }

  function layout(instant) {
    const narrow = window.innerWidth <= 1500;
    const l = cine ? 0 : narrow ? 330 : 380, r = cine ? 0 : narrow ? 380 : 440;
    const boost = cine ? 1.3 : 1.45;
    if (instant) Render.fit(l, r, 80, boost);
    else Render.fitTo(l, r, 80, boost);
  }

  function chapterCard() {
    const el = $('shChap');
    el.querySelector('em').textContent = String(ch + 1).padStart(2, '0');
    el.querySelector('b').textContent = t(`sh.ch${ch + 1}`);
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }

  function act(a, v, v2) {
    const s = game.state;
    if (a === 'day') {
      const res = Scenario.SIM.day(s);
      game.stats = res.stats;
      for (const b of res.levelUps) { Render.spawn(b); Render.float(b.x + 0.5, b.y + 0.5, lvName(b), '#f3d58a'); }
      Render.invalidate();
      game.lastDay = res;
    } else if (a === 'event') {
      if (Scenario.SIM.event(s, v)) game.openEvent();
    } else if (a === 'open') {
      if (s.pendingEvent) game.openEvent();
    } else if (a === 'choose') {
      pick = null;
      if (Scenario.SIM.choose(s, v)) { UI.hideEvent(); Render.invalidate(); game.stats = Sim.analyze(s); }
    } else if (a === 'build') {
      const b = Scenario.SIM.build(s, v);
      if (b) {
        Render.spawn(b);
        Render.invalidate();
        game.stats = Sim.analyze(s);
        game.spotTiles = [{ x: b.x, y: b.y, n: BUILDINGS[b.type].size }];
        tiles = 'new';
      }
    } else if (a === 'cine') {
      cine = v;
      document.body.classList.toggle('sh-cine', v);
      layout(false);
    } else if (a === 'glide') layout(false);
    else if (a === 'wide') {
      Render.fit(0, 0, 80, 0.95);
    } else if (a === 'title') title = v;
    else if (a === 'tiles') {
      tiles = v;
      game.spotTiles = v ? s.buildings.filter((b) => v.includes(b.type)).map((b) => ({ x: b.x, y: b.y, n: BUILDINGS[b.type].size })) : null;
    } else if (a === 'spot') spot = v ? { k: v, c: v2 || [] } : null;
    else if (a === 'call') call = v;
    else if (a === 'pick') pick = v;
    else if (a === 'final') final = v;
    else if (a === 'reveal') {
      document.body.classList.add('sh-reveal');
      clearTimeout(revealTimer);
      revealTimer = setTimeout(() => document.body.classList.remove('sh-reveal'), 2400);
    }
  }

  function exec(step) {
    for (const [a, v, v2] of step.do) {
      try { act(a, v, v2); } catch (e) { console.error(e); }
    }
    label = { k: step.l, p: step.lp || (step.do.some(([a]) => a === 'day') ? { n: game.state.day } : null) };
  }

  function advance() {
    let ran = false;
    while (idx < steps.length && time >= steps[idx].time) { exec(steps[idx++]); ran = true; }
    if (ran) { paint(); game.refresh(); post(true); }
  }

  function tick(dt) {
    if (!active) return;
    if (!paused) { time += dt; advance(); }
    Render.sky(skyAt());
    const next = steps.slice(idx).find((st) => st.do.some(([a]) => a === 'day'));
    if (next) {
      const prev = steps.slice(0, idx).filter((st) => st.do.some(([a]) => a === 'day')).pop();
      const from = prev ? prev.time : 0;
      UI.dayProgress(U.clamp((time - from) / Math.max(0.1, next.time - from), 0, 1));
    } else UI.dayProgress(0);
    if (pick !== null) document.querySelectorAll('#eventModal .ev-choices button').forEach((b, i) => b.classList.toggle('sh-pick', i === pick));
    if (notes) paintNotes();
    post(false);
  }

  function command(cmd, arg) {
    if (!active) return;
    if (cmd === 'next') { if (ch < N - 1) go(ch + 1); }
    else if (cmd === 'prev') go(ch > 0 ? ch - 1 : 0, true);
    else if (cmd === 'toggle') { paused = !paused; post(true); }
    else if (cmd === 'pause') { paused = true; post(true); }
    else if (cmd === 'resume') { paused = false; post(true); }
    else if (cmd === 'restart') go(0, true);
    else if (cmd === 'goto') go(+arg, true);
    else if (cmd === 'replay') go(ch, true);
    else if (cmd === 'lang') game.setLang(arg);
  }

  function key(e, k) {
    if (!active) return false;
    if (['arrowright', 'pagedown'].includes(k)) command('next');
    else if (['arrowleft', 'pageup'].includes(k)) command('prev');
    else if (k === ' ' || k === 'k') command('toggle');
    else if (/^[1-6]$/.test(k)) command('goto', +k - 1);
    else if (k === 'r') UI.confirmBox('cf.showRestart', () => command('restart'));
    else if (k === 'escape') UI.confirmBox('cf.showExit', stop);
    else if (k === 's') openPresenter();
    else if (k === 'n') { notes = !notes; $('shNotes').classList.toggle('hidden', !notes); if (notes) paintNotes(); }
    else if (k === 'f') { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); }
    else if (k === 'l') { const L = I18N.LANGS; game.setLang(L[(L.indexOf(I18N.lang) + 1) % L.length]); }
    else return true;
    e.preventDefault();
    return true;
  }

  function openPresenter() {
    let w = null;
    try { w = window.open('presenter.html', 'nexus-presenter', 'popup,width=1180,height=820'); } catch (e) { w = null; }
    if (w) { win = w; setTimeout(() => post(true), 600); }
    else message(t('sh.p.blocked'));
  }

  function message(text) {
    const el = $('shMsg');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => el.classList.remove('on'), 6000);
  }

  function state() {
    const s = game.state, st = game.stats;
    return {
      type: 'nexus-show', kind: 'state', ch, n: N, time, dur: SPEECH.chapters[ch].dur, paused, done: idx >= steps.length,
      label, lang: I18N.lang, day: s.day, pending: !!s.pendingEvent, step: idx, steps: steps.length,
      stats: { pop: s.pop, money: Math.round(s.money), hap: Math.round(s.happiness), pd: Math.round(st.powerDemand), pc: Math.round(st.powerCap), wd: Math.round(st.waterDemand), wc: Math.round(st.waterCap) },
    };
  }

  function post(now, kind) {
    const clock = performance.now();
    if (!now && clock - sendAt < 250) return;
    sendAt = clock;
    const msg = kind ? { type: 'nexus-show', kind } : state();
    if (win && !win.closed) { try { win.postMessage(msg, '*'); } catch (e) { win = null; } }
    if (chan) { try { chan.postMessage(msg); } catch (e) { chan = null; } }
  }

  function cmpRow(k, a, b, fmt, up) {
    const d = Math.round(b) - Math.round(a);
    const tone = d === 0 ? '' : (d > 0) === up ? 'pos' : 'neg';
    return `<div class="sh-row"><span>${t(k)}</span><b>${fmt(a)} <i>→</i> ${fmt(b)}</b><em class="${tone}">${d > 0 ? '+' : d < 0 ? '−' : '±'}${fmt(Math.abs(d)).replace(/^−/, '')}</em></div>`;
  }

  const cell = (k, v, tone = '') => `<div class="sh-cell ${tone}"><b>${v}</b><span>${t(k)}</span></div>`;

  function callHtml(id) {
    const s = game.state, st = game.stats, n = snap(), b = base;
    const card = (k, body, cls = '') => `<div class="sh-card ${cls}"><h3>${k}</h3>${body}</div>`;
    const load = st.powerCap ? st.powerDemand / st.powerCap : 0;
    switch (id) {
      case 'live': return `<div class="sh-card cap"><i></i>${t('sh.live')}</div>`;
      case 'city': return card(cityName(s), `<div class="sh-cells">${cell('sh.r.pop', U.num(s.pop))}${cell('sh.r.homes', count('residential'))}${cell('sh.r.shops', count('commercial'))}${cell('sh.r.plants', count('coal', 'solar'))}${cell('sh.r.wsrc', count('pump', 'tower'))}${cell('sh.r.parks', count('park'))}</div>`);
      case 'homes': return card(t('sh.k.homes'), `<div class="sh-cells">${cell('sh.r.homes', count('residential'))}${cell('sh.r.housing', U.num(st.housing))}${cell('sh.r.shops', count('commercial'))}${cell('sh.r.jobs', U.num(st.jobs))}</div>`);
      case 'power': return card(t('sh.k.power'), `<div class="sh-cells">${cell('sh.r.plants', count('coal', 'solar'))}${cell('sh.r.cap', mw(st.powerCap))}${cell('sh.r.demand', mw(st.powerDemand))}${cell('sh.r.load', pc(load * 100), load > 1 ? 'bad' : load > 0.85 ? 'warn' : '')}</div>`);
      case 'water': return card(t('sh.k.water'), `<div class="sh-cells">${cell('sh.r.wsrc', count('pump', 'tower'))}${cell('sh.r.wcap', m3(st.waterCap))}${cell('sh.r.wdemand', m3(st.waterDemand))}${cell('sh.r.parks', count('park'))}</div>`);
      case 'growth': return card(t('sh.k.growth'), `<p class="sh-period">${t('sh.f.period', { a: b.day, b: n.day })}</p>${cmpRow('sh.r.pop', b.pop, n.pop, U.num, true)}${cmpRow('sh.r.demand', b.pd, n.pd, mw, false)}${cmpRow('sh.r.wdemand', b.wd, n.wd, m3, false)}`);
      case 'links': return card(t('sh.k.links'), `<ul class="sh-links">
          <li>${icon('pump')}<span>${t('sh.l.pump', { n: BUILDINGS.pump.needPower, u: MW() })}</span></li>
          <li>${icon('tower')}<span>${t('sh.l.tower', { n: BUILDINGS.tower.needPower, u: MW() })}</span></li>
          <li>${icon('coal')}<span>${t('sh.l.coal', { n: BUILDINGS.coal.needWater, u: M3() })}</span></li>
          <li>${icon('commercial')}<span>${t('sh.l.shops')}</span></li></ul>`);
      case 'load': return card(t('sh.k.load'), `<div class="sh-cells">${cell('sh.r.demand', mw(st.powerDemand))}${cell('sh.r.cap', mw(st.powerCap))}${cell('sh.r.load', pc(load * 100), load > 1 ? 'bad' : load > 0.9 ? 'warn' : '')}</div>`);
      case 'short': return card(t('sh.k.short'), `<p class="sh-period">${t('sh.f.period', { a: b.day, b: n.day })}</p>${cmpRow('sh.r.demand', b.pd, n.pd, mw, false)}${cmpRow('sh.r.cap', b.pc, n.pc, mw, true)}${cmpRow('sh.r.wcap', b.wc, n.wc, m3, true)}${cmpRow('sh.r.wspare', b.wc - b.wd, n.wc - n.wd, m3, true)}`, 'bad');
      case 'choice': return card(t('sh.k.choice'), `<p class="sh-period">${t('ev.power.c0')}</p>${cmpRow('sh.r.cap', b.pc, n.pc, mw, true)}${cmpRow('sh.r.demand', b.pd, n.pd, mw, false)}${cmpRow('sh.r.wcap', b.wc, n.wc, m3, true)}`, 'good');
      case 'solar': return card(t('sh.k.solar'), `<div class="sh-cells">${cell('sh.r.solar', mw(BUILDINGS.solar.power))}${cell('sh.r.cost', U.money(BUILDINGS.solar.cost))}${cell('sh.r.cap', mw(st.powerCap))}${cell('sh.r.money', U.money(s.money))}</div>`, 'good');
      case 'result': return card(t('sh.k.result'), `<p class="sh-period">${t('sh.f.period', { a: b.day, b: n.day })}</p>${cmpRow('sh.r.cap', b.pc, n.pc, mw, true)}${cmpRow('sh.r.wcap', b.wc, n.wc, m3, true)}${cmpRow('sh.r.happy', b.hap, n.hap, pc, true)}${cmpRow('sh.r.money', b.money, n.money, U.money, true)}`, 'good');
      default: return '';
    }
  }

  function finalHtml() {
    const s = game.state, st = game.stats, a = s.start;
    const keep = new Set(['n.event', 'n.choice', 'n.built', 'n.powerShort', 'n.powerOk', 'n.waterShort', 'n.waterOk', 'n.milestone']);
    const moments = (s.log || []).filter((e) => keep.has(e.k)).slice(-6);
    const built = s.buildings.filter((b) => b.type !== 'road').length;
    return `<div class="sh-card big">
      <h3>${t('sh.f.title')}</h3><p class="sh-period">${cityName(s)} · ${t('sh.f.period', { a: a.day, b: s.day })}</p>
      <div class="sh-two"><div>
        ${cmpRow('sh.r.pop', a.pop, s.pop, U.num, true)}
        ${cmpRow('sh.r.cap', a.pc, st.powerCap, mw, true)}
        ${cmpRow('sh.r.wcap', a.wc, st.waterCap, m3, true)}
        ${cmpRow('sh.r.happy', a.happiness, Math.round(s.happiness), pc, true)}
        ${cmpRow('sh.r.money', a.money, Math.round(s.money), U.money, true)}
        ${cmpRow('sh.r.built', a.built, built, U.num, true)}
      </div><div>
        <h4>${t('sh.f.story')}</h4>
        <ol class="chron">${moments.map((e) => `<li class="k-${e.kind}"><span>${t('ch.dayN', { n: e.d })}</span><p>${UI.entryText(e)}</p></li>`).join('')}</ol>
      </div></div></div>`;
  }

  function titleHtml(kind) {
    if (kind === 'open') return `<div class="sh-brand">${UI.LOGO}<h1>NEXUS</h1><p>${t('sh.sub')}</p></div>`;
    return `<div class="sh-brand">${UI.LOGO}<h1>NEXUS</h1><p>${t('sh.f.line')}</p><strong>${t('sh.f.thanks')}</strong></div>`;
  }

  function paint() {
    if (!active) return;
    const tEl = $('shTitle');
    tEl.classList.toggle('on', !!title);
    if (title) tEl.innerHTML = titleHtml(title);
    const c = $('shCall');
    const html = call ? callHtml(call) : '';
    c.classList.toggle('on', !!html);
    if (html) c.innerHTML = html;
    const f = $('shFinal');
    f.classList.toggle('on', final);
    if (final) f.innerHTML = finalHtml();
    const ce = $('shChap');
    ce.querySelector('b').textContent = t(`sh.ch${ch + 1}`);
  }

  function paintNotes() {
    const c = SPEECH.chapters[ch];
    const p = SPEECH.paraAt(ch, time);
    $('shNotes').innerHTML = `<header><b>${String(ch + 1).padStart(2, '0')} · ${c.title}</b><span>${paused ? t('sh.p.paused') : t('sh.p.running')} · ${Math.floor(time)} / ${c.dur} s</span></header>
      ${c.paras.map((x, i) => `<p class="${i === p ? 'on' : i < p ? 'past' : ''}">${x}</p>`).join('')}
      <small>${c.advance}</small>`;
  }

  return {
    bind, start, stop, tick, key, command, paint,
    get active() { return active; },
    spots: () => spot,
    info: () => ({ ch, n: N, paused }),
  };
})();
