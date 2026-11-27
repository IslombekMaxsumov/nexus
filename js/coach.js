const Coach = (() => {
  let game;
  let lastPhase = null;
  let scrollPhase = null;
  const count = (s, type) => s.buildings.filter((b) => b.type === type).length;
  const activeCount = (s, ...types) => s.buildings.filter((b) => types.includes(b.type) && b.active).length;
  const toolBtn = (id) => `.tool[data-tool="${id}"]`;

  function lastRoad(s) {
    let best = null;
    for (const b of s.buildings) if (b.type === 'road' && (!best || b.id > best.id)) best = b;
    return best;
  }

  function highwayEnd(s) {
    let best = null;
    for (const b of s.buildings) if (b.type === 'road' && b.highway && (!best || b.x < best.x)) best = b;
    return best;
  }

  function spots(s, type, near, limit, score) {
    const n = BUILDINGS[type].size;
    const out = [];
    for (let y = 0; y < World.N; y++) for (let x = 0; x < World.N; x++) {
      const c = World.check(s, type, x, y, true);
      if (!c.ok || c.warn) continue;
      const d = near ? Math.hypot(x + n / 2 - near.x, y + n / 2 - near.y) : 0;
      out.push({ x, y, n, v: score ? score(x, y) * 10 - d : -d });
    }
    out.sort((a, b) => b.v - a.v);
    const picked = [];
    for (const o of out) {
      if (picked.length >= limit) break;
      if (picked.some((p) => o.x < p.x + p.n && p.x < o.x + o.n && o.y < p.y + p.n && p.y < o.y + o.n)) continue;
      picked.push(o);
    }
    return picked;
  }

  function homesNear(s, x, y) {
    let k = 0;
    for (const b of s.buildings) if (b.type === 'residential' && Math.max(Math.abs(b.x - x), Math.abs(b.y - y)) <= 2) k++;
    return k;
  }

  const TUTORIAL = [
    {
      k: 'tut.1', tool: 'road',
      tiles: (s) => {
        const end = highwayEnd(s) || lastRoad(s);
        if (!end) return [];
        const out = [];
        for (let i = 1; i <= 4; i++) {
          const tl = World.tile(s, end.x - i, end.y);
          if (tl && tl.t !== 'water' && !World.at(s, end.x - i, end.y)) out.push({ x: end.x - i, y: end.y, n: 1 });
        }
        return out;
      },
      done: (s, m) => count(s, 'road') >= m.road + 3,
    },
    { k: 'tut.2', tool: 'residential', tiles: (s) => spots(s, 'residential', lastRoad(s), 4), done: (s) => activeCount(s, 'residential') >= 1 },
    { k: 'tut.3', tool: 'solar', target: '#st-power', tiles: (s) => spots(s, 'solar', lastRoad(s), 2), done: (s) => activeCount(s, 'solar', 'coal') >= 1 },
    { k: 'tut.4', tool: 'tower', target: '#st-water', tiles: (s) => spots(s, 'tower', lastRoad(s), 3), done: (s) => activeCount(s, 'tower', 'pump') >= 1 },
    { k: 'tut.5', target: '#btnAdvance', done: (s, m) => s.day > m.day },
    { k: 'tut.6', manual: 'co.finishTutorial' },
  ];

  const TOUR = [
    { k: 'tour.1', target: '#st-power', manual: 'co.next' },
    { k: 'tour.2', target: '#btnAdvance', done: (s) => !!s.pendingEvent },
    { k: 'tour.3', target: '#eventModal .ev-choices', done: (s) => !s.pendingEvent },
    { k: 'tour.4', tool: 'solar', tiles: (s) => spots(s, 'solar', { x: 19, y: 12 }, 2), done: (s, m) => count(s, 'solar') > m.solar },
    { k: 'tour.5', tool: 'park', tiles: (s) => spots(s, 'park', { x: 14, y: 17 }, 3, (x, y) => homesNear(s, x, y)), done: (s, m) => count(s, 'park') > m.park },
    { k: 'tour.6', target: '#taxSeg', done: (s, m) => s.taxLevel !== m.tax },
    { k: 'tour.7', manual: 'co.finishTour' },
  ];

  function steps(s) { return s.mode === 'demo' ? TOUR : TUTORIAL; }

  function mark(s) {
    return { road: count(s, 'road'), solar: count(s, 'solar'), park: count(s, 'park'), day: s.day, tax: s.taxLevel };
  }

  function init(g) {
    game = g;
    document.getElementById('coach').addEventListener('click', (e) => {
      const b = e.target.closest('[data-coach]');
      if (!b) return;
      if (b.dataset.coach === 'skip') finish();
      if (b.dataset.coach === 'next') next();
    });
  }

  function start(s) {
    s.coach = { step: 0, done: false, mark: mark(s) };
  }

  function active() {
    const s = game.state;
    return !game.inMenu && !game.presenting && s && s.coach && !s.coach.done;
  }

  function next() {
    const s = game.state;
    s.coach.step++;
    s.coach.mark = mark(s);
    if (s.coach.step >= steps(s).length) s.coach.done = true;
    game.save(false);
    game.refresh();
  }

  function finish() {
    game.state.coach.done = true;
    game.save(false);
    game.refresh();
  }

  function current() {
    if (!active()) return null;
    const s = game.state;
    let st = steps(s)[s.coach.step];
    let guard = 0;
    while (st && st.done && st.done(s, s.coach.mark) && guard++ < 10) {
      s.coach.step++;
      s.coach.mark = mark(s);
      st = steps(s)[s.coach.step];
    }
    if (!st) { s.coach.done = true; return null; }
    return st;
  }

  function update() {
    const el = document.getElementById('coach');
    document.querySelectorAll('.coach-pulse').forEach((n) => n.classList.remove('coach-pulse'));
    const st = current();
    game.hintTiles = null;
    if (!st) { el.classList.add('hidden'); return; }
    const s = game.state;
    const list = steps(s);
    const placing = st.tool && game.tool === st.tool;
    const doText = t(`${st.k}.${placing ? 'place' : 'pick'}`);
    const types = { residential: ['residential'], solar: ['solar', 'coal'], tower: ['tower', 'pump'], park: ['park'] }[st.tool] || [];
    const stranded = types.some((ty) => s.buildings.some((x) => x.type === ty && !x.active));
    const target = st.tool && !placing ? [toolBtn(st.tool), st.target].filter(Boolean).join(',') : st.target;
    if (placing && st.tiles) game.hintTiles = st.tiles(s);
    const phase = `${s.coach.step}:${placing}`;
    if (phase !== lastPhase) {
      lastPhase = phase;
      if (game.hintTiles && game.hintTiles.length) {
        const h = game.hintTiles[0];
        Render.focus(h.x + h.n / 2, h.y + h.n / 2);
      }
    }
    if (target) document.querySelectorAll(target).forEach((n) => n.classList.add('coach-pulse'));
    if (target && scrollPhase !== phase) {
      scrollPhase = phase;
      const first = document.querySelector(target);
      if (first && first.closest('#panel')) {
        UI.setPanelOpen(true);
        first.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } else if (first && first.closest('#toolbar')) first.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
    const demo = s.mode === 'demo';
    el.innerHTML = `
      <div class="coach-top"><span>${t(demo ? 'co.tour' : 'co.tutorial')} · ${t('co.step', { n: s.coach.step + 1, t: list.length })}</span><button data-coach="skip">${t(demo ? 'co.skipTour' : 'co.skipTutorial')}</button></div>
      <h3>${t(`${st.k}.title`)}</h3>
      <p class="coach-do">${doText}</p>
      ${stranded ? `<p class="coach-warn">${t('co.stranded', { noun: t(`noun.${st.tool}`) })}</p>` : ''}
      <dl>
        <dt>${t('co.why')}</dt><dd>${t(`${st.k}.why`)}</dd>
        <dt>${t('co.expect')}</dt><dd>${t(`${st.k}.expect`)}</dd>
      </dl>
      ${st.manual ? `<button class="btn primary coach-next" data-coach="next">${t(st.manual)}</button>` : ''}
      <div class="coach-dots">${list.map((_, i) => `<i class="${i < s.coach.step ? 'done' : i === s.coach.step ? 'on' : ''}"></i>`).join('')}</div>`;
    el.classList.remove('hidden');
  }

  return { init, start, update, active };
})();
