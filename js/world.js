const World = (() => {
  const N = CFG.N;
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const idx = (x, y) => y * N + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

  function generate(seed) {
    const tiles = new Array(N * N);
    const pondX = 20 + U.hash(1, 2, seed) * 2, pondY = 19 + U.hash(3, 4, seed) * 2;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const wob = (U.fbm(x * 0.4, y * 0.4, seed + 7) - 0.5) * 0.55;
        const lake = Math.hypot((x - 3.2) / 4, (y - 3.4) / 3.3) + wob;
        const rc = 2.3 + Math.sin(y * 0.31 + 0.6) * 1.2 + (U.fbm(0.5, y * 0.21, seed + 3) - 0.5) * 1.4;
        const river = y > 4 && Math.abs(x - rc) < 0.95 + y * 0.013;
        const pond = Math.hypot(x - pondX, (y - pondY) * 1.15) + wob < 1.7;
        const water = lake < 1 || river || pond;
        tiles[idx(x, y)] = { t: water ? 'water' : 'grass', tree: 0, v: U.fbm(x * 0.22, y * 0.22, seed + 11), d: 0 };
      }
    }
    let frontier = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = tiles[idx(x, y)];
      if (t.t !== 'water') continue;
      t.d = 9;
      if (DIRS.some(([dx, dy]) => inb(x + dx, y + dy) && tiles[idx(x + dx, y + dy)].t !== 'water')) { t.d = 1; frontier.push([x, y]); }
    }
    for (let depth = 2; depth <= 4; depth++) {
      const next = [];
      for (const [x, y] of frontier) for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (inb(nx, ny) && tiles[idx(nx, ny)].d === 9) { tiles[idx(nx, ny)].d = depth; next.push([nx, ny]); }
      }
      frontier = next;
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = tiles[idx(x, y)];
      if (t.t === 'water') continue;
      const shore = DIRS.some(([dx, dy]) => inb(x + dx, y + dy) && tiles[idx(x + dx, y + dy)].t === 'water');
      if (shore) t.t = 'sand';
      const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
      const forest = U.fbm(x * 0.21, y * 0.21, seed + 23) + (edge < 3 ? 0.12 : 0) - (Math.hypot(x - 14, y - 13) < 7 ? 0.14 : 0);
      if (!shore && (forest > 0.62 || U.hash(x, y, seed + 5) < 0.025)) t.tree = U.hash(x, y, seed + 9) < 0.42 ? 2 : 1;
    }
    return tiles;
  }

  function createState(seed, city) {
    const s = {
      version: 2, seed, city, day: 1, money: CFG.startMoney, pop: 0, happiness: 60, taxLevel: 1,
      tiles: generate(seed), buildings: [], nextId: 1, modifiers: [], cooldowns: {}, history: [], log: [], decisions: 0, levelUps: 0,
      prevPr: 1, prevWr: 1, negDays: 0, pendingEvent: null, milestones: [], mode: 'new', guideDone: false,
    };
    index(s);
    return s;
  }

  function index(s) {
    s.grid = new Int32Array(N * N).fill(-1);
    s.byId = new Map();
    for (const b of s.buildings) register(s, b);
  }

  function register(s, b) {
    s.byId.set(b.id, b);
    const n = BUILDINGS[b.type].size;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) s.grid[idx(b.x + i, b.y + j)] = b.id;
  }

  function tile(s, x, y) { return inb(x, y) ? s.tiles[idx(x, y)] : null; }

  function at(s, x, y) {
    if (!inb(x, y)) return null;
    const id = s.grid[idx(x, y)];
    return id < 0 ? null : s.byId.get(id);
  }

  function isRoad(s, x, y) {
    const b = at(s, x, y);
    return !!b && b.type === 'road';
  }

  function perimeter(x, y, n) {
    const out = [];
    for (let i = 0; i < n; i++) out.push([x + i, y - 1], [x + i, y + n], [x - 1, y + i], [x + n, y + i]);
    return out;
  }

  function hasRoadAccess(s, b) {
    return perimeter(b.x, b.y, BUILDINGS[b.type].size).some(([x, y]) => isRoad(s, x, y));
  }

  function nearWater(s, x, y, n) {
    return perimeter(x, y, n).some(([px, py]) => { const t = tile(s, px, py); return t && t.t === 'water'; });
  }

  function check(s, type, x, y, ignoreMoney) {
    const def = BUILDINGS[type];
    const n = def.size;
    let trees = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const t = tile(s, x + i, y + j);
      if (!t) return { ok: false, reason: 'r.outside' };
      if (t.t === 'water') return { ok: false, reason: 'r.water' };
      if (s.grid[idx(x + i, y + j)] >= 0) return { ok: false, reason: 'r.occupied' };
      if (t.tree) trees++;
    }
    if (def.rule === 'nearWater' && !nearWater(s, x, y, n)) return { ok: false, reason: 'r.shore' };
    const cost = def.cost + trees * CFG.treeClearCost;
    if (!ignoreMoney && s.money < cost) return { ok: false, reason: 'r.money', cost };
    let warn = null;
    if (type !== 'road' && !perimeter(x, y, n).some(([px, py]) => isRoad(s, px, py))) warn = 'r.noRoad';
    return { ok: true, cost, warn, trees };
  }

  function place(s, type, x, y, free) {
    const c = check(s, type, x, y, free);
    if (!c.ok) return null;
    const n = BUILDINGS[type].size;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) s.tiles[idx(x + i, y + j)].tree = 0;
    const b = { id: s.nextId++, type, x, y, level: 1, growth: 0 };
    s.buildings.push(b);
    register(s, b);
    if (!free) s.money -= c.cost;
    return { b, cost: free ? 0 : c.cost };
  }

  function remove(s, b) {
    const n = BUILDINGS[b.type].size;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) s.grid[idx(b.x + i, b.y + j)] = -1;
    s.byId.delete(b.id);
    s.buildings.splice(s.buildings.indexOf(b), 1);
    const refund = Math.round(BUILDINGS[b.type].cost * CFG.refund);
    s.money += refund;
    return refund;
  }

  function linePath(x0, y0, x1, y1) {
    const out = [];
    const sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0);
    let x = x0, y = y0;
    out.push([x, y]);
    while (x !== x1) { x += sx; out.push([x, y]); }
    while (y !== y1) { y += sy; out.push([x, y]); }
    return out;
  }

  function roadLine(s, x0, y0, x1, y1, highway) {
    for (const [x, y] of linePath(x0, y0, x1, y1)) {
      const r = place(s, 'road', x, y, true);
      if (r && highway) r.b.highway = true;
    }
  }

  function createFresh(seed) {
    const s = createState(seed, seed % 6);
    s.mode = 'new';
    let y = 13;
    while (y < N - 2 && [N - 1, N - 2, N - 3, N - 4, N - 5].some((x) => tile(s, x, y).t === 'water')) y++;
    roadLine(s, N - 1, y, N - 5, y, true);
    return s;
  }

  function createDemo() {
    const s = createState(4207, 'demo');
    s.mode = 'demo';
    const P = (type, x, y, level = 1) => {
      const r = place(s, type, x, y, true);
      if (r) r.b.level = level;
      return r && r.b;
    };
    roadLine(s, 25, 11, 3, 11, false);
    s.byId.forEach((b) => { if (b.x === 25) b.highway = true; });
    roadLine(s, 9, 6, 9, 21);
    roadLine(s, 14, 6, 14, 21);
    roadLine(s, 10, 16, 19, 16);
    roadLine(s, 19, 12, 19, 21);
    roadLine(s, 15, 21, 18, 21);
    roadLine(s, 10, 21, 13, 21);

    const homes = [
      [8, 12, 2], [8, 13, 1], [8, 14, 1], [8, 15, 1], [8, 17, 1], [8, 18, 1], [8, 19, 1],
      [10, 12, 1], [10, 13, 2], [10, 14, 1], [10, 15, 1], [11, 15, 1], [12, 15, 1], [13, 15, 1],
      [10, 17, 1], [11, 17, 1], [13, 17, 1], [10, 20, 1], [11, 20, 1], [12, 20, 1], [13, 19, 1], [13, 20, 1],
      [15, 17, 1], [16, 17, 1], [15, 20, 1], [16, 20, 1], [17, 20, 1], [18, 20, 1], [18, 17, 1], [18, 18, 1],
      [20, 17, 1], [20, 18, 1], [20, 19, 1],
    ];
    homes.forEach(([x, y, l]) => P('residential', x, y, l));
    const shops = [[10, 10, 2], [11, 10, 1], [12, 10, 2], [13, 10, 1], [15, 12, 2], [16, 12, 1], [17, 12, 1], [15, 15, 1], [16, 15, 1], [12, 12, 1]];
    shops.forEach(([x, y, l]) => P('commercial', x, y, l));
    P('park', 12, 17);
    P('park', 10, 18);
    P('park', 13, 18);
    P('park', 17, 17);
    P('coal', 15, 7);
    P('solar', 20, 9);
    let pump = null;
    for (let x = 2; x < 9 && !pump; x++) for (const y of [10, 12]) {
      if (!pump && check(s, 'pump', x, y, true).ok && isRoad(s, x, 11)) pump = P('pump', x, y);
    }
    P('tower', 13, 12);
    s.money = 3400;
    s.day = 6;
    s.pop = 230;
    s.happiness = 64;
    s.cooldowns = { heat: 10, boom: 7 };
    s.milestones = [50, 100];
    return s;
  }


  function serialize(s) {
    const { grid, byId, ...rest } = s;
    return JSON.stringify(rest);
  }

  function deserialize(json) {
    const s = JSON.parse(json);
    if (!s || s.version !== 2) return null;
    index(s);
    return s;
  }

  return { N, DIRS, idx, inb, tile, at, isRoad, hasRoadAccess, nearWater, check, place, remove, linePath, createFresh, createDemo, serialize, deserialize };
})();
