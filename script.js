{
const $ = id => document.getElementById(id);
const all = (s, r = document) => [...r.querySelectorAll(s)];
const body = document.body;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, calm ? 1 : ms));
const rand = (a, b) => a + Math.random() * (b - a);

// Play an animation; never hang if the tab is hidden while it runs.
const play = (el, frames, ms, more = {}) => {
  const a = el.animate(frames, { duration: calm ? 1 : ms, fill: 'both', easing: 'cubic-bezier(.4,0,.2,1)', ...more, ...(calm ? { delay: 0 } : {}) });
  return Promise.race([a.finished.catch(() => {}), wait(ms + (more.delay || 0) + 250)]);
};

/* ---------- music box: Auld Lang Syne (traditional) ---------- */
let ac, master, tuneBus, loopTimer, muted = false;
const semis = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 10 }; // B is B flat
const freq = n => 440 * 2 ** ((semis[n[0]] + 12 * (+n[1] + 1) - 69) / 12);
const tune = 'C5 1 F5 1.5 F5 .5 F5 1 A5 1 G5 1.5 F5 .5 G5 1 A5 1 F5 1.5 F5 .5 A5 1 C6 1 D6 3 D6 1 C6 1.5 A5 .5 A5 1 F5 1 G5 1.5 F5 .5 G5 1 A5 1 F5 1.5 D5 .5 D5 1 C5 1 F5 3 D6 1 C6 1.5 A5 .5 A5 1 F5 1 G5 1.5 F5 .5 G5 1 D6 1 C6 1.5 A5 .5 A5 1 C6 1 D6 3 D6 1 C6 1.5 A5 .5 A5 1 F5 1 G5 1.5 F5 .5 G5 1 A5 1 F5 1.5 D5 .5 D5 1 C5 1 F5 4'.split(' ');
const bass = ['F3 C4 A4', 'C3 G3 E4', 'F3 C4 A4', 'B3 D4 F4', 'F3 C4 A4', 'C3 G3 E4', 'B3 D4 F4', 'F3 C4 A4'];

function note(f, t, vol, len = 1.8) {
  for (const [mult, v] of [[1, 1], [3.01, .18], [5.4, .06]]) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = f * mult;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * v, t + .008);
    g.gain.exponentialRampToValueAtTime(.0001, t + len / Math.sqrt(mult));
    o.connect(g).connect(tuneBus); o.start(t); o.stop(t + len + .05);
  }
}
function noise(t, len, from, to, vol) {
  if (!ac) return;
  const b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.value = vol; s.connect(f).connect(g).connect(master); s.start(t);
}
function loop() {
  const beat = .66, t0 = ac.currentTime + .15;
  let b = 0;
  for (let i = 0; i < tune.length; i += 2) { note(freq(tune[i]), t0 + b * beat, .13); b += +tune[i + 1]; }
  for (let bar = 0; bar < 16; bar++) bass[bar % 8].split(' ').forEach((n, k) => note(freq(n), t0 + (1 + bar * 4 + k) * beat, .05, 2.4));
  loopTimer = setTimeout(loop, (b + 3) * beat * 1000);
}
// Put a file named music.mp3 beside index.html and it plays instead of the built-in tune.
let song = null;
fetch('music.mp3', { method: 'HEAD' }).then(r => {
  if (!r.ok) return;
  song = new Audio('music.mp3'); song.loop = true; song.preload = 'auto'; song.volume = .6;
}).catch(() => {});

