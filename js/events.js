const Events = (() => {
  const has = (s, id) => s.modifiers.some((m) => m.id === id);
  const active = (s, ...types) => s.buildings.some((b) => types.includes(b.type) && b.active);
  const roll = (s, salt) => U.hash(s.day, s.seed, salt);
  const mod = (s, id, key, days, fx) => {
    s.modifiers = s.modifiers.filter((m) => m.id !== id);
    s.modifiers.push({ id, key, days, fx });
  };

  function upgradeHomes(s, n) {
    const list = s.buildings
      .filter((b) => b.type === 'residential' && b.active && b.level < 3)
      .sort((a, b) => a.level - b.level || (b.local || 0) - (a.local || 0))
      .slice(0, n);
    list.forEach((b) => { b.level++; b.growth = 0; });
    return list;
  }

  const DEFS = {
    power: {
      tag: 'utilities', tone: 'bad', cooldown: 10,
      trigger: (s, st) => st.powerCap > 0 && st.powerDemand > st.powerCap && !has(s, 'power-import') && !has(s, 'blackouts'),
      params: (s, st) => ({ a: Math.round(st.powerDemand), b: Math.round(st.powerCap) }),
      choices: [
        { apply: (s) => mod(s, 'power-import', 'power-import', 5, { powerCap: 35, dailyCost: 70 }) },
        { apply: (s) => mod(s, 'blackouts', 'blackouts', 5, { powerDemandMult: 0.8, happiness: -8 }) },
        { apply: () => {} },
      ],
    },
    water: {
      tag: 'water', tone: 'bad', cooldown: 12,
      trigger: (s, st) => st.waterCap > 0 && st.waterDemand > st.waterCap * 0.9 && !has(s, 'heat') && !has(s, 'conserve') && !has(s, 'lease'),
      params: (s, st) => ({ n: Math.round((st.waterDemand / st.waterCap) * 100) }),
      choices: [
        { cost: 250, apply: (s) => mod(s, 'conserve', 'conserve', 8, { waterDemandMult: 0.85 }) },
        { apply: (s) => mod(s, 'lease', 'lease', 6, { waterCap: 30, dailyCost: 55 }) },
        { apply: () => {} },
      ],
    },
    budget: {
      tag: 'finance', tone: 'bad', cooldown: 10,
      trigger: (s, st) => s.day >= 3 && st.net < 0 && (s.money < 1500 || (s.negDays >= 5 && s.money < 2500)),
      params: (s, st) => ({ v: U.money(-st.net), m: U.money(s.money) }),
      choices: [
        { apply: (s) => mod(s, 'tax-hike', 'tax-hike', 7, { taxMult: 1.25, happiness: -7 }) },
        { apply: (s) => mod(s, 'defer', 'defer', 6, { maintMult: 0.6, utilMult: 0.85 }) },
        { apply: (s) => { s.money += 2000; mod(s, 'loan', 'loan', 14, { dailyCost: 160 }); } },
      ],
    },
    breakdown: {
      tag: 'infra', tone: 'bad', cooldown: 14,
      trigger: (s) => s.day >= 7 && active(s, 'coal', 'pump') && !has(s, 'parts') && roll(s, 11) < 0.14,
      params: (s) => ({ bt: active(s, 'coal') ? 'coal' : 'pump' }),
      choices: [
        { cost: 350, apply: () => {} },
        { apply: (s) => mod(s, 'parts', 'parts', 3, { utilMult: 0.85 }) },
      ],
    },
    heat: {
      tag: 'water', tone: 'warn', cooldown: 16,
      trigger: (s, st) => s.day >= 8 && s.pop >= 40 && st.waterCap > 0,
      params: (s, st) => ({ a: Math.round(st.waterDemand * 1.35), b: Math.round(st.waterCap) }),
      choices: [
        { apply: (s) => mod(s, 'heat', 'heatR', 5, { waterDemandMult: 1.1, happiness: -6 }) },
        { cost: 450, apply: (s) => mod(s, 'heat', 'heatT', 5, { waterDemandMult: 1.35, waterCap: 40 }) },
        { apply: (s) => mod(s, 'heat', 'heat', 5, { waterDemandMult: 1.35 }) },
      ],
    },
    smog: {
      tag: 'environment', tone: 'warn', cooldown: 16,
      trigger: (s, st) => s.pop >= 80 && st.pollutionAvg > 1 && !has(s, 'filters'),
      params: () => ({}),
      choices: [
        { cost: 500, apply: (s) => mod(s, 'filters', 'filters', null, { pollutionMult: 0.5 }) },
        { cost: 150, apply: (s) => mod(s, 'greenBelt', 'greenBelt', 8, { happiness: 3 }) },
        { apply: (s) => mod(s, 'smog', 'smog', 5, { happiness: -5 }) },
      ],
    },
    slump: {
      tag: 'economy', tone: 'warn', cooldown: 14,
      trigger: (s, st) => s.day >= 7 && st.comJobs > 0 && !has(s, 'upturn') && !has(s, 'invest') && roll(s, 23) < 0.16,
      params: () => ({}),
      choices: [
        { cost: 400, apply: (s) => mod(s, 'slump', 'stimulus', 6, { commerceMult: 0.95 }) },
        { apply: (s) => mod(s, 'slump', 'taxCut', 6, { commerceMult: 0.75, taxMult: 0.8, happiness: 4 }) },
        { apply: (s) => mod(s, 'slump', 'slump', 6, { commerceMult: 0.75 }) },
      ],
    },
    ecoBoom: {
      tag: 'economy', tone: 'good', cooldown: 14,
      trigger: (s, st) => s.day >= 7 && st.comJobs > 0 && !has(s, 'slump') && roll(s, 29) < 0.16,
      params: () => ({}),
      choices: [
        { cost: 300, apply: (s) => mod(s, 'upturn', 'invest', 6, { commerceMult: 1.45 }) },
        { apply: (s) => mod(s, 'upturn', 'upturn', 6, { commerceMult: 1.2 }) },
      ],
    },
    aquifer: {
      tag: 'discovery', tone: 'good', cooldown: 999,
      trigger: (s) => s.day >= 9 && s.pop >= 40 && roll(s, 31) < 0.2,
      params: () => ({}),
      choices: [
        { cost: 300, apply: (s) => mod(s, 'wells', 'wells', null, { waterCap: 25 }) },
        { apply: (s) => { s.money += 600; } },
        { apply: (s) => mod(s, 'reserve', 'reserve', 8, { happiness: 3 }) },
      ],
    },
    tech: {
      tag: 'tech', tone: 'good', cooldown: 999,
      trigger: (s) => s.day >= 8 && active(s, 'solar') && roll(s, 37) < 0.2,
      params: () => ({}),
      choices: [
        { cost: 400, apply: (s) => mod(s, 'solarTech', 'solarTech', null, { solarMult: 1.3 }) },
        { apply: () => {} },
      ],
    },
    boom: {
      tag: 'growth', tone: 'good', cooldown: 12,
      trigger: (s, st) => s.day >= 4 && s.pop >= 60 && s.happiness >= 60 && st.resDemand > 0.15,
      params: () => ({}),
      choices: [
        { apply: (s) => { s.pop = Math.round(s.pop * 1.15); mod(s, 'influx', 'influx', 6, { powerDemandMult: 1.1, waterDemandMult: 1.1 }); } },
        { cost: 350, apply: (s) => upgradeHomes(s, 3) },
        { apply: (s) => mod(s, 'calm', 'calm', 5, { happiness: 3 }) },
      ],
    },
  };

  const ORDER = ['power', 'water', 'budget', 'breakdown', 'heat', 'smog', 'slump', 'ecoBoom', 'aquifer', 'tech', 'boom'];

  function check(s, st) {
    if (s.pendingEvent) return s.pendingEvent;
    if (s.day - (s.lastEventDay || -99) < 3) return null;
    for (const id of ORDER) {
      if ((s.cooldowns[id] || 0) > s.day) continue;
      const ev = raise(s, id, st);
      if (ev) return ev;
    }
    return null;
  }

  function raise(s, id, st) {
    const d = DEFS[id];
    if (s.pendingEvent || !d || !d.trigger || !d.trigger(s, st)) return null;
    s.cooldowns[id] = s.day + d.cooldown;
    s.lastEventDay = s.day;
    s.pendingEvent = { id, params: d.params(s, st), day: s.day };
    return s.pendingEvent;
  }

  function resolve(s, i) {
    const ev = s.pendingEvent;
    if (!ev) return null;
    const c = DEFS[ev.id].choices[i];
    if (!c) return null;
    if (c.cost) {
      if (s.money < c.cost) return null;
      s.money -= c.cost;
    }
    c.apply(s);
    s.pendingEvent = null;
    s.decisions = (s.decisions || 0) + 1;
    return { ev: ev.id, choice: i };
  }

  return { DEFS, check, raise, resolve };
})();

function cityName(s) { return t(`city.${s.city}`); }
