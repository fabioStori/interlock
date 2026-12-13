// The gallery talk's screen: the painting above, the listeners on their benches, and two lanes of notes below.
// The tune is scheduled on the sound engine's clock, and presses are judged on that same clock, less what the speakers delay it by.
import { context, pluckAt, sounds, unlockAudio } from '../audio/sounds';
import { drawVisitor, type Figure } from './figures';
import { advance, at, calibrate, ended, hz, press, release, result, song, startTalk, type Talk, type TalkEvent, type TalkResult } from './talk';

export interface Listener { kind: Figure['kind']; look: number }
export interface TalkSettings { offset: number; oneLane: boolean; slow: boolean }
export interface TalkSetup {
  title: string;
  image: string;
  /** The details found in the painting, lit one by one as phrases are played well. */
  details: { cols: number; rows: number; cells: number[] } | null;
  level: 0 | 1 | 2;
  listeners: readonly Listener[];
  /** During the opening hour: passers-by may join, and the listeners give. */
  open: boolean;
  settings: TalkSettings;
  save: (s: TalkSettings) => void;
  /** The talk is over: how it went, or null if stopped before the end. */
  done: (r: TalkResult | null) => void;
}

const KINDS: Figure['kind'][] = ['adult', 'adult', 'child', 'elder', 'student'];
const LEFT = new Set(['f', 'd', 's', 'arrowleft']), RIGHT = new Set(['j', 'k', 'l', 'arrowright']);
/** Pad buttons: the shoulders and the d-pad's sides. */
const PAD: Record<number, 0 | 1> = { 4: 0, 14: 0, 6: 0, 5: 1, 15: 1, 7: 1 };
/** Seconds a note takes to fall to the line. */
const FALL = 1.6;
const ORDER = [4, 0, 8, 2, 6, 1, 7, 3, 5];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const calmNow = () => document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The clock presses are judged on: the sound engine's, less its delay, or the page's if there is no sound. */
function clock(): () => number {
  const c = context();
  if (c && c.state === 'running') {
    const lat = (c as AudioContext & { outputLatency?: number }).outputLatency ?? 0;
    const late = Math.min(0.2, (Number.isFinite(lat) ? lat : 0) + (c.baseLatency || 0));
    return () => c.currentTime - late;
  }
  return () => performance.now() / 1000;
}
/** When a sound should play, on the sound engine's clock, for a time on the judging clock. */
function soundAt(t: number): number {
  const c = context();
  if (!c) return 0;
  const lat = (c as AudioContext & { outputLatency?: number }).outputLatency ?? 0;
  return t + Math.min(0.2, (Number.isFinite(lat) ? lat : 0) + (c.baseLatency || 0));
}