/* ---------- the song: YouTube's own player, looping one part ---------- */
const VIDEO = 'goPK7Z72uF0', FROM = 0, TO = 78; // seconds; change these to loop a different part
let yt = null, ytReady = false, wantSong = false;
function loadSong() {
  if (window.YT) return;
  window.onYouTubeIframeAPIReady = () => {
    yt = new YT.Player('song', {
      videoId: VIDEO, playerVars: { start: FROM, playsinline: 1, rel: 0 },
      events: {
        onReady: () => { ytReady = true; if (wantSong) playSong(); },
        onStateChange: e => {
          if (e.data === YT.PlayerState.PLAYING) { hush(true); if (muted) yt.mute(); }
          if (e.data === YT.PlayerState.ENDED) { yt.seekTo(FROM, true); yt.playVideo(); }
        }
      }
    });
    let faded = false;
    setInterval(() => {
      if (!ytReady || yt.getPlayerState() !== 1) return;
      const left = TO - yt.getCurrentTime();
      if (left <= 0) yt.seekTo(FROM, true);
      else if (left < 1.6) { faded = true; yt.setVolume(Math.round(70 * left / 1.6)); }
      else if (faded) { faded = false; yt.setVolume(70); }
    }, 150);
  };
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.append(s);
}
function playSong() { wantSong = true; if (ytReady && !song) { yt.setVolume(70); yt.playVideo(); } }
// the built-in tune steps aside only once the video is really playing
function hush(on) { if (tuneBus) tuneBus.gain.setTargetAtTime(on ? 0 : 1, ac.currentTime, .5); }

function startSound() {
  $('sound').hidden = false;
  loadSong();
  if (ac) return;
  if (song) song.muted = muted;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = muted ? 0 : .7; master.connect(ac.destination);
    tuneBus = ac.createGain(); tuneBus.connect(master);
    noise(ac.currentTime + .1, .5, 300, 900, .35);
    if (song) song.play().catch(() => { song = null; loop(); }); else loop();
  } catch { $('sound').hidden = true; }
}
$('sound').onclick = () => {
  muted = !muted;
  if (song) song.muted = muted;
  if (ytReady) muted ? yt.mute() : yt.unMute();
  if (master) master.gain.setTargetAtTime(muted ? 0 : .7, ac.currentTime, .1);
  $('sound').classList.toggle('mute', muted);
  $('sound').ariaLabel = $('sound').title = muted ? 'Play the music' : 'Mute the music';
};
document.addEventListener('visibilitychange', () => { if (!ac) return; document.hidden ? ac.suspend() : ac.resume(); if (song) document.hidden ? song.pause() : song.play().catch(() => {}); });

/* ---------- sky: stars and fireworks ---------- */
const cv = $('sky'), cx = cv.getContext('2d');
let W, H, stars = [], sparks = [], rockets = [], skyOn = true, next = 0;
const tints = ['#ffb53d', '#ff9aa8', '#e4eff8', '#ff5a4d', '#ffe08a'];
function sizeSky() {
  const d = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0);
  stars = Array.from({ length: Math.round(W * H / 7000) }, () => ({ x: rand(0, W), y: rand(0, H * .8), r: rand(.5, 1.7), p: rand(0, 6) }));
}
function rocket(x = rand(.12, .88) * W, y = rand(.1, .42) * H) { rockets.push({ x, y: H * .9, ty: y, c: tints[Math.random() * tints.length | 0] }); }
function pop(r) {
  const n = W < 700 ? 55 : 90, ring = Math.random() < .35, sp = rand(2.6, 4.6);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283, v = ring ? sp : sp * Math.sqrt(Math.random()) * 1.15;
    sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, d: rand(.009, .017), c: Math.random() < .25 ? '#fff' : r.c });
  }
  if (ac && !muted) noise(ac.currentTime, .7, 500, 70, .22);
}
let last = 0;
function sky(t) {
  requestAnimationFrame(sky);
  if (t - last < 14) return; // same speed on 60 Hz and 120 Hz screens
  last = t;
  if (!skyOn && !sparks.length && !rockets.length) return;
  cx.clearRect(0, 0, W, H);
  cx.fillStyle = '#e4eff8';
  for (const s of stars) { cx.globalAlpha = .35 + .5 * Math.abs(Math.sin(t / 1400 + s.p)); cx.beginPath(); cx.arc(s.x, s.y, s.r, 0, 7); cx.fill(); }
  if (!calm && skyOn && t > next && rockets.length < 6) { rocket(); next = t + (inFinale ? rand(350, 900) : rand(2200, 4200)); }
  rockets = rockets.filter(r => {
    r.y += (r.ty - r.y) * .055 - .6;
    cx.globalAlpha = .9; cx.strokeStyle = r.c; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(r.x, r.y); cx.lineTo(r.x, r.y + 16); cx.stroke();
    if (r.y <= r.ty + 6) { pop(r); return false; }
    return true;
  });
  cx.lineWidth = 2; cx.lineCap = 'round';
  sparks = sparks.filter(p => {
    const ox = p.x, oy = p.y;
    p.x += p.vx; p.y += p.vy; p.vx *= .975; p.vy = p.vy * .975 + .035; p.l -= p.d;
    if (p.l <= 0) return false;
    cx.globalAlpha = p.l; cx.strokeStyle = p.c; cx.beginPath(); cx.moveTo(ox - p.vx * 2, oy - p.vy * 2); cx.lineTo(p.x, p.y); cx.stroke();
    return true;
  });
  cx.globalAlpha = 1;
}
let inFinale = false;
sizeSky(); requestAnimationFrame(sky);

