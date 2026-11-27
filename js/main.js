const Game = {
  state: null,
  stats: null,
  tool: 'select',
  selected: null,
  hover: null,
  preview: null,
  playing: false,
  speed: 0,
  clock: 0,
  inMenu: true,
  presenting: false,
  pointer: null,
  keys: new Set(),

  init() {
    const canvas = document.getElementById('world');
    Render.init(canvas);
    UI.init(this);
    Coach.init(this);
    Show.bind(this);
    this.bindInput(canvas);
    this.load(World.createDemo());
    Render.fit(400, -220, 0);
    UI.showIntro(!!localStorage.getItem(CFG.saveKey));
    let last = performance.now();
    const loop = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      this.tick(dt);
      Render.frame(this, dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  load(state) {
    this.state = state;
    this.lastDay = null;
    this.selected = null;
    this.preview = null;
    this.tool = 'select';
    this.clock = 0;
    Render.reset();
    Render.fit();
    this.recompute();
  },

  begin(kind) {
    if (kind === 'show') { Show.start(); return; }
    if (kind === 'continue') {
      const s = World.deserialize(localStorage.getItem(CFG.saveKey) || 'null');
      if (!s) { UI.notify('n.loadFail', null, 'bad'); return; }
      this.load(s);
    } else if (kind === 'demo' || kind === 'present') {
      this.load(World.createDemo());
    } else {
      this.load(World.createFresh((Date.now() % 100000) | 0));
    }
    if (kind !== 'continue') Coach.start(this.state);
    if (!this.state.start) this.markStart();
    if (!this.state.history.length) Sim.record(this.state, this.stats);
    this.inMenu = false;
    this.save(false);
    this.playing = false;
    UI.hideIntro();
    UI.hideDaily();
    this.recompute();
    if (this.state.pendingEvent) this.openEvent();
    UI.notify(kind === 'continue' ? 'n.welcomeBack' : 'n.welcome', { city: 1 }, 'good');
    if (kind === 'present') this.setPresenting(true);
  },

  markStart() {
    const s = this.state;
    s.start = { day: s.day, pop: s.pop, money: Math.round(s.money), happiness: Math.round(s.happiness), built: s.buildings.filter((b) => b.type !== 'road').length, decisions: s.decisions || 0, levelUps: s.levelUps || 0, milestones: [...s.milestones] };
  },

  log(key, p, kind = 'info') {
    const s = this.state;
    s.log = s.log || [];
    s.log.push({ d: s.day, k: key, p: p || null, kind });
    while (s.log.length > CFG.logLength) s.log.shift();
  },

  restartDemo() {
    this.playing = false;
    UI.hideEvent();
    UI.hideDaily();
    this.load(World.createDemo());
    Coach.start(this.state);
    this.state.coach.done = this.presenting;
    this.markStart();
    Sim.record(this.state, this.stats);
    this.save(false);
    if (this.presenting) this.fitPresent();
    this.refresh();
  },

  setSpeed(i) {
    this.speed = i;
    this.clock = Math.min(this.clock, CFG.dayMs[i] - 1);
    UI.updateSim();
  },

  setLang(l) {
    if (l === I18N.lang) return;
    I18N.set(l);
    UI.build();
    if (UI.introOpen()) UI.showIntro(!!localStorage.getItem(CFG.saveKey));
    if (this.state && this.state.pendingEvent && !this.inMenu) UI.showEvent(this.state.pendingEvent);
    this.refresh();
    this.updatePreview();
  },

  setPresenting(on) {
    if (this.inMenu) return;
    this.presenting = on;
    document.body.classList.toggle('presenting', on);
    if (on) {
      this.setTool('select');
      this.select(null);
      UI.hideDaily();
      this.fitPresent();
    } else Render.fit();
    this.refresh();
  },

  fitPresent() {
    Render.fit(380, 440, 80, 1.45);
  },

  toTitle() {
    this.playing = false;
    if (this.presenting) this.setPresenting(false);
    this.inMenu = true;
    UI.hideEvent();
    UI.hideDaily();
    this.load(World.createDemo());
    Render.fit(400, -220, 0);
    UI.showIntro(!!localStorage.getItem(CFG.saveKey));
  },

  recompute() {
    this.stats = Sim.analyze(this.state);
    this.refresh();
  },

  refresh() {
    UI.refresh();
    if (Show.active) Show.paint();
    if (this.lastDay && UI.dailyOpen() && !this.presenting) UI.dailyReport(this.lastDay);
    Coach.update();
  },

  restartCoach() {
    if (this.inMenu) return;
    Coach.start(this.state);
    this.setTool('select');
  },

  tick(dt) {
    if (Show.active) { Show.tick(dt); return; }
    const k = this.keys;
    const sp = 520 * dt;
    const dx = (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0);
    const dy = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    if (dx || dy) Render.pan(dx * sp, dy * sp);
    if (this.inMenu || !this.playing || this.state.pendingEvent) { UI.dayProgress(this.playing ? this.clock / CFG.dayMs[this.speed] : 0); return; }
    this.clock += dt * 1000;
    const len = CFG.dayMs[this.speed];
    if (this.clock >= len) { this.clock = 0; this.advanceDay(); }
    UI.dayProgress(this.clock / len);
  },

  advanceDay() {
    if (this.inMenu) return;
    if (this.state.pendingEvent) { this.openEvent(); return; }
    const res = Sim.advanceDay(this.state);
    this.stats = res.stats;
    this.clock = 0;
    for (const b of res.levelUps) {
      Render.spawn(b);
      Render.float(b.x + 0.5, b.y + 0.5, lvName(b), '#f3d58a');
    }
    if (res.levelUps.length) Render.invalidate();
    for (const n of res.notices) {
      this.log(n.key, n.p, n.kind);
      if (!this.presenting) UI.notify(n.key, n.p, n.kind);
    }
    this.lastDay = res;
    if (!this.presenting) UI.dailyReport(res);
    const ev = Events.check(this.state, this.stats);
    if (ev) {
      const tone = Events.DEFS[ev.id].tone;
      this.log('n.event', { ev: ev.id }, tone === 'good' ? 'good' : tone === 'bad' ? 'bad' : 'warn');
      this.openEvent();
    }
    this.save(false);
    this.refresh();
  },

  openEvent() {
    this.playing = false;
    UI.updateSim();
    UI.showEvent(this.state.pendingEvent);
    Coach.update();
  },

  resolveEvent(i) {
    if (Show.active) return;
    const r = Events.resolve(this.state, i);
    if (!r) return;
    UI.hideEvent();
    this.log('n.choice', { ev: r.ev, choice: r.choice }, 'info');
    if (!this.presenting) UI.notify('n.choice', { ev: r.ev, choice: r.choice }, 'info');
    Render.invalidate();
    this.recompute();
    this.save(false);
  },

  togglePlay() {
    if (this.inMenu) return;
    if (this.state.pendingEvent) { this.openEvent(); return; }
    this.playing = !this.playing;
    if (this.presenting) this.refresh();
    else UI.updateSim();
  },

  setTax(v) {
    this.state.taxLevel = v;
    this.recompute();
    this.save(false);
  },

  setTool(t) {
    this.tool = t;
    this.preview = null;
    if (t !== 'select') this.selected = null;
    this.updatePreview();
    this.refresh();
  },

  select(id) {
    this.selected = id;
    if (id) UI.setPanelOpen(true);
    this.refresh();
  },

  demolishSelected() {
    const b = this.selected && this.state.byId.get(this.selected);
    if (!b) return;
    const refund = World.remove(this.state, b);
    Render.float(b.x + 0.5, b.y + 0.5, `+${U.money(refund)}`, '#cfe6b0');
    this.selected = null;
    Render.invalidate();
    this.recompute();
    this.save(false);
  },

  save(manual) {
    if (this.inMenu || Show.active) return;
    try {
      localStorage.setItem(CFG.saveKey, World.serialize(this.state));
      if (manual) UI.notify('n.saved', { city: 1 }, 'good');
    } catch (e) {
      if (manual) UI.notify('n.saveFail', null, 'bad');
    }
  },

  pathTiles() {
    const p = this.pointer;
    if (!this.hover) return [];
    if (p && p.dragTool && p.start && DRAG_TOOLS.has(this.tool)) return World.linePath(p.start.x, p.start.y, this.hover.x, this.hover.y);
    return [[this.hover.x, this.hover.y]];
  },

  updatePreview() {
    if (this.inMenu || this.tool === 'select' || !this.hover) { this.preview = null; UI.tip(0, 0, null); return; }
    const tiles = this.pathTiles();
    if (this.tool === 'bulldoze') {
      this.preview = { type: 'bulldoze', tiles: tiles.map(([x, y]) => ({ x, y })) };
      const targets = new Set(tiles.map(([x, y]) => World.at(this.state, x, y)).filter(Boolean));
      const refund = [...targets].reduce((a, b) => a + Math.round(BUILDINGS[b.type].cost * CFG.refund), 0);
      this.showTip(`<b>${t('tool.bulldoze')}</b>${targets.size ? `<span>${t('tip.structures', { n: targets.size, v: U.money(refund) })}</span>` : `<span class="bad">${t('tip.nothing')}</span>`}`);
      return;
    }
    const def = BUILDINGS[this.tool];
    let budget = this.state.money, total = 0, okCount = 0, reason = null, warn = null;
    const out = [];
    const shadow = new Set();
    for (const [x, y] of tiles) {
      if (shadow.has(x + ',' + y)) continue;
      const c = World.check(this.state, this.tool, x, y, true);
      let ok = c.ok && budget >= c.cost;
      if (c.ok && !ok) reason = t('tip.notEnough', { cost: U.money(c.cost), have: U.money(Math.max(0, this.state.money)) });
      if (!c.ok) reason = reason || t(c.reason);
      let w = c.warn;
      if (ok && w && this.tool !== 'road' && tiles.length > 1) w = null;
      if (ok) { budget -= c.cost; total += c.cost; okCount++; shadow.add(x + ',' + y); if (w) warn = t(w); }
      out.push({ x, y, ok, warn: ok && w });
    }
    this.preview = { type: this.tool, tiles: out };
    let html = `<b>${bName(this.tool)}</b><span>${okCount > 1 ? `${okCount} × ` : ''}${U.money(okCount ? total : def.cost)}</span>`;
    if (!okCount && reason) html += `<span class="bad">${reason}</span>`;
    else if (warn) html += `<span class="warn">${warn}</span>`;
    else if (reason && tiles.length > 1) html += `<span class="muted">${t('tip.skipped', { r: reason })}</span>`;
    else html += `<span class="muted">${t(DRAG_TOOLS.has(this.tool) && tiles.length === 1 ? 'tip.clickDrag' : 'tip.click')}</span>`;
    this.showTip(html);
  },

  showTip(html) {
    const p = this.lastMouse;
    if (p) UI.tip(p.x, p.y, html);
  },

  applyTool() {
    const tiles = this.pathTiles();
    const s = this.state;
    if (this.tool === 'bulldoze') {
      let refund = 0, n = 0;
      for (const [x, y] of tiles) {
        const b = World.at(s, x, y);
        if (b) { refund += World.remove(s, b); n++; }
      }
      if (n) {
        const [x, y] = tiles[tiles.length - 1];
        Render.float(x + 0.5, y + 0.5, `+${U.money(refund)}`, '#cfe6b0');
        if (this.selected && !s.byId.get(this.selected)) this.selected = null;
      }
    } else {
      let spent = 0, placed = 0, fail = null;
      for (const [x, y] of tiles) {
        const r = World.place(s, this.tool, x, y, false);
        if (r) { spent += r.cost; placed++; Render.spawn(r.b); }
        else if (!fail) fail = World.check(s, this.tool, x, y, false).reason;
      }
      if (placed) {
        const [x, y] = tiles[tiles.length - 1];
        Render.float(x + 0.5, y + 0.5, `−${U.money(spent)}`, '#f3d58a');
      } else if (fail && tiles.length === 1) UI.notify(fail, null, 'warn');
    }
    Render.invalidate();
    this.recompute();
    this.save(false);
  },

  pinchState() {
    const [a, b] = [...this.touches.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  },

  bindInput(canvas) {
    this.touches = new Map();
    this.pinch = null;
    const endTouch = (e) => {
      if (!this.touches.delete(e.pointerId) || !this.pinch) return false;
      if (this.touches.size < 2) this.pinch = null;
      this.pointer = null;
      return true;
    };
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      if (this.inMenu) return;
      if (Show.active || (this.presenting && e.button === 0)) return;
      if (e.pointerType === 'touch') {
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.touches.size >= 2) {
          this.pointer = null;
          this.preview = null;
          UI.tip(0, 0, null);
          if (this.touches.size === 2) this.pinch = this.pinchState();
          return;
        }
      }
      canvas.setPointerCapture(e.pointerId);
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.hover = this.gridAt(e);
      this.pointer = { id: e.pointerId, button: e.button, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, panning: e.button === 1 || e.button === 2 };
      if (e.button === 0 && this.tool !== 'select') {
        this.pointer.dragTool = true;
        this.pointer.start = this.gridAt(e);
        this.updatePreview();
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.touches.has(e.pointerId)) {
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.pinch && this.touches.size === 2) {
          const next = this.pinchState();
          if (this.pinch.d > 0) Render.zoomAt(next.d / this.pinch.d, next.x, next.y);
          Render.pan(next.x - this.pinch.x, next.y - this.pinch.y);
          this.pinch = next;
          return;
        }
      }
      this.lastMouse = { x: e.clientX, y: e.clientY };
      const p = this.pointer;
      if (p) {
        const dist = Math.hypot(e.clientX - p.sx, e.clientY - p.sy);
        if (dist > 5) p.moved = true;
        if (!p.dragTool && p.moved && (p.panning || p.button === 0)) {
          p.panning = true;
          Render.pan(e.clientX - p.lx, e.clientY - p.ly);
        }
        p.lx = e.clientX; p.ly = e.clientY;
      }
      if (!this.inMenu) {
        const g = this.gridAt(e);
        if (!this.hover || g.x !== this.hover.x || g.y !== this.hover.y) {
          this.hover = g;
          this.updatePreview();
        } else if (this.preview) this.showTip(document.getElementById('tip').innerHTML);
        if (this.tool === 'select' && !(p && p.panning)) this.hoverTip(g);
      }
    });
    canvas.addEventListener('pointercancel', (e) => {
      endTouch(e);
      if (this.pointer && this.pointer.id === e.pointerId) this.pointer = null;
    });
    canvas.addEventListener('pointerup', (e) => {
      if (endTouch(e)) return;
      const p = this.pointer;
      this.pointer = null;
      if (!p || this.inMenu) return;
      if (p.dragTool && e.button === 0) {
        this.hover = this.gridAt(e);
        this.pointer = p;
        this.applyTool();
        this.pointer = null;
        this.updatePreview();
        return;
      }
      if (!p.moved) {
        if (p.button === 2) { if (this.tool !== 'select') this.setTool('select'); else this.select(null); return; }
        if (p.button === 0 && this.tool === 'select') {
          const g = this.gridAt(e);
          const b = World.at(this.state, g.x, g.y);
          this.select(b ? b.id : null);
        }
      }
    });
    canvas.addEventListener('pointerleave', () => { if (!this.pointer) { this.hover = null; this.preview = null; UI.tip(0, 0, null); } });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.inMenu || Show.active) return;
      Render.zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (this.inMenu || e.target.tagName === 'INPUT') return;
      const key = e.key.toLowerCase();
      if (Show.active) { Show.key(e, key); return; }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) { this.keys.add(key); e.preventDefault(); return; }
      if (key === 'p') { this.setPresenting(!this.presenting); return; }
      if (this.state.pendingEvent) return;
      if (this.presenting) {
        if (key === 'escape') this.setPresenting(false);
        else if (key === ' ') { e.preventDefault(); this.togglePlay(); }
        else if (key === 'n' || key === 'enter') { e.preventDefault(); this.advanceDay(); }
        else if (['1', '2', '3'].includes(key)) this.setSpeed(+key - 1);
        return;
      }
      if (key === 'escape') { if (this.tool !== 'select') this.setTool('select'); else this.select(null); }
      else if (key === ' ') { e.preventDefault(); this.togglePlay(); }
      else if (key === 'n' || key === 'enter') { e.preventDefault(); this.advanceDay(); }
      else if (key === 'delete' || key === 'backspace') { if (this.selected) this.demolishSelected(); }
      else {
        const t = TOOLS.find((x) => x.key === e.key);
        if (t) this.setTool(t.id);
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  },

  gridAt(e) {
    const def = BUILDINGS[this.tool];
    return Render.screenToGrid(e.clientX, e.clientY, def ? def.size : 1);
  },

  hoverTip(g) {
    const b = World.at(this.state, g.x, g.y);
    if (!b || b.type === 'road') { UI.tip(0, 0, null); return; }
    const def = BUILDINGS[b.type];
    let sub = '';
    if (!b.active) sub = `<span class="bad">${t('tip.noRoad')}</span>`;
    else if (b.type === 'residential') sub = `<span>${t('tip.residents', { a: b.occ || 0, b: def.levels[b.level - 1].housing })}</span>`;
    else if (b.type === 'commercial') sub = `<span>${t('tip.workers', { a: b.filled || 0, b: def.levels[b.level - 1].jobs })}</span>`;
    else sub = `<span>${t('tip.operating')}</span>`;
    UI.tip(this.lastMouse.x, this.lastMouse.y, `<b>${lvName(b)}</b>${sub}`);
  },
};

window.addEventListener('DOMContentLoaded', () => Game.init());
