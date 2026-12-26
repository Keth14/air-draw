'use strict';
const $ = s => document.querySelector(s);
const cv = $('#stage'), ctx = cv.getContext('2d');
const W = 1080, H = 1920, MAX_POINTS = 6000, REC_MAX = 60;
const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const paintLayer = make(W, H), pctx = paintLayer.getContext('2d');
const bloom = make(135, 240), bctx = bloom.getContext('2d');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const say = (t, ms = 2600) => { $('#status').textContent = t; clearTimeout(say.t); if (ms) say.t = setTimeout(() => { $('#status').textContent = ''; }, ms); };

const BRUSH = {
  neon: { colour: s => `hsl(${188 + 45 * Math.sin(s / 260)} 100% 60%)`, rise: 30, rate: .5 },
  fire: { colour: s => `hsl(${18 + 22 * Math.sin(s / 90)} 100% 55%)`, rise: -260, rate: 3 },
  star: { colour: s => `hsl(${262 + 20 * Math.sin(s / 200)} 90% 76%)`, rise: 14, rate: 2.2 },
  prism: { colour: s => `hsl(${(s / 3.2) % 360} 100% 62%)`, rise: 40, rate: .8 }
};
let brush = 'neon', strokes = [], sparks = [], travelled = 0;
const pens = new Map();           // id -> stroke being drawn
let demo = true, hands = [], seenAt = 0, palmSince = 0, yaw = 0, spinFrom = 0, camOn = false;

/* ---------- strokes ---------- */
const total = () => strokes.reduce((n, s) => n + s.pts.length, 0);
function endDemo() { if (demo) { demo = false; strokes = []; sparks = []; pens.clear(); } }
function penDown(id, p) {
  endDemo(); flatten();
  const s = { brush, pts: [{ ...p, s: travelled }] };
  strokes.push(s); pens.set(id, s);
}
function penMove(id, p) {
  const s = pens.get(id); if (!s) return;
  const last = s.pts[s.pts.length - 1], d = Math.hypot(p.x - last.x, p.y - last.y);
  if (d < 6) return;
  travelled += d;
  s.pts.push({ ...p, s: travelled });
  emit(p.x, p.y, p.z, s.brush, travelled, BRUSH[s.brush].rate * 1.6);
  while (total() > MAX_POINTS) strokes[0].pts.length > 2 ? strokes[0].pts.splice(0, 2) : strokes.shift();
}
function penUp(id) { pens.delete(id); }
function flatten() { // after a 3D turn, keep drawing on what is on screen
  if (!yaw) return;
  for (const s of strokes) s.pts = s.pts.map(p => { const q = project(p); return { x: q.x, y: q.y, z: 0, s: p.s }; });
  yaw = 0;
}
function project(p) {
  if (!yaw) return { x: p.x, y: p.y, k: 1 };
  const x = p.x - centre.x, z = p.z || 0, c = Math.cos(yaw), n = Math.sin(yaw);
  const rx = x * c + z * n, rz = z * c - x * n, k = 1800 / (1800 - rz);
  return { x: centre.x + rx * k, y: H / 2 + (p.y - H / 2) * k, k };
}
let centre = { x: W / 2 };

/* ---------- sparks ---------- */
function emit(x, y, z, kind, s, n, burst = 0) {
  for (let i = 0; i < n + (Math.random() < n % 1); i++) {
    if (sparks.length > 900) sparks.shift();
    const a = Math.random() * 6.283, v = 20 + Math.random() * (burst || 90);
    sparks.push({ x, y, z, kind, colour: BRUSH[kind].colour(s + Math.random() * 120), vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: .5 + Math.random() * 1.1, r: 2 + Math.random() * 6 });
  }
}
function scatter() {
  if (!strokes.length) return;
  flatten();
  for (const s of strokes) for (let i = 0; i < s.pts.length; i += 2) { const p = s.pts[i]; emit(p.x, p.y, 0, s.brush, p.s, 1, 420); }
  strokes = []; pens.clear(); demo = false;
}