/* ---------- drawn details ---------- */
{ // festoon lights
  let d = 'M-20 18', dots = '';
  for (let i = 0; i < 6; i++) {
    const x = -20 + i * 275, sag = 64 + (i % 2) * 26;
    d += ` Q${x + 137} ${18 + sag * 2} ${x + 275} 18`;
    for (let k = 1; k < 9; k++) {
      const u = k / 9, bx = x + 275 * u, by = 18 + 4 * sag * u * (1 - u);
      dots += `<circle cx="${bx}" cy="${by + 9}" r="7" fill="${tints[(i * 3 + k) % 4]}" style="animation-delay:${-(k * .7 + i)}s"/>`;
    }
  }
  $('lights').innerHTML = `<path d="${d}"/>${dots}`;
}
$('seats').innerHTML = '<i></i>'.repeat(24);

{ // two threads that become one rope
  const pts = s => {
    let d = '';
    for (let y = 0; y <= 900; y += 6) {
      const u = y / 900, k = Math.min(1, Math.max(0, (u - .28) / .32)), e = k * k * (3 - 2 * k);
      const loose = s * (108 + 22 * Math.sin(y / 60 + s)), tight = s * 17 * Math.cos(y / 19);
      d += `${y ? 'L' : 'M'}${(170 + loose * (1 - e) + tight * e).toFixed(1)} ${y}`;
    }
    return d;
  };
  const t = (d, c, w) => `<path class="th" pathLength="1" d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="1.01"/>`;
  $('rope').innerHTML = `<text x="112" y="70">psst</text><text x="122" y="128">did you hear?</text><text x="126" y="190">apparently</text>`
    + t(pts(-1), '#072630', 20) + t(pts(-1), '#d3222a', 14) + t(pts(1), '#072630', 20) + t(pts(1), '#ffb53d', 14);
}

{ // coffee printer
  const ideas = [
    '<path d="M150 190c-60-38-44-78-20-78 12 0 18 9 20 16 2-7 8-16 20-16 24 0 40 40-20 78z"/>',
    '<path d="M150 106a34 34 0 0 0-18 62v14h36v-14a34 34 0 0 0-18-62z"/><path d="M136 196h28"/><path d="M140 146l10 12 10-12"/>',
    '<path d="M150 118c-14-12-34-12-48-6v72c14-6 34-6 48 6 14-12 34-12 48-6v-72c-14-6-34-6-48 6z"/><path d="M150 118v72"/>',
    '<path d="M94 134c4-18 26-14 22 2-2 10-22 22-22 30h24"/><path d="M144 130c-16-10-20 36-4 36 14 0 16-34 4-36z"/><path d="M158 134c4-18 26-14 22 2-2 10-22 22-22 30h24"/><path d="M190 128h20l-12 38"/>',
    '<circle cx="150" cy="148" r="42"/><path d="M134 138h.1M166 138h.1"/><path d="M130 160q20 20 40 0"/>'
  ];
  let i = -1, busy = false;
  var brew = async () => {
    if (busy) return; busy = true;
    i = (i + 1) % ideas.length;
    $('foam').innerHTML = ideas[i];
    const parts = all('#foam *');
    parts.forEach(p => { p.setAttribute('pathLength', 1); p.style.strokeDasharray = 1; p.style.strokeDashoffset = 1; });
    play($('head'), [{ opacity: 0, transform: 'translateY(60px)' }, { opacity: 1, transform: 'translateY(76px)', offset: .12 }, { opacity: 1, transform: 'translateY(214px)', offset: .9 }, { opacity: 0, transform: 'translateY(224px)' }], 1900, { easing: 'linear' });
    await Promise.all(parts.map((p, k) => play(p, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 1300, { delay: 250 + k * 160 })));
    busy = false;
  };
  $('print').onclick = brew;
}

