const Render = (() => {
  const HW = 32, HH = 16, N = CFG.N, SIDE = 34;
  let canvas, ctx, dpr = 1, W = 0, H = 0, time = 0;
  const cam = { x: 0, y: N * HH, z: 1, tz: 1, ax: 0, ay: 0, fx: null, fy: null };
  const births = new Map();
  const floaters = [];
  let cars = [];
  let groundCache = null, groundKey = null;

  const P = (x, y, z = 0) => [(x - y) * HW, (x + y) * HH - z];

  function init(el) {
    canvas = el;
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
  }

  function layoutInsets() {
    const css = getComputedStyle(document.documentElement);
    const px = (name, fallback) => parseFloat(css.getPropertyValue(name)) || fallback;
    const top = px('--top', 56);
    if (window.matchMedia('(max-width: 720px)').matches) {
      return [0, 0, top + px('--tools', 60), (H * px('--sheet', 38)) / 100];
    }
    return [64, px('--panel', 312) + 4, top, 0];
  }

  function fit(left, right, top, boost = 1.12, bottom = 0) {
    if (left === undefined) [left, right, top, bottom] = layoutInsets();
    const availW = W - left - right, availH = H - top - bottom;
    const z = U.clamp(Math.min(availW / (N * HW * 2 + 40), availH / (N * HH * 2 + SIDE + 60)) * boost, 0.45, 1.6);
    cam.z = cam.tz = z;
    cam.x = -((left - right) / 2) / z;
    cam.y = N * HH + SIDE / 2 - ((top - bottom) / 2) / z;
  }

  function fitTo(left, right, top, boost) {
    const z0 = cam.z, x0 = cam.x, y0 = cam.y;
    fit(left, right, top, boost);
    const z = cam.z, x = cam.x, y = cam.y;
    cam.z = z0; cam.x = x0; cam.y = y0;
    cam.tz = z; cam.ax = W / 2; cam.ay = H / 2;
    cam.fx = x; cam.fy = y;
  }

  function screenToWorld(sx, sy) {
    return [(sx - W / 2) / cam.z + cam.x, (sy - H / 2) / cam.z + cam.y];
  }

  function screenToGrid(sx, sy, n = 1) {
    const [wx, wy] = screenToWorld(sx, sy);
    const gx = (wx / HW + wy / HH) / 2, gy = (wy / HH - wx / HW) / 2;
    if (n > 1) return { x: Math.round(gx - n / 2), y: Math.round(gy - n / 2) };
    return { x: Math.floor(gx), y: Math.floor(gy) };
  }

  function worldToScreen(wx, wy) {
    return [(wx - cam.x) * cam.z + W / 2, (wy - cam.y) * cam.z + H / 2];
  }

  function zoomAt(f, sx, sy) {
    cam.tz = U.clamp(cam.tz * f, 0.45, 2.6);
    cam.ax = sx;
    cam.ay = sy;
  }

  function pan(dx, dy) {
    cam.fx = cam.fy = null;
    cam.x -= dx / cam.z;
    cam.y -= dy / cam.z;
    clampCam();
  }

  function clampCam() {
    cam.x = U.clamp(cam.x, -N * HW, N * HW);
    cam.y = U.clamp(cam.y, 0, N * HH * 2 + SIDE);
  }

  function focus(gx, gy, minZoom = 1.25) {
    const [wx, wy] = P(gx, gy);
    const [sx, sy] = worldToScreen(wx, wy);
    if (cam.tz >= minZoom && sx > 440 && sx < W - 380 && sy > 110 && sy < H - 140) return;
    cam.fx = wx + 126 / Math.max(cam.tz, minZoom);
    cam.fy = wy - 20;
    if (cam.tz < minZoom) { cam.tz = minZoom; cam.ax = W / 2; cam.ay = H / 2; }
  }

  function updateCam(dt) {
    if (cam.fx !== null) {
      const k = Math.min(1, dt * 9 * (cam.ease || 1));
      cam.x += (cam.fx - cam.x) * k;
      cam.y += (cam.fy - cam.y) * k;
      if (Math.abs(cam.fx - cam.x) < 0.5 && Math.abs(cam.fy - cam.y) < 0.5) cam.fx = cam.fy = null;
    }
    if (Math.abs(cam.tz - cam.z) > 0.0004) {
      const a = screenToWorld(cam.ax, cam.ay);
      cam.z += (cam.tz - cam.z) * Math.min(1, dt * 14 * (cam.ease || 1));
      const b = screenToWorld(cam.ax, cam.ay);
      cam.x += a[0] - b[0];
      cam.y += a[1] - b[1];
      clampCam();
    }
  }

  function poly(pts, fill) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  }

  function dia(x, y, i = 0) {
    return [P(x + i, y + i), P(x + 1 - i, y + i), P(x + 1 - i, y + 1 - i), P(x + i, y + 1 - i)];
  }

  function rect(x0, y0, x1, y1, z = 0) {
    return [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
  }

  function box(x0, y0, x1, y1, z, h, color, opts = {}) {
    const top = opts.top || U.shade(color, 0.14);
    const left = opts.left || color;
    const right = opts.right || U.shade(color, -0.24);
    poly([P(x0, y1, z), P(x1, y1, z), P(x1, y1, z + h), P(x0, y1, z + h)], left);
    poly([P(x1, y1, z), P(x1, y0, z), P(x1, y0, z + h), P(x1, y1, z + h)], right);
    poly(rect(x0, y0, x1, y1, z + h), top);
    if (!opts.noEdge) {
      ctx.strokeStyle = 'rgba(255,250,235,0.28)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      const a = P(x0, y1, z + h), b = P(x1, y1, z + h), c = P(x1, y0, z + h);
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]);
      ctx.stroke();
    }
  }

  function faceY(y, xa, xb, za, zb, fill) { poly([P(xa, y, za), P(xb, y, za), P(xb, y, zb), P(xa, y, zb)], fill); }
  function faceX(x, ya, yb, za, zb, fill) { poly([P(x, ya, za), P(x, yb, za), P(x, yb, zb), P(x, ya, zb)], fill); }

  function windows(x0, y0, x1, y1, z0, rows, cols, rowH, winH, colors, seed, lit = 0.18) {
    for (let r = 0; r < rows; r++) {
      const za = z0 + r * rowH, zb = za + winH;
      for (let c = 0; c < cols; c++) {
        const w = (x1 - x0) / cols;
        const on = U.hash(c, r, seed) < lit;
        faceY(y1 + 0.001, x0 + c * w + w * 0.22, x0 + (c + 1) * w - w * 0.22, za, zb, on ? colors[2] : colors[0]);
      }
      for (let c = 0; c < cols; c++) {
        const w = (y1 - y0) / cols;
        const on = U.hash(c + 9, r, seed) < lit;
        faceX(x1 + 0.001, y0 + c * w + w * 0.22, y0 + (c + 1) * w - w * 0.22, za, zb, on ? U.shade(colors[2], -0.2) : colors[1]);
      }
    }
  }

  function gable(x0, y0, x1, y1, z, rh, axis, color, wall, mid) {
    const lit = U.shade(color, 0.08), dark = U.shade(color, -0.22), back = U.shade(color, -0.1);
    if (axis === 'x') {
      const ym = (y0 + y1) / 2;
      const r0 = P(x0, ym, z + rh), r1 = P(x1, ym, z + rh);
      poly([P(x0, y0, z), P(x1, y0, z), r1, r0], back);
      if (mid) mid();
      poly([P(x1, y0, z), P(x1, y1, z), r1], U.shade(wall, -0.24));
      poly([P(x0, y1, z), P(x1, y1, z), r1, r0], lit);
      ctx.strokeStyle = U.shade(color, -0.35);
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(r0[0], r0[1]); ctx.lineTo(r1[0], r1[1]); ctx.stroke();
    } else {
      const xm = (x0 + x1) / 2;
      const r0 = P(xm, y0, z + rh), r1 = P(xm, y1, z + rh);
      poly([P(x0, y0, z), P(x0, y1, z), r1, r0], back);
      if (mid) mid();
      poly([P(x0, y1, z), P(x1, y1, z), r1], wall);
      poly([P(x1, y0, z), P(x1, y1, z), r1, r0], dark);
      ctx.strokeStyle = U.shade(color, -0.35);
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(r0[0], r0[1]); ctx.lineTo(r1[0], r1[1]); ctx.stroke();
    }
  }

  function hip(x0, y0, x1, y1, z, rh, color) {
    const a = P((x0 + x1) / 2, (y0 + y1) / 2, z + rh);
    poly([P(x0, y0, z), P(x1, y0, z), a], U.shade(color, -0.1));
    poly([P(x0, y0, z), P(x0, y1, z), a], U.shade(color, -0.05));
    poly([P(x0, y1, z), P(x1, y1, z), a], U.shade(color, 0.08));
    poly([P(x1, y1, z), P(x1, y0, z), a], U.shade(color, -0.24));
  }

  function cylinder(cx, cy, z, r, h, color) {
    const [x, y] = P(cx, cy, z);
    const ry = r * 0.5;
    const g = ctx.createLinearGradient(x - r, 0, x + r, 0);
    g.addColorStop(0, U.shade(color, 0.02));
    g.addColorStop(0.35, U.shade(color, 0.16));
    g.addColorStop(1, U.shade(color, -0.32));
    ctx.beginPath();
    ctx.ellipse(x, y, r, ry, 0, Math.PI, 0, true);
    ctx.lineTo(x + r, y - h);
    ctx.ellipse(x, y - h, r, ry, 0, 0, Math.PI, true);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y - h, r, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = U.shade(color, 0.2);
    ctx.fill();
  }

  function tree(gx, gy, s, kind, r) {
    const [x, y] = P(gx, gy);
    ctx.fillStyle = '#6b4f37';
    ctx.fillRect(x - 1.1 * s, y - 7 * s, 2.2 * s, 7 * s);
    if (kind === 2) {
      const base = U.pick(['#3b6a45', '#2f5d3f', '#45744a'], r);
      for (let i = 0; i < 3; i++) {
        const w = (8 - i * 2) * s, yb = y - (5 + i * 5.5) * s, yt = yb - 9 * s;
        poly([[x - w, yb], [x, yt], [x, yb + 1.5 * s]], U.shade(base, 0.08));
        poly([[x, yt], [x + w, yb], [x, yb + 1.5 * s]], U.shade(base, -0.2));
      }
    } else {
      const base = U.pick(['#5d8c3e', '#4f803a', '#6a9443', '#7a8f3a'], r);
      const c = (dx, dy, rad, col) => { ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, rad * s, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); };
      c(2.6, -9.5, 5.6, U.shade(base, -0.22));
      c(-2.4, -10, 5.4, base);
      c(0.4, -14, 5.2, U.shade(base, 0.06));
      c(-2, -15.5, 2.6, U.shade(base, 0.2));
    }
  }

  function lotOf(b) {
    return BUILDINGS[b.type].size;
  }

  const WALLS = ['#efe4cf', '#e9d8bb', '#f2ebdf', '#dccaa9', '#e7dcc8'];
  const ROOFS = ['#b4543d', '#8f4b3c', '#5d6a6c', '#a66a3f', '#7b5a46', '#6e7a5a'];
  const BRICK = ['#b66d4f', '#c48c62', '#9f5c45', '#a87a5c'];
  const APT = ['#d9cfbf', '#c9b79c', '#b7b9ab', '#d6c3a8'];
  const AWN = ['#b9533e', '#3f7a69', '#c9933a', '#4e6a83'];
  const GLASS = ['#5f7682', '#4a5f6a', '#f0d998'];

  function drawResidential(b, r) {
    const { x, y } = b;
    if (b.level === 1) {
      const wall = U.pick(WALLS, r), roof = U.pick(ROOFS, r * 3.7);
      const axis = r > 0.5 ? 'x' : 'y';
      const x0 = x + 0.24, x1 = x + 0.78, y0 = y + 0.24, y1 = y + 0.76;
      ctx.beginPath(); const bp = P(x + 0.16, y + 0.84); ctx.arc(bp[0], bp[1] - 3, 3.4, 0, Math.PI * 2); ctx.fillStyle = '#5b8a3c'; ctx.fill();
      box(x0, y0, x1, y1, 0, 12, wall, { noEdge: true });
      faceY(y1 + 0.001, x0 + 0.08, x0 + 0.2, 4, 9, GLASS[0]);
      faceY(y1 + 0.001, x0 + 0.32, x0 + 0.44, 4, 9, U.hash(x, y, 3) < 0.4 ? GLASS[2] : GLASS[0]);
      faceX(x1 + 0.001, y0 + 0.1, y0 + 0.24, 0, 8, '#6b4a35');
      faceX(x1 + 0.001, y0 + 0.34, y0 + 0.46, 4, 9, GLASS[1]);
      gable(x0 - 0.05, y0 - 0.05, x1 + 0.05, y1 + 0.05, 12, 11, axis, roof, wall, () => {
        const cx = axis === 'x' ? x0 + 0.1 : x0 + 0.08, cy = axis === 'x' ? y0 + 0.06 : y0 + 0.1;
        box(cx, cy, cx + 0.08, cy + 0.08, 12, 14, '#8a6a58', { noEdge: true });
      });
    } else if (b.level === 2) {
      const wall = U.pick(BRICK, r), trim = '#efe6d6';
      const x0 = x + 0.14, x1 = x + 0.86, y0 = y + 0.16, y1 = y + 0.84;
      box(x0, y0, x1, y1, 0, 24, wall);
      windows(x0, y0, x1, y1, 4, 2, 3, 10, 6, GLASS, b.id, 0.25);
      faceY(y1 + 0.002, x0 + 0.3, x0 + 0.42, 0, 6, '#5a3f2e');
      box(x0, y0, x1, y1, 24, 2, trim, { noEdge: true });
      poly(rect(x0 + 0.05, y0 + 0.05, x1 - 0.05, y1 - 0.05, 26), U.shade(wall, -0.3));
      box(x0 + 0.12, y0 + 0.12, x0 + 0.3, y0 + 0.28, 26, 4, '#a7aba6', { noEdge: true });
      gable(x0 + 0.38, y0 + 0.1, x1 - 0.08, y1 - 0.1, 26, 6, 'x', U.pick(ROOFS, r * 5), trim);
    } else {
      const wall = U.pick(APT, r);
      const x0 = x + 0.12, x1 = x + 0.88, y0 = y + 0.12, y1 = y + 0.88;
      box(x0, y0, x1, y1, 0, 8, U.shade(wall, -0.18));
      faceY(y1 + 0.002, x0 + 0.3, x0 + 0.46, 0, 6, '#3f3a34');
      box(x0 + 0.02, y0 + 0.02, x1 - 0.02, y1 - 0.02, 8, 50, wall);
      windows(x0 + 0.02, y0 + 0.02, x1 - 0.02, y1 - 0.02, 12, 5, 4, 9, 5.5, GLASS, b.id, 0.22);
      box(x0, y0, x1, y1, 58, 2, U.shade(wall, -0.1), { noEdge: true });
      poly(rect(x0 + 0.05, y0 + 0.05, x1 - 0.05, y1 - 0.05, 60), U.shade(wall, -0.28));
      cylinder(x0 + 0.26, y0 + 0.26, 60, 5, 8, '#9c8f7f');
      box(x1 - 0.3, y1 - 0.3, x1 - 0.1, y1 - 0.1, 60, 5, '#a3a6a0', { noEdge: true });
    }
  }

  function awning(x0, x1, y1, z, color) {
    const n = 6, w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      poly([P(x0 + i * w, y1, z), P(x0 + (i + 1) * w, y1, z), P(x0 + (i + 1) * w, y1 + 0.13, z - 4), P(x0 + i * w, y1 + 0.13, z - 4)], i % 2 ? '#f3ecdf' : color);
    }
  }

  function awningX(y0, y1, x1, z, color) {
    const n = 6, w = (y1 - y0) / n;
    for (let i = 0; i < n; i++) {
      poly([P(x1, y0 + i * w, z), P(x1, y0 + (i + 1) * w, z), P(x1 + 0.13, y0 + (i + 1) * w, z - 4), P(x1 + 0.13, y0 + i * w, z - 4)], i % 2 ? '#d9d1c3' : U.shade(color, -0.2));
    }
  }

  function drawCommercial(b, r) {
    const { x, y } = b;
    const acc = U.pick(AWN, r);
    if (b.level === 1) {
      const x0 = x + 0.16, x1 = x + 0.84, y0 = y + 0.18, y1 = y + 0.84;
      box(x0, y0, x1, y1, 0, 16, '#e6dccb');
      faceY(y1 + 0.002, x0 + 0.06, x1 - 0.22, 1, 9, '#6f8b95');
      faceY(y1 + 0.003, x1 - 0.18, x1 - 0.06, 0, 9, '#5a4334');
      faceX(x1 + 0.002, y0 + 0.08, y1 - 0.1, 1, 9, '#4f6a74');
      awning(x0, x1, y1, 13, acc);
      awningX(y0, y1, x1, 13, acc);
      box(x0, y0, x1, y1, 16, 2, '#d1c6b2', { noEdge: true });
      box(x0 + 0.1, y1 - 0.12, x1 - 0.1, y1 - 0.06, 18, 6, acc, { noEdge: true });
    } else if (b.level === 2) {
      const x0 = x + 0.12, x1 = x + 0.88, y0 = y + 0.12, y1 = y + 0.88;
      box(x0, y0, x1, y1, 0, 28, '#d8cdb9');
      faceY(y1 + 0.002, x0 + 0.05, x1 - 0.05, 1, 11, '#6f8b95');
      faceX(x1 + 0.002, y0 + 0.05, y1 - 0.05, 1, 11, '#4f6a74');
      for (let i = 0; i < 4; i++) {
        const w = (x1 - x0) / 4;
        faceY(y1 + 0.002, x0 + i * w + 0.03, x0 + (i + 1) * w - 0.03, 15, 24, i % 3 === 1 ? '#e8d59a' : '#5f7682');
        faceX(x1 + 0.002, y0 + i * w + 0.03, y0 + (i + 1) * w - 0.03, 15, 24, '#4a5f6a');
      }
      awning(x0, x1, y1, 13, acc);
      box(x0, y0, x1, y1, 28, 2, U.shade('#d8cdb9', -0.12), { noEdge: true });
      poly(rect(x0 + 0.05, y0 + 0.05, x1 - 0.05, y1 - 0.05, 30), '#9a9186');
      box(x0 + 0.15, y0 + 0.2, x0 + 0.55, y0 + 0.5, 30, 5, '#b6c3c4', { noEdge: true });
      box(x0 + 0.12, y1 - 0.1, x1 - 0.12, y1 - 0.05, 30, 7, acc, { noEdge: true });
    } else {
      box(x + 0.1, y + 0.1, x + 0.9, y + 0.9, 0, 10, '#b9ad9a');
      faceY(y + 0.902, x + 0.18, x + 0.82, 1, 8, '#6f8b95');
      faceX(x + 0.902, y + 0.18, y + 0.82, 1, 8, '#4f6a74');
      const x0 = x + 0.2, x1 = x + 0.8, y0 = y + 0.2, y1 = y + 0.8, h = 78;
      box(x0, y0, x1, y1, 10, h, '#7f9ea8', { top: '#a9bcbf', right: '#536f7a' });
      ctx.strokeStyle = 'rgba(30,45,52,0.35)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let z = 16; z < 10 + h; z += 6) {
        let a = P(x0, y1, z), c = P(x1, y1, z), d = P(x1, y0, z);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]);
      }
      for (let i = 1; i < 5; i++) {
        const u = i / 5;
        let a = P(x0 + (x1 - x0) * u, y1, 10), c = P(x0 + (x1 - x0) * u, y1, 10 + h);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]);
        a = P(x1, y0 + (y1 - y0) * u, 10); c = P(x1, y0 + (y1 - y0) * u, 10 + h);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]);
      }
      ctx.stroke();
      poly([P(x0, y1, 10), P(x0 + 0.25, y1, 10), P(x0 + 0.05, y1, 10 + h), P(x0, y1, 10 + h)], 'rgba(255,255,255,0.12)');
      box(x0 + 0.06, y0 + 0.06, x1 - 0.06, y1 - 0.06, 10 + h, 6, '#5f6f73');
      const tip = P(x0 + 0.3, y0 + 0.3, 10 + h + 6);
      ctx.strokeStyle = '#4a4f50'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(tip[0], tip[1] - 12); ctx.stroke();
      ctx.fillStyle = Math.sin(time * 3) > 0 ? '#d8644a' : '#7a3a2e';
      ctx.fillRect(tip[0] - 1, tip[1] - 13.5, 2, 2);
    }
  }

  function drawPark(b, r) {
    const { x, y } = b;
    if (r > 0.5) {
      const [cx, cy] = P(x + 0.5, y + 0.5);
      ctx.beginPath(); ctx.ellipse(cx, cy, 12, 6, 0, 0, Math.PI * 2); ctx.fillStyle = '#c9bfa6'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, cy - 1, 9.5, 4.8, 0, 0, Math.PI * 2); ctx.fillStyle = '#6fa9b8'; ctx.fill();
      cylinder(x + 0.5, y + 0.5, 0, 2, 6, '#d2c9b4');
      for (let i = 0; i < 5; i++) {
        const ph = (time * 0.9 + i / 5) % 1;
        ctx.fillStyle = `rgba(225,240,244,${0.8 * (1 - ph)})`;
        ctx.beginPath(); ctx.arc(cx + Math.cos(i * 1.3) * ph * 6, cy - 8 - Math.sin(ph * Math.PI) * 7, 1.2, 0, Math.PI * 2); ctx.fill();
      }
      tree(x + 0.2, y + 0.25, 0.75, 1, r * 3);
      tree(x + 0.82, y + 0.8, 0.8, 1, r * 5);
    } else {
      tree(x + 0.25, y + 0.2, 0.85, 1, r * 2);
      tree(x + 0.78, y + 0.3, 0.7, 2, r * 4);
      box(x + 0.6, y + 0.62, x + 0.82, y + 0.7, 0, 2.5, '#8a6142', { noEdge: true });
      tree(x + 0.3, y + 0.78, 0.9, 1, r * 7);
    }
  }

  function drawCoal(b, r, active) {
    const { x, y } = b;
    const tx = x + 1.45, ty = y + 0.6;
    const [cx, cy] = P(tx, ty);
    const rb = 17, rt = 11.5, h = 46;
    const g = ctx.createLinearGradient(cx - rb, 0, cx + rb, 0);
    g.addColorStop(0, '#cfc8ba'); g.addColorStop(0.4, '#e0dacd'); g.addColorStop(1, '#948c80');
    ctx.beginPath();
    ctx.moveTo(cx - rb, cy);
    ctx.quadraticCurveTo(cx - rt * 0.62, cy - h * 0.55, cx - rt, cy - h);
    ctx.ellipse(cx, cy - h, rt, rt * 0.5, 0, Math.PI, 0, false);
    ctx.quadraticCurveTo(cx + rt * 0.62, cy - h * 0.55, cx + rb, cy);
    ctx.ellipse(cx, cy, rb, rb * 0.5, 0, 0, Math.PI, false);
    ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, cy - h, rt, rt * 0.5, 0, 0, Math.PI * 2); ctx.fillStyle = '#b8b0a3'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, cy - h + 0.6, rt - 1.6, rt * 0.5 - 1, 0, 0, Math.PI * 2); ctx.fillStyle = '#4c4843'; ctx.fill();
    cylinder(x + 0.42, y + 0.45, 0, 4, 64, '#b9a99a');
    const [sx, sy] = P(x + 0.42, y + 0.45, 64);
    ctx.fillStyle = '#b2533f';
    ctx.fillRect(sx - 4, sy + 6, 8, 3);
    ctx.fillRect(sx - 4, sy + 14, 8, 3);
    box(x + 0.12, y + 0.95, x + 1.3, y + 1.86, 0, 24, '#8f6a55');
    windows(x + 0.12, y + 0.95, x + 1.3, y + 1.86, 7, 1, 5, 8, 8, ['#3f4b50', '#343f44', '#e3c886'], b.id, 0.3);
    gable(x + 0.1, y + 0.93, x + 1.32, y + 1.88, 24, 9, 'x', '#5a5f60', '#8f6a55');
    box(x + 1.45, y + 1.25, x + 1.85, y + 1.8, 0, 12, '#a39d92');
    if (active) {
      for (let i = 0; i < 7; i++) {
        const ph = (time * 0.22 + i / 7) % 1;
        const a = 0.5 * (1 - ph) * Math.min(1, ph * 6);
        ctx.beginPath(); ctx.arc(cx + ph * 22 + Math.sin(ph * 6 + i) * 3, cy - h - 4 - ph * 46, 6 + ph * 12, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(244,242,236,${a})`; ctx.fill();
        const ph2 = (time * 0.3 + i / 7 + 0.3) % 1;
        ctx.beginPath(); ctx.arc(sx + ph2 * 18, sy - 2 - ph2 * 34, 2.5 + ph2 * 7, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(120,116,110,${0.42 * (1 - ph2)})`; ctx.fill();
      }
    }
  }

  function drawSolar(b) {
    const { x, y } = b;
    for (let i = 0; i < 4; i++) {
      const ya = y + 0.16 + i * 0.44, x0 = x + 0.14, x1 = x + 1.86;
      ctx.strokeStyle = '#6d6a62'; ctx.lineWidth = 0.8;
      for (let k = 0; k < 4; k++) {
        const lx = x0 + 0.1 + k * 0.5;
        const a = P(lx, ya + 0.26, 0), c = P(lx, ya + 0.26, 3);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
      }
      poly([P(x0, ya, 10), P(x1, ya, 10), P(x1, ya + 0.3, 3), P(x0, ya + 0.3, 3)], '#34506a');
      poly([P(x1, ya, 10), P(x1, ya + 0.3, 3), P(x1, ya + 0.3, 2), P(x1, ya, 9)], '#26384a');
      ctx.strokeStyle = 'rgba(160,190,210,0.35)'; ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let k = 1; k < 8; k++) {
        const lx = x0 + (x1 - x0) * k / 8;
        const a = P(lx, ya, 10), c = P(lx, ya + 0.3, 3);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]);
      }
      const m0 = P(x0, ya + 0.15, 6.5), m1 = P(x1, ya + 0.15, 6.5);
      ctx.moveTo(m0[0], m0[1]); ctx.lineTo(m1[0], m1[1]);
      ctx.stroke();
      const sh = ((time * 0.15 + i * 0.2) % 1.6) - 0.3;
      if (sh > 0 && sh < 1) {
        const lx = x0 + (x1 - x0) * sh;
        poly([P(lx, ya, 10), P(Math.min(x1, lx + 0.18), ya, 10), P(Math.min(x1, lx + 0.12), ya + 0.3, 3), P(Math.max(x0, lx - 0.06), ya + 0.3, 3)], 'rgba(220,235,240,0.16)');
      }
    }
  }

  function drawPump(b, s, active) {
    const { x, y } = b;
    let wd = null;
    for (const [dx, dy] of World.DIRS) {
      const t = World.tile(s, x + dx, y + dy);
      if (t && t.t === 'water') { wd = [dx, dy]; break; }
    }
    if (wd) {
      const ex = x + 0.5 + wd[0] * 0.55, ey = y + 0.5 + wd[1] * 0.55;
      const a = P(x + 0.5, y + 0.5, 3), c = P(ex, ey, 3);
      ctx.strokeStyle = '#5c6d74'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
      ctx.strokeStyle = '#8fa3aa'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(a[0], a[1] - 1); ctx.lineTo(c[0], c[1] - 1); ctx.stroke();
      ctx.lineCap = 'butt';
      if (active) {
        const [wx, wy] = P(ex + wd[0] * 0.15, ey + wd[1] * 0.15);
        const ph = (time * 0.8) % 1;
        ctx.strokeStyle = `rgba(230,244,246,${0.7 * (1 - ph)})`; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(wx, wy, 3 + ph * 8, (3 + ph * 8) / 2, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    box(x + 0.18, y + 0.22, x + 0.62, y + 0.74, 0, 13, '#d3d6cf');
    faceY(y + 0.742, x + 0.26, x + 0.38, 0, 8, '#4a5a60');
    faceX(x + 0.622, y + 0.32, y + 0.46, 5, 9, GLASS[1]);
    hip(x + 0.15, y + 0.19, x + 0.65, y + 0.77, 13, 7, '#4f6e7a');
    cylinder(x + 0.76, y + 0.34, 0, 7, 13, '#a9b8bd');
    box(x + 0.7, y + 0.62, x + 0.86, y + 0.8, 0, 6, '#7d8f96', { noEdge: true });
  }

  function drawTower(b) {
    const { x, y } = b;
    const z = 30;
    ctx.strokeStyle = '#6f7477'; ctx.lineWidth = 1.6;
    const legs = [[0.28, 0.28], [0.72, 0.28], [0.72, 0.72], [0.28, 0.72]];
    ctx.beginPath();
    for (const [lx, ly] of legs) {
      const a = P(x + lx, y + ly, 0), c = P(x + 0.5 + (lx - 0.5) * 0.6, y + 0.5 + (ly - 0.5) * 0.6, z);
      ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]);
    }
    const m = legs.map(([lx, ly]) => P(x + 0.5 + (lx - 0.5) * 0.8, y + 0.5 + (ly - 0.5) * 0.8, z * 0.45));
    ctx.moveTo(m[0][0], m[0][1]); m.forEach((p) => ctx.lineTo(p[0], p[1])); ctx.lineTo(m[0][0], m[0][1]);
    ctx.stroke();
    cylinder(x + 0.5, y + 0.5, z, 13, 15, '#d4dad6');
    const [cx, cy] = P(x + 0.5, y + 0.5, z + 7);
    ctx.fillStyle = 'rgba(63,110,130,0.85)';
    ctx.beginPath(); ctx.ellipse(cx, cy, 13, 6.5, 0, 0, Math.PI, false); ctx.ellipse(cx, cy - 3, 13, 6.5, 0, Math.PI, 0, true); ctx.fill();
    const [tx, ty] = P(x + 0.5, y + 0.5, z + 15);
    poly([[tx - 13, ty], [tx, ty - 9], [tx + 13, ty], [tx, ty + 6.5]], '#9aa6a8');
    poly([[tx, ty - 9], [tx + 13, ty], [tx, ty + 6.5]], '#7a8789');
  }

  function drawBuilding(s, b, ghost) {
    const r = U.hash(b.x, b.y, 77);
    const active = ghost ? true : b.active !== false;
    const born = births.get(b.id);
    let p = 1;
    if (!ghost && born !== undefined) {
      p = Math.min(1, (time - born) / 0.45);
      if (p >= 1) births.delete(b.id);
    }
    ctx.save();
    if (p < 1) {
      const n = lotOf(b);
      const [bx, by] = P(b.x + n / 2, b.y + n);
      const e = 1 + 2.4 * Math.pow(p - 1, 3) + 1.4 * Math.pow(p - 1, 2);
      ctx.translate(bx, by);
      ctx.scale(1, Math.max(0.02, e));
      ctx.translate(-bx, -by);
    }
    switch (b.type) {
      case 'residential': drawResidential(b, r); break;
      case 'commercial': drawCommercial(b, r); break;
      case 'park': drawPark(b, r); break;
      case 'coal': drawCoal(b, r, active); break;
      case 'solar': drawSolar(b); break;
      case 'pump': drawPump(b, s, active); break;
      case 'tower': drawTower(b); break;
    }
    ctx.restore();
  }

  function heightOf(b) {
    switch (b.type) {
      case 'residential': return [24, 30, 64][b.level - 1];
      case 'commercial': return [24, 36, 96][b.level - 1];
      case 'coal': return 70;
      case 'pump': return 22;
      case 'tower': return 52;
      case 'solar': return 12;
      default: return 18;
    }
  }

  function shadowBoxes(b) {
    const { x, y } = b;
    switch (b.type) {
      case 'residential': return [[[0.24, 0.24, 0.78, 0.76, 18], [0.14, 0.16, 0.86, 0.84, 28], [0.12, 0.12, 0.88, 0.88, 62]][b.level - 1]];
      case 'commercial': return [[[0.16, 0.18, 0.84, 0.84, 20], [0.12, 0.12, 0.88, 0.88, 32], [0.2, 0.2, 0.8, 0.8, 90]][b.level - 1]];
      case 'coal': return [[0.12, 0.95, 1.3, 1.86, 30], [1.1, 0.3, 1.8, 0.9, 40], [0.35, 0.38, 0.49, 0.52, 60]];
      case 'pump': return [[0.18, 0.22, 0.62, 0.74, 18]];
      case 'tower': return [[0.3, 0.3, 0.7, 0.7, 44]];
      case 'solar': return [[0.14, 0.16, 1.86, 1.84, 5]];
      default: return [];
    }
  }

  function hullCW(pts) {
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }

  function addShadow(fp, h) {
    const k = [h * 0.62, h * 0.16];
    const pts = [];
    for (const p of fp) { pts.push([p[0], p[1]]); pts.push([p[0] + k[0], p[1] + k[1]]); }
    const hull = hullCW(pts);
    ctx.moveTo(hull[0][0], hull[0][1]);
    for (let i = 1; i < hull.length; i++) ctx.lineTo(hull[i][0], hull[i][1]);
    ctx.closePath();
  }

  function drawShadows(s) {
    ctx.beginPath();
    for (const b of s.buildings) {
      if (b.type === 'road') continue;
      for (const [a, c, d, e, h] of shadowBoxes(b)) addShadow(rect(b.x + a, b.y + c, b.x + d, b.y + e), h);
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = s.tiles[y * N + x];
      if (!t.tree || s.grid[y * N + x] >= 0) continue;
      const c = treeSpot(x, y);
      addShadow(rect(c[0] - 0.12, c[1] - 0.12, c[0] + 0.12, c[1] + 0.12), t.tree === 2 ? 20 : 16);
    }
    ctx.fillStyle = 'rgba(34,48,28,0.2)';
    ctx.fill('nonzero');
  }

  function treeSpot(x, y) {
    return [x + 0.3 + U.hash(x, y, 41) * 0.4, y + 0.3 + U.hash(x, y, 43) * 0.4];
  }

  function grassColor(t, x, y) {
    if (t.t === 'sand') return U.mix('#d9cb9d', '#cfbd8c', U.hash(x, y, 5) * 0.4 + t.v * 0.4);
    const base = U.mix('#8db35e', '#6f9a49', t.v);
    return U.shade(base, (U.hash(x, y, 1) - 0.5) * 0.08);
  }

  function drawDepth(s, g, scale, pad) {
    const layer = document.createElement('canvas');
    layer.width = g.canvas.width;
    layer.height = g.canvas.height;
    const prev = ctx;
    ctx = layer.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, (N * HW + pad) * scale, pad * scale);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = s.tiles[y * N + x];
      if (t.t !== 'water') continue;
      const edge = x === 0 || y === 0 || x === N - 1 || y === N - 1;
      ctx.globalAlpha = U.clamp((Math.min(4, t.d) - 1) / 2.6 + (edge ? 0.25 : 0), 0, 1);
      poly(dia(x, y, -0.15), '#3f7f98');
    }
    ctx = prev;
    ctx.save();
    ctx.beginPath();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (s.tiles[y * N + x].t !== 'water') continue;
      const d = dia(x, y, -0.01);
      ctx.moveTo(d[0][0], d[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(d[i][0], d[i][1]);
      ctx.closePath();
    }
    ctx.clip();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = 'blur(14px)';
    ctx.drawImage(layer, 0, 0);
    ctx.filter = 'none';
    ctx.restore();
  }

  function buildGround(s) {
    const pad = 4;
    const w = N * HW * 2 + pad * 2, h = N * HH * 2 + SIDE + pad * 2;
    const scale = 2;
    if (!groundCache) groundCache = document.createElement('canvas');
    groundCache.width = w * scale;
    groundCache.height = h * scale;
    const g = groundCache.getContext('2d');
    const prev = ctx;
    ctx = g;
    ctx.setTransform(scale, 0, 0, scale, (N * HW + pad) * scale, pad * scale);
    drawSides(s);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = s.tiles[y * N + x];
      if (t.t === 'water') {
        poly(dia(x, y), '#82bec0');
        ctx.strokeStyle = '#82bec0';
        ctx.lineWidth = 0.6;
        ctx.stroke();
        continue;
      }
      const c = grassColor(t, x, y);
      poly(dia(x, y), c);
      ctx.strokeStyle = c;
      ctx.lineWidth = 0.5;
      ctx.stroke();
      if (t.t === 'grass' && s.grid[y * N + x] < 0) {
        ctx.strokeStyle = U.shade(c, -0.14);
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const [tx, ty] = P(x + 0.15 + U.hash(x, y, 20 + k) * 0.7, y + 0.15 + U.hash(x, y, 30 + k) * 0.7);
          ctx.moveTo(tx - 1.5, ty); ctx.lineTo(tx - 0.5, ty - 2.2);
          ctx.moveTo(tx + 0.5, ty); ctx.lineTo(tx + 1.2, ty - 2);
        }
        ctx.stroke();
      }
    }
    drawDepth(s, g, scale, pad);
    ctx.strokeStyle = 'rgba(236,246,240,0.75)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = s.tiles[y * N + x];
      if (t.t !== 'water') continue;
      const land = (dx, dy) => { const n = World.tile(s, x + dx, y + dy); return n && n.t !== 'water'; };
      const seg = (a, b) => { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); };
      if (land(-1, 0)) seg(P(x, y + 0.06), P(x, y + 0.94));
      if (land(1, 0)) seg(P(x + 1, y + 0.06), P(x + 1, y + 0.94));
      if (land(0, -1)) seg(P(x + 0.06, y), P(x + 0.94, y));
      if (land(0, 1)) seg(P(x + 0.06, y + 1), P(x + 0.94, y + 1));
    }
    ctx.stroke();
    for (const b of s.buildings) drawLot(s, b);
    ctx = prev;
    groundKey = { w, h, pad, scale };
  }

  function drawSides(s) {
    const L = [P(0, N), P(N, N), P(N, 0)];
    ctx.save();
    ctx.shadowColor = 'rgba(52,62,44,0.35)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 14;
    poly([P(0, 0), L[2], [L[2][0], L[2][1] + SIDE], [L[1][0], L[1][1] + SIDE], [L[0][0], L[0][1] + SIDE], L[0]], '#6f5641');
    ctx.restore();
    const bands = [[0, 4, null], [4, 15, '#8c6c4c'], [15, 23, '#7b5e43'], [23, SIDE, '#665141']];
    for (let i = 0; i < N; i++) {
      const tl = s.tiles[(N - 1) * N + i], tr = s.tiles[i * N + N - 1];
      for (const [face, t, a, b] of [['l', tl, P(i, N), P(i + 1, N)], ['r', tr, P(N, i), P(N, i + 1)]]) {
        for (const [z0, z1, col] of bands) {
          let c = col;
          if (!c) c = t.t === 'water' ? '#5d9bb0' : U.shade(grassColor(t, 0, 0), -0.08);
          if (t.t === 'water' && z0 === 4) c = '#4b7f92';
          if (face === 'r') c = U.shade(c, -0.18);
          poly([[a[0], a[1] + z0], [b[0], b[1] + z0], [b[0], b[1] + z1], [a[0], a[1] + z1]], c);
        }
      }
    }
  }

  function drawLot(s, b) {
    const { x, y } = b;
    const n = lotOf(b);
    switch (b.type) {
      case 'road': drawRoad(s, b); break;
      case 'residential': {
        poly(dia(x, y, 0.04), b.level === 1 ? '#9cc06b' : '#cbc2ae');
        const road = World.DIRS.find(([dx, dy]) => World.isRoad(s, x + dx, y + dy));
        if (road) {
          const [dx, dy] = road;
          const w = 0.07;
          const cx = x + 0.5, cy = y + 0.5;
          const ex = cx + dx * 0.5, ey = cy + dy * 0.5;
          if (dx) poly(rect(Math.min(cx, ex), cy - w, Math.max(cx, ex), cy + w), '#d9cfb6');
          else poly(rect(cx - w, Math.min(cy, ey), cx + w, Math.max(cy, ey)), '#d9cfb6');
        }
        break;
      }
      case 'commercial':
        poly(dia(x, y, 0.02), '#c9c2b2');
        poly(dia(x, y, 0.1), '#d6cfbf');
        break;
      case 'park':
        poly(dia(x, y, 0.03), '#7fb257');
        poly(rect(x + 0.03, y + 0.44, x + 0.97, y + 0.56), '#d8cba5');
        poly(rect(x + 0.44, y + 0.03, x + 0.56, y + 0.97), '#d8cba5');
        break;
      case 'solar':
        poly(rect(x + 0.04, y + 0.04, x + n - 0.04, y + n - 0.04), '#c4bea9');
        break;
      default:
        poly(rect(x + 0.04, y + 0.04, x + n - 0.04, y + n - 0.04), '#bdb7a9');
        poly(rect(x + 0.1, y + 0.1, x + n - 0.1, y + n - 0.1), '#c8c2b4');
    }
  }

  function roadAt(s, b, dx, dy) {
    const nx = b.x + dx, ny = b.y + dy;
    if (!World.inb(nx, ny)) return !!b.highway;
    return World.isRoad(s, nx, ny);
  }

  function drawRoad(s, b) {
    const { x, y } = b;
    const L = roadAt(s, b, -1, 0), R = roadAt(s, b, 1, 0), Up = roadAt(s, b, 0, -1), D = roadAt(s, b, 0, 1);
    poly(dia(x, y), '#bfb9aa');
    const a = 0.17;
    const asphalt = '#5c6165';
    poly(rect(x + a, y + a, x + 1 - a, y + 1 - a), asphalt);
    if (L) poly(rect(x, y + a, x + a + 0.01, y + 1 - a), asphalt);
    if (R) poly(rect(x + 1 - a - 0.01, y + a, x + 1, y + 1 - a), asphalt);
    if (Up) poly(rect(x + a, y, x + 1 - a, y + a + 0.01), asphalt);
    if (D) poly(rect(x + a, y + 1 - a - 0.01, x + 1 - a, y + 1), asphalt);
    const count = L + R + Up + D;
    ctx.strokeStyle = '#e6dcbc';
    ctx.lineWidth = 0.9;
    const c = P(x + 0.5, y + 0.5);
    if (count >= 3) {
      ctx.strokeStyle = 'rgba(240,236,224,0.8)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([1.4, 1.6]);
      ctx.beginPath();
      const seg = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
      if (L) seg(P(x + a + 0.05, y + a + 0.05), P(x + a + 0.05, y + 1 - a - 0.05));
      if (R) seg(P(x + 1 - a - 0.05, y + a + 0.05), P(x + 1 - a - 0.05, y + 1 - a - 0.05));
      if (Up) seg(P(x + a + 0.05, y + a + 0.05), P(x + 1 - a - 0.05, y + a + 0.05));
      if (D) seg(P(x + a + 0.05, y + 1 - a - 0.05), P(x + 1 - a - 0.05, y + 1 - a - 0.05));
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    const ends = [];
    if (L) ends.push(P(x, y + 0.5));
    if (R) ends.push(P(x + 1, y + 0.5));
    if (Up) ends.push(P(x + 0.5, y));
    if (D) ends.push(P(x + 0.5, y + 1));
    for (const e of ends) { ctx.moveTo(c[0], c[1]); ctx.lineTo(e[0], e[1]); }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawWaterAnim(s) {
    ctx.strokeStyle = 'rgba(235,248,248,0.55)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = s.tiles[y * N + x];
      if (t.t !== 'water') continue;
      const h = U.hash(x, y, 61);
      const ph = (time * 0.35 + h) % 1;
      if (ph > 0.6) continue;
      const a = Math.sin((ph / 0.6) * Math.PI);
      const [px, py] = P(x + 0.25 + h * 0.5, y + 0.3 + U.hash(x, y, 62) * 0.4);
      const len = 3 + a * 4;
      ctx.moveTo(px - len, py);
      ctx.lineTo(px + len, py);
    }
    ctx.stroke();
  }

  function updateCars(s, dt) {
    const roads = [];
    for (const b of s.buildings) if (b.type === 'road') roads.push(b);
    const target = Math.min(42, Math.floor(roads.length / 3), Math.floor(s.pop / 10));
    cars = cars.filter((c) => World.isRoad(s, c.tx, c.ty) && World.isRoad(s, c.fx, c.fy));
    while (cars.length < target && roads.length) {
      const r = roads[Math.floor(Math.random() * roads.length)];
      const next = nextRoad(s, r.x, r.y, null);
      if (!next) break;
      cars.push({ fx: r.x, fy: r.y, tx: next[0], ty: next[1], t: Math.random(), speed: 0.9 + Math.random() * 0.5, color: U.pick(['#c8553d', '#ece5d3', '#3c5a6b', '#d9a441', '#56705a', '#7a6f8a', '#2f3437'], Math.random()) });
    }
    if (cars.length > target) cars.length = target;
    for (const c of cars) {
      c.t += dt * c.speed;
      while (c.t >= 1) {
        c.t -= 1;
        const n = nextRoad(s, c.tx, c.ty, [c.fx, c.fy]);
        c.fx = c.tx; c.fy = c.ty;
        if (n) { c.tx = n[0]; c.ty = n[1]; } else { c.tx = c.fx; c.ty = c.fy; c.t = 0; break; }
      }
    }
  }

  function nextRoad(s, x, y, from) {
    const opts = World.DIRS.map(([dx, dy]) => [x + dx, y + dy]).filter(([nx, ny]) => World.isRoad(s, nx, ny));
    if (!opts.length) return null;
    const fwd = from ? opts.filter(([nx, ny]) => nx !== from[0] || ny !== from[1]) : opts;
    const list = fwd.length ? fwd : opts;
    return list[Math.floor(Math.random() * list.length)];
  }

  function carPos(c) {
    const dx = c.tx - c.fx, dy = c.ty - c.fy;
    const gx = c.fx + 0.5 + dx * c.t, gy = c.fy + 0.5 + dy * c.t;
    return [gx - dy * 0.17, gy + dx * 0.17, dx, dy];
  }

  function drawCar(c) {
    const [gx, gy, dx, dy] = carPos(c);
    const lx = dx ? 0.15 : 0.08, ly = dx ? 0.08 : 0.15;
    box(gx - lx, gy - ly, gx + lx, gy + ly, 0.5, 3.2, c.color, { noEdge: true });
    box(gx - lx * 0.55, gy - ly * 0.55, gx + lx * 0.55, gy + ly * 0.55, 3.7, 2.2, U.shade(c.color, 0.25), { noEdge: true, left: '#3e4a52', right: '#2f383e' });
  }

  function drawObjects(s, game) {
    const buckets = Array.from({ length: 2 * N + 1 }, () => []);
    for (const b of s.buildings) {
      if (b.type === 'road') continue;
      const n = lotOf(b);
      buckets[b.x + b.y + 2 * (n - 1)].push({ k: 0, b });
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = s.tiles[y * N + x];
      if (t.tree && s.grid[y * N + x] < 0) buckets[x + y].push({ k: 1, x, y, t });
    }
    for (const c of cars) {
      const [gx, gy] = carPos(c);
      const key = Math.floor(gx) + Math.floor(gy);
      if (key >= 0 && key < buckets.length) buckets[key].push({ k: 2, c });
    }
    for (const list of buckets) {
      list.sort((a, b) => (a.k === 2) - (b.k === 2));
      for (const o of list) {
        if (o.k === 0) drawBuilding(s, o.b, false);
        else if (o.k === 1) { const sp = treeSpot(o.x, o.y); tree(sp[0], sp[1], 0.95 + U.hash(o.x, o.y, 8) * 0.3, o.t.tree, U.hash(o.x, o.y, 4)); }
        else drawCar(o.c);
      }
    }
  }

  function drawOverlayGrid(s, game) {
    ctx.strokeStyle = 'rgba(255,252,240,0.16)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = s.tiles[y * N + x];
      if (t.t === 'water' || s.grid[y * N + x] >= 0) continue;
      const d = dia(x, y, 0.03);
      ctx.moveTo(d[0][0], d[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(d[i][0], d[i][1]);
      ctx.closePath();
    }
    ctx.stroke();
  }

  function radiusArea(cx, cy, n, r, color) {
    for (let y = cy - r; y < cy + n + r; y++) for (let x = cx - r; x < cx + n + r; x++) {
      if (!World.inb(x, y)) continue;
      poly(dia(x, y, 0.02), color);
    }
    ctx.strokeStyle = color.replace(/[\d.]+\)$/, '0.9)');
    ctx.lineWidth = 1.2;
    poly(rect(Math.max(0, cx - r), Math.max(0, cy - r), Math.min(N, cx + n + r), Math.min(N, cy + n + r)));
    ctx.stroke();
  }

  function drawPreview(s, game) {
    const pv = game.preview;
    if (!pv) return;
    if (pv.type === 'bulldoze') {
      for (const t of pv.tiles) {
        const b = World.at(s, t.x, t.y);
        if (b) {
          const n = lotOf(b);
          poly(rect(b.x, b.y, b.x + n, b.y + n), 'rgba(216,100,74,0.45)');
        } else if (World.inb(t.x, t.y)) {
          ctx.strokeStyle = 'rgba(216,100,74,0.8)'; ctx.lineWidth = 1;
          poly(dia(t.x, t.y, 0.06)); ctx.stroke();
        }
      }
      return;
    }
    const def = BUILDINGS[pv.type];
    const n = def.size;
    if (pv.tiles.length === 1 && def.radius && pv.tiles[0].ok) {
      radiusArea(pv.tiles[0].x, pv.tiles[0].y, n, def.radius, pv.type === 'park' ? 'rgba(132,196,98,0.16)' : 'rgba(120,96,70,0.16)');
    }
    for (const t of pv.tiles) {
      if (!World.inb(t.x, t.y)) continue;
      const fill = t.ok ? (t.warn ? 'rgba(227,162,59,0.42)' : 'rgba(150,214,120,0.42)') : 'rgba(216,100,74,0.5)';
      poly(rect(t.x, t.y, Math.min(N, t.x + n), Math.min(N, t.y + n)), fill);
      ctx.strokeStyle = t.ok ? 'rgba(250,250,235,0.9)' : 'rgba(255,220,210,0.9)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.globalAlpha = 0.62;
    for (const t of pv.tiles) {
      if (!t.ok) continue;
      if (pv.type === 'road') { poly(rect(t.x + 0.17, t.y + 0.17, t.x + 0.83, t.y + 0.83), '#5c6165'); continue; }
      drawBuilding(s, { id: -1, type: pv.type, x: t.x, y: t.y, level: 1 }, true);
    }
    ctx.globalAlpha = 1;
  }

  function drawSelection(s, game) {
    const b = game.selected && s.byId.get(game.selected);
    if (!b) return;
    const n = lotOf(b);
    const def = BUILDINGS[b.type];
    if (def.radius) radiusArea(b.x, b.y, n, def.radius, b.type === 'park' ? 'rgba(132,196,98,0.14)' : 'rgba(120,96,70,0.16)');
    const pulse = 0.6 + Math.sin(time * 4) * 0.25;
    ctx.strokeStyle = `rgba(232,170,70,${pulse})`;
    ctx.lineWidth = 2;
    poly(rect(b.x, b.y, b.x + n, b.y + n));
    ctx.stroke();
  }

  function drawHover(s, game) {
    const h = game.hover;
    if (!h || game.preview || !World.inb(h.x, h.y)) return;
    const b = World.at(s, h.x, h.y);
    ctx.strokeStyle = 'rgba(255,250,235,0.85)';
    ctx.lineWidth = 1.2;
    if (b && b.type !== 'road') { const n = lotOf(b); poly(rect(b.x, b.y, b.x + n, b.y + n)); }
    else poly(dia(h.x, h.y));
    ctx.stroke();
  }

  function drawHints(game) {
    const list = game.hintTiles || game.spotTiles;
    if (!list || !list.length) return;
    const a = 0.35 + Math.sin(time * 5) * 0.2;
    for (const h of list) {
      poly(rect(h.x, h.y, h.x + h.n, h.y + h.n), `rgba(240,189,98,${a * 0.55})`);
      ctx.strokeStyle = `rgba(255,226,160,${0.6 + a})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawSpotPins(game) {
    const list = game.spotTiles;
    if (!list || !list.length) return;
    for (const h of list) {
      const [x, y] = P(h.x + h.n / 2, h.y + h.n / 2, 34 + h.n * 12 + Math.sin(time * 3 + h.x) * 3);
      ctx.beginPath(); ctx.moveTo(x - 7, y + 5); ctx.lineTo(x, y + 16); ctx.lineTo(x + 7, y + 5); ctx.closePath();
      ctx.fillStyle = '#e3a23b'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = '#e3a23b'; ctx.fill();
      ctx.strokeStyle = '#3a2a0e'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#fbf3df'; ctx.fill();
    }
  }

  function drawHintArrow(game) {
    const list = game.hintTiles;
    if (!list || !list.length) return;
    const h = list[0];
    const [x, y] = P(h.x + h.n / 2, h.y + h.n / 2, 34 + Math.sin(time * 4) * 5);
    poly([[x - 7, y - 10], [x + 7, y - 10], [x + 7, y - 2], [x + 12, y - 2], [x, y + 8], [x - 12, y - 2], [x - 7, y - 2]], '#e3a23b');
    ctx.strokeStyle = '#3a2a0e';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  function bubble(x, y, kind) {
    ctx.beginPath(); ctx.arc(x, y, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fbf6ea'; ctx.fill();
    ctx.strokeStyle = kind === 'road' ? '#5c6165' : '#c8553d'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + 9.5); ctx.lineTo(x - 3, y + 6.2); ctx.lineTo(x + 3, y + 6.2); ctx.closePath(); ctx.fillStyle = '#fbf6ea'; ctx.fill();
    if (kind === 'power') {
      poly([[x + 1.2, y - 5], [x - 3, y + 0.8], [x - 0.2, y + 0.8], [x - 1.2, y + 5], [x + 3, y - 0.8], [x + 0.2, y - 0.8]], '#d39a2c');
    } else if (kind === 'water') {
      ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.quadraticCurveTo(x + 4.2, y, x + 3.2, y + 2); ctx.arc(x, y + 1.6, 3.2, 0, Math.PI); ctx.quadraticCurveTo(x - 4.2, y, x, y - 5);
      ctx.fillStyle = '#3d7fa6'; ctx.fill();
    } else {
      poly([[x - 2.2, y - 4.6], [x + 2.2, y - 4.6], [x + 4, y + 4.6], [x - 4, y + 4.6]], '#5c6165');
      ctx.strokeStyle = '#f1e8cf'; ctx.lineWidth = 0.9; ctx.setLineDash([1.6, 1.4]);
      ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4.4); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#c8553d'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x - 4.6, y - 4.6); ctx.lineTo(x + 4.6, y + 4.6); ctx.stroke();
    }
  }

  function drawIcons(s, st) {
    if (!st) return;
    const bob = Math.sin(time * 3) * 1.5;
    for (const b of s.buildings) {
      if (b.type === 'road') continue;
      let kind = null;
      const h = U.hash(b.x, b.y, 91);
      if (!b.active) kind = 'road';
      else if (b.type === 'park') continue;
      else if ((b.type === 'residential' || b.type === 'commercial' || b.type === 'pump' || b.type === 'tower') && ((st.pr < 0.999 && h < 0.15 + (1 - st.pr) * 4) || st.powerCap <= 0)) kind = 'power';
      else if ((b.type === 'residential' || b.type === 'commercial' || b.type === 'coal') && ((st.wr < 0.999 && h < 0.15 + (1 - st.wr) * 4) || st.waterCap <= 0)) kind = 'water';
      if (!kind) continue;
      const n = lotOf(b);
      const [x, y] = P(b.x + n / 2, b.y + n / 2, heightOf(b) + 12);
      bubble(x, y + bob, kind);
    }
  }

  function float(gx, gy, text, color = '#fbf3df') {
    floaters.push({ gx, gy, text, color, t0: time });
  }

  function drawFloaters() {
    ctx.font = '600 11px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      const p = (time - f.t0) / 1.6;
      if (p >= 1) { floaters.splice(i, 1); continue; }
      const [x, y] = P(f.gx, f.gy, 30 + p * 26);
      ctx.globalAlpha = p < 0.75 ? 1 : 1 - (p - 0.75) / 0.25;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(28,32,28,0.75)';
      ctx.strokeText(f.text, x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  function spawn(b) { births.set(b.id, time); }

  const CYCLE = 96;
  let glow = null, pageBg = '', cyc = 0, sky = null;

  function glowSprite() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,214,150,1)');
    r.addColorStop(0.35, 'rgba(255,178,92,0.45)');
    r.addColorStop(1, 'rgba(255,160,70,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return c;
  }

  function daylight() {
    const sun = Math.sin(cyc * Math.PI * 2 + 0.5);
    const e = (a, b, v) => { const x = U.clamp((v - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
    return { night: e(0.1, -0.45, sun), dusk: Math.max(0, 1 - Math.abs(sun - 0.02) / 0.32) };
  }

  function drawNight(s, st) {
    const { night, dusk } = daylight();
    const shade = (night * 0.82 + dusk * 0.12).toFixed(2);
    if (shade !== pageBg) { pageBg = shade; canvas.style.setProperty('--night', shade); }
    if (night < 0.01 && dusk < 0.01) return;
    const world = ctx.getTransform();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    if (dusk > 0.01) { ctx.fillStyle = `rgba(236,122,50,${0.3 * dusk})`; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    if (night > 0.01) { ctx.fillStyle = `rgba(16,24,58,${0.5 * night})`; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(world);
    if (night < 0.05) return;
    glow = glow || glowSprite();
    const pr = st ? U.clamp(st.pr, 0, 1) : 1;
    const power = 0.3 + 0.7 * pr;
    const dark = pr < 1 ? Math.min(0.6, (1 - pr) * 5) : 0;
    ctx.globalCompositeOperation = 'lighter';
    for (const b of s.buildings) {
      let r, h, a;
      if (b.type === 'road') {
        if ((b.x * 7 + b.y * 3) % 4) continue;
        r = 7; h = 7; a = 0.5;
      } else if (!b.active) continue;
      else {
        const n = BUILDINGS[b.type].size;
        r = b.type === 'residential' ? 13 + b.level * 3 : b.type === 'commercial' ? 18 + b.level * 3 : b.type === 'park' ? 8 : 12 * n;
        h = b.type === 'park' ? 6 : 10 + (b.level || 1) * 5;
        a = b.type === 'commercial' ? 0.75 : b.type === 'park' ? 0.45 : 0.6;
      }
      if (dark && U.hash(b.x, b.y, 7) < dark) continue;
      const n = b.type === 'road' ? 1 : BUILDINGS[b.type].size;
      const [x, y] = P(b.x + n / 2, b.y + n / 2, h);
      ctx.globalAlpha = night * a * power;
      ctx.drawImage(glow, x - r, y - r * 0.75, r * 2, r * 1.5);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function frame(game, dt) {
    time += dt;
    if (sky === null) cyc += dt / CYCLE;
    else { cyc += Math.round(sky - cyc); cyc += (sky - cyc) * Math.min(1, dt * 1.2); }
    updateCam(dt);
    const s = game.state;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!s) return;
    if (!groundKey) buildGround(s);
    updateCars(s, dt);
    const z = cam.z * dpr;
    ctx.setTransform(z, 0, 0, z, (W / 2 - cam.x * cam.z) * dpr, (H / 2 - cam.y * cam.z) * dpr);
    const k = groundKey;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(groundCache, -N * HW - k.pad, -k.pad, k.w, k.h);
    drawWaterAnim(s);
    if (game.tool !== 'select') drawOverlayGrid(s, game);
    drawShadows(s);
    drawSelection(s, game);
    drawHover(s, game);
    drawHints(game);
    drawObjects(s, game);
    drawPreview(s, game);
    drawNight(s, game.stats);
    drawIcons(s, game.stats);
    drawHintArrow(game);
    drawSpotPins(game);
    drawFloaters();
  }

  function reset() {
    cars = [];
    births.clear();
    floaters.length = 0;
    groundKey = null;
  }

  return { init, fit, fitTo, focus, frame, screenToGrid, worldToScreen, zoomAt, pan, spawn, float, invalidate: () => { groundKey = null; }, reset, P, cam, phase: (v) => (v === undefined ? cyc : (cyc = v)), sky: (v) => { sky = v; } };
})();
