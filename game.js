/* ドラゴン・フライト：渓谷と洞窟を飛ぶゲーム（Three.js r128 / models.js 使用） */
(function () {
  const T = THREE;

  // ---------- 乱数（毎回同じコース） ----------
  let seed = 20261213;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const rr = (a, b) => a + (b - a) * rnd();
  const h = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (n - Math.floor(n)) * 2 - 1; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- コース ----------
  const SECTIONS = [
    { type: 'canyon', len: 420 }, { type: 'cave', len: 320 }, { type: 'canyon', len: 360 },
    { type: 'cave', len: 260 }, { type: 'canyon', len: 220 },
  ];
  let acc = 0;
  SECTIONS.forEach((s) => { s.start = acc; acc += s.len; s.end = acc; });
  const COURSE = acc;
  const caves = SECTIONS.filter((s) => s.type === 'cave');

  const ctrl = [];
  let cx = 0, cy = 0;
  for (let i = 0; i < Math.ceil(COURSE / 45) + 6; i++) {
    ctrl.push(new T.Vector3(cx, cy, -i * 45));
    if (i > 1) { cx = (cx + rr(-1, 1) * 24) * 0.82; cy = (cy + rr(-1, 1) * 6) * 0.7; }
  }
  const curve = new T.CatmullRomCurve3(ctrl);
  const LEN = curve.getLength();
  const DS = 2, NS = Math.floor(LEN / DS);
  const P = [], TG = [], RT = [], UP = [];
  const Y = new T.Vector3(0, 1, 0);
  for (let i = 0; i < NS; i++) {
    const u = (i * DS) / LEN;
    const p = curve.getPointAt(u), t = curve.getTangentAt(u).normalize();
    const r = new T.Vector3().crossVectors(t, Y).normalize();
    const up = new T.Vector3().crossVectors(r, t).normalize();
    P.push(p); TG.push(t); RT.push(r); UP.push(up);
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
  const widthMul = (s) => 1 + 0.16 * Math.sin(s * 0.021) + 0.07 * Math.sin(s * 0.07);
  function caveLimit(s) { // 0=渓谷の広さ 1=洞窟の狭さ
    let f = 0;
    caves.forEach((c) => { f = Math.max(f, Math.min(smooth(c.start - 38, c.start - 4, s), 1 - smooth(c.end + 4, c.end + 26, s))); });
    return f;
  }
  function caveEnv(s) { // 明るさ用
    let f = 0;
    caves.forEach((c) => { f = Math.max(f, Math.min(smooth(c.start - 6, c.start + 14, s), 1 - smooth(c.end - 8, c.end + 10, s))); });
    return f;
  }

  // ---------- 描画の準備 ----------
  const canvas = document.getElementById('c');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const scene = new T.Scene();
  const SKY = new T.Color(0xf3cfa0), CAVEFOG = new T.Color(0x0b0a16);
  scene.fog = new T.Fog(SKY.clone(), 60, 280);
  scene.background = SKY.clone();
  const camera = new T.PerspectiveCamera(62, 1, 0.1, 1200);

  const hemi = new T.HemisphereLight(0xdff0ff, 0x8a5a3a, 1.0);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff0d8, 0.9);
  sun.position.set(0.5, 1, 0.3);
  scene.add(sun);
  const caveAmb = new T.AmbientLight(0x6a5aa8, 0);
  scene.add(caveAmb);
  const dLight = new T.PointLight(0xffc890, 0, 26);
  scene.add(dLight);

  // 空
  {
    const g = new T.SphereGeometry(900, 16, 10);
    const cols = [];
    const top = new T.Color(0x4f9fe6), hor = new T.Color(0xf6d6a8), c = new T.Color();
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      c.copy(hor).lerp(top, clamp(pa.getY(i) / 500, 0, 1));
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    var sky = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
    scene.add(sky);
  }

  // ---------- 渓谷 ----------
  const CP = [[-34, 30], [-18, 24], [-12, 14], [-9.5, 7], [-8.5, 2], [-8, -2], [-6, -4.2], [-2.5, -4.8], [2.5, -4.8], [6, -4.2], [8, -2], [8.5, 2], [9.5, 7], [12, 14], [18, 24], [34, 30]];
  const STRATA = [0xc4572e, 0xd9773f, 0xb14a2a, 0xe39555, 0x9e4126];
  const rockMat = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: T.DoubleSide });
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
  const range = (s0, s1) => [clamp(Math.floor(s0 / DS), 0, NS - 1), clamp(Math.ceil(s1 / DS), 0, NS - 1)];
  function canyonPoint(i, j) {
    const wm = widthMul(i * DS);
    let [px, py] = CP[j];
    const wall = Math.abs(px) > 5;
    px = px * wm + (wall ? h(i, j) * 1.3 : h(i, j) * 0.3);
    py = py + (wall ? h(j, i) * 0.9 : h(j, i) * 0.25);
    return [px, py];
  }
  function canyonColor(i, j, px, py, c) {
    if (py < -3.6) c.setHex(0xa8804e).offsetHSL(0, 0, h(i + 7, j) * 0.04);
    else {
      const band = Math.floor(py / 2.2 + h(j, 3) * 0.5);
      c.setHex(STRATA[((band % 5) + 5) % 5]).offsetHSL(0, 0, h(i, j + 9) * 0.03 + py * 0.004);
    }
  }
  const waterMat = new T.MeshStandardMaterial({ color: 0x3aa0c8, emissive: 0x0a3a50, roughness: 0.2, metalness: 0.1, flatShading: true });
  function buildCanyon(s0, s1) {
    const [i0, i1] = range(s0, s1);
    scene.add(stripMesh(i0, i1, CP.length, canyonPoint, canyonColor, rockMat, false));
    const river = stripMesh(i0, i1, 2, (i, j) => [(j ? 2.6 : -2.6) * widthMul(i * DS), -4.35], (i, j, x, y, c) => c.setHex(0xffffff), waterMat, false);
    scene.add(river);
    // 岩
    for (let s = s0 + 10; s < s1 - 10; s += rr(12, 26)) {
      const side = rnd() < 0.5 ? -1 : 1;
      const m = new T.Mesh(new T.IcosahedronGeometry(rr(0.8, 1.8), 0), new T.MeshStandardMaterial({ color: 0x9a5a38, flatShading: true }));
      m.position.copy(worldAt(s, side * rr(6.5, 7.5) * widthMul(s), rr(-4.4, -3.5), new T.Vector3()));
      m.rotation.set(rnd() * 3, rnd() * 3, 0);
      scene.add(m);
    }
  }

  // ---------- 洞窟 ----------
  const CN = 14;
  function ringPt(i, j) {
    const th = (j / CN) * Math.PI * 2 - Math.PI / 2;
    const r = 6.6 + h(i, j) * 0.8;
    const x = Math.cos(th) * r * 1.15;
    let y = Math.sin(th) * r * 0.95 + 0.6;
    if (y < -4.4) y = -4.4 + (y + 4.4) * 0.25;
    return [x, y];
  }
  const CAVECOL = [0x3b3550, 0x4a4363, 0x2f2b40, 0x433c5a];
  function caveColor(i, j, px, py, c) {
    c.setHex(py < -4 ? 0x3d3a48 : CAVECOL[(Math.abs(Math.floor(h(i, j) * 10)) % 4)]);
  }
  const crystalMats = [0x3be8ff, 0xb46bff, 0x4dffb0].map((cc) => new T.MeshStandardMaterial({ color: cc, emissive: cc, emissiveIntensity: 0.9, flatShading: true, roughness: 0.3 }));
  const stalMat = new T.MeshStandardMaterial({ color: 0x4a4363, flatShading: true, roughness: 0.9 });
  const faceMat = new T.MeshStandardMaterial({ color: 0xb85a32, flatShading: true, roughness: 0.95, side: T.DoubleSide });
  function buildFace(s) {
    const i = Math.round(s / DS);
    const sh = new T.Shape();
    sh.moveTo(-80, -30); sh.lineTo(80, -30); sh.lineTo(80, 55); sh.lineTo(-80, 55); sh.closePath();
    const hole = new T.Path();
    for (let j = 0; j < CN; j++) { const [x, y] = ringPt(i, j); j ? hole.lineTo(x, y) : hole.moveTo(x, y); }
    hole.closePath();
    sh.holes.push(hole);
    const m = new T.Mesh(new T.ShapeGeometry(sh), faceMat);
    m.matrixAutoUpdate = false;
    m.matrix.makeBasis(RT[i], UP[i], TG[i]).setPosition(P[i]);
    scene.add(m);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const rk = new T.Mesh(new T.IcosahedronGeometry(rr(1, 2.2), 0), faceMat);
      rk.position.copy(worldAt(s - 0.5, Math.cos(a) * 8.5, Math.sin(a) * 7.5 + 0.6, new T.Vector3()));
      rk.rotation.set(rnd() * 3, rnd() * 3, 0);
      scene.add(rk);
    }
  }
  const up0 = new T.Vector3(0, 1, 0);
  function buildCave(c) {
    const [i0, i1] = range(c.start - 0.5, c.end + 0.5);
    scene.add(stripMesh(i0, i1, CN, ringPt, caveColor, rockMat, true));
    buildFace(c.start);
    buildFace(c.end);
    for (let i = i0 + 2; i < i1 - 2; i += Math.floor(rr(2, 5))) {
      const j = Math.floor(rr(0, CN));
      const [x, y] = ringPt(i, j);
      const L = rr(1.0, 2.4);
      const geo = new T.ConeGeometry(rr(0.25, 0.5), L, 5);
      geo.translate(0, L / 2, 0);
      const m = new T.Mesh(geo, crystalMats[Math.floor(rr(0, 3))]);
      const base = worldAt(i * DS, x * 0.97, y * 0.97, new T.Vector3());
      const center = worldAt(i * DS, 0, 0.6, new T.Vector3());
      const dir = center.sub(base).normalize();
      dir.x += rr(-0.3, 0.3); dir.normalize();
      m.position.copy(base);
      m.quaternion.setFromUnitVectors(up0, dir);
      scene.add(m);
    }
    for (let i = i0 + 3; i < i1 - 3; i += Math.floor(rr(2, 4))) {
      const j = Math.floor(rr(6, 9));
      const [x, y] = ringPt(i, j);
      const L = rr(1.4, 2.6);
      const m = new T.Mesh(new T.ConeGeometry(rr(0.3, 0.6), L, 5), stalMat);
      m.position.copy(worldAt(i * DS, x * 0.9, y - L / 2 + 0.3, new T.Vector3()));
      frame(i * DS, F);
      m.quaternion.setFromUnitVectors(up0, F.u.clone().negate());
      scene.add(m);
    }
  }

  SECTIONS.forEach((sec, k) => {
    if (sec.type === 'canyon') {
      const prevCave = k > 0, last = k === SECTIONS.length - 1;
      buildCanyon(sec.start - (prevCave ? 1 : 0), last ? (NS - 1) * DS : sec.end + 1);
    } else buildCave(sec);
  });

  // ゴールの門
  {
    const s = COURSE - 6;
    const stone = new T.MeshStandardMaterial({ color: 0xe8d9b5, flatShading: true });
    const gate = new T.Group();
    [-1, 1].forEach((sd) => {
      const pl = new T.Mesh(new T.CylinderGeometry(0.9, 1.1, 12, 6), stone);
      pl.position.set(sd * 6.5, 1, 0);
      gate.add(pl);
    });
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const cx2 = cv.getContext('2d');
    cx2.fillStyle = '#d8402f'; cx2.fillRect(0, 0, 512, 128);
    cx2.fillStyle = '#fff'; cx2.font = 'bold 84px "BIZ UDPGothic", sans-serif'; cx2.textAlign = 'center'; cx2.textBaseline = 'middle';
    cx2.fillText('ゴール', 256, 68);
    const ban = new T.Mesh(new T.BoxGeometry(14, 2.4, 0.4), [stone, stone, stone, stone, new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv) }), new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv) })]);
    ban.position.y = 7.6;
    gate.add(ban);
    gate.position.copy(worldAt(s, 0, 0, new T.Vector3()));
    frame(s, F);
    gate.lookAt(gate.position.clone().sub(F.t));
    scene.add(gate);
  }

  // ---------- ねらうもの ----------
  const targets = [];
  const gemGeo = new T.OctahedronGeometry(0.55, 0);
  const gemMat = new T.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xffa800, emissiveIntensity: 0.6, flatShading: true, roughness: 0.25, metalness: 0.4 });
  const gemMat2 = new T.MeshStandardMaterial({ color: 0x66e0ff, emissive: 0x1aa0d0, emissiveIntensity: 0.7, flatShading: true, roughness: 0.25, metalness: 0.4 });
  function place(obj, s, ox, oy) {
    obj.position.copy(worldAt(s, ox, oy, new T.Vector3()));
    frame(s, F);
    obj.lookAt(obj.position.clone().add(F.t));
    scene.add(obj);
  }
  function addGem(s, ox, oy, inCave) {
    const m = new T.Mesh(gemGeo, inCave ? gemMat2 : gemMat);
    place(m, s, ox, oy);
    targets.push({ type: 'gem', s, ox, oy, mesh: m });
  }
  function addIce(s, ox, oy) {
    const g = new T.Group();
    const mat = new T.MeshStandardMaterial({ color: 0xbfe9ff, emissive: 0x2a6a8a, emissiveIntensity: 0.5, roughness: 0.15, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.92 });
    const b1 = new T.Mesh(new T.BoxGeometry(2.2, 2.2, 2.2), mat);
    b1.rotation.set(0.3, 0.5, 0.2);
    g.add(b1);
    const b2 = new T.Mesh(new T.BoxGeometry(1.2, 1.4, 1.2), mat);
    b2.position.set(1.0, 0.9, 0.3); b2.rotation.set(0.6, 0.2, 0.4);
    g.add(b2);
    const b3 = new T.Mesh(new T.IcosahedronGeometry(0.8, 0), mat);
    b3.position.set(-1.0, -0.7, -0.2);
    g.add(b3);
    place(g, s, ox, oy);
    targets.push({ type: 'ice', s, ox, oy, mesh: g, mat, heat: 0 });
  }
  function addLantern(s, ox, oy) {
    const g = new T.Group();
    const dark = new T.MeshStandardMaterial({ color: 0x2a2420, flatShading: true });
    const glass = new T.MeshStandardMaterial({ color: 0x5a4630, emissive: 0x000000, flatShading: true, roughness: 0.4 });
    g.add(new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 2.4, 5), dark));
    g.children[0].position.y = -1.2;
    const lamp = new T.Mesh(new T.BoxGeometry(0.7, 0.8, 0.7), glass);
    lamp.position.y = 0.4;
    g.add(lamp);
    const roof = new T.Mesh(new T.ConeGeometry(0.6, 0.45, 4), dark);
    roof.position.y = 1.0; roof.rotation.y = Math.PI / 4;
    g.add(roof);
    g.add(new T.Mesh(new T.BoxGeometry(0.8, 0.1, 0.8), dark));
    g.children[3].position.y = 0.0;
    const halo = new T.Mesh(new T.IcosahedronGeometry(1.3, 1), new T.MeshBasicMaterial({ color: 0xff9a40, transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false }));
    halo.position.y = 0.4;
    halo.visible = false;
    g.add(halo);
    place(g, s, ox, oy);
    g.up.copy(F.u);
    targets.push({ type: 'lamp', s, ox, oy, mesh: g, glass, halo, heat: 0 });
  }
  // 配置
  SECTIONS.forEach((sec) => {
    const cave = sec.type === 'cave';
    let nextIce = sec.start + (sec.start === 0 ? 70 : 30);
    let nextLamp = sec.start + 22;
    let s = sec.start + (sec.start === 0 ? 30 : 14);
    while (s < sec.end - 14 && s < COURSE - 30) {
      if (!cave && s >= nextIce) {
        addIce(s + 6, rr(-4, 4), rr(-2.2, 3.5));
        nextIce = s + rr(38, 55);
        s += 18;
        continue;
      }
      if (cave && s >= nextLamp) {
        const sd = targets.filter((t) => t.type === 'lamp').length % 2 ? 1 : -1;
        addLantern(s + 4, sd * rr(2.0, 2.8), -2.0);
        nextLamp = s + rr(22, 32);
      }
      // 宝石の列
      const n = 5, ox0 = cave ? rr(-2, 2) : rr(-4, 4), oy0 = cave ? rr(-1.5, 2.5) : rr(-1.8, 5);
      const dx = cave ? rr(-0.6, 0.6) : rr(-1.2, 1.2), dy = rr(-0.5, 0.5), wave = rnd() < 0.5;
      for (let k = 0; k < n; k++) {
        let ox = ox0 + dx * k, oy = oy0 + (wave ? Math.sin(k * 0.9) * 1.2 : dy * k);
        if (cave) { const d = Math.hypot(ox, oy - 0.3); if (d > 3.2) { ox *= 3.2 / d; oy = 0.3 + (oy - 0.3) * 3.2 / d; } }
        else { ox = clamp(ox, -5, 5); oy = clamp(oy, -2.6, 6.5); }
        addGem(s + k * 3, ox, oy, cave);
      }
      s += n * 3 + rr(18, 30);
    }
  });
  const TOTAL = { gem: 0, ice: 0, lamp: 0 };
  targets.forEach((t) => TOTAL[t.type]++);

  // ---------- 湯気・きらめき ----------
  const puffs = [];
  const puffGeo = new T.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 40; i++) {
    const m = new T.Mesh(puffGeo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false;
    scene.add(m);
    puffs.push({ m, age: 0, life: 1, v: new T.Vector3(), alive: false });
  }
  function puff(pos, color, n, spd) {
    for (let k = 0; k < n; k++) {
      const p = puffs.find((q) => !q.alive);
      if (!p) return;
      p.alive = true; p.age = 0; p.life = rr(0.6, 1.1);
      p.m.position.copy(pos).add(new T.Vector3(rr(-0.8, 0.8), rr(-0.5, 0.8), rr(-0.8, 0.8)));
      p.v.set(rr(-1, 1), rr(1, 3), rr(-1, 1)).multiplyScalar(spd);
      p.m.material.color.setHex(color);
      p.m.visible = true;
    }
  }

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
  let fireNoise = null;
  function setFireSound(on) {
    if (!ac) return;
    if (on && !fireNoise) {
      const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      const g = ac.createGain(); g.gain.value = 0.09;
      src.connect(f).connect(g).connect(ac.destination);
      src.start();
      fireNoise = { src, g };
    } else if (!on && fireNoise) {
      fireNoise.g.gain.setTargetAtTime(0, ac.currentTime, 0.05);
      const s = fireNoise.src; setTimeout(() => { try { s.stop(); } catch (e) {} }, 300);
      fireNoise = null;
    }
  }

  // ---------- 入力 ----------
  const stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
  let firePress = false;
  const keys = {};
  const base = document.getElementById('stickBase'), knob = document.getElementById('stickKnob');
  const fireBtn = document.getElementById('fireBtn');
  const R_STICK = 60;
  document.getElementById('touch').addEventListener('pointerdown', (e) => {
    if (stick.id !== null || state !== 'play') return;
    if (e.clientX > window.innerWidth * 0.62) return;
    stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY;
    base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px';
    base.classList.add('on');
    e.target.setPointerCapture(e.pointerId);
  });
  document.getElementById('touch').addEventListener('pointermove', (e) => {
    if (e.pointerId !== stick.id) return;
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
    const d = Math.hypot(dx, dy);
    if (d > R_STICK) { dx *= R_STICK / d; dy *= R_STICK / d; }
    stick.x = dx / R_STICK; stick.y = -dy / R_STICK;
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  });
  function endStick(e) {
    if (e.pointerId !== stick.id) return;
    stick.id = null; stick.x = 0; stick.y = 0;
    knob.style.transform = '';
    base.classList.remove('on');
  }
  document.getElementById('touch').addEventListener('pointerup', endStick);
  document.getElementById('touch').addEventListener('pointercancel', endStick);
  fireBtn.addEventListener('pointerdown', (e) => { firePress = true; fireBtn.classList.add('on'); fireBtn.setPointerCapture(e.pointerId); e.preventDefault(); });
  const fireUp = () => { firePress = false; fireBtn.classList.remove('on'); };
  fireBtn.addEventListener('pointerup', fireUp);
  fireBtn.addEventListener('pointercancel', fireUp);
  fireBtn.addEventListener('lostpointercapture', fireUp);
  window.addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  // ---------- 画面 ----------
  const $ = (id) => document.getElementById(id);
  const msgEl = $('msg');
  let msgTimer = 0;
  function say(text, cls) {
    msgEl.textContent = text;
    msgEl.className = 'msg show ' + (cls || '');
    msgTimer = 1.0;
  }
  function hud() {
    $('nGem').textContent = got.gem;
    $('nIce').textContent = got.ice;
    $('nLamp').textContent = got.lamp;
    $('progFill').style.width = (clamp(d.s / COURSE, 0, 1) * 100).toFixed(1) + '%';
  }

  // ---------- ゲームの状態 ----------
  let state = 'title';
  const d = { s: 0, ox: 0, oy: 1, vx: 0, vy: 0, speed: 0, shake: 0, bumpCd: 0 };
  const got = { gem: 0, ice: 0, lamp: 0 };
  let tm = 0, goalT = 0;

  function resetTargets() {
    targets.forEach((t) => {
      t.done = false; t.heat = 0; t.anim = 0;
      t.mesh.visible = true;
      t.mesh.scale.setScalar(1);
      if (t.type === 'ice') { t.mat.opacity = 0.92; t.mat.emissive.setHex(0x2a6a8a); }
      if (t.type === 'lamp') { t.glass.emissive.setHex(0x000000); t.glass.color.setHex(0x5a4630); t.halo.visible = false; }
    });
  }
  function start() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
    if (ac && ac.state === 'suspended') ac.resume();
    resetTargets();
    Object.assign(d, { s: 0, ox: 0, oy: 1, vx: 0, vy: 0, speed: 8, shake: 0, bumpCd: 0 });
    got.gem = got.ice = got.lamp = 0;
    state = 'play';
    $('title').classList.add('hide');
    $('result').classList.add('hide');
    $('hud').classList.remove('hide');
    $('ctrl').classList.remove('hide');
    hud();
    say('しゅっぱつ！');
  }
  $('startBtn').addEventListener('click', start);
  $('againBtn').addEventListener('click', start);

  function finish() {
    state = 'goal';
    setFireSound(false);
    $('ctrl').classList.add('hide');
    const ratio = (got.gem / TOTAL.gem + got.ice / TOTAL.ice + got.lamp / TOTAL.lamp) / 3;
    const stars = ratio >= 0.75 ? 3 : ratio >= 0.45 ? 2 : 1;
    $('stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('rGem').textContent = got.gem + ' / ' + TOTAL.gem;
    $('rIce').textContent = got.ice + ' / ' + TOTAL.ice;
    $('rLamp').textContent = got.lamp + ' / ' + TOTAL.lamp;
    setTimeout(() => $('result').classList.remove('hide'), 1200);
    beep(523, 0.15, 'triangle', 0.2);
    setTimeout(() => beep(659, 0.15, 'triangle', 0.2), 150);
    setTimeout(() => beep(784, 0.35, 'triangle', 0.2), 300);
  }

  // ---------- 更新 ----------
  const wpos = new T.Vector3(), tmpV = new T.Vector3(), camPos = new T.Vector3(), camLook = new T.Vector3();
  let camInit = false;
  const cFog = new T.Color();

  function update(dt) {
    tm += dt;
    let jx = stick.x, jy = stick.y;
    if (keys.ArrowLeft || keys.KeyA) jx = -1;
    if (keys.ArrowRight || keys.KeyD) jx = 1;
    if (keys.ArrowUp || keys.KeyW) jy = 1;
    if (keys.ArrowDown || keys.KeyS) jy = -1;
    const fireOn = state === 'play' && (firePress || !!keys.Space);

    if (state === 'play' || state === 'goal') {
      const targetSpeed = state === 'goal' ? 4 : 15;
      d.speed += (targetSpeed - d.speed) * Math.min(1, dt * (d.speed < targetSpeed ? 0.9 : 2));
      d.s += d.speed * dt;
      if (state === 'play') {
        d.vx += (jx * 9 - d.vx) * Math.min(1, dt * 6);
        d.vy += (jy * 8 - d.vy) * Math.min(1, dt * 6);
      } else { d.vx *= 0.9; d.vy *= 0.9; }
      d.ox += d.vx * dt;
      d.oy += d.vy * dt;
      // はみ出さないように
      const cf = caveLimit(d.s), wm = widthMul(d.s);
      const cxL = clamp(d.ox, -5.4 * wm, 5.4 * wm), cyL = clamp(d.oy, -2.8, 7);
      let kx = d.ox, ky = d.oy - 0.3;
      const kd = Math.hypot(kx, ky);
      if (kd > 3.5) { kx *= 3.5 / kd; ky *= 3.5 / kd; }
      const nx = cxL + (kx - cxL) * cf, ny = cyL + (ky + 0.3 - cyL) * cf;
      if (Math.abs(nx - d.ox) > 0.001) d.vx *= 0.6;
      if (Math.abs(ny - d.oy) > 0.001) d.vy *= 0.6;
      d.ox = nx; d.oy = ny;
      if (state === 'play' && d.s >= COURSE - 4) finish();
    }
    d.bumpCd = Math.max(0, d.bumpCd - dt);
    d.shake = Math.max(0, d.shake - dt);

    // ドラゴンの位置と向き
    worldAt(d.s, d.ox, d.oy, wpos);
    dragon.position.copy(wpos);
    frame(d.s, F);
    tmpV.copy(wpos).addScaledVector(F.t, 10).addScaledVector(F.r, d.vx * 0.35).addScaledVector(F.u, d.vy * 0.35);
    dragon.up.copy(F.u);
    dragon.lookAt(tmpV);
    dragon.rotateZ(clamp(d.vx * 0.06, -0.5, 0.5));
    dragon.userData.fire = fireOn;
    dragon.userData.update(tm);
    setFireSound(fireOn);

    // あたり判定・炎
    if (state === 'play') {
      targets.forEach((t) => {
        if (t.done) return;
        const ds = t.s - d.s;
        if (ds < -4 || ds > 14) return;
        if (t.type === 'gem') {
          if (Math.abs(ds) < 1.6 && Math.hypot(t.ox - d.ox, t.oy - d.oy) < 1.7) {
            t.done = true; t.anim = 0.25; got.gem++;
            beep(1320 + (got.gem % 5) * 80, 0.12, 'triangle', 0.12);
          }
          return;
        }
        const lat = Math.hypot(t.ox - d.ox, t.oy - d.oy);
        if (fireOn && ds > 0.5 && ds < 12 && lat < 1.7 + ds * 0.18) {
          t.heat += dt;
          if (t.type === 'ice') t.mat.emissive.setHex(0xff7a30);
          const need = t.type === 'ice' ? 0.45 : 0.3;
          if (t.heat >= need) {
            t.done = true;
            if (t.type === 'ice') {
              got.ice++; t.anim = 0.6;
              puff(t.mesh.position, 0xffffff, 10, 1.2);
              say('とけた！', 'ice');
              beep(700, 0.3, 'sawtooth', 0.06, 200);
            } else {
              got.lamp++;
              t.glass.emissive.setHex(0xffa040); t.glass.color.setHex(0xffd080);
              t.halo.visible = true;
              puff(tmpV.copy(t.mesh.position), 0xffb050, 5, 0.6);
              say('ついた！', 'lamp');
              beep(440, 0.12, 'triangle', 0.15); setTimeout(() => beep(880, 0.2, 'triangle', 0.15), 90);
            }
          }
        } else if (t.type === 'ice' && t.heat > 0 && !fireOn) {
          t.mat.emissive.setHex(0x2a6a8a);
        }
        if (t.type === 'ice' && Math.abs(ds) < 1.8 && lat < 2.3 && d.bumpCd <= 0) {
          d.speed = 4; d.shake = 0.35; d.bumpCd = 0.8;
          d.vx += (d.ox - t.ox >= 0 ? 1 : -1) * 6;
          d.vy += (d.oy - t.oy >= 0 ? 1 : -1) * 3;
          say('ゴツン！', 'bump');
          beep(120, 0.25, 'square', 0.12, 60);
        }
      });
    }
    // 見た目のうごき
    targets.forEach((t) => {
      if (Math.abs(t.s - d.s) > 90) return;
      if (t.type === 'gem' && t.mesh.visible) {
        t.mesh.rotation.z = tm * 2 + t.s;
        if (t.done) {
          t.anim -= dt;
          t.mesh.scale.setScalar(1 + (0.25 - t.anim) * 6);
          if (t.anim <= 0) t.mesh.visible = false;
        }
      }
      if (t.type === 'ice' && t.done && t.mesh.visible) {
        t.anim -= dt;
        const k = clamp(t.anim / 0.6, 0, 1);
        t.mesh.scale.set(k, k * k, k);
        t.mat.opacity = 0.92 * k;
        if (t.anim <= 0) t.mesh.visible = false;
      }
      if (t.type === 'lamp' && t.done) {
        t.halo.scale.setScalar(1 + Math.sin(tm * 9 + t.s) * 0.08);
      }
    });
    puffs.forEach((p) => {
      if (!p.alive) return;
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) { p.alive = false; p.m.visible = false; return; }
      p.m.position.addScaledVector(p.v, dt);
      p.m.scale.setScalar(0.3 + k * 1.2);
      p.m.material.opacity = (1 - k) * 0.6;
    });

    // カメラ
    worldAt(d.s - 8.5, d.ox * 0.7, d.oy * 0.7 + 2.4, tmpV);
    if (!camInit) { camPos.copy(tmpV); camInit = true; }
    camPos.lerp(tmpV, Math.min(1, dt * 6));
    camera.position.copy(camPos);
    if (d.shake > 0) camera.position.add(new T.Vector3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(d.shake * 0.6));
    frame(d.s, F);
    camLook.copy(wpos).addScaledVector(F.t, 6).addScaledVector(F.u, 0.6);
    camera.up.copy(F.u);
    camera.lookAt(camLook);
    sky.position.copy(camera.position);

    // 渓谷↔洞窟の明るさ
    const ce = caveEnv(d.s - 6);
    cFog.copy(SKY).lerp(CAVEFOG, ce);
    scene.fog.color.copy(cFog);
    scene.background.copy(cFog);
    scene.fog.near = 60 - ce * 48;
    scene.fog.far = 280 - ce * 200;
    hemi.intensity = 1.0 - ce * 0.75;
    sun.intensity = 0.9 * (1 - ce);
    caveAmb.intensity = ce * 0.35;
    dLight.intensity = ce * 1.4;
    dLight.position.copy(wpos).addScaledVector(F.u, 1.5).addScaledVector(F.t, 2);
    sky.visible = ce < 0.98;

    if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) msgEl.className = 'msg'; }
    if (state === 'play') hud();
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
    press(v) { firePress = v; },
    start, info: () => ({ COURSE, LEN, TOTAL, got, s: d.s, state }),
  };
})();