/* ---------- countdown ---------- */
const midnight = new Date(2027, 0, 1).getTime();
let rang = Date.now() >= midnight;
function tick() {
  const s = Math.floor((midnight - Date.now()) / 1000);
  if (s > 0) {
    const h = Math.floor(s / 3600), p = n => String(n).padStart(2, '0');
    $('count').textContent = `Posted on the last night of 2026. ${h < 100 ? `2027 arrives in ${p(h)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}.` : ''}`;
  } else {
    $('count').textContent = 'Posted on the last night of 2026, delivered to 2027.';
    if (!rang) { rang = true; if (!calm) for (let i = 0; i < 8; i++) setTimeout(rocket, i * 220); }
  }
}
tick(); setInterval(tick, 1000);

/* ---------- opening the mailbox ---------- */
const box = $('box'), env = $('env'), stage = $('stage');
let step = 'box';
async function openBox() {
  if (step !== 'box') return; step = 'moving';
  startSound();
  $('open').disabled = true;
  play($('hello'), [{ opacity: 1 }, { opacity: 0 }], 500);
  await play(box, [0, -5, 5, -4, 3, 0].map(x => ({ transform: `translateX(${x}px) rotate(${x / 4}deg)` })), 450);
  play(box.querySelector('.glow'), [{ opacity: 0 }, { opacity: 1 }], 1200);
  await play($('door'), [{ transform: 'rotateY(0)' }, { transform: 'rotateY(-128deg)', offset: .75 }, { transform: 'rotateY(-118deg)' }], 1100);
  const d = $('door').parentElement.getBoundingClientRect();
  const from = { x: d.left + d.width / 2 - innerWidth / 2, y: d.top + d.height * .62 - innerHeight / 2 };
  $('desk').classList.add('on');
  play($('scene'), [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.35)', opacity: .22 }], 1700);
  $('scene').style.transformOrigin = `${d.left + d.width / 2}px ${d.top + d.height * .6}px`;
  noise(ac ? ac.currentTime : 0, .6, 900, 2600, .2);
  await play(env, [
    { transform: `translate(${from.x}px,${from.y}px) scale(.16) rotate(-8deg)`, opacity: 0 },
    { transform: `translate(${from.x}px,${from.y - 20}px) scale(.2) rotate(-6deg)`, opacity: 1, offset: .12 },
    { transform: `translate(${from.x * .55}px,${from.y * .2 - innerHeight * .2}px) scale(.62) rotate(9deg)`, opacity: 1, offset: .55 },
    { transform: 'none', opacity: 1 }], 1700);
  $('hint').textContent = 'Tap the envelope to turn it over';
  $('back').inert = true;
  $('front').focus({ preventScroll: true });
  step = 'front';
}
$('open').onclick = openBox;
box.onclick = openBox;

$('front').onclick = async () => {
  if (step !== 'front') return; step = 'moving';
  $('hint').textContent = '';
  $('turn').classList.add('over');
  noise(ac ? ac.currentTime : 0, .35, 1500, 3000, .12);
  await wait(1100);
  $('front').inert = true; $('back').inert = false;
  $('hint').textContent = 'Now break the seal';
  $('seal').focus({ preventScroll: true });
  step = 'seal';
};

const shots = ['cards', 'laptops', 'garden', 'cheques', 'frame', 'lunch', 'inventiv', 'cinema'];
$('burst').innerHTML = shots.map(s => `<img src="photos/${s}-s.jpg" alt="">`).join('');

$('seal').onclick = async () => {
  if (step !== 'seal') return; step = 'moving';
  $('hint').textContent = '';
  noise(ac ? ac.currentTime : 0, .12, 2400, 500, .5);
  await play($('seal'), [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.18) rotate(-8deg)', opacity: 1, offset: .3 }, { transform: 'translateY(160px) rotate(50deg) scale(.8)', opacity: 0 }], 650);
  const flap = $('flap');
  await play(flap, [{ transform: 'perspective(1200px) rotateX(0)' }, { transform: 'perspective(1200px) rotateX(90deg)' }], 320, { easing: 'ease-in' });
  flap.style.zIndex = 1; flap.style.fill = '#2a51ad';
  await play(flap, [{ transform: 'perspective(1200px) rotateX(90deg)' }, { transform: 'perspective(1200px) rotateX(180deg)' }], 420, { easing: 'ease-out' });
  play(env, [{ transform: 'none' }, { transform: 'translateY(12vh)' }], 900);
  await play($('sheetlet'), [{ transform: 'none' }, { transform: 'translateY(-68%)' }], 900);
  // the photos fly out
  const imgs = all('img', $('burst')), rx = Math.min(innerWidth * .42, 620), ry = innerHeight * .37;
  $('burst').classList.add('up');
  imgs.forEach((im, i) => {
    const a = (i + .5) / imgs.length * 6.283, x = Math.cos(a) * rx * (i % 2 ? 1 : .82), y = Math.sin(a) * ry;
    play(im, [
      { transform: 'translate(0,60px) scale(.2)', opacity: 0 },
      { transform: `translate(${x * 1.08}px,${y * 1.08}px) scale(1.06) rotate(${rand(-26, 26)}deg)`, opacity: 1, offset: .75 },
      { transform: `translate(${x}px,${y}px) rotate(${rand(-12, 12)}deg)`, opacity: 1 }], 1000, { delay: i * 90, easing: 'cubic-bezier(.2,.8,.3,1)' });
  });
  if (!calm) for (let i = 0; i < 5; i++) setTimeout(rocket, i * 260);
  await wait(3300);
  await play($('veil'), [{ clipPath: 'circle(0 at 50% 45%)' }, { clipPath: 'circle(120vmax at 50% 45%)' }], 900, { easing: 'cubic-bezier(.6,0,.8,.4)' });
  showLetter();
};

function showLetter() {
  step = 'letter';
  stage.classList.add('fading');
  body.classList.replace('at-box', 'at-letter');
  scrollTo(0, 0);
  layRoute(); onScroll();
  playSong();
  play($('dear'), [{ clipPath: 'inset(-20% 100% -20% 0)' }, { clipPath: 'inset(-20% -5% -20% 0)' }], 1300, { delay: 500, easing: 'linear' });
  $('dear').focus({ preventScroll: true });
  play($('veil'), [{ opacity: 1 }, { opacity: 0 }], 900).then(() => stage.classList.remove('fading'));
}

$('again').onclick = () => {
  // undo everything the opening did, then show the mailbox again
  stage.getAnimations({ subtree: true }).forEach(a => { if (!(a instanceof CSSAnimation)) a.cancel(); });
  $('desk').classList.remove('on'); $('burst').classList.remove('up'); $('turn').classList.remove('over');
  $('flap').removeAttribute('style'); $('front').inert = false; $('open').disabled = false; $('hint').textContent = '';
  stage.classList.remove('fading');
  body.classList.replace('at-letter', 'at-box');
  wantSong = false; if (ytReady) yt.pauseVideo(); hush(false);
  scrollTo(0, 0); step = 'box'; skyOn = true; inFinale = false;
  $('open').focus({ preventScroll: true });
};

/* ---------- reading the letter ---------- */
const paras = all('.sheet p');
if (!calm) paras.forEach(p => { p.innerHTML = p.textContent.split(/(\s+)/).map(w => w.trim() ? `<span class="w">${w}</span>` : w).join(''); });
const words = paras.map(p => ({ p, w: all('.w', p), n: 0 }));
const threads = all('.th');
let routePath = document.querySelector('#route>path'), routeLen = 0;

function layRoute() {
  const rows = $('rows'), b = rows.getBoundingClientRect(), sides = all('aside', rows);
  if (innerWidth <= 900) { routeLen = 0; return; }
  let d = `M${b.width * .5} 20`, py = 20, px = b.width * .5;
  sides.forEach((s, i) => {
    const r = s.getBoundingClientRect(), left = r.left - b.left < b.width / 2;
    const x = left ? Math.max(-30, 34 - b.left) : Math.min(b.width + 30, innerWidth - b.left - 50), y = r.top - b.top + r.height * .55;
    d += ` C${px} ${(py + y) / 2} ${x} ${(py + y) / 2} ${x} ${y}`; px = x; py = y;
  });
  d += ` C${px} ${b.height - 60} ${b.width * .5} ${b.height - 120} ${b.width * .5} ${b.height}`;
  routePath.setAttribute('d', d); routeLen = routePath.getTotalLength();
}

let queued = false;
function onScroll() {
  queued = false;
  if (!body.classList.contains('at-letter')) return;
  const line = innerHeight * .92;
  for (const o of words) {
    if (o.n >= o.w.length) continue;
    const r = o.p.getBoundingClientRect();
    if (r.top > line) continue;
    const upto = Math.min(o.w.length, Math.ceil((line - r.top) / (r.height + 20) * o.w.length));
    while (o.n < upto) o.w[o.n++].classList.add('on');
  }
  if (routeLen) {
    const r = $('rows').getBoundingClientRect(), u = Math.min(1, Math.max(0, (innerHeight * .55 - r.top) / r.height));
    const a = routePath.getPointAtLength(routeLen * u), b = routePath.getPointAtLength(Math.min(routeLen, routeLen * u + 4));
    $('plane').setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${Math.atan2(b.y - a.y, b.x - a.x) * 57.3}) scale(1.3)`);
  }
  const rp = $('rope').getBoundingClientRect(), ru = calm ? 1 : Math.min(1, Math.max(0, (innerHeight * .8 - rp.top) / rp.height));
  threads.forEach(t => t.style.strokeDashoffset = 1.01 * (1 - ru));
  const f = $('finale').getBoundingClientRect();
  inFinale = f.top < innerHeight * .6 && f.bottom > innerHeight * .3;
  skyOn = f.top < innerHeight || scrollY < innerHeight;
  const dn = $('dawn').getBoundingClientRect(), su = Math.min(1, Math.max(0, (innerHeight - dn.top) / dn.height));
  $('sun').style.translate = `-50% ${90 - su * 95}%`;
}
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
let rz;
addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { sizeSky(); layRoute(); onScroll(); }, 120); });

const seen = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  const el = e.target; seen.unobserve(el); el.classList.add('in');
  if (el.id === 'coffee') brew();
  if (el.id === 'phone') { let h = 0; const t = setInterval(() => { $('hrs').textContent = `${++h} h`; if (h >= 14) clearInterval(t); }, calm ? 1 : 200); }
}), { threshold: .3 });
all('.print,.coffee,.play').forEach(e => seen.observe(e));

$('fire').onclick = () => { for (let i = 0; i < 3; i++) setTimeout(rocket, i * 160); };

/* ---------- look closer at a photo ---------- */
const big = $('big');
all('.print button,.cinema button,.card .pic').forEach(b => {
  const im = b.querySelector('img');
  b.setAttribute('aria-label', `Enlarge photo: ${im.alt}`);
  b.onclick = () => { const t = big.querySelector('img'); t.src = im.src; t.alt = im.alt; big.showModal(); };
});
big.onclick = () => big.close();
}
