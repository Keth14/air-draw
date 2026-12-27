'use strict';
const $ = s => document.querySelector(s);
const cv = $('#stage'), ctx = cv.getContext('2d');
const W = 1080, H = 1920, CX = 540, CY = 880, REC_MAX = 60;
const S = matchMedia('(pointer: coarse)').matches ? 2 / 3 : 1; // fewer pixels on phones keeps it fluid
cv.width = W * S; cv.height = H * S; ctx.scale(S, S);
const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const done = make(W * S, H * S), dctx = done.getContext('2d'); dctx.scale(S, S);
const bloom = make(135, 240), bctx = bloom.getContext('2d');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const say = (t, ms = 2600) => { $('#status').textContent = t; clearTimeout(say.t); if (ms) say.t = setTimeout(() => { $('#status').textContent = ''; }, ms); };

const BRUSH = {
  prism: ['#fff36b', '#ff4fa3', '#9d5cff', '#32d6ff', '#4dffb0', '#fff36b'],
  neon: ['#c8fff4', '#2ee6ff', '#3478ff', '#7b3dff', '#2ee6ff'],
  fire: ['#fff3a0', '#ffb01f', '#ff5a14', '#e8173f', '#ff8a1f'],
  star: ['#ffffff', '#d7c8ff', '#ff9be0', '#a9b8ff', '#ffffff']
};
const FOLDS = { mandala: 8, wings: 1, free: 1 };
let brush = 'prism', mode = 'mandala';
let strokes = [], trash = null, sparks = [], angle = 0, demo = true, camOn = false, idleSince = 0, dirty = true;
const pens = new Map(); // id -> {stroke, x, y, tx, ty}

/* ---------- symmetry ---------- */
const turn = (p, a) => { const c = Math.cos(a), s = Math.sin(a), x = p.x - CX, y = p.y - CY; return { x: CX + x * c - y * s, y: CY + x * s + y * c }; };
function copies(mode, draw, g) { // repeat one path as the mode asks
  const n = FOLDS[mode], flips = mode === 'free' ? [1] : [1, -1];
  for (let i = 0; i < n; i++) for (const f of flips) {
    g.save(); g.translate(CX, CY); g.rotate(i * 6.28318 / n); g.scale(f, 1); g.translate(-CX, -CY); draw(g); g.restore();
  }
}
function pathOf(pts) { // smooth curve through the midpoints
  const p = new Path2D(); p.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) p.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
  const l = pts[pts.length - 1]; p.lineTo(l.x + .01, l.y);
  return p;
}
function ink(g, name) { // colour depends on distance from the centre
  const grad = g.createRadialGradient(CX, CY, 0, CX, CY, 760), c = BRUSH[name];
  c.forEach((col, i) => grad.addColorStop(i / (c.length - 1), col));
  return grad;
}
function paintStroke(g, s) {
  if (!s.pts.length) return;
  const path = pathOf(s.pts), thin = s.mode === 'mandala' ? .7 : 1;
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = ink(g, s.brush);
  for (const [width, alpha] of [[40, .12], [22, .3], [10, 1]]) {
    g.lineWidth = width * thin; g.globalAlpha = alpha; copies(s.mode, x => x.stroke(path), g);
  }
  g.strokeStyle = '#fff'; g.globalAlpha = .65; g.lineWidth = 3 * thin; copies(s.mode, x => x.stroke(path), g);
  g.globalAlpha = 1;
}
function redraw() { // finished strokes are painted once and reused, which keeps frames fast
  dctx.clearRect(0, 0, W, H);
  const live = new Set([...pens.values()].map(p => p.stroke));
  for (const s of strokes) if (!live.has(s)) paintStroke(dctx, s);
  dirty = false;
}