/* ---------- hands ---------- */
const video = document.createElement('video'); video.muted = true; video.playsInline = true;
let tracker = null, facing = 'user';
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function cover() { // video -> canvas, filling the frame
  const k = Math.max(W / video.videoWidth, H / video.videoHeight);
  return { w: video.videoWidth * k, h: video.videoHeight * k, x: (W - video.videoWidth * k) / 2, y: (H - video.videoHeight * k) / 2 };
}
function onHands(res) {
  const box = cover(), now = performance.now(), found = res.multiHandLandmarks || [];
  const next = found.map((lm, i) => {
    const pt = q => ({ x: W - (box.x + q.x * box.w), y: box.y + q.y * box.h });
    const P = lm.map(pt), id = res.multiHandedness?.[i]?.label || String(i);
    const size = dist(P[0], P[9]) || 1, pinch = dist(P[4], P[8]) / size;
    const old = hands.find(h => h.id === id);
    const down = old?.down ? pinch < .5 : pinch < .32; // two thresholds stop flicker
    const raw = { x: (P[4].x + P[8].x) / 2, y: (P[4].y + P[8].y) / 2, z: clamp((size - 260) * 1.4, -350, 350) };
    const f = old ? clamp(dist(old.tip, raw) / 90, .25, .85) : 1; // smooth when slow, quick when fast
    const tip = old ? { x: old.tip.x + (raw.x - old.tip.x) * f, y: old.tip.y + (raw.y - old.tip.y) * f, z: old.tip.z + (raw.z - old.tip.z) * .3 } : raw;
    const open = !down && [8, 12, 16, 20].every(t => dist(P[t], P[0]) > dist(P[t - 2], P[0]) * 1.18) && pinch > .9 && dist(P[8], P[20]) > size * .85;
    return { id, P, tip, down, open };
  });
  for (const h of next) {
    if (h.down && !pens.has(h.id)) penDown(h.id, h.tip);
    else if (h.down) penMove(h.id, h.tip);
    else penUp(h.id);
  }
  for (const h of hands) if (!next.some(n => n.id === h.id)) penUp(h.id);
  hands = next;
  if (next.length) seenAt = now;
  if (next.some(h => h.open) && strokes.length && !demo) palmSince ||= now; else palmSince = 0;
  if (palmSince && now - palmSince > 1100) { scatter(); palmSince = 0; }
}
async function startCamera() {
  const btn = $('#cam'); btn.disabled = true;
  say('Waking up the camera…', 0);
  try {
    video.srcObject?.getTracks().forEach(t => t.stop());
    if (!navigator.mediaDevices) throw new Error('no camera api');
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    await video.play();
  } catch (e) {
    console.warn(e); btn.disabled = false;
    return say('No camera access. You can still draw with your finger or mouse.', 6000);
  }
  camOn = true; endDemo();
  try {
    if (!tracker) {
      tracker = new Hands({ locateFile: f => `vendor/hands/${f}` });
      tracker.setOptions({ maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: .6, minTrackingConfidence: .5 });
      tracker.onResults(onHands);
      await tracker.initialize();
    }
    say('');
    btn.textContent = 'Flip camera'; btn.classList.remove('main'); btn.disabled = false;
    if (!startCamera.running) { startCamera.running = true; pump(); }
  } catch (e) { console.error(e); tracker = null; btn.disabled = false; say('Hand tracking could not start here. Draw with your finger instead.', 6000); }
}
async function pump() {
  if (video.readyState >= 2 && !document.hidden) { try { await tracker.send({ image: video }); } catch (e) { console.warn(e); } }
  requestAnimationFrame(pump);
}
$('#cam').addEventListener('click', () => { if (camOn) facing = facing === 'user' ? 'environment' : 'user'; startCamera(); });

