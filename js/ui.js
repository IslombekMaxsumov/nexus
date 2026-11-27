const UI = (() => {
  const $ = (id) => document.getElementById(id);
  let game;
  const pct = (v) => `${Math.round(v * 100)}%`;
  const num = (v) => U.num(v);
  const maintText = (v) => (v < 1 ? `$${v.toFixed(2)}` : U.money(v));
  const MW = () => t('u.mw');
  const M3 = () => t('u.m3');
  const STATS = [['money', 'money'], ['pop', 'population'], ['power', 'power'], ['water', 'water'], ['happy', 'happiness'], ['jobs', 'employment']];

  function init(g) {
    game = g;
    $('toolbar').addEventListener('click', (e) => { const b = e.target.closest('.tool'); if (b) game.setTool(b.dataset.tool); });
    $('btnPlay').addEventListener('click', () => game.togglePlay());
    $('btnSpeed').addEventListener('click', () => game.setSpeed((game.speed + 1) % CFG.dayMs.length));
    $('btnAdvance').addEventListener('click', () => game.advanceDay());
    $('btnSave').addEventListener('click', () => game.save(true));
    $('btnHelp').addEventListener('click', () => game.restartCoach());
    $('btnPresent').addEventListener('click', () => game.setPresenting(true));
    $('btnReset').addEventListener('click', () => confirmBox('cf.leave', () => game.toTitle()));
    $('panel').addEventListener('click', onPanelClick);
    $('panelHandle').addEventListener('click', () => setPanelOpen($('panel').classList.contains('collapsed')));
    $('daily').addEventListener('click', (e) => { if (e.target.closest('[data-act="close-daily"]')) hideDaily(); });
    $('present').addEventListener('click', onPresentClick);
    document.addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (b) game.setLang(b.dataset.lang); });
    $('btnSave').innerHTML = icon('save');
    $('btnReset').innerHTML = icon('reset');
    $('btnHelp').innerHTML = icon('help');
    $('btnPresent').innerHTML = icon('present');
    bindPopovers();
    build();
  }

  function langSeg() {
    return `<div class="langs" role="group" data-i18n-tip="lang.tip">${I18N.LANGS.map((l) => `<button data-lang="${l}" class="${I18N.lang === l ? 'on' : ''}">${t(`lang.${l}`)}</button>`).join('')}</div>`;
  }

  function build() {
    $('stats').innerHTML = STATS.map(([id, ic]) => `
      <div class="stat" id="st-${id}" data-i18n-tip="stat.${id}.tip" data-i18n-title="stat.${id}">
        ${icon(ic)}
        <div class="stat-body"><span class="stat-label">${t(`stat.${id}`)}</span><b class="stat-val">—</b><small class="stat-sub"></small></div>
        <i class="meter"><i></i></i>
      </div>`).join('');
    $('toolbar').innerHTML = TOOLS.map((tl) => {
      const def = BUILDINGS[tl.id];
      return `<button class="tool" data-tool="${tl.id}" aria-label="${bName(tl.id)}">
        ${icon(tl.icon)}<kbd>${tl.key}</kbd>
        <span class="tool-tip"><span><b>${bName(tl.id)}</b>${def ? `<em>${U.money(def.cost)}</em>` : ''}</span><small>${t(def ? `b.${tl.id}.tip` : `tool.${tl.id}.tip`)}</small></span>
      </button>`;
    }).join('');
    $('btnAdvance').innerHTML = `${icon('advance')}<span>${t('btn.advance')}</span><kbd>N</kbd>`;
    $('langTop').innerHTML = langSeg();
    I18N.apply();
  }

  function bindPopovers() {
    const pop = $('pop');
    let current = null;
    let touch = false;
    document.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; }, true);
    document.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') touch = false; }, true);
    document.addEventListener('mouseover', (e) => {
      let el = e.target.closest('[data-tip]');
      if (touch && el && el.closest('button')) el = null;
      if (el === current) return;
      current = el;
      if (!el) { pop.classList.add('hidden'); return; }
      const title = el.dataset.tipTitle;
      pop.innerHTML = `${title ? `<b>${title}</b>` : ''}<span>${el.dataset.tip}</span>`;
      pop.classList.remove('hidden');
      const r = el.getBoundingClientRect();
      const w = pop.offsetWidth;
      const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
      let top = r.bottom + 8;
      if (top + pop.offsetHeight > window.innerHeight - 8) top = r.top - pop.offsetHeight - 8;
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;
    });
  }

  function onPanelClick(e) {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'tax') game.setTax(+el.dataset.v);
    if (act === 'demolish') game.demolishSelected();
    if (act === 'deselect') game.select(null);
  }

  function onPresentClick(e) {
    const el = e.target.closest('[data-pr]');
    if (!el) return;
    const a = el.dataset.pr;
    if (a === 'play') game.togglePlay();
    if (a === 'speed') game.setSpeed(+el.dataset.v);
    if (a === 'next') game.advanceDay();
    if (a === 'restart') confirmBox('cf.restart', () => game.restartDemo());
    if (a === 'summary') showSummary();
    if (a === 'exit') game.setPresenting(false);
  }

  function spare(cap, used, unit) {
    const d = Math.round(cap - used);
    if (d < 0) return { val: t('val.short', { n: num(-d), u: unit }), compact: `−${num(-d)} ${unit}`, tone: 'bad' };
    return { val: `${num(d)} ${unit}`, tone: cap > 0 && used / cap > 0.85 ? 'warn' : '' };
  }

  function metrics() {
    const s = game.state, st = game.stats;
    const p = spare(st.powerCap, st.powerDemand, MW());
    const w = spare(st.waterCap, st.waterDemand, M3());
    const trend = st.happinessTarget - s.happiness;
    return {
      money: { val: U.money(s.money), sub: t(st.net >= 0 ? 'sub.earning' : 'sub.losing', { v: U.money(Math.abs(st.net)) }), tone: s.money < 0 ? 'bad' : st.net < 0 ? 'warn' : 'good' },
      pop: { val: num(s.pop), sub: st.housing ? t('sub.homesFor', { n: num(st.housing) }) : t('sub.noHomes'), tone: s.pop > st.housingEff + 2 ? 'warn' : '' },
      power: { val: p.val, compact: p.compact, sub: t('sub.using', { a: num(st.powerDemand), b: num(st.powerCap), u: MW() }), tone: st.powerDemand > 0 && st.powerCap === 0 ? 'bad' : p.tone, meter: st.powerCap ? st.powerDemand / st.powerCap : 0 },
      water: { val: w.val, compact: w.compact, sub: t('sub.using', { a: num(st.waterDemand), b: num(st.waterCap), u: M3() }), tone: st.waterDemand > 0 && st.waterCap === 0 ? 'bad' : w.tone, meter: st.waterCap ? st.waterDemand / st.waterCap : 0 },
      happy: { val: `${Math.round(s.happiness)}%`, sub: Math.abs(trend) < 1 ? t('sub.steady') : t(trend > 0 ? 'sub.rising' : 'sub.falling', { n: Math.round(st.happinessTarget) }), tone: s.happiness < 40 ? 'bad' : s.happiness < 55 ? 'warn' : 'good', meter: s.happiness / 100 },
      jobs: { val: s.pop ? pct(st.employment) : '—', sub: s.pop ? t('sub.jobsFor', { a: num(st.jobs), b: num(st.workers) }) : t('sub.noResidents'), tone: s.pop && st.employment < 0.85 ? 'warn' : '', meter: s.pop ? st.employment : 0 },
    };
  }

  function setStat(id, m) {
    const el = $('st-' + id);
    el.querySelector('.stat-val').textContent = m.val;
    el.querySelector('.stat-sub').textContent = m.sub;
    el.dataset.tone = m.tone || '';
    const bar = el.querySelector('.meter');
    bar.style.display = m.meter === undefined ? 'none' : '';
    if (m.meter !== undefined) bar.firstElementChild.style.width = `${U.clamp(m.meter, 0, 1) * 100}%`;
  }

  function refresh() {
    const s = game.state, st = game.stats;
    if (!s || !st) return;
    $('cityName').textContent = cityName(s);
    $('dayNum').textContent = s.day;
    const m = metrics();
    for (const [id] of STATS) setStat(id, m[id]);
    updateSim();
    updateToolbar();
    updateInspector();
    updateOverview();
    if (game.presenting) renderPresent(m);
  }

  function updateSim() {
    $('btnPlay').innerHTML = icon(game.playing ? 'pause' : 'play');
    $('btnPlay').classList.toggle('on', game.playing);
    $('btnPlay').dataset.tip = t(game.playing ? 'btn.pause.tip' : 'btn.play.tip');
    $('btnPlay').dataset.tipTitle = t(game.playing ? 'btn.pause' : 'btn.play');
    $('btnSpeed').textContent = CFG.speeds[game.speed];
    if (game.presenting && game.state) renderPresentHead();
  }

  function updateToolbar() {
    document.querySelectorAll('.tool').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === game.tool);
      const def = BUILDINGS[b.dataset.tool];
      b.classList.toggle('poor', !!def && game.state.money < def.cost);
    });
  }

  const row = (label, value, tone = '') => `<div class="row ${tone}"><span>${label}</span><b>${value}</b></div>`;
  const info = (label, text) => `<div class="info"><span>${label}</span><p>${text}</p></div>`;
  const infoDot = (key) => `<i class="i-dot" data-tip="${t(key)}">i</i>`;

  function needsList(def, lv) {
    const n = [t('need.road')];
    if (lv.housing) n.push(t('need.res'));
    if (lv.needPower || def.needPower) n.push(t('need.power', { n: lv.needPower || def.needPower }));
    if (lv.needWater || def.needWater) n.push(t(def.power ? 'need.cool' : 'need.water', { n: lv.needWater || def.needWater }));
    return n;
  }

  function buildingProblems(b, st) {
    if (!b.active) return [t('prob.noRoad')];
    const out = [];
    const lv = Sim.levelOf(b);
    if ((lv.housing || lv.needPower) && st.pr < 1) out.push(t('prob.power'));
    if ((lv.housing || lv.needWater) && st.wr < 1) out.push(t('prob.water'));
    if (b.pollution > 2) out.push(t('prob.smoke'));
    return out;
  }

  function updateInspector() {
    const s = game.state, st = game.stats;
    const el = $('inspector');
    const b = game.selected && s.byId.get(game.selected);
    if (b) {
      const def = BUILDINGS[b.type];
      const lv = Sim.levelOf(b);
      const probs = b.type === 'road' ? [] : buildingProblems(b, st);
      const rows = [];
      if (b.type === 'residential') {
        rows.push(row(t('row.residents'), t('row.of', { a: b.occ || 0, b: lv.housing })));
        rows.push(row(t('row.parks'), t('row.parksVal', { v: (b.park || 0).toFixed(1) }), b.park > 0 ? 'pos' : ''));
        if (b.level < 3) rows.push(row(t('row.grows'), b.active && st.service >= 0.97 ? t('row.growsDays', { n: 3 - Math.min(3, b.growth || 0) }) : t('row.growsNeeds')));
      }
      if (b.type === 'commercial') {
        rows.push(row(t('row.workers'), t('row.workersVal', { a: b.filled || 0, b: lv.jobs })));
        rows.push(row(t('row.shopIncome'), t('row.perDay', { v: U.money((b.filled || 0) * CFG.commerceRevenue * st.mods.commerceMult) }), 'pos'));
      }
      if (def.power) rows.push(row(t('row.producing'), t('row.prodPower', { n: Math.round(b.active ? def.power * (def.needWater ? 0.35 + 0.65 * s.prevWr : 1) * (b.type === 'solar' ? st.mods.solarMult : 1) * st.mods.utilMult : 0) }), b.active ? 'pos' : 'neg'));
      if (def.water) rows.push(row(t('row.producing'), t('row.prodWater', { n: Math.round(b.active ? def.water * (def.needPower ? 0.35 + 0.65 * s.prevPr : 1) * st.mods.utilMult : 0) }), b.active ? 'pos' : 'neg'));
      rows.push(row(t('row.upkeep'), t('row.perDay', { v: maintText(def.maint) })));
      el.innerHTML = `
        <header class="sec-head"><span>${t('insp.selected')}</span><button class="link" data-act="deselect" aria-label="×">${icon('close')}</button></header>
        <div class="insp-title">${icon(TOOLS.find((x) => x.id === b.type).icon)}<div><h3>${lvName(b)}</h3><small>${def.levels ? t('insp.sizeOf', { name: bName(b.type), n: b.level }) : t(`b.${b.type}.desc`)}</small></div></div>
        ${probs.length ? probs.map((p) => `<p class="alert">${p}</p>`).join('') : b.type === 'road' ? '' : `<p class="ok-line">${t('insp.working')}</p>`}
        <div class="rows">${rows.join('')}</div>
        <button class="btn danger" data-act="demolish">${icon('bulldoze')} ${t('insp.demolish')} <span>${t('insp.refund', { v: U.money(def.cost * CFG.refund) })}</span></button>`;
      return;
    }
    const tool = game.tool;
    const def = BUILDINGS[tool];
    if (def) {
      const lv = def.levels ? def.levels[0] : def;
      const poor = s.money < def.cost;
      el.innerHTML = `
        <header class="sec-head"><span>${t('insp.building')}</span><span class="hint">${t(DRAG_TOOLS.has(tool) ? 'insp.clickDrag' : 'insp.clickSpot')}</span></header>
        <div class="insp-title">${icon(TOOLS.find((x) => x.id === tool).icon)}<div><h3>${bName(tool)}</h3><small>${def.size > 1 ? t('insp.tilesN', { n: def.size }) : t('insp.tiles1')}</small></div></div>
        ${info(t('insp.does'), t(`b.${tool}.desc`))}
        ${info(t('insp.cost'), `${t('insp.costText', { cost: `<b class="${poor ? 'neg' : ''}">${U.money(def.cost)}</b>`, maint: maintText(def.maint) })}${poor ? ` <span class="neg">${t('insp.cantAfford')}</span>` : ''}`)}
        ${tool !== 'road' ? info(t('insp.needs'), needsList(def, lv).join(' · ')) : ''}
        ${info(t('insp.where'), t(`b.${tool}.place`))}
        ${tool !== 'road' ? info(t('insp.road'), `<b class="pos">${t('insp.roadReq')}</b> ${t('insp.roadReqText')}`) : ''}
        <p class="legend-line"><i class="lg ok"></i>${t('lg.ok')} <i class="lg warn"></i>${t('lg.warn')} <i class="lg bad"></i>${t('lg.bad')}</p>`;
      return;
    }
    if (tool === 'bulldoze') {
      el.innerHTML = `<header class="sec-head"><span>${t('insp.demolish')}</span><span class="hint">${t('insp.clickDrag')}</span></header>
        <p class="muted">${t('insp.demolishText', { n: Math.round(CFG.refund * 100) })}</p>`;
      return;
    }
    el.innerHTML = `<header class="sec-head"><span>${t('insp.inspect')}</span></header>
      <p class="muted">${t('insp.inspectText')}</p>
      <p class="muted controls">${t('insp.controls')}</p>`;
  }

  function demandBar(label, v) {
    const w = Math.abs(v) * 50;
    return `<div class="demand"><span>${label}</span><div class="dbar"><i class="${v >= 0 ? 'up' : 'down'}" style="${v >= 0 ? `left:50%;width:${w}%` : `right:50%;width:${w}%`}"></i></div><b>${t(v > 0.05 ? 'ov.wanted' : v < -0.05 ? 'ov.notNeeded' : 'ov.balanced')}</b></div>`;
  }

  function conditionHtml(c) {
    const note = c.issues.length ? c.issues.slice(0, 3).map(([k, p]) => t(k, p)).join(' · ') : c.note ? t(`cond.${c.note}`) : '';
    return `<div class="condition" data-tone="${c.tone}"><b>${t(`cond.${c.key}`)}</b><span>${note}</span></div>`;
  }

  function modDays(m) { return m.days === null ? t('ov.permanent') : t('ov.daysLeft', { n: m.days }); }

  function chart(title, series, opts = {}) {
    const hist = game.state.history;
    if (hist.length < 2) return `<div class="chart"><div class="ch-head"><span>${title}</span></div><div class="ch-empty">${t('ov.noHistory')}</div></div>`;
    const all = series.flatMap((sr) => hist.map((h) => h[sr.key]));
    let min = Math.min(...all), max = Math.max(...all);
    if (opts.zero) min = Math.min(0, min);
    if (max === min) { max += 1; min -= 1; }
    const pad = (max - min) * 0.08;
    const lo = min - (opts.zero && min === 0 ? 0 : pad), hi = max + pad;
    const n = hist.length - 1;
    const y = (v) => 40 - ((v - lo) / (hi - lo)) * 40;
    const lines = series.map((sr, i) => {
      const pts = hist.map((h, j) => `${((j / n) * 100).toFixed(2)},${y(h[sr.key]).toFixed(2)}`).join(' ');
      const area = i === 0 && opts.area ? `<polygon points="0,40 ${pts} 100,40" fill="${sr.color}" opacity="0.12"/>` : '';
      return `${area}<polyline points="${pts}" fill="none" stroke="${sr.color}" stroke-width="${sr.dash ? 1.6 : 2.2}" ${sr.dash ? 'stroke-dasharray="4 3"' : ''} vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`;
    }).join('');
    const fmt = opts.fmt || num;
    const last = hist[hist.length - 1];
    const zeroLine = lo < 0 && hi > 0 ? `<line x1="0" x2="100" y1="${y(0)}" y2="${y(0)}" stroke="rgba(236,228,208,0.25)" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/>` : '';
    return `<div class="chart">
      <div class="ch-head"><span>${title}</span><b>${series.map((sr) => `<em style="color:${sr.color}">${fmt(last[sr.key])}</em>`).join(' / ')}</b></div>
      <div class="ch-body"><span class="ch-y top">${fmt(hi)}</span><span class="ch-y bot">${fmt(lo)}</span>
        <svg viewBox="0 0 100 40" preserveAspectRatio="none"><line x1="0" x2="100" y1="20" y2="20" stroke="rgba(236,228,208,0.07)" vector-effect="non-scaling-stroke"/>${zeroLine}${lines}</svg></div>
      <div class="ch-x"><span>${t('ch.dayN', { n: hist[0].day })}</span>${series.length > 1 ? `<span class="ch-legend">${series.map((sr) => `<i style="background:${sr.color}"></i>${sr.label}`).join(' ')}</span>` : ''}<span>${t('ch.dayN', { n: last.day })}</span></div>
    </div>`;
  }

  const C = { pop: '#9cc675', demand: '#e3a23b', cap: '#c9c3b1', money: '#e3a23b', water: '#79b4c4', happy: '#d7b65f' };

  function powerChart() {
    return chart(`${t('ch.power')}, ${MW()}`, [{ key: 'pd', color: C.demand, label: t('ch.demand') }, { key: 'pc', color: C.cap, label: t('ch.capacity'), dash: true }]);
  }
  function waterChart() {
    return chart(`${t('ch.water')}, ${M3()}`, [{ key: 'wd', color: C.water, label: t('ch.demand') }, { key: 'wc', color: C.cap, label: t('ch.capacity'), dash: true }]);
  }
  const popChart = () => chart(t('ch.pop'), [{ key: 'pop', color: C.pop }], { area: true });
  const moneyChart = () => chart(t('ch.budget'), [{ key: 'money', color: C.money }], { area: true, fmt: U.money });
  const happyChart = () => chart(`${t('ch.happy')}, %`, [{ key: 'happiness', color: C.happy }], { area: true });

  function entryText(e) {
    const p = { ...(e.p || {}) };
    if (p.ev) p.title = t(`ev.${p.ev}.title`);
    if (p.ev && p.choice !== undefined) p.choice = t(`ev.${p.ev}.c${p.choice}`);
    if (p.mod) p.mod = t(`mod.${p.mod}`);
    if (p.bt) p.b = t(`b.${p.bt}`);
    if (p.city !== undefined) p.city = cityName(game.state);
    if (typeof p.n === 'number') p.n = num(p.n);
    return t(e.k, p);
  }

  function chronicle(limit) {
    const log = game.state.log || [];
    if (!log.length) return `<p class="muted">${t('ov.noLog')}</p>`;
    return `<ol class="chron">${log.slice(-limit).reverse().map((e) => `<li class="k-${e.kind}"><span>${t('ch.dayN', { n: e.d })}</span><p>${entryText(e)}</p></li>`).join('')}</ol>`;
  }

  function updateOverview() {
    const s = game.state, st = game.stats;
    const f = st.factors;
    const factors = Object.keys(f).filter((k) => k !== 'base' && Math.abs(f[k]) >= 0.5)
      .map((k) => row(t(`f.${k}`), U.signed(f[k], 1), f[k] > 0 ? 'pos' : 'neg')).join('');
    const mods = s.modifiers.map((m) => `<li><span>${t(`mod.${m.key}`)}</span><b>${modDays(m)}</b></li>`).join('');
    $('overview').innerHTML = `
      <header class="sec-head"><span>${t('ov.title')}</span><span class="hint">${cityName(s)}</span></header>
      ${conditionHtml(st.condition)}
      <h4><span>${t('ov.target')}</span><b>${Math.round(st.happinessTarget)}%</b>${infoDot('ov.targetTip')}</h4>
      <div class="rows compact">${row(t('f.base'), f.base)}${factors}</div>
      <h4><span>${t('ov.want')}</span>${infoDot('ov.wantTip')}</h4>
      ${demandBar(t('ov.moreHomes'), st.resDemand)}
      ${demandBar(t('ov.moreShops'), st.comDemand)}
      <h4><span>${t('ov.money')}</span><b class="${st.net < 0 ? 'neg' : 'pos'}">${t('ov.perDay', { v: U.signed(st.net) })}</b>${infoDot('ov.moneyTip')}</h4>
      <div class="rows compact">
        ${row(t('ov.taxes'), `+${num(st.taxIncome)}`, 'pos')}
        ${row(t('ov.shopIncome'), `+${num(st.commerceIncome)}`, 'pos')}
        ${row(t('ov.upkeep'), `−${num(st.upkeep)}`, 'neg')}
        ${st.programs ? row(t('ov.programs'), `−${num(st.programs)}`, 'neg') : ''}
      </div>
      <h4><span>${t('ov.taxRate')}</span>${infoDot('ov.taxTip')}</h4>
      <div class="seg" id="taxSeg">${CFG.taxLevels.map((tx, i) => `<button data-act="tax" data-v="${i}" class="${s.taxLevel === i ? 'on' : ''}">${t(`tax.${i}`)}<small>${t('ov.satisfaction', { v: tx.happy > 0 ? `+${tx.happy}` : tx.happy < 0 ? `−${-tx.happy}` : '±0' })}</small></button>`).join('')}</div>
      ${mods ? `<h4><span>${t('ov.effects')}</span></h4><ul class="mods">${mods}</ul>` : ''}
      <h4><span>${t('ov.trends')}</span></h4>
      <div class="charts">${popChart()}${powerChart()}</div>
      <h4><span>${t('ov.chronicle')}</span></h4>
      ${chronicle(6)}`;
  }

  function renderPresentHead() {
    const s = game.state;
    if (Show.active) {
      const { ch, n } = Show.info();
      $('prHead').innerHTML = `
        <div class="pr-brand">${LOGO}<div><b>NEXUS</b><span>${cityName(s)}</span></div></div>
        <div class="pr-day"><span>${t('day')}</span><b>${s.day}</b><div class="dayprog"><i id="dayProg2"></i></div></div>
        <div class="sh-steps"><div class="sh-dots">${Array.from({ length: n }, (_, i) => `<i class="${i < ch ? 'done' : i === ch ? 'on' : ''}"></i>`).join('')}</div><div><em>${t('sh.chapter', { n: ch + 1, m: n })}</em><b>${t(`sh.ch${ch + 1}`)}</b></div></div>
        <div class="pr-controls">${langSeg()}</div>`;
      return;
    }
    const status = s.pendingEvent ? 'pr.waiting' : game.playing ? 'pr.running' : 'pr.paused';
    $('prHead').innerHTML = `
      <div class="pr-brand">${LOGO}<div><b>NEXUS</b><span>${cityName(s)}</span></div></div>
      <div class="pr-day"><span>${t('day')}</span><b>${s.day}</b><div class="dayprog"><i id="dayProg2"></i></div></div>
      <div class="pr-state ${game.playing ? 'run' : ''}"><i></i>${t(status)}</div>
      <div class="pr-controls">
        <button class="btn primary big" data-pr="play">${icon(game.playing ? 'pause' : 'play')}<span>${t(game.playing ? 'pr.pause' : 'pr.start')}</span></button>
        <div class="seg speed"><span>${t('pr.speed')}</span>${CFG.speeds.map((sp, i) => `<button data-pr="speed" data-v="${i}" class="${game.speed === i ? 'on' : ''}">${sp}</button>`).join('')}</div>
        <button class="btn" data-pr="next" data-tip="${t('pr.next')}">${icon('advance')}<span>${t('pr.next')}</span></button>
        <button class="btn" data-pr="restart" data-tip="${t('pr.restart')}">${icon('restart')}<span>${t('pr.restart')}</span></button>
        <button class="btn" data-pr="summary" data-tip="${t('pr.summary')}">${icon('summary')}<span>${t('pr.summary')}</span></button>
        ${langSeg()}
        <button class="btn" data-pr="exit" data-tip="${t('pr.exit')}">${icon('exit')}<span>${t('pr.exit')}</span></button>
      </div>`;
  }

  function renderPresent(m) {
    const s = game.state, st = game.stats;
    renderPresentHead();
    const sp = Show.active ? Show.spots() : null;
    const on = (list, id) => (sp && list && list.includes(id) ? ' sh-on' : '');
    const kpi = (id, ic) => `<div class="kpi${on(sp && sp.k, id)}" data-k="${id}" data-tone="${m[id].tone || ''}">${icon(ic)}<span>${t(`stat.${id}`)}</span><b>${m[id].compact || m[id].val}</b><small>${m[id].sub}</small>${m[id].meter !== undefined ? `<i class="meter"><i style="width:${U.clamp(m[id].meter, 0, 1) * 100}%"></i></i>` : ''}</div>`;
    const mods = s.modifiers.length ? `<ul class="mods">${s.modifiers.map((md) => `<li><span>${t(`mod.${md.key}`)}</span><b>${modDays(md)}</b></li>`).join('')}</ul>` : `<p class="muted">${t('pr.none')}</p>`;
    $('prLeft').innerHTML = `
      <h4>${t('pr.status')}</h4>${conditionHtml(st.condition)}
      <div class="kpis${sp && sp.k.length ? ' sh-dim' : ''}">${STATS.map(([id, ic]) => kpi(id, ic)).join('')}</div>
      <h4>${t('pr.effects')}</h4>${mods}`;
    if (Show.active) {
      const charts = [['pop', popChart()], ['power', powerChart()], ['water', waterChart()]];
      $('prRight').innerHTML = `<div class="sh-charts${sp && sp.c.length ? ' sh-dim' : ''}">${charts.map(([id, h]) => `<div class="chw${on(sp && sp.c, id)}">${h}</div>`).join('')}</div>
        <h4>${t('ov.chronicle')}</h4>${chronicle(4)}`;
    } else $('prRight').innerHTML = `${popChart()}${powerChart()}${moneyChart()}
      <h4>${t('ov.chronicle')}</h4>${chronicle(5)}`;
    I18N.apply($('present'));
  }

  function problems(s, st) {
    const out = [];
    if (!s.buildings.some((b) => b.type === 'residential')) out.push(t('p.noHomes'));
    if (st.powerDemand > 0 && st.pr < 1) out.push(t('p.power', { n: num(st.powerDemand - st.powerCap) }));
    if (st.waterDemand > 0 && st.wr < 1) out.push(t('p.water', { n: num(st.waterDemand - st.waterCap) }));
    if (st.inactive) out.push(t('p.noRoad', { n: st.inactive }));
    if (s.money < 0) out.push(t('p.debt'));
    else if (st.net < 0) out.push(t('p.deficit', { v: U.money(-st.net) }));
    if (s.pop > 15 && st.comJobs === 0) out.push(t('p.noShops'));
    else if (s.pop > 20 && st.employment < 0.85) out.push(t('p.jobs'));
    if (st.housing > 0 && s.pop >= st.housing * 0.95 && st.service >= 1) out.push(t('p.full'));
    if (s.pop > 0 && s.happiness < 45) out.push(t('p.unhappy'));
    return out.slice(0, 3);
  }

  function dailyReport(res) {
    const s = game.state, b = res.before, st = game.stats;
    const dp = s.pop - res.popFrom;
    const probs = problems(s, st);
    const el = $('daily');
    el.innerHTML = `
      <header><span>${t('d.title', { n: res.day })}</span><button class="link" data-act="close-daily" aria-label="×">${icon('close')}</button></header>
      <p class="daily-what">${t('d.what')}</p>
      <div class="daily-grid">
        <div><span>${t('d.earned')}</span><b class="pos">+${U.money(b.income)}</b></div>
        <div><span>${t('d.spent')}</span><b class="neg">−${U.money(b.expenses)}</b></div>
        <div><span>${t('d.power')}</span><b class="${b.powerDemand > b.powerCap ? 'neg' : ''}">${num(b.powerDemand)} <small>${t('d.of', { b: num(b.powerCap), u: MW() })}</small></b></div>
        <div><span>${t('d.water')}</span><b class="${b.waterDemand > b.waterCap ? 'neg' : ''}">${num(b.waterDemand)} <small>${t('d.of', { b: num(b.waterCap), u: M3() })}</small></b></div>
        <div class="wide"><span>${t('d.pop')}</span><b class="${dp > 0 ? 'pos' : dp < 0 ? 'neg' : ''}">${num(res.popFrom)} → ${num(s.pop)} <small>(${dp > 0 ? '+' : dp < 0 ? '−' : '±'}${num(Math.abs(dp))})</small></b></div>
      </div>
      <h5>${t(probs.length ? 'd.attention' : 'd.allGood')}</h5>
      ${probs.length ? `<ul>${probs.map((p) => `<li>${p}</li>`).join('')}</ul>` : `<p class="daily-ok">${t('d.noProblems')}</p>`}`;
    el.classList.remove('hidden');
  }

  function notify(key, p, kind = 'info') {
    const feed = $('feed');
    const n = document.createElement('div');
    n.className = `note k-${kind}`;
    n.innerHTML = `${icon(kind === 'bad' || kind === 'warn' ? 'alert' : kind === 'good' ? 'trend' : 'info')}<span>${entryText({ k: key, p })}</span><small>${t('ch.dayN', { n: game.state ? game.state.day : 1 })}</small>`;
    feed.prepend(n);
    while (feed.children.length > 3) feed.lastElementChild.remove();
    setTimeout(() => n.classList.add('out'), 6500);
    setTimeout(() => n.remove(), 7000);
  }

  function eventParams(ev) {
    const p = { ...ev.params, city: cityName(game.state) };
    if (p.bt) p.b = t(`b.${p.bt}`);
    return p;
  }

  function showEvent(ev) {
    const def = Events.DEFS[ev.id];
    const el = $('eventModal');
    el.innerHTML = `<div class="ev-card" data-tone="${def.tone}">
      <div class="ev-tag">${icon(def.tone === 'good' ? 'trend' : 'alert')}<span>${t(`tag.${def.tag}`)}</span><small>${t('ev.day', { n: ev.day })}</small></div>
      <h2>${t(`ev.${ev.id}.title`)}</h2>
      <p>${t(`ev.${ev.id}.text`, eventParams(ev))}</p>
      <div class="ev-choices">${def.choices.map((c, i) => {
        const poor = c.cost && game.state.money < c.cost;
        return `<button data-i="${i}" ${poor ? 'disabled' : ''}><b>${t(`ev.${ev.id}.c${i}`)}</b><span>${t(`ev.${ev.id}.d${i}`)}</span>${poor ? `<em>${t('ev.poor')}</em>` : ''}</button>`;
      }).join('')}</div>
      <small class="ev-foot">${t('ev.foot')}</small>
    </div>`;
    el.classList.remove('hidden');
    el.querySelectorAll('button[data-i]').forEach((b) => b.addEventListener('click', () => game.resolveEvent(+b.dataset.i)));
  }

  function hideEvent() { $('eventModal').classList.add('hidden'); }

  function confirmBox(prefix, onYes) {
    const el = $('confirm');
    el.innerHTML = `<div class="ev-card small"><h2>${t(`${prefix}.title`)}</h2><p>${t(`${prefix}.text`)}</p><div class="actions"><button class="btn" data-c="no">${t('cf.cancel')}</button><button class="btn primary" data-c="yes">${t(`${prefix}.yes`)}</button></div></div>`;
    el.classList.remove('hidden');
    el.onclick = (e) => {
      const b = e.target.closest('[data-c]');
      if (!b && e.target !== el) return;
      el.classList.add('hidden');
      if (b && b.dataset.c === 'yes') onYes();
    };
  }

  function showSummary() {
    const s = game.state, st = game.stats, a = s.start;
    const el = $('confirm');
    let body;
    if (!a || s.day <= a.day) body = `<p>${t('sm.empty')}</p>`;
    else {
      const cmp = (label, from, to, fmt, good) => {
        const d = to - from;
        const tone = d === 0 ? '' : (d > 0) === good ? 'pos' : 'neg';
        return `<div class="sm-row"><span>${label}</span><b>${fmt(from)} → ${fmt(to)}</b><em class="${tone}">${d > 0 ? '+' : d < 0 ? '−' : '±'}${fmt(Math.abs(d))}</em></div>`;
      };
      const built = s.buildings.filter((b) => b.type !== 'road').length;
      body = `<p class="sm-period">${t('sm.period', { a: a.day, b: s.day })}</p>
        <div class="sm-grid">
          ${cmp(t('sm.pop'), a.pop, s.pop, num, true)}
          ${cmp(t('sm.budget'), a.money, Math.round(s.money), U.money, true)}
          ${cmp(t('sm.happy'), a.happiness, Math.round(s.happiness), (v) => `${v}%`, true)}
          ${cmp(t('sm.built'), a.built, built, num, true)}
          <div class="sm-row"><span>${t('sm.events')}</span><b>${num((s.decisions || 0) - (a.decisions || 0))}</b></div>
          <div class="sm-row"><span>${t('sm.levels')}</span><b>${num((s.levelUps || 0) - (a.levelUps || 0))}</b></div>
          <div class="sm-row"><span>${t('sm.milestones')}</span><b>${s.milestones.filter((x) => !(a.milestones || []).includes(x)).map(num).join(', ') || '—'}</b></div>
        </div>
        <div class="charts two">${popChart()}${powerChart()}</div>`;
    }
    el.innerHTML = `<div class="ev-card summary"><div class="ev-tag">${icon('summary')}<span>${cityName(s)}</span></div><h2>${t('sm.title')}</h2>${body}<div class="actions"><button class="btn primary" data-c="no">${t('sm.close')}</button></div></div>`;
    el.classList.remove('hidden');
    el.onclick = (e) => { if (e.target.closest('[data-c]') || e.target === el) el.classList.add('hidden'); };
  }

  function showIntro(hasSave) {
    const el = $('intro');
    el.innerHTML = `<div class="intro-card">
      <div class="intro-top">${langSeg()}</div>
      <div class="intro-brand">${LOGO}<div><h1>NEXUS</h1><span>${t('app.tagline')}</span></div></div>
      <p class="lede">${t('in.lede')}</p>
      <div class="intro-actions">
        <button class="btn primary" data-start="new">${icon('residential')}<span><b>${t('in.new')}</b><small>${t('in.newSub')}</small></span></button>
        <button class="btn" data-start="demo">${icon('play')}<span><b>${t('in.demo')}</b><small>${t('in.demoSub')}</small></span></button>
        <button class="btn" data-start="show">${icon('present')}<span><b>${t('in.show')}</b><small>${t('in.showSub')}</small></span></button>
      </div>
      ${hasSave ? `<button class="link-btn" data-start="continue">${icon('save')} ${t('in.continue')}</button>` : ''}
    </div>`;
    el.classList.remove('hidden');
    document.body.classList.add('menu');
    el.querySelectorAll('[data-start]').forEach((b) => b.addEventListener('click', () => game.begin(b.dataset.start)));
  }

  function setPanelOpen(open) {
    $('panel').classList.toggle('collapsed', !open);
    $('panelHandle').setAttribute('aria-expanded', String(open));
  }

  function introOpen() { return !$('intro').classList.contains('hidden'); }

  function hideIntro() {
    $('intro').classList.add('hidden');
    document.body.classList.remove('menu');
  }

  function tip(x, y, html) {
    const el = $('tip');
    if (!html) { el.classList.add('hidden'); return; }
    el.innerHTML = html;
    el.classList.remove('hidden');
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = `${Math.min(window.innerWidth - w - 8, x + 16)}px`;
    el.style.top = `${Math.min(window.innerHeight - h - 8, y + 18)}px`;
  }

  function dailyOpen() { return !$('daily').classList.contains('hidden'); }
  function hideDaily() { $('daily').classList.add('hidden'); }

  function dayProgress(p) {
    const w = `${p * 100}%`;
    $('dayProg').style.width = w;
    const b = document.getElementById('dayProg2');
    if (b) b.style.width = w;
  }

  const LOGO = '<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l11 6.3v13.4L16 29 5 22.7V9.3z" fill="#2b302b" stroke="#e3a23b" stroke-width="1.4"/><path d="M16 9.5l6 3.5-6 3.5-6-3.5z" fill="#e3a23b"/><path d="M10 13v6.5l6 3.5V16.5z" fill="#b97f2a"/><path d="M22 13v6.5L16 23V16.5z" fill="#8a5e20"/></svg>';

  return { init, build, refresh, notify, showEvent, hideEvent, showIntro, introOpen, hideIntro, tip, dayProgress, updateSim, confirmBox, dailyReport, dailyOpen, hideDaily, showSummary, entryText, setPanelOpen, LOGO };
})();