/* ---------- pens ---------- */
function endDemo() { if (demo) { demo = false; strokes = []; pens.clear(); angle = 0; dirty = true; } }
function penDown(id, p) {
  endDemo();
  const stroke = { brush, mode, pts: [turn(p, -angle)] };
  strokes.push(stroke); if (strokes.length > 60) strokes.shift();
  pens.set(id, { stroke, x: p.x, y: p.y, tx: p.x, ty: p.y });
}
function grow(pen) {
  const q = turn(pen, -angle), pts = pen.stroke.pts;
  if (dist(pts[pts.length - 1], q) < 6 || pts.length > 900) return;
  pts.push(q);
  if (pts.length === 8) trash = null; // a real new line replaces what was cleared; a stray dot does not
  if (Math.random() < .35) emit(pen.x, pen.y, 1);
}
function penUp(id, cut) {
  const pen = pens.get(id); if (!pen) return;
  if (cut && pen.stroke.pts.length > cut + 3) pen.stroke.pts.length = cut; // drop the hook made while letting go
  if (pen.stroke.pts.length < 3) strokes.splice(strokes.indexOf(pen.stroke), 1);
  pens.delete(id); dirty = true;
}

/* ---------- sparks ---------- */
function emit(x, y, n, speed = 120) {
  for (let i = 0; i < n; i++) {
    if (sparks.length > 420) sparks.shift();
    const a = Math.random() * 6.283, v = 20 + Math.random() * speed, c = BRUSH[brush];
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: .5 + Math.random(), r: 2 + Math.random() * 5, c: c[Math.random() * c.length | 0] });
  }
}
function scatter() {
  if (!strokes.length) return;
  for (const s of strokes) for (let i = 0; i < s.pts.length; i += 3) { const p = turn(s.pts[i], angle); emit(p.x, p.y, 1, 500); }
  trash = demo ? null : strokes; strokes = []; pens.clear(); demo = false; dirty = true;
}
function undo() {
  if (demo) return endDemo();
  if (trash) { strokes = trash; trash = null; } else strokes.pop();
  pens.clear();
  dirty = true;
}

