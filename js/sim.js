const Sim = (() => {
  const MULT = ['powerDemandMult', 'waterDemandMult', 'maintMult', 'taxMult', 'utilMult', 'commerceMult', 'solarMult', 'pollutionMult'];
  const MILESTONES = [50, 100, 250, 500, 1000, 2000];
  const output = (r) => 0.35 + 0.65 * r;

  function totals(s) {
    const m = { powerCap: 0, waterCap: 0, powerDemandMult: 1, waterDemandMult: 1, maintMult: 1, taxMult: 1, happiness: 0, dailyCost: 0, utilMult: 1, commerceMult: 1, solarMult: 1, pollutionMult: 1 };
    for (const mod of s.modifiers) for (const k in mod.fx) {
      if (MULT.includes(k)) m[k] *= mod.fx[k];
      else m[k] += mod.fx[k];
    }
    return m;
  }

  function gap(a, sa, b, sb) {
    const dx = Math.max(b.x - (a.x + sa - 1), a.x - (b.x + sb - 1), 0);
    const dy = Math.max(b.y - (a.y + sa - 1), a.y - (b.y + sb - 1), 0);
    return Math.max(dx, dy);
  }

  function levelOf(b) {
    const d = BUILDINGS[b.type];
    return d.levels ? d.levels[b.level - 1] : d;
  }

  function analyze(s) {
    const m = totals(s);
    const tax = CFG.taxLevels[s.taxLevel];
    const st = { powerCap: 0, waterCap: 0, powerDemand: 0, waterDemand: 0, housing: 0, comJobs: 0, utilJobs: 0, maint: 0, inactive: 0, count: {}, mods: m };
    const homes = [], parks = [], polluters = [], shops = [];

    for (const b of s.buildings) {
      const d = BUILDINGS[b.type];
      st.maint += d.maint;
      st.count[b.type] = (st.count[b.type] || 0) + 1;
      if (b.type === 'road') { b.active = true; continue; }
      b.active = World.hasRoadAccess(s, b);
      b.occ = 0;
      b.filled = 0;
      if (!b.active) { st.inactive++; continue; }
      const lv = levelOf(b);
      if (lv.housing) { st.housing += lv.housing; homes.push(b); }
      if (lv.jobs) {
        if (b.type === 'commercial') { st.comJobs += lv.jobs; shops.push(b); }
        else st.utilJobs += lv.jobs;
      }
      if (lv.needPower) st.powerDemand += lv.needPower;
      if (lv.needWater) st.waterDemand += lv.needWater;
      if (d.power) st.powerCap += d.power * (d.needWater ? output(s.prevWr) : 1) * (b.type === 'solar' ? m.solarMult : 1);
      if (d.water) st.waterCap += d.water * (d.needPower ? output(s.prevPr) : 1);
      if (b.type === 'park') parks.push(b);
      if (d.pollution) polluters.push(b);
    }

    st.powerCap = st.powerCap * m.utilMult + m.powerCap;
    st.waterCap = st.waterCap * m.utilMult + m.waterCap;
    st.powerDemand = (st.powerDemand + s.pop * CFG.powerPerResident) * m.powerDemandMult;
    st.waterDemand = (st.waterDemand + s.pop * CFG.waterPerResident) * m.waterDemandMult;
    st.pr = st.powerDemand > 0 ? Math.min(1, st.powerCap / st.powerDemand) : 1;
    st.wr = st.waterDemand > 0 ? Math.min(1, st.waterCap / st.waterDemand) : 1;
    st.service = Math.min(st.pr, st.wr);

    const jobService = 0.35 + 0.65 * st.service;
    st.comJobsEff = st.comJobs * jobService;
    st.jobs = st.comJobsEff + st.utilJobs;
    st.housingEff = st.housing * (0.5 + 0.5 * st.service);
    st.workers = s.pop * CFG.workerShare;
    st.employed = Math.min(st.workers, st.jobs);
    st.employment = st.workers > 0 ? st.employed / st.workers : 1;
    const fill = st.jobs > 0 ? st.employed / st.jobs : 0;
    const comFilled = st.comJobsEff * fill;

    st.taxIncome = s.pop * CFG.residentTax * tax.mult * m.taxMult;
    st.commerceIncome = comFilled * CFG.commerceRevenue * m.commerceMult;
    st.income = st.taxIncome + st.commerceIncome;
    st.upkeep = st.maint * m.maintMult;
    st.programs = m.dailyCost;
    st.expenses = st.upkeep + st.programs;
    st.net = st.income - st.expenses;

    let wsum = 0, parkSum = 0, polSum = 0;
    const pd = BUILDINGS.park;
    for (const h of homes) {
      let park = 0, pol = 0;
      for (const p of parks) {
        const g = gap(h, 1, p, 1);
        if (g <= pd.radius) park += pd.happiness * (1 - g / (pd.radius + 1.5));
      }
      for (const p of polluters) {
        const d = BUILDINGS[p.type];
        const g = gap(h, 1, p, d.size);
        if (g <= d.radius) pol += d.pollution * m.pollutionMult * (1 - g / (d.radius + 1));
      }
      h.park = Math.min(26, park);
      h.pollution = pol;
      h.local = h.park - pol;
      const w = levelOf(h).housing;
      wsum += w;
      parkSum += h.park * w;
      polSum += pol * w;
    }
    st.parkAvg = wsum ? parkSum / wsum : 0;
    st.pollutionAvg = wsum ? polSum / wsum : 0;

    const f = {
      base: 52,
      parks: st.parkAvg,
      pollution: -st.pollutionAvg,
      employment: s.pop > 0 ? U.clamp((st.employment - 0.9) * 70, -28, 5) : 0,
      shortages: -((1 - st.pr) * 45 + (1 - st.wr) * 45),
      taxes: tax.happy,
      events: m.happiness,
      debt: s.money < 0 ? -15 : 0,
      shops: s.pop > 30 && st.comJobs === 0 ? -10 : 0,
      crowding: s.pop > st.housingEff + 2 ? -8 : 0,
    };
    st.factors = f;
    st.happinessTarget = U.clamp(Object.values(f).reduce((a, b) => a + b, 0), 0, 100);

    const potential = st.jobs / CFG.workerShare;
    let rd = (potential - st.housing) / Math.max(25, st.housing) + (s.happiness - 55) / 120;
    if (st.housing < 40) rd = Math.max(rd, 0.6);
    st.resDemand = U.clamp(rd, -1, 1);
    st.comDemand = s.pop > 0 ? U.clamp((st.workers - st.jobs) / Math.max(15, st.jobs), -1, 1) : 0;

    const occ = st.housing > 0 ? Math.min(1, s.pop / st.housing) : 0;
    for (const h of homes) h.occ = Math.round(levelOf(h).housing * occ);
    for (const c of shops) c.filled = Math.round(levelOf(c).jobs * jobService * fill);

    st.condition = condition(s, st);
    return st;
  }

  function condition(s, st) {
    if (!s.buildings.some((b) => b.type !== 'road')) return { key: 'founding', tone: 'neutral', note: 'foundingNote', issues: [] };
    const issues = [];
    if (st.pr < 1) issues.push(['iss.power']);
    if (st.wr < 1) issues.push(['iss.water']);
    if (st.net < 0) issues.push(['iss.deficit']);
    if (st.inactive) issues.push(['iss.noRoad', { n: st.inactive }]);
    if (s.pop > 20 && st.employment < 0.85) issues.push(['iss.jobs']);
    if (s.pop > 0 && s.happiness < 45) issues.push(['iss.unhappy']);
    if (s.money < 0 || st.service < 0.75 || (s.pop > 0 && s.happiness < 30)) return { key: 'crisis', tone: 'bad', issues };
    if (issues.length) return { key: 'strained', tone: 'warn', issues };
    if (s.happiness >= 68 && st.net > 0) return { key: 'thriving', tone: 'good', note: 'thrivingNote', issues };
    return { key: 'stable', tone: 'neutral', note: 'stableNote', issues };
  }

  function grow(s, st, out) {
    const occ = st.housing > 0 ? s.pop / st.housing : 0;
    const ready = [];
    const readyShops = [];
    for (const b of s.buildings) {
      if (b.type === 'residential') {
        const ok = b.active && b.level < 3 && st.service >= 0.97 && occ >= 0.85 && st.resDemand > 0.05 && s.happiness + (b.local || 0) >= 58;
        b.growth = ok ? (b.growth || 0) + 1 : Math.max(0, (b.growth || 0) - 1);
        if (ok && b.growth >= 3) ready.push(b);
      } else if (b.type === 'commercial') {
        const ok = b.active && b.level < 3 && st.service >= 0.97 && st.comDemand > 0.05 && s.happiness >= 50;
        b.growth = ok ? (b.growth || 0) + 1 : Math.max(0, (b.growth || 0) - 1);
        if (ok && b.growth >= 3) readyShops.push(b);
      }
    }
    ready.sort((a, b) => (b.local || 0) - (a.local || 0) || a.level - b.level);
    readyShops.sort((a, b) => a.level - b.level);
    for (const b of [...ready.slice(0, 2), ...readyShops.slice(0, 1)]) {
      b.level++;
      b.growth = 0;
      out.levelUps.push(b);
    }
  }

  function advanceDay(s) {
    const st = analyze(s);
    const out = { levelUps: [], notices: [], net: st.net, before: st, popFrom: s.pop, day: s.day };

    s.happiness = U.clamp(s.happiness + (st.happinessTarget - s.happiness) * 0.45, 0, 100);

    const vacancy = st.housingEff - s.pop;
    if (vacancy >= 1) {
      const appeal = U.clamp((s.happiness - 30) / 45, 0, 1);
      const jobFactor = s.pop < 30 ? 1 : U.clamp(st.jobs / Math.max(1, st.workers), 0.35, 1.15);
      let g = vacancy * 0.24 * appeal * jobFactor;
      if (appeal > 0) g = Math.max(g, Math.min(vacancy, 4));
      s.pop += Math.floor(g);
    } else if (vacancy < -1) {
      s.pop += Math.ceil(vacancy * 0.5);
    }
    if (s.pop > 0 && s.happiness < 30) s.pop -= Math.ceil(s.pop * 0.05);
    s.pop = Math.max(0, Math.round(s.pop));

    s.money += st.net;
    s.negDays = st.net < 0 ? s.negDays + 1 : 0;
    s.prevPr = st.pr;
    s.prevWr = st.wr;

    grow(s, st, out);

    for (const mod of s.modifiers) if (mod.days !== null) mod.days--;
    for (const mod of s.modifiers) if (mod.days !== null && mod.days <= 0) out.notices.push({ kind: 'info', key: 'n.modEnded', p: { mod: mod.key } });
    s.modifiers = s.modifiers.filter((mod) => mod.days === null || mod.days > 0);
    s.levelUps = (s.levelUps || 0) + out.levelUps.length;
    if (out.levelUps.length) out.notices.push({ kind: 'good', key: 'n.levelUp', p: { n: out.levelUps.length } });

    s.day++;
    const next = analyze(s);
    record(s, next);

    if (next.pr < 1 && st.pr >= 1) out.notices.push({ kind: 'bad', key: 'n.powerShort', p: { a: Math.round(next.powerDemand), b: Math.round(next.powerCap) } });
    if (next.wr < 1 && st.wr >= 1) out.notices.push({ kind: 'bad', key: 'n.waterShort', p: { a: Math.round(next.waterDemand), b: Math.round(next.waterCap) } });
    if (next.pr >= 1 && st.pr < 1) out.notices.push({ kind: 'good', key: 'n.powerOk' });
    if (next.wr >= 1 && st.wr < 1) out.notices.push({ kind: 'good', key: 'n.waterOk' });
    if (s.money < 0 && s.money - st.net >= 0) out.notices.push({ kind: 'bad', key: 'n.debt' });
    for (const ms of MILESTONES) {
      if (s.pop >= ms && !s.milestones.includes(ms)) {
        s.milestones.push(ms);
        out.notices.push({ kind: 'good', key: 'n.milestone', p: { n: ms } });
      }
    }
    out.stats = next;
    return out;
  }

  function record(s, st) {
    const h = s.history;
    const e = {
      day: s.day, pop: s.pop, money: Math.round(s.money), happiness: Math.round(s.happiness),
      pd: Math.round(st.powerDemand), pc: Math.round(st.powerCap), wd: Math.round(st.waterDemand), wc: Math.round(st.waterCap),
    };
    if (h.length && h[h.length - 1].day === s.day) h[h.length - 1] = e;
    else h.push(e);
    while (h.length > CFG.historyLength) h.shift();
  }

  return { analyze, advanceDay, levelOf, totals, record };
})();
