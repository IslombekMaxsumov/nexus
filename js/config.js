const CFG = {
  N: 26,
  startMoney: 6000,
  workerShare: 0.55,
  powerPerResident: 0.3,
  waterPerResident: 0.22,
  residentTax: 0.6,
  commerceRevenue: 1.2,
  treeClearCost: 5,
  refund: 0.25,
  dayMs: [3800, 1700, 800],
  speeds: ['1×', '2×', '4×'],
  saveKey: 'nexus.city.v2',
  historyLength: 60,
  logLength: 80,
  taxLevels: [
    { mult: 0.75, happy: 6 },
    { mult: 1, happy: 0 },
    { mult: 1.3, happy: -9 },
  ],
};

const BUILDINGS = {
  road: { size: 1, cost: 10, maint: 0.4 },
  residential: {
    size: 1, cost: 120, maint: 2,
    levels: [{ housing: 8 }, { housing: 22 }, { housing: 42 }],
  },
  commercial: {
    size: 1, cost: 180, maint: 3,
    levels: [
      { jobs: 6, needPower: 3, needWater: 1 },
      { jobs: 14, needPower: 6, needWater: 2 },
      { jobs: 28, needPower: 10, needWater: 4 },
    ],
  },
  park: { size: 1, cost: 90, maint: 2, jobs: 1, radius: 3, happiness: 12 },
  coal: { size: 2, cost: 750, maint: 10, power: 90, needWater: 6, jobs: 14, pollution: 14, radius: 4 },
  solar: { size: 2, cost: 620, maint: 4, power: 34, jobs: 3 },
  pump: { size: 1, cost: 300, maint: 4, water: 55, needPower: 4, jobs: 4, rule: 'nearWater' },
  tower: { size: 1, cost: 460, maint: 6, water: 30, needPower: 2, jobs: 2 },
};

const TOOLS = [
  { id: 'select', key: 'Esc', icon: 'select' },
  { id: 'road', key: '1', icon: 'road' },
  { id: 'residential', key: '2', icon: 'residential' },
  { id: 'commercial', key: '3', icon: 'commercial' },
  { id: 'park', key: '4', icon: 'park' },
  { id: 'coal', key: '5', icon: 'coal' },
  { id: 'solar', key: '6', icon: 'solar' },
  { id: 'pump', key: '7', icon: 'pump' },
  { id: 'tower', key: '8', icon: 'tower' },
  { id: 'bulldoze', key: '9', icon: 'bulldoze' },
];

const DRAG_TOOLS = new Set(['road', 'residential', 'commercial', 'park', 'bulldoze']);

const bName = (type) => t(BUILDINGS[type] ? `b.${type}` : `tool.${type}`);
const lvName = (b) => (BUILDINGS[b.type].levels ? t(`lvl.${b.type}.${b.level}`) : bName(b.type));