/* ---------- hands ---------- */
const video = document.createElement('video'); video.muted = true; video.playsInline = true;
const small = make(360, 640), sctx = small.getContext('2d');
let tracker = null, facing = 'user', hands = [], palm = null, dwell = null, nextId = 0;
function cover(w = video.videoWidth, h = video.videoHeight) {
  const k = Math.max(W / w, H / h);
  return { w: w * k, h: h * k, x: (W - w * k) / 2, y: (H - h * k) / 2 };
}
class Euro { // One Euro filter: steady when slow, quick when fast
  constructor(v) { this.v = v; this.d = 0; }
  next(v, dt) {
    const alpha = cut => 1 / (1 + 1 / (6.283 * cut * dt));
    this.d += alpha(2) * ((v - this.v) / dt - this.d);
    this.v += alpha(1.0 + .04 * Math.abs(this.d)) * (v - this.v);
    return this.v + this.d * .04; // aim slightly ahead to make up for camera delay
  }
}
function pose(P) { // which gesture is this hand making?
  const out = (tip, mid, k = 1.15) => dist(P[tip], P[0]) > dist(P[mid], P[0]) * k;
  const index = out(8, 6), others = [out(12, 10), out(16, 14), out(20, 18)];
  if (index && !others[0] && others.filter(Boolean).length <= 1) return 'point';
  if (index && others.every(Boolean) && dist(P[8], P[20]) > dist(P[0], P[9]) * .95) return 'open';
  return 'rest';
}
function targetAt(p) { // is the finger over a brush or mode button?
  const b = cv.getBoundingClientRect(), k = Math.max(b.width / W, b.height / H);
  const x = b.left + (b.width - W * k) / 2 + p.x * k, y = b.top + (b.height - H * k) / 2 + p.y * k;
  return [...document.querySelectorAll('[data-brush],[data-mode]')].find(el => { const r = el.getBoundingClientRect(); return x > r.left - 8 && x < r.right + 8 && y > r.top - 8 && y < r.bottom + 8; });
}
function onHands(res) {
  const box = cover(), now = performance.now(), free = [...hands], next = [];
  for (const lm of res.multiHandLandmarks || []) {
    const P = lm.map(q => ({ x: facing === 'user' ? W - (box.x + q.x * box.w) : box.x + q.x * box.w, y: box.y + q.y * box.h }));
    let h = null;
    for (const o of free) if (dist(o.tip, P[8]) < 450 && (!h || dist(o.tip, P[8]) < dist(h.tip, P[8]))) h = o;
    if (h) free.splice(free.indexOf(h), 1);
    else h = { id: 'h' + nextId++, fx: new Euro(P[8].x), fy: new Euro(P[8].y), tip: P[8], at: now - 60, yes: 0, no: 0, down: false };
    const dt = clamp((now - h.at) / 1000, .008, .25);
    h.P = P; h.at = now; h.kind = pose(P); h.tip = { x: h.fx.next(P[8].x, dt), y: h.fy.next(P[8].y, dt) };
    if (h.kind === 'point') { h.yes++; h.no = 0; } else { h.no++; h.yes = 0; }
    next.push(h);
  }
  for (const h of next) {
    const over = h.kind === 'point' && targetAt(h.tip);
    if (over) { // hover to choose
      if (h.down) { penUp(h.id, h.cut); h.down = false; }
      if (!dwell || dwell.el !== over) dwell = { el: over, since: now, tip: h.tip };
      else if (now - dwell.since > 550) { over.click(); dwell.since = now + 1e9; }
      h.yes = 0; h.over = true; continue;
    }
    if (h.over) { h.over = false; dwell = null; }
    const pen = pens.get(h.id);
    if (h.down && !pen) h.down = false; // cleared or undone mid-line
    if (!h.down && h.yes >= 2) { h.down = true; penDown(h.id, h.tip); }
    else if (h.down && pen) {
      if (h.no === 1) h.cut = pen.stroke.pts.length;
      if (h.no >= 3) { penUp(h.id, h.cut); h.down = false; }
      else if (!h.no) { pen.tx = h.tip.x; pen.ty = h.tip.y; }
    }
  }
  for (const h of free) if (now - h.at < 300) next.push(h); else penUp(h.id);
  hands = next;
  // clearing needs a wide open hand held still
  const flat = next.find(h => h.kind === 'open' && h.at === now);
  if (!flat || demo || !strokes.length || pens.size) palm = null;
  else if (!palm || dist(palm.at, flat.P[9]) > dist(flat.P[0], flat.P[9]) * .35) palm = { at: flat.P[9], since: now };
  else if (now - palm.since > 1800) { scatter(); palm = null; }
}
async function startCamera() {
  const btn = $('#cam'); btn.disabled = true; say('Waking up the camera…', 0);
  try {
    video.srcObject?.getTracks().forEach(t => t.stop());
    if (!navigator.mediaDevices) throw new Error('no camera api');
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 30 } }, audio: false });
    await video.play();
  } catch (e) { console.warn(e); btn.disabled = false; return say('No camera access. You can still draw with your finger or mouse.', 6000); }
  camOn = true; hands = []; pens.clear(); dirty = true; endDemo();
  try {
    if (!tracker) {
      tracker = new Hands({ locateFile: f => `vendor/hands/${f}` });
      tracker.setOptions({ maxNumHands: 2, modelComplexity: S < 1 ? 0 : 1, minDetectionConfidence: .55, minTrackingConfidence: .5 });
      tracker.onResults(onHands);
      await tracker.initialize();
    }
    say('Point one finger to draw', 5000);
    btn.textContent = 'Flip'; btn.classList.remove('main'); btn.disabled = false;
    if (!startCamera.running) { startCamera.running = true; pump(); }
  } catch (e) { console.error(e); tracker = null; btn.disabled = false; say('Hand tracking could not start here. Draw with your finger instead.', 6000); }
}
let lowLight = 0, checked = 0;
async function pump() {
  if (video.readyState >= 2 && !document.hidden) {
    const k = 480 / Math.max(video.videoWidth, video.videoHeight); // a small copy tracks much faster
    const w = Math.round(video.videoWidth * k), h = Math.round(video.videoHeight * k);
    if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
    sctx.drawImage(video, 0, 0, w, h);
    if (performance.now() - checked > 3000) { // tracking suffers in the dark, so say so
      checked = performance.now();
      const d = sctx.getImageData(0, 0, w, h).data; let sum = 0;
      for (let i = 1; i < d.length; i += 160) sum += d[i];
      lowLight = sum / Math.ceil((d.length - 1) / 160) < 55;
      if (lowLight && checked > 6000) say('Too dark. Face a light for smoother lines', 2800);
    }
    try { await tracker.send({ image: small }); } catch (e) { console.warn(e); }
  }
  requestAnimationFrame(pump);
}
$('#cam').addEventListener('click', () => { if (camOn) facing = facing === 'user' ? 'environment' : 'user'; startCamera(); });