export function openTalk(s: TalkSetup): void {
  unlockAudio();
  const settings = { ...s.settings };
  const root = document.createElement('div');
  root.id = 'talk';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Gallery talk');
  root.innerHTML = `<canvas aria-hidden="true"></canvas><div class="talk-bar"><span class="talk-name">${esc(s.title)}</span><button class="quiet" id="talk-stop">Stop the talk</button></div><div class="talk-panel"></div>`;
  document.body.append(root);
  document.body.classList.add('in-talk');
  const canvas = root.querySelector('canvas')!, g = canvas.getContext('2d')!, panel = root.querySelector<HTMLElement>('.talk-panel')!;
  const stopBtn = root.querySelector<HTMLButtonElement>('#talk-stop')!;
  const img = new Image();
  img.decoding = 'async';
  img.src = s.image;
  const crowd: Figure[] = s.listeners.map((l, i) => ({ kind: l.kind, look: l.look, face: 1, phase: i * 0.7, walking: false, beam: 0, bubble: '', t: 0 }));

  let talk: Talk | null = null, start = 0, now = -9, raf = 0, next = 0, last = performance.now(), t = 0;
  let mode: 'intro' | 'check' | 'play' | 'done' = 'intro';
  let judge = clock();
  const flash: [number, number] = [0, 0], held: [boolean, boolean] = [false, false];
  let word = '', wordAt = -9, wordLane: 0 | 1 = 0;
  // the timing check: clicks to tap along to, and how late each tap was
  let clicks: number[] = [], taps: number[] = [];
  const pointers = new Map<number, 0 | 1>();
  let padWas: boolean[] = [];

  const fit = () => {
    const r = root.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d);
    g.setTransform(d, 0, 0, d, 0, 0);
  };

  const finish = (r: TalkResult | null) => {
    cancelAnimationFrame(raf);
    removeEventListener('keydown', down, true);
    removeEventListener('keyup', up, true);
    removeEventListener('resize', fit);
    root.remove();
    document.body.classList.remove('in-talk');
    s.done(r);
  };

  const events = (ev: TalkEvent[]) => {
    for (const e of ev) {
      if (e.kind === 'hit') { word = e.grade === 'perfect' ? 'Perfect' : 'Good'; wordAt = t; wordLane = e.lane; }
      else if (e.kind === 'miss') { word = 'Missed'; wordAt = t; wordLane = e.lane; }
      else if (e.kind === 'phrase') { sounds.glint(); for (const f of crowd) f.beam = 1.2; }
      else if (e.kind === 'join') crowd.push({ kind: KINDS[Math.floor(Math.random() * KINDS.length)]!, look: Math.floor(Math.random() * 1000), face: 1, phase: 0, walking: false, beam: 1, bubble: '', t: 0 });
      else if (e.kind === 'leave') crowd.pop();
    }
  };

  const hit = (lane: 0 | 1, on: boolean) => {
    if (on === held[lane]) return;
    held[lane] = on;
    if (mode === 'check' && on) { const n = judge() - start; const near = clicks.reduce((b, c) => (Math.abs(n - c) < Math.abs(n - b) ? c : b), Infinity); if (Math.abs(n - near) < 0.3) taps.push(n - near); flash[lane] = t; return; }
    if (mode !== 'play' || !talk) return;
    const n = judge() - settings.offset - start;
    if (on) { flash[lane] = t; events(press(talk, lane, n)); } else events(release(talk, lane, n));
  };

  function down(e: KeyboardEvent): void {
    const k = e.key.toLowerCase();
    if (k === 'escape') { e.preventDefault(); e.stopPropagation(); if (mode === 'play' || mode === 'check') intro(); else finish(null); return; }
    if (mode !== 'play' && mode !== 'check') return;
    const lane = LEFT.has(k) ? 0 : RIGHT.has(k) ? 1 : k === ' ' ? 0 : null;
    if (lane === null) return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) hit(lane, true);
  }
  function up(e: KeyboardEvent): void {
    const k = e.key.toLowerCase(), lane = LEFT.has(k) || k === ' ' ? 0 : RIGHT.has(k) ? 1 : null;
    if (lane !== null && (mode === 'play' || mode === 'check')) { e.stopPropagation(); hit(lane, false); }
  }
  addEventListener('keydown', down, true);
  addEventListener('keyup', up, true);
  addEventListener('resize', fit);
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'play' && mode !== 'check') return;
    e.preventDefault();
    const r = canvas.getBoundingClientRect(), lane: 0 | 1 = e.clientX - r.left < r.width / 2 ? 0 : 1;
    pointers.set(e.pointerId, lane);
    hit(lane, true);
  });
  const lift = (e: PointerEvent) => { const lane = pointers.get(e.pointerId); if (lane === undefined) return; pointers.delete(e.pointerId); if (![...pointers.values()].includes(lane)) hit(lane, false); };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  stopBtn.onclick = () => { if (mode === 'play' || mode === 'check') intro(); else finish(null); };

  const pad = () => {
    const p = [...(navigator.getGamepads?.() ?? [])].find((x) => x && x.connected);
    if (!p) return;
    const now = Array.from(p.buttons, (b) => b.pressed || b.value > 0.5);
    for (const [i, lane] of Object.entries(PAD)) if (!!now[+i] !== !!padWas[+i]) hit(lane, !!now[+i]);
    if (now[1] && !padWas[1] && mode !== 'play') finish(null);
    if (now[0] && !padWas[0] && mode === 'intro') begin();
    padWas = now;
  };

  /** The choices before a talk. */
  function intro(): void {
    mode = 'intro'; talk = null;
    held[0] = held[1] = false;
    stopBtn.textContent = 'Leave the lectern';
    panel.hidden = false;
    const who = s.open ? (s.listeners.length ? `${s.listeners.length} ${s.listeners.length === 1 ? 'visitor sits' : 'visitors sit'} down to listen.` : 'The benches are empty for now, but passers-by may sit down.') : 'A rehearsal: the benches are empty, so nothing is lost.';
    const toggle = (id: string, on: boolean, label: string, why: string) => `<button class="talk-toggle" id="${id}" aria-pressed="${on}"><b>${label}</b><small>${why}</small></button>`;
    panel.innerHTML = `<p class="kicker">The lecture corner</p><h2>${s.open ? 'A gallery talk' : 'Rehearse a talk'}</h2>
      <p>${who}</p>
      <p class="small">Play the tune as you talk: press a lane as its note reaches the line, and hold the long notes. <span class="keys-only"><kbd>F</kbd> or <kbd>←</kbd> for the left lane, <kbd>J</kbd> or <kbd>→</kbd> for the right.</span><span class="touch-only">Tap the left or right half of the screen.</span> Every phrase played well shows a detail of the painting.</p>
      <div class="talk-toggles">${toggle('one-lane', settings.oneLane, 'One lane', 'Every note in the left lane')}${toggle('slower', settings.slow, 'Slower', 'A gentler tempo')}</div>
      <div class="row"><button class="big-btn" id="talk-begin">Begin the talk</button><button class="quiet" id="talk-check">Check the timing</button></div>
      <p class="which">${settings.offset ? `Timing set to allow for ${Math.round(settings.offset * 1000)} ms.` : 'If notes feel late, check the timing.'}</p>`;
    for (const [id, key] of [['one-lane', 'oneLane'], ['slower', 'slow']] as const) {
      const b = panel.querySelector<HTMLButtonElement>(`#${id}`)!;
      b.onclick = () => { settings[key] = !settings[key]; b.setAttribute('aria-pressed', String(settings[key])); s.save(settings); sounds.pick(); };
    }
    panel.querySelector<HTMLButtonElement>('#talk-begin')!.onclick = begin;
    panel.querySelector<HTMLButtonElement>('#talk-check')!.onclick = check;
    panel.querySelector<HTMLButtonElement>('#talk-begin')!.focus({ preventScroll: true });
  }

  /** Four clicks to count in, then the tune. */
  function begin(): void {
    unlockAudio();
    judge = clock();
    const sg = song(s.level, Math.random, settings.oneLane, settings.slow);
    talk = startTalk(sg, crowd.length, s.open);
    start = judge() + 0.5 + 4 * talk.spb;
    next = 0;
    for (let i = 4; i >= 1; i--) pluckAt(i === 4 ? 1046.5 : 784, soundAt(start - i * talk.spb), 0.08, 0.05);
    mode = 'play';
    panel.hidden = true;
    stopBtn.textContent = 'Stop the talk';
    canvas.focus?.({ preventScroll: true });
  }

  /** Taps along to eight clicks, to learn how late the sound reaches the player. */
  function check(): void {
    unlockAudio();
    judge = clock();
    mode = 'check';
    const spb = 60 / 90;
    start = judge() + 0.6;
    clicks = Array.from({ length: 10 }, (_, i) => i * spb);
    taps = [];
    for (const c of clicks) pluckAt(880, soundAt(start + c), 0.08, 0.06);
    panel.hidden = false;
    panel.innerHTML = `<p class="kicker">Check the timing</p><h2>Tap along</h2><p>Press either lane on each click, in time with what you hear.</p>`;
    stopBtn.textContent = 'Back';
  }

  function checked(): void {
    const off = taps.length >= 4 ? calibrate(taps.slice(2)) : settings.offset;
    settings.offset = off;
    s.save(settings);
    intro();
    const note = panel.querySelector('.which');
    if (note) note.textContent = taps.length >= 4 ? `Your taps came ${Math.abs(Math.round(off * 1000))} ms ${off >= 0 ? 'late' : 'early'}; the talk allows for it.` : 'Too few taps to tell; try again.';
  }

  function over(): void {
    if (!talk) return;
    mode = 'done';
    const r = result(talk);
    sounds.complete();
    panel.hidden = false;
    stopBtn.textContent = 'Back to the museum';
    const line = (n: number, one: string, many: string) => `<li><b>${n}</b> ${n === 1 ? one : many}</li>`;
    panel.innerHTML = `<p class="kicker">The talk is over</p><h2>${r.lit >= 6 ? 'A wonderful talk' : r.lit >= 3 ? 'A good talk' : 'A talk to build on'}</h2>
      <ul class="tally">${line(r.perfect, 'note right on the beat', 'notes right on the beat')}${line(r.good, 'note near it', 'notes near it')}${line(r.miss, 'note missed', 'notes missed')}${line(r.best, 'note in a row at best', 'notes in a row at best')}${line(r.lit, 'detail shown', 'details shown')}</ul>
      ${s.open ? `<p class="callout">${r.listeners} ${r.listeners === 1 ? 'visitor listened' : 'visitors listened'} to the end and left <b>${r.given}</b> in the donation box.</p>` : '<p class="which">A rehearsal: give the talk during an opening hour, and the listeners leave something in the donation box.</p>'}
      <div class="row"><button class="big-btn" id="talk-back">Back to the museum</button></div>`;
    const back = panel.querySelector<HTMLButtonElement>('#talk-back')!;
    back.onclick = () => finish(r);
    stopBtn.onclick = () => finish(r);
    back.focus({ preventScroll: true });
  }

  function frame(ms: number): void {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms; t += dt;
    pad();
    if (mode === 'play' && talk) {
      now = judge() - settings.offset - start;
      // the tune is queued a little ahead, so a slow frame never makes it stumble
      const tune = talk.song.tune, ahead = judge() - start + 0.35;
      while (next < tune.length && tune[next]!.beat * talk.spb < ahead) {
        const p = tune[next++]!;
        pluckAt(hz(p.pitch), soundAt(start + p.beat * talk.spb), p.length * talk.spb, p.bass ? 0.055 : 0.045);
      }
      events(advance(talk, now));
      if (ended(talk, now)) over();
    } else if (mode === 'check' && judge() - start > clicks.at(-1)! + 0.6) checked();
    for (const f of crowd) { f.beam = Math.max(0, f.beam - dt); f.t = t; }
    draw();
  }

  function draw(): void {
    const r = root.getBoundingClientRect(), W = r.width, H = r.height, calm = calmNow();
    g.clearRect(0, 0, W, H);
    const wall = g.createLinearGradient(0, 0, 0, H);
    wall.addColorStop(0, '#5e4a38'); wall.addColorStop(1, '#2a2019');
    g.fillStyle = wall; g.fillRect(0, 0, W, H);
    const top = 52, paintH = Math.min(H * 0.3, W * 0.5), benchY = top + paintH + Math.min(H * 0.16, 110);
    // the painting, its lit details ringed in gold
    if (img.complete && img.naturalWidth) {
      const k = Math.min(paintH / img.naturalHeight, (W * 0.8) / img.naturalWidth), iw = img.naturalWidth * k, ih = img.naturalHeight * k, ix = (W - iw) / 2, iy = top + 6;
      g.fillStyle = '#c9a54a'; g.fillRect(ix - 6, iy - 6, iw + 12, ih + 12);
      g.drawImage(img, ix, iy, iw, ih);
      const lit = talk?.lit ?? [], d = s.details && s.details.cells.length ? s.details : { cols: 3, rows: 3, cells: ORDER };
      g.fillStyle = 'rgba(20,14,8,.35)'; g.fillRect(ix, iy, iw, ih);
      lit.forEach((_, i) => {
        const cell = d.cells[i % d.cells.length]!, cw = iw / d.cols, ch = ih / d.rows, cx = ix + (cell % d.cols) * cw, cy = iy + Math.floor(cell / d.cols) * ch;
        g.save(); g.beginPath(); g.rect(cx, cy, cw, ch); g.clip(); g.drawImage(img, ix, iy, iw, ih); g.restore();
        g.strokeStyle = '#f2cf63'; g.lineWidth = 2.5; g.strokeRect(cx + 1, cy + 1, cw - 2, ch - 2);
      });
    }
    // the benches and the listeners
    const bw = Math.min(W * 0.9, 520), bx = (W - bw) / 2, fs = Math.min(3, (benchY - top - paintH) / 34);
    // seen from behind the bench: the listeners sit, and its back hides their legs
    const n = crowd.length;
    crowd.forEach((f, i) => drawVisitor(g, bx + bw * ((i + 0.5) / Math.max(n, 6)) + (n < 6 ? (bw * (6 - n)) / 12 : 0), benchY + fs * 2, fs, f));
    g.fillStyle = '#4a311c'; g.fillRect(bx + 4, benchY - fs * 5, bw - 8, fs * 5);
    g.fillStyle = '#7a2f2c'; g.fillRect(bx, benchY - fs * 12, bw, fs * 7);
    g.fillStyle = '#9a4440'; g.fillRect(bx, benchY - fs * 12, bw, fs * 1.5);
    // the interest meter
    if (talk) {
      const mw = Math.min(220, W * 0.5), mx = (W - mw) / 2, my = benchY + 10;
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(mx, my, mw, 8);
      g.fillStyle = talk.interest > 0.6 ? '#f2cf63' : talk.interest > 0.35 ? '#d9b07a' : '#b06a5a'; g.fillRect(mx, my, mw * talk.interest, 8);
      g.fillStyle = '#f2e6c8'; g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText(talk.streak >= 4 ? `Interest · ${talk.streak} in a row` : 'Interest', W / 2, my + 22);
    }
    // the lanes
    const laneTop = benchY + 42, line = H - Math.max(60, H * 0.12), lw = Math.min(110, W * 0.36), gap = Math.min(24, W * 0.05), lx = [W / 2 - gap / 2 - lw, W / 2 + gap / 2];
    if (laneTop > line - 40) return;
    for (const lane of [0, 1] as const) {
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(lx[lane]!, laneTop, lw, H - laneTop);
      const f = Math.max(0, 1 - (t - flash[lane]) * 5);
      g.fillStyle = `rgba(242,207,99,${0.25 + f * 0.6})`; g.fillRect(lx[lane]!, line - 3, lw, 6);
      g.fillStyle = 'rgba(242,230,200,.55)'; g.font = '600 13px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText(mode === 'check' ? 'Tap' : lane ? 'J  →' : '←  F', lx[lane]! + lw / 2, line + 26);
    }
    if (mode === 'check') {
      const n = judge() - start, c = clicks.find((x) => Math.abs(n - x) < 0.1);
      if (c !== undefined) { g.fillStyle = 'rgba(242,207,99,.5)'; g.beginPath(); g.arc(W / 2, line, 14, 0, Math.PI * 2); g.fill(); }
    }
    if (!talk) return;
    const pps = (line - laneTop) / FALL;
    talk.song.notes.forEach((note, i) => {
      const grade = talk!.grades[i], dt = at(talk!, note) - now, len = note.hold * talk!.spb * pps;
      if (dt > FALL || dt + note.hold * talk!.spb < -0.3) return;
      if (grade && grade !== 'miss' && !(note.hold && talk!.holding[note.lane] === i)) return;
      const x = lx[note.lane]! + lw / 2, y = calm ? line : line - dt * pps;
      const alpha = calm ? Math.max(0, Math.min(1, 1 - dt / FALL)) : 1;
      g.globalAlpha = grade === 'miss' ? 0.3 : alpha;
      if (note.hold) { g.fillStyle = '#e8c35a'; g.fillRect(x - 7, (calm ? line : Math.min(line, y)) - len, 14, len); }
      g.fillStyle = note.lane ? '#9fc4d8' : '#e7a98a';
      g.beginPath(); g.ellipse(x, Math.min(y, line + 30), lw * 0.38, 9, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#2a2019'; g.lineWidth = 1.5; g.stroke();
      g.globalAlpha = 1;
    });
    if (t - wordAt < 0.6) {
      g.fillStyle = word === 'Missed' ? '#e0a090' : '#f2cf63'; g.font = '700 16px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText(word, lx[wordLane]! + lw / 2, line - 22 - (calm ? 0 : (t - wordAt) * 20));
    }
    if (now < 0) { g.fillStyle = '#f2e6c8'; g.font = '700 28px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(String(Math.min(4, Math.ceil(-now / talk.spb))), W / 2, (laneTop + line) / 2); }
  }

  fit();
  intro();
  raf = requestAnimationFrame(frame);
}
