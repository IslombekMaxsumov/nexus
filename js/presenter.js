(() => {
  const $ = (id) => document.getElementById(id);
  const opener = window.opener && window.opener !== window ? window.opener : null;
  let chan = null;
  if (!opener) { try { chan = new BroadcastChannel('nexus-show'); } catch (e) { chan = null; } }
  let st = null, lastAt = 0, mode = 'full', shownCh = -1, shownMode = '', shownLang = '';

  function send(kind, extra) {
    const msg = { type: 'nexus-show', kind, ...extra };
    try { if (opener && !opener.closed) opener.postMessage(msg, '*'); else if (chan) chan.postMessage(msg); } catch (e) { }
  }
  const cmd = (c, arg) => send('cmd', { cmd: c, arg });

  function receive(d) {
    if (!d || d.type !== 'nexus-show') return;
    if (d.kind === 'ended') { st = null; lastAt = 0; render(); $('pvConn').querySelector('span').textContent = t('sh.p.ended'); return; }
    if (d.kind !== 'state') return;
    st = d;
    lastAt = performance.now();
    if (d.lang && d.lang !== I18N.lang) I18N.set(d.lang);
    render();
  }
  window.addEventListener('message', (e) => { if (!opener || e.source === opener) receive(e.data); });
  if (chan) chan.onmessage = (e) => receive(e.data);

  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function statics() {
    document.documentElement.lang = I18N.lang;
    $('pvTitle').textContent = t('sh.p.title');
    $('pvTotalLabel').textContent = t('sh.p.total');
    $('pvLangLabel').textContent = t('sh.p.lang');
    $('pvChaptersLabel').textContent = t('sh.p.chapters');
    $('pvKeysLabel').textContent = t('sh.p.keys');
    $('pvPrev').textContent = `← ${t('sh.p.prev')}`;
    $('pvNext').textContent = `${t('sh.p.next')} →`;
    $('pvReplay').textContent = t('sh.p.replay');
    $('pvRestart').textContent = t('sh.p.restart');
    $('pvTimeLabel').textContent = t('sh.p.time');
    $('pvNowLabel').textContent = t('sh.p.now');
    $('pvFull').textContent = t('sh.p.full');
    $('pvShort').textContent = t('sh.p.short');
    $('pvSimLabel').textContent = t('sh.p.sim');
    $('pvScreenLabel').textContent = t('sh.p.screen');
    $('pvAutoLabel').textContent = t('sh.p.auto');
    $('pvAdvLabel').textContent = t('sh.p.advance');
    $('pvLangs').innerHTML = I18N.LANGS.map((l) => `<button data-lang="${l}" class="${I18N.lang === l ? 'on' : ''}">${t(`lang.${l}`)}</button>`).join('');
    const keys = [['→ / PgDn', 'sh.p.k.next'], ['← / PgUp', 'sh.p.k.prev'], ['Space', 'sh.p.k.pause'], ['1–6', 'sh.p.k.jump'], ['R', 'sh.p.k.restart'], ['L', 'sh.p.k.lang'], ['F', 'sh.p.k.full'], ['S', 'sh.p.k.window'], ['N', 'sh.p.k.notes'], ['Esc', 'sh.p.k.exit']];
    $('pvKeys').innerHTML = keys.map(([k, v]) => `<dt>${k}</dt><dd>${t(v)}</dd>`).join('');
  }

  function render() {
    if (shownLang !== I18N.lang) { statics(); shownLang = I18N.lang; shownCh = -1; }
    const conn = $('pvConn');
    const live = st && performance.now() - lastAt < 3000;
    conn.classList.toggle('on', !!live);
    if (live) conn.querySelector('span').textContent = t('sh.p.connected');
    else if (!conn.querySelector('span').textContent || st) conn.querySelector('span').textContent = t('sh.p.waiting');
    const ch = st ? st.ch : 0;
    const c = SPEECH.chapters[ch];
    $('pvChapters').innerHTML = SPEECH.chapters.map((x, i) => `<li class="${i === ch && st ? 'on' : i < ch && st ? 'done' : ''}"><button data-goto="${i}"><em>${String(i + 1).padStart(2, '0')}</em><span>${x.title}</span><small>${fmt(x.dur)}</small></button></li>`).join('');
    $('pvToggle').textContent = st && st.paused ? `▶ ${t('sh.p.resume')}` : `❚❚ ${t('sh.p.pause')}`;
    document.querySelectorAll('.pv-ctl .btn').forEach((b) => { b.disabled = !live; });
    $('pvNext').disabled = !live || ch >= SPEECH.chapters.length - 1;
    $('pvNum').textContent = `${String(ch + 1).padStart(2, '0')} / ${String(SPEECH.chapters.length).padStart(2, '0')}`;
    $('pvChap').textContent = c.title;
    const time = st ? st.time : 0;
    $('pvTime').textContent = `${fmt(time)} / ${fmt(c.dur)}`;
    const before = SPEECH.chapters.slice(0, ch).reduce((a, x) => a + x.dur, 0);
    const done = st ? Math.min(SPEECH.total, before + Math.min(time, c.dur)) : 0;
    $('pvTotal').textContent = `${fmt(done)} / ${fmt(SPEECH.total)}`;
    $('pvBar').style.width = `${(done / SPEECH.total) * 100}%`;
    const now = $('pvNow');
    now.classList.toggle('done', !!(st && st.done));
    now.classList.toggle('paused', !!(st && st.paused));
    $('pvNowText').textContent = !st ? '—' : st.done ? t('sh.p.done') : st.label && st.label.k ? t(st.label.k, st.label.p) : '—';
    if (shownCh !== ch || shownMode !== mode) {
      $('pvText').innerHTML = mode === 'short' ? `<p class="on">${c.short}</p>` : c.paras.map((p, i) => `<p data-p="${i}">${p}</p>`).join('');
      $('pvScreen').textContent = c.screen;
      $('pvAuto').textContent = c.demos;
      $('pvAdv').textContent = c.advance;
      shownCh = ch; shownMode = mode;
      $('pvText').scrollTop = 0;
    }
    document.querySelectorAll('.pv-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    if (mode === 'full') {
      const p = SPEECH.paraAt(ch, time);
      document.querySelectorAll('#pvText p').forEach((el, i) => {
        const was = el.classList.contains('on');
        el.classList.toggle('on', i === p);
        el.classList.toggle('past', i < p);
        if (i === p && !was) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    }
    const s = st && st.stats;
    const row = (k, v, cls = '') => `<div class="${cls}"><span>${k}</span><b>${v}</b></div>`;
    $('pvSim').innerHTML = s ? [
      row(t('day'), st.day),
      row(t('sh.p.sim'), t(st.paused ? 'sh.p.paused' : 'sh.p.running'), st.paused ? 'warn' : 'good'),
      row(t('sh.r.pop'), U.num(s.pop)),
      row(t('sh.r.demand'), `${U.num(s.pd)} / ${U.num(s.pc)} ${t('u.mw')}`, s.pd > s.pc ? 'bad' : ''),
      row(t('sh.r.wdemand'), `${U.num(s.wd)} / ${U.num(s.wc)} ${t('u.m3')}`, s.wd > s.wc ? 'bad' : ''),
      row(t('sh.r.happy'), `${s.hap}%`),
      row(t('sh.r.money'), U.money(s.money)),
      st.pending ? row(t('sh.p.event'), '!', 'warn') : '',
    ].join('') : `<p class="muted">${t('sh.p.waiting')}</p>`;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.lang) cmd('lang', b.dataset.lang);
    else if (b.dataset.goto !== undefined) cmd('goto', +b.dataset.goto);
    else if (b.dataset.mode) { mode = b.dataset.mode; render(); }
    else if (b.dataset.cmd === 'restart') { if (confirm(t('sh.p.restartQ'))) cmd('restart'); }
    else if (b.dataset.cmd) cmd(b.dataset.cmd);
  });

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;
    const k = e.key.toLowerCase();
    if (['arrowright', 'pagedown'].includes(k)) cmd('next');
    else if (['arrowleft', 'pageup'].includes(k)) cmd('prev');
    else if (k === ' ' || k === 'k') cmd('toggle');
    else if (/^[1-6]$/.test(k)) cmd('goto', +k - 1);
    else if (k === 'r') { if (confirm(t('sh.p.restartQ'))) cmd('restart'); }
    else if (k === 'l') { const L = I18N.LANGS; cmd('lang', L[(L.indexOf(I18N.lang) + 1) % L.length]); }
    else if (k === 't') { mode = mode === 'full' ? 'short' : 'full'; render(); }
    else return;
    e.preventDefault();
  });

  setInterval(() => {
    if (!st || performance.now() - lastAt > 2500) send('hello');
    render();
  }, 1000);
  send('hello');
  render();
})();