/* ---------- finger / mouse ---------- */
const at = e => { const b = cv.getBoundingClientRect(), k = Math.max(b.width / W, b.height / H); return { x: (e.clientX - b.left - (b.width - W * k) / 2) / k, y: (e.clientY - b.top - (b.height - H * k) / 2) / k }; };
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); penDown('p' + e.pointerId, at(e)); });
cv.addEventListener('pointermove', e => { const pen = pens.get('p' + e.pointerId); if (pen) { const p = at(e); pen.tx = p.x; pen.ty = p.y; } });
['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, e => penUp('p' + e.pointerId)));

/* ---------- frame ---------- */
const dust = Array.from({ length: 110 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: .8 + Math.random() * 2, v: 8 + Math.random() * 26 }));
function backdrop(now) {
  if (camOn && video.readyState >= 2) {
    const b = cover();
    ctx.save(); if (facing === 'user') { ctx.translate(W, 0); ctx.scale(-1, 1); } ctx.drawImage(video, b.x, b.y, b.w, b.h); ctx.restore();
    ctx.fillStyle = lowLight ? 'rgba(8,4,22,.22)' : 'rgba(8,4,22,.55)'; ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = '#05040b'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#b9a8ff';
    for (const d of dust) { ctx.globalAlpha = .2 + .25 * Math.sin(now / 700 + d.x); ctx.beginPath(); ctx.arc(d.x, (d.y - now / 1000 * d.v % H + H) % H, d.r, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
}
function ring(x, y, r, colour, width, part = 1) { ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(x, y, r, -1.57, -1.57 + 6.283 * part); ctx.stroke(); }
function overlay(now) {
  for (const h of hands) {
    const pen = pens.get(h.id), x = pen ? pen.x : h.tip.x, y = pen ? pen.y : h.tip.y;
    ring(x, y, h.kind === 'point' ? 22 : 40, h.down ? '#fff' : '#ffffff77', 5);
    if (h.down) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fill(); }
    if (dwell && h.over) ring(x, y, 52, '#fff', 8, clamp((now - dwell.since) / 550));
    if (h.kind === 'open' && palm) ring(h.P[9].x, h.P[9].y, 100, '#fff', 10, clamp((now - palm.since) / 1800));
  }
}
let demoAt = performance.now();
function play(now) { // the opening mandala draws itself
  const t = (now - demoAt) / 1000, n = Math.min(120, Math.floor(t * 45));
  if (!strokes.length) strokes.push({ brush: 'prism', mode: 'mandala', pts: [] });
  const s = strokes[0];
  if (s.pts.length >= n) return;
  while (s.pts.length < n) {
    const a = s.pts.length / 119, r = 40 + 400 * a, th = -1.35 + .62 * Math.sin(a * 9.5);
    s.pts.push({ x: CX + Math.cos(th) * r, y: CY + Math.sin(th) * r });
  }
  dirty = true;
}
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (demo) play(now);
  const follow = 1 - Math.exp(-dt * 30); // the brush glides to the finger between camera frames
  for (const pen of pens.values()) { pen.x += (pen.tx - pen.x) * follow; pen.y += (pen.ty - pen.y) * follow; grow(pen); }
  const idle = !pens.size && strokes.length && strokes.every(s => s.mode === 'mandala') && !hands.some(h => h.kind === 'point');
  idleSince = idle ? idleSince || now : 0;
  if (idle && now - idleSince > 900) angle += dt * .22; // finished mandalas turn
  if (dirty) redraw();
  backdrop(now);
  const art = () => {
    ctx.save(); ctx.translate(CX, CY); ctx.rotate(angle); ctx.translate(-CX, -CY);
    ctx.drawImage(done, 0, 0, W, H);
    for (const pen of pens.values()) paintStroke(ctx, pen.stroke);
    ctx.restore();
  };
  art();
  bctx.clearRect(0, 0, 135, 240);
  bctx.save(); bctx.translate(CX / 8, CY / 8); bctx.rotate(angle); bctx.translate(-CX / 8, -CY / 8); bctx.drawImage(done, 0, 0, 135, 240); bctx.restore();
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .65 + .12 * Math.sin(now / 420); ctx.drawImage(bloom, 0, 0, W, H);
  sparks = sparks.filter(p => (p.age += dt) < p.life);
  for (const p of sparks) {
    p.vx *= .97; p.vy = p.vy * .97 + 40 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    ctx.globalAlpha = 1 - p.age / p.life; ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  overlay(now);
  requestAnimationFrame(frame);
}

/* ---------- save and share ---------- */
let rec = null, lastFile = null;
function keep(file) {
  lastFile = file;
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  $('#share').hidden = !navigator.canShare?.({ files: [file] });
}
$('#rec').addEventListener('click', () => {
  if (rec) return rec.stop();
  const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!type) return say('This browser cannot record. Use your screen recorder.', 5000);
  const parts = [], btn = $('#rec');
  rec = new MediaRecorder(cv.captureStream(30), { mimeType: type, videoBitsPerSecond: 8e6 });
  const stop = setTimeout(() => rec?.stop(), REC_MAX * 1000);
  rec.ondataavailable = e => parts.push(e.data);
  rec.onstop = () => {
    clearTimeout(stop); rec = null; btn.textContent = 'Record'; btn.setAttribute('aria-pressed', 'false');
    const ext = type.startsWith('video/mp4') ? 'mp4' : 'webm';
    keep(new File(parts, `air-draw.${ext}`, { type: `video/${ext}` }));
    say(ext === 'mp4' ? 'Video saved.' : 'Saved as WebM. Instagram may need MP4: use your screen recorder instead.', 6000);
  };
  rec.start(); btn.textContent = 'Stop'; btn.setAttribute('aria-pressed', 'true'); $('#share').hidden = true;
});
$('#snap').addEventListener('click', () => cv.toBlob(b => { keep(new File([b], 'air-draw.png', { type: 'image/png' })); say('Photo saved.'); }));
$('#share').addEventListener('click', () => navigator.share({ files: [lastFile] }).catch(() => {}));
$('#undo').addEventListener('click', undo);
$('#wipe').addEventListener('click', scatter);
for (const kind of ['brush', 'mode']) {
  const all = document.querySelectorAll(`[data-${kind}]`);
  all.forEach(b => b.addEventListener('click', () => {
    if (kind === 'brush') brush = b.dataset.brush; else { mode = b.dataset.mode; endDemo(); }
    all.forEach(o => o.setAttribute('aria-pressed', String(o === b)));
  }));
}
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); } });
requestAnimationFrame(frame);