/* ---------- finger / mouse ---------- */
const at = e => { // the canvas may be cropped to fill a tall screen
  const b = cv.getBoundingClientRect(), k = Math.max(b.width / W, b.height / H);
  return { x: (e.clientX - b.left - (b.width - W * k) / 2) / k, y: (e.clientY - b.top - (b.height - H * k) / 2) / k, z: 0 };
};
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); penDown('p' + e.pointerId, at(e)); });
cv.addEventListener('pointermove', e => penMove('p' + e.pointerId, at(e)));
['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, e => penUp('p' + e.pointerId)));

/* ---------- drawing ---------- */
function trace(g, pts) { // smooth curve through the midpoints
  g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
  const l = pts[pts.length - 1]; g.lineTo(l.x + .01, l.y);
}
function paintStrokes(now) {
  pctx.clearRect(0, 0, W, H);
  pctx.lineCap = 'round'; pctx.lineJoin = 'round'; pctx.globalCompositeOperation = 'lighter';
  for (const s of strokes) {
    const pts = s.pts.map(p => ({ ...project(p), s: p.s })), B = BRUSH[s.brush];
    // short runs so colour can travel along the line
    for (let i = 0; i < pts.length; i += 6) {
      const run = pts.slice(Math.max(0, i - 1), i + 7);
      if (!run.length) continue;
      const k = run[0].k, colour = B.colour(run[0].s + now / 6), pulse = 1 + .12 * Math.sin(run[0].s / 60 - now / 180);
      trace(pctx, run); pctx.strokeStyle = colour;
      pctx.globalAlpha = .16; pctx.lineWidth = 44 * k * pulse; pctx.stroke();
      pctx.globalAlpha = .75; pctx.lineWidth = 17 * k * pulse; pctx.stroke();
      pctx.strokeStyle = '#fff'; pctx.globalAlpha = .85; pctx.lineWidth = (s.brush === 'star' ? 3 : 6) * k; pctx.stroke();
    }
    if (Math.random() < .5 * B.rate && pts.length) { const i = Math.random() * s.pts.length | 0, p = pts[i]; emit(p.x, p.y, 0, s.brush, p.s, 1); }
  }
  pctx.globalAlpha = 1;
}
function paintSparks(dt) {
  pctx.globalCompositeOperation = 'lighter';
  sparks = sparks.filter(p => (p.age += dt) < p.life);
  for (const p of sparks) {
    p.vy += BRUSH[p.kind].rise * dt; p.vx *= .98; p.x += p.vx * dt; p.y += p.vy * dt;
    const fade = 1 - p.age / p.life, r = p.r * (p.kind === 'star' ? .5 + Math.abs(Math.sin(p.age * 12)) : fade + .3);
    pctx.globalAlpha = fade; pctx.fillStyle = p.colour;
    pctx.beginPath(); pctx.arc(p.x, p.y, r, 0, 7); pctx.fill();
    if (p.kind === 'star' && p.r > 5) { pctx.fillRect(p.x - r * 4, p.y - 1, r * 8, 2); pctx.fillRect(p.x - 1, p.y - r * 4, 2, r * 8); }
  }
  pctx.globalAlpha = 1;
}
const dust = Array.from({ length: 140 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: .6 + Math.random() * 2.2, v: 8 + Math.random() * 30 }));
function backdrop(now) {
  if (camOn && video.readyState >= 2) {
    const b = cover();
    ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); ctx.drawImage(video, b.x, b.y, b.w, b.h); ctx.restore();
    ctx.fillStyle = 'rgba(8,4,22,.56)'; ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = '#05040b'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#b9a8ff';
    for (const d of dust) { ctx.globalAlpha = .2 + .25 * Math.sin(now / 700 + d.x); ctx.beginPath(); ctx.arc(d.x, (d.y - now / 1000 * d.v % H + H) % H, d.r, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
}
function overlay(now) {
  for (const h of hands) { // a faint hand of light, brightest where you paint
    ctx.fillStyle = '#fff';
    for (const [i, p] of h.P.entries()) { ctx.globalAlpha = i === 4 || i === 8 ? .9 : .28; ctx.beginPath(); ctx.arc(p.x, p.y, i === 4 || i === 8 ? 9 : 5, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.strokeStyle = BRUSH[brush].colour(now / 3); ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(h.tip.x, h.tip.y, h.down ? 20 : 34, 0, 7); ctx.stroke();
    if (h.open && palmSince) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(h.P[9].x, h.P[9].y, 90, -1.57, -1.57 + clamp((now - palmSince) / 1100) * 6.283); ctx.stroke(); }
  }
  if (camOn && !strokes.length && !sparks.length) coach(now);
}
function coach(now) { // shows the pinch without words: two dots meet, then a line follows
  const t = (now / 2200) % 1, gap = 90 * (1 - clamp(t * 3)), move = clamp((t - .4) * 2.2), x = W / 2 - 150 + 300 * move, y = H * .62 - Math.sin(move * Math.PI) * 110;
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.globalAlpha = .7;
  if (move) { ctx.beginPath(); for (let i = 0; i <= 20; i++) { const m = move * i / 20; ctx.lineTo(W / 2 - 150 + 300 * m, H * .62 - Math.sin(m * Math.PI) * 110); } ctx.stroke(); }
  ctx.fillStyle = '#fff'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x, y + s * (gap / 2 + 14), 20, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}
function heart(t) { // the welcome drawing
  const n = Math.min(150, Math.floor(t / 2.6 * 150));
  const s = strokes[0] || (strokes[0] = { brush: 'neon', pts: [] });
  while (s.pts.length < n) {
    const a = s.pts.length / 149 * 6.283, x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    const p = { x: W / 2 + x * 25, y: H * .46 - y * 25, z: Math.cos(a * 2) * 70, s: s.pts.length * 14 };
    s.pts.push(p); emit(p.x, p.y, 0, 'neon', p.s, 1);
  }
}
let last = performance.now();
const born = last;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (demo) heart((now - born) / 1000);
  // when nobody is painting, the drawing turns so you can see its depth
  const idle = !pens.size && !hands.length && now - seenAt > 1500 && (demo || camOn) && strokes.length;
  if (idle) {
    spinFrom ||= now;
    if (!yaw) { const xs = strokes.flatMap(s => s.pts.map(p => p.x)); centre = { x: (Math.min(...xs) + Math.max(...xs)) / 2 }; }
    yaw = .75 * Math.sin((now - spinFrom) / 1300) || 1e-6;
  } else { spinFrom = 0; if (hands.length) yaw = 0; }
  backdrop(now);
  paintStrokes(now); paintSparks(dt);
  bctx.clearRect(0, 0, 135, 240); bctx.drawImage(paintLayer, 0, 0, 135, 240);
  ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bloom, 0, 0, W, H); ctx.drawImage(paintLayer, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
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
$('#undo').addEventListener('click', () => { if (demo) return endDemo(); strokes.pop(); pens.clear(); });
$('#wipe').addEventListener('click', scatter);
document.querySelectorAll('[data-brush]').forEach(b => b.addEventListener('click', () => {
  brush = b.dataset.brush;
  document.querySelectorAll('[data-brush]').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
}));
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); $('#undo').click(); } });
requestAnimationFrame(frame);
