/* ドラゴン3D（試作）：ステージ制 — けいこく・どうくつ・よぞら（Three.js r128 / models.js 使用） */
(function () {
  const T = THREE;

  // ---------- 小道具 ----------
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const rr = (a, b) => a + (b - a) * rnd();
  const h = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (n - Math.floor(n)) * 2 - 1; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const sgn = (v) => (v >= 0 ? 1 : -1);
  const $ = (id) => document.getElementById(id);

  // ---------- ステージの設計 ----------
  // S=まっすぐ T=曲がる(deg:+みぎ −ひだり, r:半径, h:上下) V=上り下り F=わかれみち(axis x:左右 y:上下, a:ひだり/した, b:みぎ/うえ)
  const S = (len, o) => Object.assign({ k: 'S', len }, o || {});
  const Tn = (deg, r, hh) => ({ k: 'T', deg, r, h: hh || 0 });
  const V = (len, hh) => ({ k: 'V', len, h: hh });
  const Fk = (axis, len, a, b, deg) => ({ k: 'F', axis, len, a, b, deg: deg || 0 });
  const ZIG = (deg, r) => [Tn(-deg / 2, r), Tn(deg, r), Tn(-deg, r), Tn(deg / 2, r)];

  const STAGES = [
    {
      id: 'canyon', name: 'けいこく', icon: '🏜️', kind: 'canyon', seed: 11, Lmax: 15, lock: 7, speed: 10,
      segs: [S(40), Tn(90, 34), S(26), ...ZIG(100, 20), S(24),
        Fk('x', 170, ['icegate', 'chest', 'gems'], ['gems', 'bat', 'target', 'gems']),
        S(24), Tn(-90, 30, 14), S(20), V(60, 18), Tn(90, 26), S(16), V(50, -20),
        Fk('x', 170, ['rockgate', 'chest', 'gems'], ['gems', 'ice', 'ring', 'gems'], 30),
        S(20), ...ZIG(110, 22), S(30), Tn(-90, 30), S(40)],
      pool: ['gems', 'ice', 'gems', 'rock', 'spike', 'gems', 'bat', 'target', 'gems', 'ring', 'spike'],
    },
    {
      id: 'cave', name: 'どうくつ', icon: '💎', kind: 'cave', seed: 22, Lmax: 10, lock: 4, speed: 9,
      segs: [S(30), V(60, -22), Tn(90, 26), S(16),
        Fk('y', 160, ['gems', 'bat', 'spike', 'gems'], ['icegate', 'chest', 'lamp']),
        S(16), V(70, 28), Tn(-90, 24), S(70, { big: 1.8 }), ...ZIG(100, 20), S(10),
        Fk('x', 160, ['rockgate', 'chest', 'lamp'], ['gems', 'bat', 'gems', 'bat']),
        S(16), Tn(90, 26, -16), V(50, -18),
        Fk('y', 150, ['rock', 'gems', 'spike'], ['icegate', 'chest']),
        S(20), Tn(-80, 28), S(40)],
      pool: ['gems', 'lamp', 'bat', 'spike', 'gems', 'ice', 'spike', 'rock', 'lamp', 'gems', 'bat', 'spike'],
    },
    {
      id: 'night', name: 'よぞら', icon: '🌙', kind: 'night', seed: 33, Lmax: 0, lock: 0, speed: 11,
      segs: [S(40), V(50, 16), Tn(70, 70), S(30), Tn(-60, 70), V(50, -16), S(30), Tn(-70, 70), S(40), V(40, 14), Tn(80, 70), S(30), Tn(-50, 80), S(220)],
      pool: ['ghost', 'gems', 'flock', 'target', 'ring', 'ghost', 'flock', 'gems', 'target', 'ghost', 'ring', 'flock'],
    },
  ];
  const VAL = { gem: 1, ice: 2, chest: 15, rock: 3, bat: 3, ghost: 3, target: 5, ring: 1, lamp: 1, spike: 2, boss: 30 };

  // ---------- コース ----------
  const DS = 2, START = 24;
  let ST = STAGES[0];
  let P = [], TG = [], RT = [], UP = [], KAP = [], NS = 0, LEN = 0, GOAL = 0;
  let forks = [], bigs = [];
  const Y = new T.Vector3(0, 1, 0);

  function buildPath(st) {
    const pts = [new T.Vector3(0, 0, 0)];
    let x = 0, y = 0, z = 0, yaw = 0;
    const marks = [];
    [S(START)].concat(st.segs, [S(50)]).forEach((sg) => {
      const i0 = pts.length - 1;
      let n, dyaw = 0;
      if (sg.k === 'T') { n = Math.max(4, Math.round(sg.r * Math.abs(sg.deg) * Math.PI / 180)); dyaw = (sg.deg * Math.PI / 180) / n; }
      else { n = sg.len; if (sg.k === 'F' && sg.deg) dyaw = (sg.deg * Math.PI / 180) / n; }
      const hh = sg.h || 0;
      for (let k = 0; k < n; k++) {
        yaw += dyaw;
        y += hh * (smooth(0, 1, (k + 1) / n) - smooth(0, 1, k / n));
        x += Math.sin(yaw); z -= Math.cos(yaw);
        pts.push(new T.Vector3(x, y, z));
      }
      marks.push({ sg, i0, i1: pts.length - 1 });
    });
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    LEN = cum[cum.length - 1];
    NS = Math.floor(LEN / DS);
    P = []; TG = []; RT = []; UP = []; KAP = [];
    let j = 0;
    for (let k = 0; k < NS; k++) {
      const s = k * DS;
      while (j < cum.length - 2 && cum[j + 1] < s) j++;
      const f = (s - cum[j]) / (cum[j + 1] - cum[j]);
      P.push(new T.Vector3().lerpVectors(pts[j], pts[j + 1], f));
    }
    for (let k = 0; k < NS; k++) {
      const t = new T.Vector3().subVectors(P[Math.min(NS - 1, k + 1)], P[Math.max(0, k - 1)]).normalize();
      const r = new T.Vector3().crossVectors(t, Y).normalize();
      TG.push(t); RT.push(r); UP.push(new T.Vector3().crossVectors(r, t).normalize());
    }
    for (let k = 0; k < NS; k++) {
      const a = TG[Math.max(0, k - 3)], b = TG[Math.min(NS - 1, k + 3)];
      KAP.push(new T.Vector3().subVectors(b, a).dot(RT[k]) / (6 * DS));
    }
    forks = []; bigs = [];
    marks.forEach((m) => {
      const s0 = cum[m.i0], s1 = cum[m.i1];
      if (m.sg.k === 'F') forks.push({ id: forks.length, s0, s1, axis: m.sg.axis, a: m.sg.a, b: m.sg.b, Lmax: st.Lmax, ramp: 36 });
      if (m.sg.big) bigs.push({ s0, s1, big: m.sg.big });
    });
    GOAL = LEN - 40;
  }
  const F = { p: new T.Vector3(), t: new T.Vector3(), r: new T.Vector3(), u: new T.Vector3() };
  function frame(s, out) {
    s = clamp(s, 0, (NS - 2) * DS);
    const i = Math.floor(s / DS), f = s / DS - i;
    out.p.lerpVectors(P[i], P[i + 1], f);
    out.t.lerpVectors(TG[i], TG[i + 1], f).normalize();
    out.r.lerpVectors(RT[i], RT[i + 1], f).normalize();
    out.u.lerpVectors(UP[i], UP[i + 1], f).normalize();
    return out;
  }
  function worldAt(s, ox, oy, out) {
    frame(s, F);
    return out.copy(F.p).addScaledVector(F.r, ox).addScaledVector(F.u, oy);
  }
  const kapAt = (s) => KAP[clamp(Math.round(s / DS), 0, NS - 1)];
  const LN = { L: 0, f: null };
  function lane(s) {
    LN.L = 0; LN.f = null;
    for (const f of forks) {
      if (s >= f.s0 && s <= f.s1) { LN.f = f; LN.L = f.Lmax * Math.min(smooth(f.s0, f.s0 + f.ramp, s), 1 - smooth(f.s1 - f.ramp, f.s1, s)); break; }
    }
    return LN;
  }
  function sizeMul(s) {
    let m = 1;
    bigs.forEach((b) => { m = Math.max(m, 1 + (b.big - 1) * Math.min(smooth(b.s0, b.s0 + 30, s), 1 - smooth(b.s1 - 30, b.s1, s))); });
    return m;
  }
  const widthMul = (s) => 1 + 0.08 * Math.sin(s * 0.021);

  // 動ける範囲（ローカル座標 ox=みぎ oy=うえ）
  const RG = { cx: 0, cy: 0, rx: 1, ry: 1, rect: false };
  function regionAt(s, side) {
    if (ST.kind === 'canyon') Object.assign(RG, { cx: 0, cy: 2.1, rx: 5.4 * widthMul(s), ry: 4.9, rect: true });
    else if (ST.kind === 'cave') { const b = sizeMul(s); Object.assign(RG, { cx: 0, cy: 0.3, rx: 3.6 * b, ry: 3.3 * b, rect: false }); }
    else Object.assign(RG, { cx: 0, cy: 1, rx: 9, ry: 6.5, rect: false });
    lane(s);
    if (LN.f && side) {
      if (LN.f.axis === 'x') RG.cx += side * LN.L; else RG.cy += side * LN.L;
      if (ST.kind === 'night') { const k = smooth(0, 5, LN.L); RG.rx = lerp(9, 5, k); RG.ry = lerp(6.5, 4.5, k); }
    }
    return RG;
  }

  // ---------- 描画の準備 ----------
  const canvas = $('c');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const scene = new T.Scene();
  scene.fog = new T.Fog(0xf3cfa0, 60, 280);
  scene.background = new T.Color(0xf3cfa0);
  const camera = new T.PerspectiveCamera(62, 1, 0.1, 1500);
  scene.add(camera);
  const hemi = new T.HemisphereLight(0xdff0ff, 0x8a5a3a, 1.0);
  const sun = new T.DirectionalLight(0xfff0d8, 0.9);
  sun.position.set(0.5, 1, 0.3);
  const amb = new T.AmbientLight(0x6a5aa8, 0);
  const dLight = new T.PointLight(0xffc890, 0, 26);
  scene.add(hemi, sun, amb, dLight);

  let world = null; // ステージごとの物
  const keep = (g) => { g.userData.keep = true; return g; };

  // 空（昼・夜）
  function skyDome(top, hor) {
    const g = new T.SphereGeometry(900, 16, 10);
    const cols = [], c = new T.Color(), a = new T.Color(top), b = new T.Color(hor);
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) { c.copy(b).lerp(a, clamp(pa.getY(i) / 500, 0, 1)); cols.push(c.r, c.g, c.b); }
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    return new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
  }
  const skyGrp = new T.Group();
  scene.add(skyGrp);

  // ---------- 共通の材質・形 ----------
  const rockMat = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: T.DoubleSide });
  const gemGeo = keep(new T.OctahedronGeometry(0.55, 0));
  const gemMat = new T.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xffa800, emissiveIntensity: 0.6, flatShading: true, roughness: 0.25, metalness: 0.4 });
  const prismGeo = keep(new T.CylinderGeometry(1, 1.1, 1, 6).translate(0, 0.5, 0));
  const tipGeo = keep(new T.ConeGeometry(1, 2.2, 6).translate(0, 1.1, 0));
  const snowGeo = keep(new T.IcosahedronGeometry(1, 0));
  const snowMat = new T.MeshStandardMaterial({ color: 0xf4fbff, flatShading: true, roughness: 0.8 });
  const darkRockMat = new T.MeshStandardMaterial({ color: 0x3a3442, flatShading: true, roughness: 0.9 });
  const crackMat = new T.MeshBasicMaterial({ color: 0xff4fd8 });
  const dodecaGeo = keep(new T.DodecahedronGeometry(1, 0));
  const boxGeo = keep(new T.BoxGeometry(1, 1, 1));
  const icoGeo = keep(new T.IcosahedronGeometry(1, 0));
  const cloudGeo = keep(new T.IcosahedronGeometry(1, 1));

  // まわりの光（敵＝赤、たから＝金）
  const glowTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const x = cv.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(cv);
  })();
  function glow(color, size, op) {
    const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: op || 0.75, blending: T.AdditiveBlending, depthWrite: false }));
    sp.scale.setScalar(size);
    return sp;
  }
  const DANGER = 0xff2a2a;

  // 絵文字バッジ（何をすればいいかのヒント）
  const badgeTex = {};
  function badge(emoji, bg, size) {
    const key = emoji + bg;
    if (!badgeTex[key]) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const x = cv.getContext('2d');
      x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 58, 0, Math.PI * 2); x.fill();
      x.lineWidth = 8; x.strokeStyle = '#fff'; x.stroke();
      x.font = '72px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(emoji, 64, 70);
      badgeTex[key] = new T.CanvasTexture(cv);
    }
    const sp = new T.Sprite(new T.SpriteMaterial({ map: badgeTex[key], depthWrite: false }));
    sp.scale.setScalar(size || 1.4);
    return sp;
  }

  // ---------- 帯メッシュ（コースに沿った形） ----------
  function stripMesh(i0, i1, n, pointFn, colorFn, mat, closed) {
    const pos = [], col = [], idx = [], c = new T.Color();
    for (let i = i0; i <= i1; i++) {
      for (let j = 0; j < n; j++) {
        const [px, py] = pointFn(i, j);
        const p = P[i], r = RT[i], u = UP[i];
        pos.push(p.x + r.x * px + u.x * py, p.y + r.y * px + u.y * py, p.z + r.z * px + u.z * py);
        colorFn(i, j, px, py, c);
        col.push(c.r, c.g, c.b);
      }
    }
    const rows = i1 - i0 + 1, m = closed ? n : n - 1;
    for (let a = 0; a < rows - 1; a++) {
      for (let j = 0; j < m; j++) {
        const j2 = (j + 1) % n, v = a * n;
        idx.push(v + j, v + n + j, v + j2, v + j2, v + n + j, v + n + j2);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return new T.Mesh(g, mat);
  }
  const idxOf = (s) => clamp(Math.round(s / DS), 0, NS - 1);
  function forkRange(f, minL) { // L>minL の区間（インデックス）
    let a = -1, b = -1;
    for (let i = idxOf(f.s0); i <= idxOf(f.s1); i++) { if (lane(i * DS).L > minL) { if (a < 0) a = i; b = i; } }
    return [a, b];
  }
  function placeObj(obj, s, ox, oy) {
    obj.position.copy(worldAt(s, ox, oy, new T.Vector3()));
    frame(s, F);
    obj.up.copy(F.u);
    obj.lookAt(obj.position.clone().add(F.t));
    if (obj.parent !== world) world.add(obj);
    return obj;
  }

  // 動かない飾りは まとめて1つの形にする（iPadで軽くするため）
  let batches = new Map();
  function bake(obj, s, ox, oy) {
    if (s !== undefined) {
      obj.position.copy(worldAt(s, ox, oy, new T.Vector3()));
      frame(s, F);
      obj.up.copy(F.u);
      obj.lookAt(obj.position.clone().add(F.t));
    }
    obj.updateMatrixWorld(true);
    obj.traverse((m) => {
      if (!m.isMesh) return;
      if (!batches.has(m.material)) batches.set(m.material, []);
      batches.get(m.material).push(m.geometry.clone().applyMatrix4(m.matrixWorld));
    });
  }
  function flushBatches() {
    batches.forEach((list, mat) => {
      const parts2 = list.map((g) => (g.index ? g.toNonIndexed() : g));
      let n = 0;
      parts2.forEach((g) => { n += g.attributes.position.count; });
      const pos = new Float32Array(n * 3);
      let o = 0;
      parts2.forEach((g) => { pos.set(g.attributes.position.array, o); o += g.attributes.position.count * 3; g.dispose(); });
      list.forEach((g) => g.dispose());
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      world.add(new T.Mesh(geo, mat));
    });
    batches = new Map();
  }

  // ---------- けいこく ----------
  const CP = [[-34, 30], [-18, 24], [-12, 14], [-9.5, 7], [-8.5, 2], [-8, -2], [-6, -4.2], [-2.5, -4.8], [2.5, -4.8], [6, -4.2], [8, -2], [8.5, 2], [9.5, 7], [12, 14], [18, 24], [34, 30]];
  const boulderMat = new T.MeshStandardMaterial({ color: 0x9a5a38, flatShading: true });
  const STRATA = [0xc4572e, 0xd9773f, 0xb14a2a, 0xe39555, 0x9e4126];
  function strata(i, j, py, c) {
    const band = Math.floor(py / 2.2 + h(j, 3) * 0.5);
    c.setHex(STRATA[((band % 5) + 5) % 5]).offsetHSL(0, 0, h(i, j + 9) * 0.03 + py * 0.004);
  }
  function buildCanyon() {
    world.add(stripMesh(0, NS - 1, CP.length, (i, j) => {
      const s = i * DS, wm = widthMul(s), L = lane(s).L;
      let [px, py] = CP[j];
      const wall = Math.abs(px) > 5;
      px = px * wm + sgn(px) * L + (wall ? h(i, j) * 1.3 : h(i, j) * 0.3);
      py = py + (wall ? h(j, i) * 0.9 : h(j, i) * 0.25);
      return [px, py];
    }, (i, j, px, py, c) => {
      if (py < -3.6) c.setHex(0xa8804e).offsetHSL(0, 0, h(i + 7, j) * 0.04);
      else strata(i, j, py, c);
    }, rockMat, false));
    // わかれみちの まんなかの 岩山
    const RP = [[-1, -5.2], [-1.05, 0], [-0.95, 6], [-0.75, 12], [-0.45, 18], [-0.15, 23], [0.15, 23], [0.45, 18], [0.75, 12], [0.95, 6], [1.05, 0], [1, -5.2]];
    forks.forEach((f) => {
      const [a, b] = forkRange(f, 8.3);
      if (a < 0) return;
      world.add(stripMesh(a, b, RP.length, (i, j) => {
        const pw = Math.max(0.02, lane(i * DS).L - 8.3) * 1.15;
        const k = Math.min(1, pw / 2);
        return [RP[j][0] * pw + h(i, j) * 0.8 * k, RP[j][1] * (0.55 + 0.45 * k) + h(j, i) * 0.6 * k];
      }, (i, j, px, py, c) => strata(i, j, py, c), rockMat, true));
      for (let k = 0; k < 5; k++) {
        const m = new T.Mesh(icoGeo, boulderMat);
        m.scale.setScalar(rr(0.8, 1.6));
        bake(m, (a + 2) * DS + rr(-2, 6), rr(-2.5, 2.5), -4.2);
      }
    });
    // 川と岩
    world.add(stripMesh(0, NS - 1, 2, (i, j) => [(j ? 2.6 : -2.6) * widthMul(i * DS) + (j ? 1 : -1) * lane(i * DS).L * 0.0, -4.35], (i, j, x, y, c) => c.setHex(0xffffff),
      new T.MeshStandardMaterial({ color: 0x3aa0c8, emissive: 0x0a3a50, roughness: 0.2, flatShading: true }), false));
    for (let s = 10; s < LEN - 10; s += rr(12, 26)) {
      const side = rnd() < 0.5 ? -1 : 1;
      const m = new T.Mesh(icoGeo, boulderMat);
      m.scale.setScalar(rr(0.8, 1.8));
      m.rotation.set(rnd() * 3, rnd() * 3, 0);
      m.position.copy(worldAt(s, side * (rr(6.5, 7.5) * widthMul(s) + lane(s).L), rr(-4.4, -3.5), new T.Vector3()));
      bake(m);
    }
    flushBatches();
  }

  // ---------- どうくつ ----------
  const CN = 18;
  const CAVECOL = [0x3b3550, 0x4a4363, 0x2f2b40, 0x433c5a];
  function ringPt(i, j) {
    const s = i * DS, big = sizeMul(s);
    lane(s);
    const th = (j / CN) * Math.PI * 2 - Math.PI / 2;
    const r = (6.4 + h(i, j) * 0.8) * big;
    let x = Math.cos(th) * r * 1.12, y = Math.sin(th) * r * 0.95 + 0.3;
    if (LN.f) { if (LN.f.axis === 'x') x += (Math.cos(th) >= -1e-9 ? 1 : -1) * LN.L; else y += (Math.sin(th) >= 0 ? 1 : -1) * LN.L; }
    return [x, y];
  }
  const caveColor = (i, j, px, py, c) => c.setHex(CAVECOL[Math.abs(Math.floor(h(i, j) * 10)) % 4]);
  const crystalMats = [0x3be8ff, 0xb46bff, 0x4dffb0].map((cc) => new T.MeshStandardMaterial({ color: cc, emissive: cc, emissiveIntensity: 0.9, flatShading: true, roughness: 0.3 }));
  const stalMat = new T.MeshStandardMaterial({ color: 0x4a4363, flatShading: true, roughness: 0.9 });
  const upv = new T.Vector3(0, 1, 0);
  function crystalAt(base, dir, L, rad, mat) {
    const geo = new T.ConeGeometry(rad, L, 5); geo.translate(0, L / 2, 0);
    const m = new T.Mesh(geo, mat);
    m.position.copy(base);
    m.quaternion.setFromUnitVectors(upv, dir);
    bake(m);
    geo.dispose();
  }
  function buildCave() {
    world.add(stripMesh(0, NS - 1, CN, ringPt, caveColor, rockMat, true));
    for (let i = 3; i < NS - 3; i += Math.floor(rr(2, 4))) {
      const j = Math.floor(rr(0, CN));
      const [x, y] = ringPt(i, j);
      const base = worldAt(i * DS, x * 0.97, y * 0.97, new T.Vector3());
      const L = lane(i * DS);
      const cxx = L.f && L.f.axis === 'x' ? sgn(x) * L.L : 0, cyy = L.f && L.f.axis === 'y' ? sgn(y - 0.3) * L.L : 0;
      const center = worldAt(i * DS, cxx, 0.3 + cyy, new T.Vector3());
      const dir = center.sub(base).normalize();
      dir.x += rr(-0.3, 0.3); dir.normalize();
      crystalAt(base, dir, rr(1.0, 2.4) * sizeMul(i * DS), rr(0.25, 0.5), crystalMats[Math.floor(rr(0, 3))]);
    }
    // まんなかの柱（わかれみち）
    const PN = 14;
    forks.forEach((f) => {
      const minL = f.axis === 'x' ? 6.4 : 5.4;
      const [a, b] = forkRange(f, minL);
      if (a < 0) return;
      world.add(stripMesh(a, b, PN, (i, j) => {
        const pw = Math.max(0.02, lane(i * DS).L - minL) * 1.1;
        const an = (j / PN) * Math.PI * 2;
        const c = Math.cos(an), sn = Math.sin(an);
        const along = sgn(c) * Math.pow(Math.abs(c), 0.6) * pw + h(i, j) * 0.4 * Math.min(1, pw);
        const across = sgn(sn) * Math.pow(Math.abs(sn), 0.4) * 9;
        return f.axis === 'x' ? [along, across + 0.3] : [across, along + 0.3];
      }, caveColor, rockMat, true));
      for (let i = a + 2; i < b - 2; i += 3) {
        const pw = lane(i * DS).L - minL;
        if (pw < 1) continue;
        const sd = rnd() < 0.5 ? -1 : 1, off = rr(-3, 3);
        const lx = f.axis === 'x' ? sd * pw : off, ly = f.axis === 'x' ? off + 0.3 : sd * pw + 0.3;
        const base = worldAt(i * DS, lx, ly, new T.Vector3());
        frame(i * DS, F);
        const dir = (f.axis === 'x' ? F.r.clone() : F.u.clone()).multiplyScalar(sd);
        crystalAt(base, dir, rr(0.8, 1.8), rr(0.2, 0.4), crystalMats[Math.floor(rr(0, 3))]);
      }
    });
    // つらら
    for (let i = 4; i < NS - 4; i += Math.floor(rr(3, 5))) {
      if (lane(i * DS).f) continue;
      const j = Math.floor(rr(CN * 0.4, CN * 0.6));
      const [x, y] = ringPt(i, j);
      const L = rr(1.4, 2.6);
      const m = new T.Mesh(new T.ConeGeometry(rr(0.3, 0.6), L, 5), stalMat);
      m.position.copy(worldAt(i * DS, x * 0.9, y - L / 2 + 0.3, new T.Vector3()));
      frame(i * DS, F);
      m.quaternion.setFromUnitVectors(upv, F.u.clone().negate());
      bake(m);
      m.geometry.dispose();
    }
    flushBatches();
    // でぐちの光
    const ex = new T.Mesh(new T.CircleGeometry(16, 24), new T.MeshBasicMaterial({ color: 0xfff6dc, fog: false }));
    placeObj(ex, LEN - 14, 0, 0.3);
    ex.rotateY(Math.PI);
  }

  // ---------- よぞら ----------
  const cloudMat = new T.MeshStandardMaterial({ color: 0xc8cdf0, emissive: 0x1a1a40, flatShading: true, roughness: 1 });
  const islandMat = new T.MeshStandardMaterial({ color: 0x5a4a6a, flatShading: true });
  const grassMat = new T.MeshStandardMaterial({ color: 0x3f8a6a, flatShading: true });
  const treeMat = new T.MeshStandardMaterial({ color: 0x24604a, flatShading: true });
  const islandLamp = new T.MeshBasicMaterial({ color: 0xffc860 });
  function cloud(s, ox, oy, size) {
    const g = new T.Group();
    const n = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const m = new T.Mesh(cloudGeo, cloudMat);
      m.scale.set(rr(0.8, 1.3) * size, rr(0.55, 0.8) * size, rr(0.8, 1.2) * size);
      m.position.set(rr(-0.3, 0.3) * size, rr(-0.2, 0.3) * size, (k - n / 2) * size * 0.8);
      g.add(m);
    }
    bake(g, s, ox, oy);
  }
  function island(s, ox, oy) {
    const g = new T.Group();
    const r = rr(2.5, 4.5);
    const rock = new T.Mesh(new T.ConeGeometry(r, r * 1.8, 6), islandMat);
    rock.rotation.x = Math.PI; rock.position.y = -r * 0.9;
    g.add(rock);
    const top = new T.Mesh(new T.CylinderGeometry(r, r * 0.95, 0.5, 6), grassMat);
    g.add(top);
    for (let k = 0; k < 3; k++) {
      const tr = new T.Mesh(new T.ConeGeometry(0.5, 1.6, 5), treeMat);
      tr.position.set(rr(-r * 0.6, r * 0.6), 1, rr(-r * 0.6, r * 0.6));
      g.add(tr);
    }
    const lamp = new T.Mesh(new T.IcosahedronGeometry(0.3, 0), islandLamp);
    lamp.position.set(0, 0.6, 0);
    g.add(lamp);
    bake(g, s, ox, oy);
    g.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });
  }
  function buildNight() {
    for (let s = 0; s < LEN; s += 16) {
      const L = lane(s).L, ax = LN.f ? LN.f.axis : null;
      [-1, 1].forEach((sd) => {
        const sz = rr(2, 4);
        if (rnd() < 0.45) cloud(s + rr(-2, 2), sd * (rr(15, 24) + sz * 1.3 + (ax === 'x' ? L : 0)), rr(-7, 9) + (ax === 'y' ? sd * L * 0.5 : 0), sz);
      });
      if (rnd() < 0.2) cloud(s, rr(-20, 20), rr(-16, -11) - (ax === 'y' ? L : 0), rr(3, 5));
      if (LN.f && L > 7 && rnd() < 0.8) {
        const sz = (L - 6.5) * 0.42;
        if (ax === 'x') cloud(s, rr(-0.5, 0.5), rr(-5, 7), sz); else cloud(s, rr(-8, 8), 1 + rr(-0.5, 0.5), sz);
      }
    }
    for (let s = 40; s < LEN; s += rr(45, 70)) island(s, (rnd() < 0.5 ? -1 : 1) * rr(20, 30), rr(-8, 4));
    flushBatches();
  }
  // 星と月
  const stars = (() => {
    const pos = [];
    for (let i = 0; i < 900; i++) {
      const v = new T.Vector3(rr(-1, 1), rr(-0.15, 1), rr(-1, 1)).normalize().multiplyScalar(800);
      pos.push(v.x, v.y, v.z);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    return new T.Points(g, new T.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false }));
  })();
  const moon = new T.Group();
  moon.add(new T.Mesh(new T.SphereGeometry(40, 16, 12), new T.MeshBasicMaterial({ color: 0xfff4c8, fog: false })));
  moon.add(new T.Mesh(new T.SphereGeometry(70, 16, 12), new T.MeshBasicMaterial({ color: 0xfff4c8, fog: false, transparent: true, opacity: 0.12, depthWrite: false })));
  moon.position.set(320, 300, -520);
  const daySky = skyDome(0x4f9fe6, 0xf6d6a8), nightSky = skyDome(0x05061a, 0x2c2466);
  skyGrp.add(daySky, nightSky, stars, moon);

  // ゴールの門
  function gate(s, glow) {
    const stone = new T.MeshStandardMaterial({ color: glow ? 0xbfc8ff : 0xe8d9b5, emissive: glow ? 0x303a80 : 0x000000, flatShading: true });
    const g = new T.Group();
    [-1, 1].forEach((sd) => {
      const pl = new T.Mesh(new T.CylinderGeometry(0.9, 1.1, 12, 6), stone);
      pl.position.set(sd * 6.5, 1, 0);
      g.add(pl);
    });
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const x = cv.getContext('2d');
    x.fillStyle = '#d8402f'; x.fillRect(0, 0, 512, 128);
    x.fillStyle = '#fff'; x.font = 'bold 84px "BIZ UDPGothic", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('ゴール', 256, 68);
    const tm2 = new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv) });
    const ban = new T.Mesh(new T.BoxGeometry(14, 2.4, 0.4), [stone, stone, stone, stone, tm2, tm2]);
    ban.position.y = 7.6;
    g.add(ban);
    placeObj(g, s, 0, 0);
    g.rotateY(Math.PI);
  }

  // ---------- ねらうもの・てき・アイテム ----------
  let ents = [];
  function iceMatNew() {
    return new T.MeshStandardMaterial({ color: 0xd4f4ff, emissive: 0x3a8fc0, emissiveIntensity: 0.35, roughness: 0.1, metalness: 0.2, flatShading: true, transparent: true, opacity: 0.88 });
  }
  function icicle(g, mat, len, rad, dir, at) {
    const p = new T.Group();
    const a = new T.Mesh(prismGeo, mat); a.scale.set(rad, len, rad); p.add(a);
    const b = new T.Mesh(tipGeo, mat); b.scale.set(rad, rad, rad); b.position.y = len; p.add(b);
    p.position.copy(at);
    p.quaternion.setFromUnitVectors(upv, dir.normalize());
    g.add(p);
  }
  function makeIce() {
    const g = new T.Group(), mat = iceMatNew();
    const base = new T.Mesh(snowGeo, snowMat); base.scale.set(1.3, 0.45, 1.1); base.position.y = -0.8; g.add(base);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + rr(-0.3, 0.3);
      const dir = new T.Vector3(Math.cos(a) * 0.7, rr(0.6, 1.2), Math.sin(a) * 0.7 - 0.35);
      icicle(g, mat, rr(1.0, 2.2), rr(0.22, 0.38), dir, new T.Vector3(Math.cos(a) * 0.3, -0.6, Math.sin(a) * 0.3));
    }
    icicle(g, mat, 2.4, 0.42, new T.Vector3(0, 1, -0.2), new T.Vector3(0, -0.6, 0));
    const bd = badge('🔥', '#ff7a2a', 1.3); bd.position.set(0, 3.2, 0); g.add(bd);
    return { mesh: g, mat };
  }
  function makeIceGate(rx, ry) {
    const g = new T.Group(), mat = iceMatNew();
    const wall = new T.Mesh(cloudGeo, mat); wall.scale.set(rx * 1.25, ry * 1.25, 0.9); g.add(wall);
    for (let k = 0; k < 26; k++) {
      const a = rnd() * Math.PI * 2, rad = Math.sqrt(rnd());
      const at = new T.Vector3(Math.cos(a) * rad * rx, Math.sin(a) * rad * ry, -0.4);
      const dir = new T.Vector3(Math.cos(a) * rad * 0.8 + rr(-0.3, 0.3), Math.sin(a) * rad * 0.8 + rr(-0.3, 0.3), -1);
      icicle(g, mat, rr(1.2, 2.6), rr(0.3, 0.55), dir, at);
    }
    const bd = badge('🔥', '#ff7a2a', 2.6); bd.position.set(0, 0, -2.8); g.add(bd);
    return { mesh: g, mat };
  }
  function cracks(g, n, scale, center) {
    for (let k = 0; k < n; k++) {
      const d = new T.Vector3(rr(-1, 1), rr(-1, 1), rr(-1, -0.1)).normalize();
      const c = new T.Mesh(boxGeo, crackMat);
      c.scale.set(0.07 * scale, rr(0.5, 1.0) * scale, 0.07 * scale);
      c.position.copy(center).addScaledVector(d, scale * 0.9);
      c.rotation.set(rr(0, 3), rr(0, 3), rr(0, 3));
      g.add(c);
    }
  }
  function makeRock() {
    const g = new T.Group();
    const m = new T.Mesh(dodecaGeo, darkRockMat); m.scale.setScalar(1.4); m.rotation.set(rr(0, 3), rr(0, 3), 0); g.add(m);
    cracks(g, 6, 1.4, new T.Vector3());
    const bd = badge('⚡', '#21b8e8', 1.3); bd.position.set(0, 2.5, 0); g.add(bd);
    return { mesh: g };
  }
  function makeRockGate(rx, ry) {
    const g = new T.Group();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2, rad = k === 0 ? 0 : 0.65;
      const m = new T.Mesh(dodecaGeo, darkRockMat);
      const sz = rr(1.8, 2.6) * Math.min(rx, ry) / 4.2;
      m.scale.setScalar(sz);
      const c = new T.Vector3(Math.cos(a) * rad * rx, Math.sin(a) * rad * ry, rr(-0.5, 0.5));
      m.position.copy(c); m.rotation.set(rr(0, 3), rr(0, 3), 0);
      g.add(m);
      cracks(g, 3, sz, c);
    }
    const bd = badge('⚡', '#21b8e8', 2.6); bd.position.set(0, 0, -3.2); g.add(bd);
    return { mesh: g };
  }
  const woodMat = new T.MeshStandardMaterial({ color: 0x8a4a22, flatShading: true });
  const goldMat = new T.MeshStandardMaterial({ color: 0xffc93a, emissive: 0x8a5a00, metalness: 0.5, roughness: 0.3, flatShading: true });
  function makeChest() {
    const g = new T.Group();
    const body = new T.Mesh(boxGeo, woodMat); body.scale.set(1.9, 1.1, 1.3); g.add(body);
    [-0.6, 0.6].forEach((x) => { const b = new T.Mesh(boxGeo, goldMat); b.scale.set(0.18, 1.14, 1.34); b.position.x = x; g.add(b); });
    const lid = new T.Group(); lid.position.set(0, 0.55, 0.65);
    const lb = new T.Mesh(boxGeo, woodMat); lb.scale.set(1.92, 0.5, 1.32); lb.position.set(0, 0.25, -0.65); lid.add(lb);
    const lt = new T.Mesh(boxGeo, goldMat); lt.scale.set(1.96, 0.12, 1.36); lt.position.set(0, 0.5, -0.65); lid.add(lt);
    const lock = new T.Mesh(boxGeo, goldMat); lock.scale.set(0.3, 0.35, 0.1); lock.position.set(0, 0.05, -1.32); lid.add(lock);
    g.add(lid);
    for (let k = 0; k < 4; k++) { const gm = new T.Mesh(gemGeo, gemMat); gm.position.set(rr(-0.6, 0.6), 0.6, rr(-0.3, 0.3)); gm.scale.setScalar(0.6); g.add(gm); }
    const gl = glow(0xffd23a, 4.5, 0.55); gl.position.y = 0.4; g.add(gl);
    g.scale.setScalar(1.25);
    return { mesh: g, lid };
  }
  const batMat = new T.MeshStandardMaterial({ color: 0x8a4ac0, emissive: 0x5a1a90, emissiveIntensity: 0.8, flatShading: true });
  const wingMat = new T.MeshStandardMaterial({ color: 0x9a5ad0, emissive: 0x4a1a80, emissiveIntensity: 0.7, flatShading: true, side: T.DoubleSide });
  const eyeRed = new T.MeshBasicMaterial({ color: 0xff3030 });
  const wingGeo = (() => {
    const sh = new T.Shape();
    sh.moveTo(0, 0.15); sh.lineTo(0.7, 0.45); sh.lineTo(1.6, 0.35); sh.lineTo(1.35, -0.25); sh.lineTo(1.0, 0.0); sh.lineTo(0.7, -0.35); sh.lineTo(0.4, -0.05); sh.lineTo(0, -0.15);
    return keep(new T.ShapeGeometry(sh));
  })();
  function makeBat() {
    const g = new T.Group();
    const b = new T.Mesh(icoGeo, batMat); b.scale.set(0.45, 0.5, 0.45); g.add(b);
    [-1, 1].forEach((sd) => {
      const ear = new T.Mesh(new T.ConeGeometry(0.13, 0.4, 4), batMat); ear.position.set(sd * 0.2, 0.5, 0); g.add(ear);
      const eye = new T.Mesh(icoGeo, eyeRed); eye.scale.setScalar(0.13); eye.position.set(sd * 0.16, 0.12, -0.4); g.add(eye);
    });
    const wings = [-1, 1].map((sd) => {
      const p = new T.Group(); p.position.x = sd * 0.3; p.scale.x = sd;
      const w = new T.Mesh(wingGeo, wingMat); w.rotation.x = Math.PI / 2; p.add(w);
      g.add(p); return p;
    });
    g.add(glow(DANGER, 2.6, 0.6));
    g.scale.setScalar(1.7);
    return { mesh: g, wings };
  }
  const ghostMat = new T.MeshStandardMaterial({ color: 0xe8e0ff, emissive: 0x6a5aa8, emissiveIntensity: 0.7, flatShading: true, transparent: true, opacity: 0.88 });
  const blackMat = new T.MeshBasicMaterial({ color: 0x1a1020 });
  function makeGhost() {
    const g = new T.Group();
    const b = new T.Mesh(new T.SphereGeometry(0.9, 10, 8), ghostMat); b.scale.y = 1.1; g.add(b);
    const tail = new T.Mesh(new T.ConeGeometry(0.9, 1.3, 10, 1, true), ghostMat); tail.rotation.x = Math.PI; tail.position.y = -1.0; g.add(tail);
    [-1, 1].forEach((sd) => { const e = new T.Mesh(icoGeo, blackMat); e.scale.set(0.16, 0.22, 0.1); e.position.set(sd * 0.3, 0.2, -0.82); g.add(e); });
    const mo = new T.Mesh(icoGeo, blackMat); mo.scale.set(0.2, 0.12, 0.08); mo.position.set(0, -0.2, -0.86); g.add(mo);
    g.add(glow(DANGER, 3.6, 0.55));
    g.scale.setScalar(1.25);
    return { mesh: g, body: b };
  }
  const spikeMats = {
    cave: new T.MeshStandardMaterial({ color: 0x9ff0ff, emissive: 0x3ac8ff, emissiveIntensity: 0.6, flatShading: true, roughness: 0.2 }),
    canyon: new T.MeshStandardMaterial({ color: 0x8a4a2a, flatShading: true, roughness: 0.9 }),
  };
  function makeSpike() {
    const g = new T.Group();
    const m = spikeMats[ST.kind === 'cave' ? 'cave' : 'canyon'];
    const c = new T.Mesh(new T.ConeGeometry(0.75, 3.2, 5), m); c.rotation.x = Math.PI; g.add(c);
    for (let k = 0; k < 3; k++) {
      const c2 = new T.Mesh(new T.ConeGeometry(0.35, 1.6, 5), m);
      c2.rotation.set(Math.PI + rr(-0.5, 0.5), 0, rr(-0.5, 0.5)); c2.position.set(rr(-0.5, 0.5), 0.4, rr(-0.4, 0.4)); g.add(c2);
    }
    g.add(glow(DANGER, 3.4, 0.55));
    return { mesh: g };
  }
  function makeBoss() {
    const g = makeGhost();
    g.body.material = new T.MeshStandardMaterial({ color: 0xc8a8ff, emissive: 0x6a2ab8, emissiveIntensity: 0.9, flatShading: true, transparent: true, opacity: 0.92 });
    const crown = new T.Group();
    for (let k = 0; k < 5; k++) { const sp = new T.Mesh(new T.ConeGeometry(0.16, 0.6, 4), goldMat); sp.position.set(Math.cos(k / 5 * 6.28) * 0.5, 0, Math.sin(k / 5 * 6.28) * 0.5); crown.add(sp); }
    crown.position.y = 1.05; g.mesh.add(crown);
    g.mesh.scale.setScalar(3.6);
    return { mesh: g.mesh };
  }
  function makeOrb() {
    const g = new T.Group();
    g.add(new T.Mesh(new T.SphereGeometry(0.6, 10, 8), new T.MeshBasicMaterial({ color: 0x4fe0ff, transparent: true, opacity: 0.55, depthWrite: false })));
    const ring = new T.Mesh(new T.TorusGeometry(0.95, 0.07, 6, 20), goldMat); g.add(ring);
    const bd = badge('⚡', '#1a7fd0', 0.9); g.add(bd);
    return { mesh: g, ring };
  }
  function makeRing() {
    const g = new T.Group();
    g.add(new T.Mesh(new T.TorusGeometry(2.3, 0.22, 6, 24), goldMat));
    g.add(new T.Mesh(new T.CircleGeometry(2.1, 20), new T.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.14, side: T.DoubleSide, depthWrite: false })));
    return { mesh: g };
  }
  const targetTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const x = cv.getContext('2d');
    ['#e83a2a', '#fff', '#e83a2a', '#fff', '#e83a2a'].forEach((c, k) => { x.fillStyle = c; x.beginPath(); x.arc(64, 64, 62 - k * 12.5, 0, Math.PI * 2); x.fill(); });
    return new T.CanvasTexture(cv);
  })();
  function makeTarget() {
    const g = new T.Group();
    const side = new T.MeshStandardMaterial({ color: 0x8a4a22, flatShading: true });
    const disc = new T.Mesh(new T.CylinderGeometry(1.5, 1.5, 0.25, 20), [side, new T.MeshBasicMaterial({ map: targetTex }), side]);
    disc.rotation.x = -Math.PI / 2;
    g.add(disc);
    if (ST.kind === 'canyon') { const post = new T.Mesh(boxGeo, side); post.scale.set(0.2, 5, 0.2); post.position.set(0, -3.2, 0.2); g.add(post); }
    return { mesh: g, disc };
  }
  function makeLantern() {
    const g = new T.Group();
    const dark = new T.MeshStandardMaterial({ color: 0x2a2420, flatShading: true });
    const glass = new T.MeshStandardMaterial({ color: 0x5a4630, emissive: 0x000000, flatShading: true, roughness: 0.4 });
    const pole = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 2.4, 5), dark); pole.position.y = -1.2; g.add(pole);
    const lamp = new T.Mesh(new T.BoxGeometry(0.7, 0.8, 0.7), glass); lamp.position.y = 0.4; g.add(lamp);
    const roof = new T.Mesh(new T.ConeGeometry(0.6, 0.45, 4), dark); roof.position.y = 1.0; roof.rotation.y = Math.PI / 4; g.add(roof);
    const halo = new T.Mesh(new T.IcosahedronGeometry(1.3, 1), new T.MeshBasicMaterial({ color: 0xff9a40, transparent: true, opacity: 0.25, depthWrite: false }));
    halo.position.y = 0.4; halo.visible = false; g.add(halo);
    const bd = badge('🔥', '#ff7a2a', 0.9); bd.position.set(0, 1.9, 0); g.add(bd);
    return { mesh: g, glass, halo, bd };
  }
  function makeStar() {
    const g = new T.Group();
    g.add(new T.Mesh(new T.OctahedronGeometry(0.9, 0), new T.MeshBasicMaterial({ color: 0xfff3a0 })));
    const tail = new T.Mesh(new T.ConeGeometry(0.7, 7, 8, 1, true), new T.MeshBasicMaterial({ color: 0xffe070, transparent: true, opacity: 0.45, depthWrite: false, side: T.DoubleSide }));
    tail.rotation.z = Math.PI / 2; tail.position.x = -3.8; g.add(tail);
    g.add(new T.Mesh(new T.SphereGeometry(1.6, 10, 8), new T.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.25, depthWrite: false })));
    g.scale.setScalar(1.5);
    return { mesh: g, tail };
  }

  function addEnt(type, s, ox, oy, lanes, extra) {
    let o;
    const rg = regionAt(s, lanes ? lanes.side : 0);
    switch (type) {
      case 'gem': o = { mesh: new T.Mesh(gemGeo, gemMat), r: 1.7 }; break;
      case 'ice': o = Object.assign(makeIce(), { r: 2.1, need: 0.45 }); break;
      case 'icegate': o = Object.assign(makeIceGate(rg.rx * 1.05, rg.ry * 1.05), { r: 9, need: 0.8, gate: true }); break;
      case 'rock': o = Object.assign(makeRock(), { r: 2.0, hp: 3 }); break;
      case 'rockgate': o = Object.assign(makeRockGate(rg.rx * 1.05, rg.ry * 1.05), { r: 9, hp: 6, gate: true }); break;
      case 'chest': o = Object.assign(makeChest(), { r: 3.4 }); break;
      case 'bat': o = Object.assign(makeBat(), { r: 1.9, need: 0.15, hp: 1, enemy: true }); break;
      case 'ghost': o = Object.assign(makeGhost(), { r: 1.9, need: 0.3, hp: 2, enemy: true }); break;
      case 'spike': o = Object.assign(makeSpike(), { r: 1.6, need: 0.2, hp: 1, enemy: true }); break;
      case 'boss': o = Object.assign(makeBoss(), { r: 4.2, need: 99, hp: 24, enemy: true }); break;
      case 'ring': o = Object.assign(makeRing(), { r: 2.1 }); break;
      case 'target': o = Object.assign(makeTarget(), { r: 1.9, hp: 1 }); break;
      case 'lamp': o = Object.assign(makeLantern(), { r: 1.4, need: 0.3 }); break;
    }
    if (Models.__mergeStatic) {                                    // 動かない部品を まとめて かるく（動く部品は そのまま）
      if (['ice', 'icegate', 'rock', 'rockgate', 'spike', 'target', 'ghost', 'boss'].includes(type)) Models.__mergeStatic(o.mesh);
      else if (type === 'bat') Models.__mergeStatic(o.mesh, o.wings);
      else if (type === 'lamp') Models.__mergeStatic(o.mesh, [o.glass, o.halo]);
      else if (type === 'chest') Models.__mergeStatic(o.mesh, [o.lid]);
    }
    const e = Object.assign(o, { type, s, ox, oy, bx: ox, by: oy, lane: lanes || null, ph: rnd() * 6.28, val: VAL[type] || 0 }, extra || {});
    placeObj(e.mesh, s, ox, oy);
    e.hp0 = e.hp || 0;
    ents.push(e);
    return e;
  }

  function placeGroup(kind, s, side, f) {
    const lanes = side ? { f, side } : null;
    const r = Object.assign({}, regionAt(s, side));
    const inR = (fx, fy) => [r.cx + fx * r.rx, r.cy + fy * r.ry];
    switch (kind) {
      case 'gems': {
        const [x0, y0] = inR(rr(-0.6, 0.6), rr(-0.5, 0.6));
        const dx = rr(-0.25, 0.25) * r.rx / 4, dy = rr(-0.2, 0.2), wave = rnd() < 0.5;
        for (let k = 0; k < 5; k++) {
          const ox = clamp(x0 + dx * k, r.cx - r.rx * 0.8, r.cx + r.rx * 0.8);
          const oy = clamp(y0 + (wave ? Math.sin(k * 0.9) * 1.1 : dy * k), r.cy - r.ry * 0.75, r.cy + r.ry * 0.75);
          addEnt('gem', s + k * 3, ox, oy, lanes);
        }
        return 14;
      }
      case 'ice': case 'rock': case 'ghost': case 'ring': {
        const [ox, oy] = inR(rr(-0.55, 0.55), rr(-0.45, 0.5));
        addEnt(kind, s, ox, oy, lanes);
        return 0;
      }
      case 'bat': { const [ox, oy] = inR(rr(-0.3, 0.3), rr(-0.1, 0.4)); addEnt('bat', s, ox, oy, lanes); return 0; }
      case 'lamp': {
        const sd = ents.filter((e) => e.type === 'lamp').length % 2 ? 1 : -1;
        addEnt('lamp', s, r.cx + sd * r.rx * 0.65, r.cy - r.ry * 0.55, lanes);
        return 0;
      }
      case 'target': {                                   // まと：とぶ はんいの中に 3まい
        const sd = rnd() < 0.5 ? -1 : 1;
        for (let k = 0; k < 3; k++) addEnt('target', s + k * 6, r.cx + sd * r.rx * (0.55 - k * 0.5), r.cy + r.ry * (0.35 - k * 0.1), lanes);
        return 12;
      }
      case 'spike': {                                    // うえから おちてくる トゲ
        const [ox] = inR(rr(-0.5, 0.5), 0);
        addEnt('spike', s, ox, r.cy + r.ry + 0.8, lanes, { fall: 0 });
        return 0;
      }
      case 'flock': {                                    // コウモリの むれが 横から とんでくる
        const sd = rnd() < 0.5 ? -1 : 1, y0 = r.cy + rr(-0.3, 0.4) * r.ry;
        for (let k = 0; k < 5; k++) addEnt('bat', s + Math.abs(k - 2) * 2.5, sd * (r.rx + 6 + Math.abs(k - 2) * 1.5), y0 + (k - 2) * 1.1, lanes, { sweep: sd, sweepT: -1 });
        return 6;
      }
      case 'icegate': case 'rockgate': addEnt(kind, s, r.cx, r.cy, lanes); return 0;
      case 'chest': addEnt('chest', s, r.cx, r.cy - r.ry * 0.25, lanes); return 0;
    }
    return 0;
  }

  function arrowSign(txt, col) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const x = cv.getContext('2d');
    x.fillStyle = col; x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.fill();
    x.lineWidth = 8; x.strokeStyle = '#fff'; x.stroke();
    x.fillStyle = '#fff'; x.font = 'bold 92px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 70);
    const sp = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), depthWrite: false }));
    sp.scale.setScalar(3.2);
    return sp;
  }
  function placeSigns() {
    forks.forEach((f) => {
      [[-1, f.axis === 'x' ? '←' : '↓'], [1, f.axis === 'x' ? '→' : '↑']].forEach(([sd, txt]) => {
        const sS = f.s0 + f.ramp * 0.9;
        const rg = regionAt(sS, sd);
        const sp = arrowSign(txt, sd < 0 ? '#2f8fe0' : '#e0702f');
        sp.position.copy(worldAt(sS, rg.cx + (f.axis === 'x' ? 0 : sd * 1.5), rg.cy + (f.axis === 'x' ? rg.ry * 0.55 : 0), new T.Vector3()));
        world.add(sp);
      });
    });
  }
  let MAX = 0;
  function placeAll() {
    ents = [];
    let s = START + 40, pi = 0;
    const lastS = ST.kind === 'night' ? GOAL - 200 : GOAL - 40;
    while (s < lastS) {
      const inF = forks.find((f) => s > f.s0 - 16 && s < f.s1 + 10);
      if (inF) { s = inF.s1 + 12; continue; }
      const kind = ST.pool[pi++ % ST.pool.length];
      s += placeGroup(kind, s, 0) + rr(20, 32);
    }
    forks.forEach((f) => {
      [[-1, f.a], [1, f.b]].forEach(([side, list]) => {
        const p0 = f.s0 + f.ramp + 4, p1 = f.s1 - f.ramp - 4, gap = (p1 - p0) / list.length;
        list.forEach((k, i) => placeGroup(k, p0 + i * gap, side, f));
      });
    });
    if (ST.kind === 'night') addEnt('boss', GOAL - 150, 0, 2, null, { trig: GOAL - 180 });
    // 満点（わかれみちは 多い方）
    MAX = 0;
    ents.forEach((e) => { if (!e.lane) MAX += e.val; });
    forks.forEach((f) => {
      const sum = (sd) => ents.filter((e) => e.lane && e.lane.f === f && e.lane.side === sd).reduce((a, e) => a + e.val, 0);
      MAX += Math.max(sum(-1), sum(1));
    });
  }

  // ---------- パーティクル・エフェクト ----------
  const parts = [];
  const partGeo = keep(new T.IcosahedronGeometry(1, 0));
  for (let i = 0; i < 220; i++) {
    const m = new T.Mesh(partGeo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false;
    scene.add(m);
    parts.push({ m, age: 0, life: 1, v: new T.Vector3(), alive: false, g: 0, sz: 1, grow: 1 });
  }
  let pi0 = 0;
  function burst(pos, o) {
    const n = o.n || 8;
    for (let k = 0; k < n; k++) {
      const p = parts[(pi0 = (pi0 + 1) % parts.length)];
      p.alive = true; p.age = 0; p.life = rr(0.5, 1) * (o.life || 1);
      p.m.position.copy(pos).add(new T.Vector3(rr(-0.5, 0.5), rr(-0.5, 0.5), rr(-0.5, 0.5)).multiplyScalar(o.spread || 1));
      p.v.set(rr(-1, 1), rr(-0.4, 1.2), rr(-1, 1)).normalize().multiplyScalar(rr(0.4, 1) * (o.spd || 4));
      if (o.up) p.v.y += o.up;
      const cols = o.colors || [o.color || 0xffffff];
      p.m.material.color.setHex(cols[k % cols.length]);
      p.g = o.grav || 0; p.sz = o.size || 0.25; p.grow = o.grow || 1;
      p.m.visible = true;
    }
  }
  function updParts(dt) {
    parts.forEach((p) => {
      if (!p.alive) return;
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) { p.alive = false; p.m.visible = false; return; }
      p.v.y -= p.g * dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.scale.setScalar(p.sz * (1 + (p.grow - 1) * k));
      p.m.rotation.x += dt * 5;
      p.m.material.opacity = (1 - k) * 0.9;
    });
  }
  // 数字のポップ
  const popsEl = $('pops');
  const pv = new T.Vector3();
  function pop(text, pos, cls) {
    pv.copy(pos).project(camera);
    if (pv.z > 1) return;
    const el = document.createElement('div');
    el.className = 'pop ' + (cls || '');
    el.textContent = text;
    el.style.left = ((pv.x + 1) / 2 * window.innerWidth) + 'px';
    el.style.top = ((1 - pv.y) / 2 * window.innerHeight) + 'px';
    popsEl.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }
  const flashEl = $('flash');
  function flash(color) { flashEl.style.background = color; flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go'); }
  // スピード線
  const lines = new T.Group();
  const lineMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, fog: false, depthWrite: false });
  for (let i = 0; i < 30; i++) {
    const m = new T.Mesh(boxGeo, lineMat);
    const a = rnd() * Math.PI * 2, rad = rr(1.6, 3.6);
    m.scale.set(0.025, 0.025, rr(2, 4));
    m.position.set(Math.cos(a) * rad, Math.sin(a) * rad, -rr(2, 22));
    lines.add(m);
  }
  lines.visible = false;
  camera.add(lines);
  // レーザー（まえに まっすぐ とぶ 青い たま）
  const bolts = [];
  const boltCoreGeo = new T.CylinderGeometry(0.12, 0.12, 2.4, 6).rotateX(Math.PI / 2);
  const boltGlowGeo = new T.CylinderGeometry(0.34, 0.34, 3.0, 8).rotateX(Math.PI / 2);
  const boltCoreMat = new T.MeshBasicMaterial({ color: 0x8fc0ff, fog: false });
  const boltGlowMat = new T.MeshBasicMaterial({ color: 0x1640e8, transparent: true, opacity: 0.8, depthWrite: false, fog: false });
  for (let i = 0; i < 28; i++) {
    const g = new T.Group();
    g.add(new T.Mesh(boltCoreGeo, boltCoreMat), new T.Mesh(boltGlowGeo, boltGlowMat));
    g.visible = false; scene.add(g);
    bolts.push({ m: g, alive: false, s: 0, ox: 0, oy: 0, fork: null, side: 0 });
  }
  let boltCd = 0;
  // てきの たま
  const shots = [];
  const shotMat = new T.MeshBasicMaterial({ color: 0xff3a8a });
  for (let i = 0; i < 24; i++) {
    const g = new T.Group();
    g.add(new T.Mesh(new T.IcosahedronGeometry(0.45, 0), shotMat), glow(DANGER, 2.4, 0.8));
    g.visible = false; scene.add(g);
    shots.push({ m: g, alive: false, s: 0, ox: 0, oy: 0, vs: 0, vx: 0, vy: 0 });
  }
  function enemyShoot(e, spread) {
    const vs = -7, t = Math.max(1, (e.s - d.s) / (d.speed - vs));
    (spread ? [-1, 0, 1] : [0]).forEach((k) => {
      const b = shots.find((q) => !q.alive);
      if (!b) return;
      Object.assign(b, { alive: true, s: e.s - 1, ox: e.ox, oy: e.oy, vs, vx: (d.ox - e.ox) / t + k * 2.2, vy: (d.oy - e.oy) / t });
      b.m.visible = true;
    });
    beep(300, 0.18, 'triangle', 0.06, 520);
  }
  const laser = new T.Group();
  const lCore = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 1, 6).translate(0, 0.5, 0), new T.MeshBasicMaterial({ color: 0xffffff, fog: false }));   // (未使用)
  const lGlow = new T.Mesh(new T.CylinderGeometry(0.26, 0.26, 1, 8).translate(0, 0.5, 0), new T.MeshBasicMaterial({ color: 0x3fe6ff, transparent: true, opacity: 0.45, depthWrite: false, fog: false }));
  const lEnd = new T.Mesh(new T.IcosahedronGeometry(0.7, 1), new T.MeshBasicMaterial({ color: 0x9ff4ff, transparent: true, opacity: 0.8, depthWrite: false, fog: false }));
  laser.add(lCore, lGlow);
  scene.add(laser, lEnd);
  laser.visible = lEnd.visible = false;
  const lLight = new T.PointLight(0x3a6aff, 0, 14);
  scene.add(lLight);

  // ---------- ドラゴン ----------
  const dragon = Models.dragon();
  dragon.scale.setScalar(0.34);
  dragon.userData.fireRange = 4;
  dragon.userData.fire = false;
  scene.add(dragon);

  // ---------- 音 ----------
  let ac = null;
  function beep(freq, dur, type, vol, slide) {
    if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, ac.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.15, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g).connect(ac.destination);
    o.start(); o.stop(ac.currentTime + dur);
  }
  function loopSound(kind) {
    const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), dd = buf.getChannelData(0);
    for (let i = 0; i < dd.length; i++) dd[i] = kind === 'fire' ? Math.random() * 2 - 1 : Math.sin(i / ac.sampleRate * Math.PI * 2 * 880) * 0.5 + Math.sin(i / ac.sampleRate * Math.PI * 2 * 1320) * 0.3;
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'fire' ? 900 : 2400;
    const g = ac.createGain(); g.gain.value = kind === 'fire' ? 0.09 : 0.04;
    src.connect(f).connect(g).connect(ac.destination);
    src.start();
    return { src, g };
  }
  const snd = { fire: null, laser: null };
  function setLoop(kind, on) {
    if (!ac) return;
    if (on && !snd[kind]) snd[kind] = loopSound(kind);
    else if (!on && snd[kind]) {
      snd[kind].g.gain.setTargetAtTime(0, ac.currentTime, 0.04);
      const s = snd[kind].src; setTimeout(() => { try { s.stop(); } catch (e) {} }, 300);
      snd[kind] = null;
    }
  }

  // ---------- 入力 ----------
  const stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
  let firePress = false, laserPress = false;
  const keys = {};
  const base = $('stickBase'), knob = $('stickKnob');
  const R_STICK = 60;
  $('touch').addEventListener('pointerdown', (e) => {
    if (stick.id !== null || state !== 'play') return;
    if (e.clientX > window.innerWidth * 0.6) return;
    stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY;
    base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px';
    base.classList.add('on');
    e.target.setPointerCapture(e.pointerId);
  });
  $('touch').addEventListener('pointermove', (e) => {
    if (e.pointerId !== stick.id) return;
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
    const dd = Math.hypot(dx, dy);
    if (dd > R_STICK) { dx *= R_STICK / dd; dy *= R_STICK / dd; }
    stick.x = dx / R_STICK; stick.y = -dy / R_STICK;
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  });
  function endStick(e) {
    if (e.pointerId !== stick.id) return;
    stick.id = null; stick.x = 0; stick.y = 0;
    knob.style.transform = '';
    base.classList.remove('on');
  }
  $('touch').addEventListener('pointerup', endStick);
  $('touch').addEventListener('pointercancel', endStick);
  function holdBtn(el, set) {
    el.addEventListener('pointerdown', (e) => { set(true); el.classList.add('on'); el.setPointerCapture(e.pointerId); e.preventDefault(); });
    const up = () => { set(false); el.classList.remove('on'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  }
  holdBtn($('fireBtn'), (v) => { firePress = v; });
  holdBtn($('laserBtn'), (v) => { laserPress = v; });
  window.addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  // ---------- 画面 ----------
  const msgEl = $('msg');
  let msgTimer = 0;
  function say(text, cls, time) { msgEl.textContent = text; msgEl.className = 'msg show ' + (cls || ''); msgTimer = time || 1.0; }
  let hintCd = 0;
  function hint(text) { if (hintCd > 0) return; hintCd = 3; say(text, 'hint', 1.8); }
  const laserBtn = $('laserBtn');
  function hud() {
    $('nGem').textContent = score;
    const boss = ents.find((e) => e.type === 'boss');
    const showBoss = boss && boss.active && !boss.done;
    $('bossBar').classList.toggle('hide', !showBoss);
    if (showBoss) $('bossFill').style.width = (boss.hp / boss.hp0 * 100).toFixed(0) + '%';
  }
  const choiceEl = $('choice');
  let choiceShown = null;
  function updChoice() {
    const f = forks.find((q) => d.s > q.s0 - 45 && d.s < q.s0 + q.ramp + 6 && !(d.forkId === q.id && d.locked && d.s > d.lockS + 10));
    if (!f) { if (choiceShown) { choiceEl.classList.add('hide'); choiceShown = null; } return; }
    if (choiceShown !== f) {
      choiceShown = f;
      const v = f.axis === 'y';
      choiceEl.className = v ? 'y' : 'x';
      $('optA').innerHTML = v ? '<i>↓</i><b>した</b>' : '<i>←</i><b>ひだり</b>';
      $('optB').innerHTML = v ? '<i>↑</i><b>うえ</b>' : '<i>→</i><b>みぎ</b>';
      beep(520, 0.12, 'triangle', 0.12); setTimeout(() => beep(780, 0.15, 'triangle', 0.12), 120);
    }
    let side;
    const lockedHere = d.forkId === f.id && d.locked;
    if (d.forkId === f.id) side = d.side;
    else { const rg = regionAt(d.s, 0); side = f.axis === 'x' ? sgn(d.ox - rg.cx) : sgn(d.oy - rg.cy); }
    $('optA').classList.toggle('sel', side < 0);
    $('optB').classList.toggle('sel', side > 0);
    choiceEl.classList.toggle('locked', lockedHere);
    const nm = f.axis === 'x' ? (side < 0 ? 'ひだり' : 'みぎ') : (side < 0 ? 'した' : 'うえ');
    $('chTitle').textContent = lockedHere ? nm + 'に けってい！' : 'どっちに いく？';
  }

  // ---------- ゲームの状態 ----------
  let state = 'title', stageIdx = 0;
  const d = { s: START, ox: 0, oy: 1, vx: 0, vy: 0, speed: 0, shake: 0, bumpCd: 0, boost: 0, forkId: null, side: 0, locked: false };
  let score = 0, tm = 0;
  const got = { ice: 0, rock: 0, enemy: 0, chest: 0 };
  let route = [];
  const best = (() => { try { return JSON.parse(localStorage.getItem('dragon3d_best') || '{}'); } catch (e) { return {}; } })();

  function disposeWorld() {
    if (!world) return;
    scene.remove(world);
    world.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); });
    world = null;
  }
  function applyEnv() {
    const k = ST.kind;
    daySky.visible = k === 'canyon';
    nightSky.visible = stars.visible = moon.visible = k === 'night';
    if (k === 'canyon') {
      scene.fog.color.setHex(0xf3cfa0); scene.fog.near = 60; scene.fog.far = 280;
      hemi.color.setHex(0xdff0ff); hemi.groundColor.setHex(0x8a5a3a); hemi.intensity = 1.0;
      sun.color.setHex(0xfff0d8); sun.intensity = 0.9; amb.intensity = 0; dLight.intensity = 0;
    } else if (k === 'cave') {
      scene.fog.color.setHex(0x0b0a16); scene.fog.near = 12; scene.fog.far = 85;
      hemi.color.setHex(0xb0a0ff); hemi.groundColor.setHex(0x201a30); hemi.intensity = 0.25;
      sun.intensity = 0; amb.color.setHex(0x6a5aa8); amb.intensity = 0.35; dLight.intensity = 1.4;
    } else {
      scene.fog.color.setHex(0x141238); scene.fog.near = 70; scene.fog.far = 330;
      hemi.color.setHex(0x9aa8ff); hemi.groundColor.setHex(0x2a2050); hemi.intensity = 0.7;
      sun.color.setHex(0xc8d4ff); sun.intensity = 0.6; amb.intensity = 0; dLight.intensity = 0.6;
    }
    scene.background.copy(scene.fog.color);
    camera.far = k === 'cave' ? 240 : scene.fog.far + 40;
    camera.updateProjectionMatrix();
    skyGrp.scale.setScalar(camera.far * 0.8 / 900);
  }
  function loadStage(i) {
    stageIdx = i; ST = STAGES[i];
    seed = ST.seed * 1000 + 7;
    disposeWorld();
    world = new T.Group();
    scene.add(world);
    buildPath(ST);
    if (ST.kind === 'canyon') buildCanyon(); else if (ST.kind === 'cave') buildCave(); else buildNight();
    if (ST.kind !== 'cave') gate(GOAL + 2, ST.kind === 'night');
    placeAll();
    placeSigns();
    applyEnv();
    camInit = false;
  }
  function resetEnts() {
    ents.forEach((e) => {
      e.done = false; e.heat = 0; e.anim = 0; e.hit = 0;
      e.s0 = e.s0 === undefined ? e.s : e.s0; e.s = e.s0; e.ox = e.bx; e.oy = e.by;
      e.mesh.visible = true; e.hp = e.hp0; e.active = false; e.fall = 0; e.sweepT = e.sweep ? -1 : undefined; e.shootCd = 1 + rnd();
      e.mesh.scale.setScalar(e.type === 'chest' ? 1.25 : e.type === 'bat' ? 1.7 : e.type === 'ghost' ? 1.25 : e.type === 'boss' ? 3.6 : 1);
      if (e.mat) { e.mat.opacity = 0.88; e.mat.emissive.setHex(0x3a8fc0); }
      if (e.lid) e.lid.rotation.x = 0;
      if (e.type === 'lamp') { e.glass.emissive.setHex(0x000000); e.glass.color.setHex(0x5a4630); e.halo.visible = false; e.bd.visible = true; }
      if (e.type === 'target') e.mesh.rotation.z = 0;
      placeObj(e.mesh, e.s, e.ox, e.oy);
    });
  }
  function start(i) {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
    if (ac && ac.state === 'suspended') ac.resume();
    if (typeof i === 'number' && (i !== stageIdx || !world)) loadStage(i);
    else if (!world) loadStage(stageIdx);
    resetEnts();
    Object.assign(d, { s: START, ox: 0, oy: ST.kind === 'cave' ? 0.3 : 1.5, vx: 0, vy: 0, speed: 8, shake: 0, bumpCd: 0, boost: 0, forkId: null, side: 0, locked: false });
    score = 0; route = []; boltCd = 0;
    bolts.forEach((b) => { b.alive = false; b.m.visible = false; });
    shots.forEach((b) => { b.alive = false; b.m.visible = false; });
    Object.keys(got).forEach((k) => { got[k] = 0; });
    state = 'play';
    $('title').classList.add('hide');
    $('result').classList.add('hide');
    $('hud').classList.remove('hide');
    $('ctrl').classList.remove('hide');
    $('stageName').textContent = ST.icon + ' ' + ST.name;
    hud();
    say(ST.name + ' しゅっぱつ！', '', 1.4);
  }

  function finish() {
    state = 'goal';
    setLoop('fire', false);
    $('bossBar').classList.add('hide');
    $('ctrl').classList.add('hide');
    choiceEl.classList.add('hide');
    const ratio = MAX ? score / MAX : 0;
    const st = ratio >= 0.7 ? 3 : ratio >= 0.4 ? 2 : 1;
    if ((best[ST.id] || 0) < st) { best[ST.id] = st; try { localStorage.setItem('dragon3d_best', JSON.stringify(best)); } catch (e) {} }
    $('stars').textContent = '★'.repeat(st) + '☆'.repeat(3 - st);
    $('rGem').textContent = score + ' / ' + MAX;
    $('rIce').textContent = got.ice; $('rRock').textContent = got.rock; $('rEnemy').textContent = got.enemy; $('rChest').textContent = got.chest;
    $('rRoute').textContent = route.length ? route.join(' → ') : '—';
    $('nextBtn').classList.toggle('hide', stageIdx >= STAGES.length - 1);
    $('resTitle').textContent = ST.icon + ' ' + ST.name + ' ゴール！';
    setTimeout(() => $('result').classList.remove('hide'), 1200);
    beep(523, 0.15, 'triangle', 0.2);
    setTimeout(() => beep(659, 0.15, 'triangle', 0.2), 150);
    setTimeout(() => beep(784, 0.35, 'triangle', 0.2), 300);
  }
  function renderTitle() {
    $('stageBtns').innerHTML = '';
    STAGES.forEach((st, i) => {
      const b = document.createElement('button');
      b.className = 'stageBtn ' + st.id;
      const n = best[st.id] || 0;
      b.innerHTML = `<span class="ic">${st.icon}</span><span class="nm">${st.name}</span><span class="bs">${'★'.repeat(n)}${'☆'.repeat(3 - n)}</span>`;
      b.addEventListener('click', () => start(i));
      $('stageBtns').appendChild(b);
    });
  }
  $('againBtn').addEventListener('click', () => start(stageIdx));
  $('nextBtn').addEventListener('click', () => start(stageIdx + 1));
  $('menuBtn').addEventListener('click', () => { state = 'title'; $('result').classList.add('hide'); $('hud').classList.add('hide'); renderTitle(); $('title').classList.remove('hide'); });
  renderTitle();

  // ---------- 得点・できごと ----------
  const wpos = new T.Vector3(), tmpV = new T.Vector3(), mouth = new T.Vector3(), camPos = new T.Vector3(), camLook = new T.Vector3();
  const camO = { x: 0, y: 0 };
  let camInit = false;
  function entPos(e, out) { return out.copy(e.mesh.position); }
  function gain(n, e, cls) {
    score += n;
    pop('+' + n, entPos(e, tmpV), cls || '');
  }
  function bump(e, lose) {
    if (d.bumpCd > 0) return;
    d.speed = 4; d.shake = 0.35; d.bumpCd = 0.9;
    d.vx += (d.ox - e.ox >= 0 ? 1 : -1) * 6;
    d.vy += (d.oy - e.oy >= 0 ? 1 : -1) * 3;
    if (lose && score > 0) {
      const n = Math.min(3, score); score -= n;
      pop('-' + n, wpos, 'minus');
      burst(wpos, { n: 6, color: 0xffd23a, spd: 6, grav: 9, size: 0.3 });
      say('いたっ！', 'bump');
    } else say('ゴツン！', 'bump');
    flash('rgba(255,80,60,.35)');
    beep(120, 0.25, 'square', 0.12, 60);
  }
  function defeat(e, how) {
    e.done = true; e.anim = 0.4; if (how === 'fire') got.enemy++;
    gain(e.val, e, 'enemy');
    burst(entPos(e, tmpV), { n: 14, colors: e.type === 'ghost' ? [0xe8e0ff, 0xb090ff] : [0x6a3a9a, 0x2a1a3a, 0xffd23a], spd: 6, size: 0.35, grow: 0.3 });
    if (e.type === 'spike') { say('こわした！', 'enemy'); beep(200, 0.2, 'sawtooth', 0.08, 80); return; }
    if (e.type === 'boss') { say('ボス たいじ！', 'chest', 2); flash('rgba(255,240,150,.6)'); burst(entPos(e, tmpV), { n: 50, colors: [0xffd23a, 0xc8a8ff, 0xffffff], spd: 12, size: 0.5, spread: 3 }); [523, 659, 784, 1047].forEach((f2, k) => setTimeout(() => beep(f2, 0.2, 'triangle', 0.16), k * 110)); return; }
    say(e.type === 'ghost' ? 'おばけ たいじ！' : 'コウモリ たいじ！', 'enemy');
    beep(160, 0.22, 'square', 0.08, 60);
  }
  function hitByFire(e, dt) {
    if (!['ice', 'icegate', 'lamp', 'bat', 'ghost', 'spike'].includes(e.type)) return;
    e.heat += dt;
    if (e.mat) e.mat.emissive.setHex(0xff7a30);
    if (e.type === 'icegate' && rnd() < 0.3) burst(entPos(e, tmpV).addScaledVector(F.t, -1.5), { n: 1, color: 0xffffff, spd: 2, up: 2, size: 0.6, grow: 3, life: 0.8, spread: 4 });
    if (e.heat < e.need) return;
    e.done = true;
    if (e.enemy) return defeat(e, 'fire');
    if (e.type === 'lamp') {
      got.ice += 0;
      e.glass.emissive.setHex(0xffa040); e.glass.color.setHex(0xffd080); e.halo.visible = true; e.bd.visible = false;
      gain(1, e, 'lamp');
      burst(entPos(e, tmpV), { n: 6, color: 0xffb050, spd: 2, up: 1, size: 0.25 });
      say('ついた！', 'lamp');
      beep(440, 0.12, 'triangle', 0.15); setTimeout(() => beep(880, 0.2, 'triangle', 0.15), 90);
      return;
    }
    got.ice++; e.anim = e.gate ? 0.9 : 0.6;
    if (e.val) gain(e.val, e, 'ice');
    burst(entPos(e, tmpV), { n: e.gate ? 24 : 10, colors: [0xffffff, 0xd4f4ff], spd: 2.5, up: 2.5, size: 0.7, grow: 2.5, life: 1.2, spread: e.gate ? 5 : 1.5 });
    say(e.gate ? 'みちが ひらいた！' : 'とけた！', 'ice');
    beep(700, 0.3, 'sawtooth', 0.06, 200);
  }
  // 青い たまが 当たった
  function hitByBolt(e, at) {
    if (e.type === 'ice' || e.type === 'icegate') { burst(at, { n: 4, color: 0xbfe6ff, spd: 5, size: 0.15 }); hint('こおりは 🔥ほのお で！'); beep(1800, 0.05, 'square', 0.03); return; }
    e.hp--;
    burst(at, { n: 5, colors: [0x6a9aff, 0xffffff], spd: 6, size: 0.18 });
    if (e.hp > 0) { e.hit = 0.15; beep(e.type === 'boss' ? 180 : 420, 0.08, 'square', 0.05, 200); return; }
    e.done = true;
    if (e.enemy) { if (e.type !== 'spike') got.enemy++; else got.rock++; e.anim = 0.4; return defeat(e, 'laser'); }
    if (e.type === 'rock' || e.type === 'rockgate') {
      got.rock++; e.anim = 0.01;
      if (e.val) gain(e.val, e, 'rock');
      burst(entPos(e, tmpV), { n: e.gate ? 28 : 16, colors: [0x3a3442, 0x5a5262, 0xff4fd8], spd: e.gate ? 9 : 7, grav: 12, size: e.gate ? 0.4 : 0.32, grow: 0.6, spread: e.gate ? 5 : 1.2 });
      d.shake = Math.max(d.shake, 0.25);
      say(e.gate ? 'みちが ひらいた！' : 'こわした！', 'rock');
      beep(90, 0.35, 'sawtooth', 0.14, 40);
      return;
    }
    if (e.type === 'target') { e.anim = 0.8; gain(e.val, e, 'target'); say('めいちゅう！', 'target'); burst(entPos(e, tmpV), { n: 10, colors: [0xe83a2a, 0xffffff], spd: 5, size: 0.3 }); beep(1500, 0.12, 'triangle', 0.12); setTimeout(() => beep(1900, 0.15, 'triangle', 0.12), 90); }
  }
  function touch(e) {
    switch (e.type) {
      case 'gem': e.done = true; e.anim = 0.25; score++; burst(entPos(e, tmpV), { n: 5, color: 0xffe680, spd: 3, size: 0.18 }); beep(1320 + (score % 5) * 80, 0.12, 'triangle', 0.12); break;
      case 'ring': e.done = true; e.anim = 0.5; d.boost = 1.6; gain(1, e, 'ring'); say('ブースト！', 'ring'); flash('rgba(255,230,120,.25)'); beep(400, 0.35, 'sawtooth', 0.08, 1200); break;
      case 'chest': e.done = true; e.anim = 0.8; got.chest++; gain(e.val, e, 'chest'); say('たからばこ！', 'chest', 1.4); flash('rgba(255,220,90,.5)');
        burst(entPos(e, tmpV), { n: 36, colors: [0xffd23a, 0xff5a7a, 0x5ad0ff, 0x7aff8a, 0xffffff], spd: 7, up: 3, grav: 6, size: 0.25, life: 1.4 });
        [784, 988, 1175, 1568].forEach((f2, k) => setTimeout(() => beep(f2, 0.18, 'triangle', 0.15), k * 80)); break;
      case 'ice': case 'rock': bump(e, false); break;
      case 'bat': case 'ghost': case 'boss': bump(e, true); break;
      case 'spike': bump(e, true); e.done = true; e.anim = 0.3; burst(entPos(e, tmpV), { n: 10, colors: [0x9ff0ff, 0xffffff], spd: 5, size: 0.3 }); break;
    }
  }

  // ---------- 更新 ----------
  const SPEEDLINE = new T.Vector3();
  function update(dt) {
    tm += dt;
    hintCd = Math.max(0, hintCd - dt);
    let jx = stick.x, jy = stick.y;
    if (keys.ArrowLeft || keys.KeyA) jx = -1;
    if (keys.ArrowRight || keys.KeyD) jx = 1;
    if (keys.ArrowUp || keys.KeyW) jy = 1;
    if (keys.ArrowDown || keys.KeyS) jy = -1;
    const playing = state === 'play';
    const fireOn = playing && (firePress || !!keys.Space || !!keys.KeyZ);
    const laserOn = playing && (laserPress || !!keys.KeyX || !!keys.ShiftLeft || !!keys.ShiftRight);

    if (playing || state === 'goal') {
      const target = (state === 'goal' ? 4 : ST.speed) + (d.boost > 0 ? 7 : 0);
      d.speed += (target - d.speed) * Math.min(1, dt * (d.speed < target ? (d.boost > 0 ? 4 : 0.9) : 2));
      d.s += d.speed * dt;
      if (playing) {
        d.vx += (jx * 10 - d.vx) * Math.min(1, dt * 6);
        d.vy += (jy * 9 - d.vy) * Math.min(1, dt * 6);
      } else { d.vx *= 0.9; d.vy *= 0.9; }
      d.ox += d.vx * dt; d.oy += d.vy * dt;
      // わかれみち
      lane(d.s);
      if (LN.f && LN.L > 0.01) {
        const f = LN.f;
        if (d.forkId !== f.id) { d.forkId = f.id; d.locked = false; }
        if (!d.locked) {
          const rg0 = regionAt(d.s, 0);
          d.side = f.axis === 'x' ? sgn(d.ox - rg0.cx) : sgn(d.oy - rg0.cy);
          if (LN.L > ST.lock) {
            d.locked = true;
            const name = f.axis === 'x' ? (d.side < 0 ? 'ひだり' : 'みぎ') : (d.side < 0 ? 'した' : 'うえ');
            route.push(name);
            say(name + 'の みち！', 'choice', 1.2);
            d.lockS = d.s;
            beep(660, 0.1, 'triangle', 0.12); setTimeout(() => beep(990, 0.15, 'triangle', 0.12), 80);
          }
        }
      } else if (d.forkId !== null && !LN.f) { d.forkId = null; d.locked = false; d.side = 0; }
      // はみ出さない
      const rg = regionAt(d.s, d.forkId !== null ? d.side : 0);
      let nx = d.ox, ny = d.oy;
      if (rg.rect) { nx = clamp(nx, rg.cx - rg.rx, rg.cx + rg.rx); ny = clamp(ny, rg.cy - rg.ry, rg.cy + rg.ry); }
      else {
        const ex = (nx - rg.cx) / rg.rx, ey = (ny - rg.cy) / rg.ry, el = Math.hypot(ex, ey);
        if (el > 1) { nx = rg.cx + (ex / el) * rg.rx; ny = rg.cy + (ey / el) * rg.ry; }
      }
      // わかれみちで 外側へ押し出されるときは 速さを残す
      if (Math.abs(nx - d.ox) > 0.001) d.vx *= 0.6;
      if (Math.abs(ny - d.oy) > 0.001) d.vy *= 0.6;
      d.ox = nx; d.oy = ny;
      if (playing && d.s >= GOAL) finish();
    }
    d.bumpCd = Math.max(0, d.bumpCd - dt);
    d.shake = Math.max(0, d.shake - dt);
    d.boost = Math.max(0, d.boost - dt);

    // ドラゴン
    worldAt(d.s, d.ox, d.oy, wpos);
    dragon.position.copy(wpos);
    frame(d.s, F);
    tmpV.copy(wpos).addScaledVector(F.t, 10).addScaledVector(F.r, d.vx * 0.35).addScaledVector(F.u, d.vy * 0.35);
    dragon.up.copy(F.u);
    dragon.lookAt(tmpV);
    const bank = clamp(d.vx * 0.05 + kapAt(d.s + 6) * 16, -0.75, 0.75);
    dragon.rotateZ(bank);
    dragon.userData.fire = fireOn;
    dragon.userData.mouthOpen = laserOn;
    dragon.userData.update(tm);
    dragon.updateMatrixWorld(true);
    dragon.userData.mouth.getWorldPosition(mouth);
    setLoop('fire', fireOn);

    // てき・もの
    let lHit = null, lHitDs = 58;
    const inLane = (e) => !e.lane || (d.forkId === e.lane.f.id && d.side === e.lane.side);
    ents.forEach((e) => {
      // 動くもの
      if (e.type === 'bat' && !e.done) {
        if (!e.sweep) e.ox = e.bx + Math.sin(tm * 1.3 + e.ph) * 2.2;
        e.oy = e.by + Math.sin(tm * 2.3 + e.ph) * (e.sweep ? 0.4 : 1.0);
        const fl = Math.sin(tm * 16 + e.ph) * 0.8;
        e.wings[0].rotation.z = fl; e.wings[1].rotation.z = fl;
        if (Math.abs(e.s - d.s) < 80) { placeObj(e.mesh, e.s, e.ox, e.oy); e.mesh.rotateY(Math.PI); }
      }
      if (e.type === 'ghost' && !e.done) {
        const ds = e.s - d.s;
        if (ds < 34 && ds > 0 && playing && inLane(e)) { e.ox += (d.ox - e.ox) * dt * 0.3; e.oy += (d.oy - e.oy) * dt * 0.25; }
        if (Math.abs(ds) < 90) { placeObj(e.mesh, e.s, e.ox, e.oy + Math.sin(tm * 2 + e.ph) * 0.4); e.mesh.rotateY(Math.PI); }
      }
      // 上から おちてくる トゲ
      if (e.type === 'spike' && !e.done && playing) {
        const ds = e.s - d.s;
        if (e.fall === 0 && ds < d.speed * 1.6 + 4 && ds > 0 && inLane(e)) { e.fall = 0.001; e.ox = clamp(d.ox + rr(-0.6, 0.6), e.ox - 4, e.ox + 4); e.vy = 0; }
        if (e.fall > 0) {
          e.fall += dt;
          if (e.fall < 0.35) e.mesh.rotation.z = Math.sin(e.fall * 60) * 0.08;   // ぐらぐら
          else { e.vy -= 16 * dt; e.oy += e.vy * dt; }
          const rg = regionAt(e.s, e.lane ? e.lane.side : 0);
          if (e.oy < rg.cy - rg.ry - 0.5) { e.done = true; e.anim = 0.2; burst(entPos(e, tmpV), { n: 8, colors: ST.kind === 'cave' ? [0x9ff0ff, 0xffffff] : [0x8a4a2a, 0x5a3020], spd: 5, grav: 10, size: 0.3 }); }
          placeObj(e.mesh, e.s, e.ox, e.oy);
        }
      }
      // コウモリの むれ（よこから とんでくる）
      if (e.type === 'bat' && e.sweep && !e.done && playing) {
        const ds = e.s - d.s;
        if (e.sweepT < 0 && ds < 42) e.sweepT = 0;
        if (e.sweepT >= 0) {
          e.sweepT += dt;
          const rg = regionAt(e.s, 0);
          const k = clamp(e.sweepT / 3.2, 0, 1);
          e.ox = lerp(e.bx, -e.sweep * (rg.rx + 6), k);
          e.s += d.speed * dt * 0.35;
        }
      }
      // おばけ：しばらく まえを とびながら たまを うつ
      if (e.type === 'ghost' && !e.done && playing) {
        const ds = e.s - d.s;
        if (ds < 34 && ds > 12 && inLane(e)) {
          e.s += d.speed * dt * 0.6;
          e.shootCd -= dt;
          if (e.shootCd <= 0) { e.shootCd = 2.2; enemyShoot(e, false); }
        }
      }
      // ボス
      if (e.type === 'boss' && !e.done && playing) {
        if (!e.active && d.s > e.trig) { e.active = true; say('ボスが きた！', 'bump', 1.8); beep(110, 0.6, 'sawtooth', 0.12, 70); }
        if (e.active) {
          e.s = d.s + 26;
          e.ox = Math.sin(tm * 0.7) * 5; e.oy = 2 + Math.sin(tm * 1.1) * 2;
          e.shootCd -= dt;
          if (e.shootCd <= 0) { e.shootCd = 1.7; enemyShoot(e, true); }
          placeObj(e.mesh, e.s, e.ox, e.oy);
          e.mesh.rotateY(Math.PI);
          if (d.s > GOAL - 30) { e.done = true; e.anim = 0.6; say('ボスは にげた…', 'bump', 1.5); }
        }
      }
      // 見た目
      if (e.type === 'gem' && e.mesh.visible) e.mesh.rotation.z = tm * 2 + e.s;
      if (e.type === 'lamp' && e.done) e.halo.scale.setScalar(1 + Math.sin(tm * 9 + e.s) * 0.08);
      if (e.done && e.anim > 0) {
        e.anim -= dt;
        const a = Math.max(0, e.anim);
        if (e.type === 'gem') e.mesh.scale.setScalar(1 + (0.3 - a) * 5);
        else if (e.type === 'ice' || e.type === 'icegate') { const k = clamp(a / (e.gate ? 0.9 : 0.6), 0, 1); e.mesh.scale.set(k, k * k, k); e.mat.opacity = 0.88 * k; }
        else if (e.type === 'ring') e.mesh.scale.setScalar(1 + (0.5 - a) * 2);
        else if (e.type === 'chest') { e.lid.rotation.x = -Math.min(1.9, (0.8 - a) * 6); }
        else if (e.type === 'target') { e.mesh.rotateZ(dt * 12); e.mesh.scale.setScalar(Math.max(0.01, a / 0.8)); }
        else if (e.enemy) e.mesh.scale.multiplyScalar(0.85);
        if (e.anim <= 0 && e.type !== 'chest') e.mesh.visible = false;
      }
      if (!playing || e.done) return;
      const ds = e.s - d.s;
      if (ds < -4 || ds > 60 || e.type === 'boss') return;
      const lat = Math.hypot(e.ox - d.ox, e.oy - d.oy);
      // とびら（わかれみちを ふさぐ）
      if (e.gate) {
        if (inLane(e) && d.locked && ds < 2.6 && ds > -2) {
          d.s = e.s - 2.6; d.speed = 0;
          if (d.bumpCd <= 0) { bump(e, false); hint(e.type === 'icegate' ? '🔥ほのおで とかそう！' : '⚡レーザーで こわそう！'); }
        }
      } else if (Math.abs(ds) < 1.8 && lat < e.r && e.type !== 'target' && e.type !== 'lamp') touch(e);
      if (e.done) return;
      // ほのお
      if (fireOn && ds > 0.5 && ds < 12 && (e.gate ? inLane(e) && d.locked : lat < 1.7 + ds * 0.18 + e.r * 0.4)) hitByFire(e, dt);
    });

    // 青い たまを うつ
    boltCd -= dt;
    if (laserOn && boltCd <= 0) {
      boltCd = 0.16;
      const b = bolts.find((q) => !q.alive);
      if (b) {
        Object.assign(b, { alive: true, s: d.s + 1.2, ox: d.ox, oy: d.oy - 0.15, fork: d.forkId, side: d.side });
        b.m.visible = true;
        lLight.intensity = 2.5;
        beep(760, 0.09, 'sawtooth', 0.045, 190);
      }
    }
    lLight.intensity *= 0.8;
    lLight.position.copy(mouth);
    bolts.forEach((b) => {
      if (!b.alive) return;
      const s0 = b.s;
      b.s += (75 + d.speed) * dt;
      const inL = (e) => !e.lane || (b.fork === e.lane.f.id && b.side === e.lane.side);
      let hit = null, hs = 1e9;
      ents.forEach((e) => {
        if (e.done || !(e.hp > 0 || e.type === 'ice' || e.type === 'icegate')) return;
        if (e.s < s0 - 1.5 || e.s > b.s + 1.5 || !inL(e)) return;
        if (!e.gate && Math.hypot(e.ox - b.ox, e.oy - b.oy) > e.r + 0.5) return;
        if (e.s < hs) { hit = e; hs = e.s; }
      });
      shots.forEach((q) => {
        if (q.alive && q.s > s0 - 2 && q.s < b.s + 2 && Math.hypot(q.ox - b.ox, q.oy - b.oy) < 1.2) {
          q.alive = false; q.m.visible = false; b.alive = false; b.m.visible = false;
          burst(q.m.position, { n: 6, colors: [0xff3a8a, 0xffffff], spd: 4, size: 0.2 });
        }
      });
      if (!b.alive) return;
      if (hit) {
        b.alive = false; b.m.visible = false;
        hitByBolt(hit, worldAt(Math.min(hs, b.s) - 0.5, b.ox, b.oy, new T.Vector3()));
        return;
      }
      if (b.s > d.s + 75) { b.alive = false; b.m.visible = false; return; }
      worldAt(b.s, b.ox, b.oy, b.m.position);
      frame(b.s, F);
      b.m.up.copy(F.u);
      b.m.lookAt(tmpV.copy(b.m.position).add(F.t));
    });
    // てきの たま
    shots.forEach((q) => {
      if (!q.alive) return;
      q.s += q.vs * dt; q.ox += q.vx * dt; q.oy += q.vy * dt;
      if (playing && Math.abs(q.s - d.s) < 1.2 && Math.hypot(q.ox - d.ox, q.oy - d.oy) < 1.4) {
        q.alive = false; q.m.visible = false;
        bump(q, true);
        return;
      }
      if (q.s < d.s - 6 || !playing) { q.alive = false; q.m.visible = false; return; }
      worldAt(q.s, q.ox, q.oy, q.m.position);
      q.m.rotation.x += dt * 6;
    });
    updParts(dt);

    // スピード線
    lines.visible = d.boost > 0 || (ST.kind === 'night' && playing);
    if (lines.visible) lines.children.forEach((m) => { m.position.z += dt * 60; if (m.position.z > 1) m.position.z -= 24; });

    // カメラ
    const crg = regionAt(d.s - 6, d.forkId !== null ? d.side : 0);
    camO.x += (crg.cx + (d.ox - crg.cx) * 0.6 - camO.x) * Math.min(1, dt * 5);
    camO.y += (crg.cy + (d.oy - crg.cy) * 0.6 - crg.cy * 0.3 - camO.y) * Math.min(1, dt * 5);
    worldAt(d.s - 8.5 - (d.boost > 0 ? 1.5 : 0), camO.x, camO.y + 2.4, tmpV);
    if (!camInit) { camPos.copy(tmpV); camInit = true; }
    camPos.lerp(tmpV, Math.min(1, dt * 6));
    camera.position.copy(camPos);
    if (d.shake > 0) camera.position.add(new T.Vector3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(d.shake * 0.6));
    frame(d.s, F);
    camLook.copy(wpos).addScaledVector(F.t, 6).addScaledVector(F.u, 0.6);
    camera.up.copy(F.u);
    camera.lookAt(camLook);
    const fovT = (camera.aspect < 1 ? 75 : 62) + (d.boost > 0 ? 8 : 0);
    if (Math.abs(camera.fov - fovT) > 0.05) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
    skyGrp.position.copy(camera.position);

    // 光
    if (ST.kind === 'cave') {
      dLight.position.copy(wpos).addScaledVector(F.u, 1.5).addScaledVector(F.t, 2);
      const ex = smooth(LEN - 110, LEN - 40, d.s);
      scene.fog.color.setHex(0x0b0a16).lerp(new T.Color(0xfff6dc), ex * 0.85);
      scene.background.copy(scene.fog.color);
      scene.fog.far = 85 + ex * 120;
      amb.intensity = 0.35 + ex * 0.6;
    } else dLight.position.copy(wpos).addScaledVector(F.u, 2);

    if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) msgEl.className = 'msg'; }
    if (playing) { hud(); updChoice(); }
  }

  function resize() {
    const w = window.innerWidth, hh = window.innerHeight;
    renderer.setSize(w, hh, false);
    camera.aspect = w / hh;
    camera.fov = w / hh < 1 ? 75 : 62;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  loadStage(0);
  let last = performance.now();
  let running = true;
  function loop(now) {
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    update(dt);
    renderer.render(scene, camera);
    if (running) requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // テスト用
  window.__G = window.__game = {
    jump(s) { d.s = s; camInit = false; },
    step(n, dt) { running = false; for (let i = 0; i < n; i++) update(dt || 1 / 30); renderer.render(scene, camera); },
    set(o) { Object.assign(d, o); },
    press(f, l) { firePress = !!f; laserPress = !!l; },
    start, load: loadStage,
    info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, stage: ST.id, LEN, GOAL, MAX, score, s: d.s, state, forks: forks.map((f) => [Math.round(f.s0), Math.round(f.s1), f.axis]), route, ents: ents.length, side: d.side, locked: d.locked, got }),
    ents: () => ents,
  };
})();
