'use strict';
/* 45-Minute Build — personal training app. All data stays on this device (localStorage). */

const KEY = 'fit45.v1';
const $app = document.getElementById('app');
const $timer = document.getElementById('timer');
const $tabs = document.getElementById('tabs');

// ---------- state ----------
function blank() {
  return { v: 1, targets: {}, variants: {}, bwLevels: {}, runStep: 0, history: [], active: null, runActive: null, nextGym: null, lastBackup: null };
}
function load() {
  try { return Object.assign(blank(), JSON.parse(localStorage.getItem(KEY)) || {}); }
  catch (e) { return blank(); }
}
let S = load();
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }

const ui = { view: 'today', open: {}, timer: null, mob: null, summaryId: null, form: {} };

// ---------- helpers ----------
const pad = n => String(n).padStart(2, '0');
function dstr(d = new Date()) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseD(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function fmtDate(s, opts = { weekday: 'short', month: 'short', day: 'numeric' }) { return parseD(s).toLocaleDateString(undefined, opts); }
function daysBetween(a, b) { return Math.round((parseD(b) - parseD(a)) / 86400000); }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtW(n) { return n == null || n === '' ? '' : String(Math.round(n * 10) / 10); }
function mmss(ms) { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
const num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;

function target(key) {
  if (S.targets[key]) return S.targets[key];
  const d = EX[key];
  return d && d.est != null ? { weight: d.est, est: true } : null;
}
function lastResult(key) {
  for (let i = S.history.length - 1; i >= 0; i--) {
    const h = S.history[i];
    if (h.items) { const it = h.items.find(x => x.key === key); if (it) return it; }
  }
  return null;
}
function bwLevel(key) { return S.bwLevels[key] ?? BW[key].start; }
function lastGym() { for (let i = S.history.length - 1; i >= 0; i--) if (S.history[i].type === 'gym' && S.history[i].workout) return S.history[i]; return null; }
function nextGymWorkout() {
  if (S.nextGym) return S.nextGym;
  const g = lastGym();
  return g ? (g.workout === 'A' ? 'B' : 'A') : 'A';
}
function runPlan() {
  const s = S.runStep || 0;
  return s < RUNS.length ? RUNS[s] : RUNS_MAINTAIN[(s - RUNS.length) % RUNS_MAINTAIN.length];
}
function weekStart(d = new Date()) { const x = new Date(d); const off = (x.getDay() + 6) % 7; x.setDate(x.getDate() - off); return x; }
function weekDates() { const m = weekStart(); return [...Array(7)].map((_, i) => { const d = new Date(m); d.setDate(m.getDate() + i); return dstr(d); }); }
function lastCheckin() { for (let i = S.history.length - 1; i >= 0; i--) if (S.history[i].type === 'checkin') return S.history[i]; return null; }
function checkinDue() { const c = lastCheckin(); return !c || daysBetween(c.date, dstr()) >= 28; }

// ---------- progression ----------
function workingWeight(sets) {
  const count = {};
  sets.forEach(s => { count[+s.w] = (count[+s.w] || 0) + 1; });
  return Object.keys(count).map(Number).sort((a, b) => count[b] - count[a] || b - a)[0];
}
function evalLift(key, sets) {
  const d = EX[key], [lo, hi] = d.range;
  const clean = sets.map(s => ({ w: num(s.w) ?? 0, r: +s.r }));
  const prev = lastResult(key);
  if (d.repsOnly) {
    const allTop = clean.length >= 3 && clean.every(s => s.r >= hi);
    return { key, sets: clean, marker: allTop ? '↑' : '=', next: null,
      note: allTop ? 'Top of range on every set. Slow the lowering or add a small weight.' : `Beat ${clean.reduce((a, s) => a + s.r, 0)} total reps next time.` };
  }
  const w = workingWeight(clean);
  const atW = clean.filter(s => s.w === w);
  const allTop = atW.length >= 3 && atW.every(s => s.r >= hi);
  const miss = atW.some(s => s.r < lo);
  let marker, next, note;
  if (allTop) { marker = '↑'; next = w + d.inc; note = `Top of range on all sets. Go to ${fmtW(next)}.`; }
  else if (miss && prev && prev.miss && prev.w === w) { marker = '↓'; next = Math.max(0, w - d.inc); note = `Missed the bottom of the range two sessions running. Drop to ${fmtW(next)} and rebuild.`; }
  else if (miss) { marker = '='; next = w; note = `Missed ${lo} reps on a set. Repeat ${fmtW(w)}.`; }
  else { marker = '='; next = w; note = `Repeat ${fmtW(w)} until every set reaches ${hi}.`; }
  return { key, sets: clean, w, miss, marker, next, note };
}
function evalBW(key, level, sets) {
  const d = BW[key], [lo, hi] = d.range;
  const clean = sets.map(s => ({ r: +s.r }));
  const prev = lastResult(key);
  const allTop = clean.length >= 3 && clean.every(s => s.r >= hi);
  const miss = clean.some(s => s.r < lo);
  let marker = '=', next = level, note;
  if (allTop) {
    if (level < d.levels.length - 1) { marker = '↑'; next = level + 1; note = `Level up: ${d.levels[next]}.`; }
    else note = 'Top level maxed. Slow the tempo or pause at the hardest point.';
  } else if (miss && prev && prev.miss && prev.level === level && level > 0) {
    marker = '↓'; next = level - 1; note = `Two sessions short of ${lo}. Step back to ${d.levels[next]}.`;
  } else note = `Stay here until all sets hit ${hi}${d.secs ? ' sec' : ''}.`;
  return { key, level, name: d.levels[level], sets: clean, miss, marker, nextLevel: next, note };
}

// ---------- sound / wake lock ----------
let actx = null;
function unlockAudio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (actx && actx.state === 'suspended') actx.resume(); }
function beep(times = 2) {
  if (!actx) return;
  for (let i = 0; i < times; i++) {
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.28;
    o.frequency.value = 880; o.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.start(t); o.stop(t + 0.22);
  }
  if (navigator.vibrate) navigator.vibrate([150, 80, 150]);
}
document.addEventListener('touchstart', unlockAudio, { passive: true });
document.addEventListener('click', unlockAudio);
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) {}
}

// ---------- rest timer ----------
function startRest(secs, label) { ui.timer = { end: Date.now() + secs * 1000, label, fired: false }; tick(); }
function tick() {
  const t = ui.timer;
  if (t) {
    const left = t.end - Date.now();
    if (left <= 0 && !t.fired) { t.fired = true; beep(3); t.doneAt = Date.now(); }
    if (t.fired && Date.now() - t.doneAt > 4000) { ui.timer = null; }
    $timer.classList.toggle('hidden', !ui.timer);
    if (ui.timer) $timer.innerHTML = `<div class="timer-label">${t.fired ? 'Go' : esc(t.label)}</div><div class="timer-time ${t.fired ? 'go' : ''}">${t.fired ? '0:00' : mmss(left)}</div>
      <button data-action="timer-add">+15</button><button data-action="timer-skip">Skip</button>`;
  } else $timer.classList.add('hidden');
  const clock = document.getElementById('clock');
  if (clock && S.active) { const el = Date.now() - S.active.start; clock.textContent = mmss(el); clock.classList.toggle('over', el > 45 * 60000); }
  const rclock = document.getElementById('rclock');
  if (rclock && S.runActive) rclock.textContent = mmss(Date.now() - S.runActive.start);
  if (ui.mob && !ui.mob.paused) mobTick();
}
setInterval(tick, 250);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); if (S.active || ui.mob) keepAwake(true); } });

// ---------- sessions ----------
function newSets(n, w) { return [...Array(n)].map(() => ({ w: w ?? '', r: '', done: false })); }
function startGym(w, short = false) {
  const def = WORKOUTS[w];
  S.active = { type: 'gym', workout: w, start: Date.now(), short, items: def.items.map(it => {
    const key = S.variants[`${w}${it.slot}`] && it.opts.includes(S.variants[`${w}${it.slot}`]) ? S.variants[`${w}${it.slot}`] : it.opts[0];
    const t = target(key);
    return { slot: it.slot, opts: it.opts, key, rest: it.rest || 0, sets: newSets(3, t ? fmtW(t.weight) : '') };
  }) };
  S.nextGym = null; save(); go('session'); keepAwake(true);
}
function startBW() {
  S.active = { type: 'bodyweight', start: Date.now(), items: BW_ORDER.map((key, i) => ({ slot: String(i + 1), key, level: bwLevel(key), rest: 60, sets: newSets(3) })) };
  save(); go('session'); keepAwake(true);
}
function addAddon(key) {
  const t = target(key);
  S.active.items.push({ slot: '+', opts: [key], key, rest: 60, addon: true, sets: newSets(3, t ? fmtW(t.weight) : '') });
  save(); render();
}
function finishSession() {
  const a = S.active;
  const items = [];
  for (const it of a.items) {
    const done = it.sets.filter(s => s.done);
    if (!done.length) continue;
    if (a.type === 'gym') {
      const r = evalLift(it.key, done);
      if (r.next != null) S.targets[it.key] = { weight: r.next, est: false };
      items.push(r);
    } else {
      const r = evalBW(it.key, it.level, done);
      S.bwLevels[it.key] = r.nextLevel;
      items.push(r);
    }
  }
  if (!items.length) { if (confirm('No sets logged. Discard this session?')) { S.active = null; save(); keepAwake(false); go('today'); } return; }
  const entry = { id: uid(), type: a.type, workout: a.workout, short: a.short, date: dstr(new Date(a.start)), start: a.start, end: Date.now(), items, notes: a.notes || '' };
  S.history.push(entry); S.active = null; ui.timer = null; save(); keepAwake(false);
  ui.summaryId = entry.id; go('summary');
}

// ---------- rendering ----------
function go(view) { ui.view = view; window.scrollTo(0, 0); render(); }
function badge(m) { return m ? `<span class="mk mk-${m === '↑' ? 'up' : m === '↓' ? 'down' : 'eq'}">${m}</span>` : ''; }
function entryLabel(h) {
  switch (h.type) {
    case 'gym': return `${h.workout ? 'Workout ' + h.workout : 'Gym'}${h.short ? ' (short)' : ''}`;
    case 'bodyweight': return 'No-gym workout';
    case 'run': return `Run · ${h.plan || ''}`;
    case 'mobility': return `Mobility · ${h.routine}`;
    case 'activity': return h.kind;
    case 'checkin': return '4-week check-in';
  }
}
function entryLetter(h) { return { gym: h.workout || 'G', bodyweight: 'BW', run: 'R', mobility: 'M', activity: (h.kind || 'X')[0], checkin: '✓' }[h.type]; }

function render() {
  const inFlow = ['session', 'run', 'mobplay'].includes(ui.view);
  $tabs.classList.toggle('hidden', inFlow);
  $tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.view));
  const fn = VIEWS[ui.view] || VIEWS.today;
  $app.innerHTML = fn();
  tick();
}

const VIEWS = {};

VIEWS.today = () => {
  const today = dstr(), wd = new Date().getDay();
  const todays = S.history.filter(h => h.date === today);
  const week = weekDates();
  const weekLifts = S.history.filter(h => week.includes(h.date) && (h.type === 'gym' || h.type === 'bodyweight')).length;
  let kind = WEEK[wd];
  // Catch-up: a rest day after a missed lifting day this week → suggest lifting.
  const gymDaysSoFar = week.filter(d => d <= today && WEEK[parseD(d).getDay()] === 'gym').length;
  const catchUp = kind === 'rest' && wd !== 0 && weekLifts < gymDaysSoFar && weekLifts < 3;
  if (catchUp) kind = 'gym';
  const doneToday = todays.length > 0;

  let hero = '';
  if (S.active) {
    hero = `<div class="card hero resume"><div class="eyebrow">In progress</div><h2>${S.active.type === 'gym' ? 'Workout ' + S.active.workout : 'No-gym workout'}</h2>
      <p class="muted">Started ${new Date(S.active.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
      <button class="btn primary" data-action="go" data-view="session">Resume</button></div>`;
  } else if (S.runActive) {
    hero = `<div class="card hero resume"><div class="eyebrow">Run in progress</div><h2>${esc(S.runActive.plan)}</h2><button class="btn primary" data-action="go" data-view="run">Resume</button></div>`;
  } else if (kind === 'gym') {
    const w = nextGymWorkout(), def = WORKOUTS[w];
    const list = def.items.map(it => {
      const key = S.variants[`${w}${it.slot}`] || it.opts[0], t = target(key), lr = lastResult(key);
      return `<li><span class="slot">${it.slot}</span><span class="nm">${EX[key].name}</span><span class="tg">${EX[key].repsOnly ? EX[key].range.join('–') + ' reps' : t ? fmtW(t.weight) + ' lb' : 'pick wt'} ${badge(lr && lr.marker)}</span></li>`;
    }).join('');
    hero = `<div class="card hero w${w}"><div class="eyebrow">${catchUp ? 'Catch-up day · missed a lift this week' : doneToday ? 'Already logged today' : 'Today'}</div>
      <h2>${def.label}</h2><p class="muted">${def.focus}</p><ul class="plan">${list}</ul>
      <button class="btn primary" data-action="start-gym" data-w="${w}">Start · 45 min</button>
      <button class="btn ghost" data-action="start-gym" data-w="${w}" data-short="1">Short on time · items 1–2, ~25 min</button></div>`;
  } else if (kind === 'run') {
    const p = runPlan();
    hero = `<div class="card hero wR"><div class="eyebrow">${doneToday ? 'Already logged today' : 'Today'}</div><h2>${p.title}</h2><p>${p.desc}</p>
      <button class="btn primary" data-action="go" data-view="run">Start run</button></div>`;
  } else {
    hero = `<div class="card hero"><div class="eyebrow">Today</div><h2>Rest day</h2><p class="muted">Recovery is part of the program. Optional: 5–10 min of mobility.</p>
      <button class="btn ghost" data-action="go" data-view="mobility">Mobility</button></div>`;
  }

  const strip = week.map(d => {
    const hs = S.history.filter(h => h.date === d && h.type !== 'checkin');
    const day = parseD(d).toLocaleDateString(undefined, { weekday: 'narrow' });
    return `<div class="day ${d === today ? 'today' : ''}"><div class="dl">${day}</div><div class="dots">${hs.map(h => `<span class="dot t-${h.type} ${h.workout ? 'w' + h.workout : ''}">${entryLetter(h)}</span>`).join('') || '<span class="dot empty"></span>'}</div></div>`;
  }).join('');

  const due = checkinDue();
  const backupOld = S.history.length >= 5 && (!S.lastBackup || Date.now() - S.lastBackup > 30 * 86400000);

  return `<header class="top"><div class="eyebrow">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</div><h1>THE 45-MINUTE BUILD</h1></header>
    ${due && !S.active ? `<button class="banner" data-action="go" data-view="checkin"><b>Check-in ${lastCheckin() ? 'due' : 'baseline'}:</b> photos + waist. Same light, same time of day. →</button>` : ''}
    ${backupOld ? `<button class="banner warn" data-action="tab" data-tab="settings"><b>Back up your data.</b> It only lives on this phone. →</button>` : ''}
    ${hero}
    <div class="card"><div class="row between"><h3>This week</h3><span class="muted">${weekLifts} of 3 lifts</span></div><div class="strip">${strip}</div></div>
    <h3 class="section">Do something else</h3>
    <div class="grid">
      <button class="tile wA" data-action="start-gym" data-w="A"><b>Workout A</b><span>Gym</span></button>
      <button class="tile wB" data-action="start-gym" data-w="B"><b>Workout B</b><span>Gym</span></button>
      <button class="tile" data-action="start-bw"><b>No-gym</b><span>Bodyweight · 25 min</span></button>
      <button class="tile" data-action="go" data-view="run"><b>Guided run</b><span>${runPlan().title}</span></button>
      <button class="tile" data-action="go" data-view="mobility"><b>Mobility</b><span>6–8 min, guided</span></button>
      <button class="tile" data-action="go" data-view="activity"><b>Log activity</b><span>Tennis, hike, etc.</span></button>
    </div>
    <div class="card note"><b>Fuel:</b> 0.7–1 g protein per lb of bodyweight, daily. Training builds it. Eating decides whether it shows.</div>`;
};

VIEWS.session = () => {
  const a = S.active;
  if (!a) return VIEWS.today();
  const gym = a.type === 'gym';
  const items = a.items.map((it, i) => ({ it, i })).filter(({ it }) => !a.short || it.addon || /^[12]/.test(it.slot));
  const cards = items.map(({ it, i }) => {
    let title, sub, tgtHtml = '', repsOnly = false, unit = '';
    if (gym) {
      const d = EX[it.key]; repsOnly = !!d.repsOnly; unit = d.unit || '';
      const t = target(it.key), lr = lastResult(it.key);
      title = it.opts.length > 1
        ? `<div class="variants">${it.opts.map(k => `<button class="chip ${k === it.key ? 'on' : ''}" data-action="variant" data-i="${i}" data-k="${k}">${EX[k].name}</button>`).join('')}</div>`
        : `<h3>${d.name}</h3>`;
      sub = `${d.range[0]}–${d.range[1]} reps`;
      if (repsOnly) tgtHtml = lr ? `<span class="muted">Last: ${lr.sets.map(s => s.r).join(', ')}</span>` : '';
      else if (t) tgtHtml = `<span class="tgt">Target <b>${fmtW(t.weight)}</b> ${t.est ? '<span class="est">est.</span>' : ''} ${badge(lr && lr.marker)}</span>`;
      else tgtHtml = `<span class="tgt est">First time: pick a weight with 1–2 reps left</span>`;
      if (lr && !repsOnly) tgtHtml += `<div class="last muted">Last: ${lr.sets.map(s => `${fmtW(s.w)}×${s.r}`).join(', ')}</div>`;
    } else {
      const d = BW[it.key]; repsOnly = true;
      title = `<h3>${d.levels[it.level]}</h3>`;
      sub = `${d.name} · ${d.range[0]}–${d.range[1]} ${d.secs ? 'sec' : 'reps'} · level ${it.level + 1}/${d.levels.length}`;
      const lr = lastResult(it.key);
      if (lr && lr.level === it.level) tgtHtml = `<span class="muted">Last: ${lr.sets.map(s => s.r).join(', ')}</span>`;
    }
    const secs = !gym && BW[it.key].secs;
    const rows = it.sets.map((s, j) => `<div class="set ${s.done ? 'done' : ''}">
      <span class="sn">${j + 1}</span>
      ${repsOnly ? '' : `<input class="in" inputmode="decimal" placeholder="lb" value="${esc(s.w)}" data-f="w" data-i="${i}" data-j="${j}" ${s.done ? 'disabled' : ''}><span class="x">×</span>`}
      <input class="in" inputmode="numeric" placeholder="${secs ? 'sec' : 'reps'}" value="${esc(s.r)}" data-f="r" data-i="${i}" data-j="${j}" ${s.done ? 'disabled' : ''}>
      <button class="ck" data-action="set-done" data-i="${i}" data-j="${j}" aria-label="Done">${s.done ? '✓' : ''}</button></div>`).join('');
    const warm = gym && it.slot === '1' && !repsOnly && target(it.key) ? `<div class="warm muted">Warm-up: ${fmtW(Math.round(target(it.key).weight * 0.5 / 5) * 5)}×8, ${fmtW(Math.round(target(it.key).weight * 0.75 / 5) * 5)}×4</div>` : '';
    return `<div class="card ex"><div class="ex-head"><span class="slot big ${gym ? 'w' + a.workout : ''}">${it.slot}</span><div class="ex-title">${title}<div class="muted small">${sub}${unit ? ' · ' + unit : ''}</div></div></div>
      ${tgtHtml ? `<div class="ex-tgt">${tgtHtml}</div>` : ''}${warm}
      <div class="sets">${rows}</div><button class="link" data-action="add-set" data-i="${i}">+ set</button></div>`;
  }).join('');
  const addons = gym ? `<details class="card"><summary><b>Add-ons</b> <span class="muted">if you have extra time</span></summary>
    <div class="grid small">${ADDONS.filter(k => !a.items.some(it => it.key === k)).map(k => `<button class="tile" data-action="addon" data-k="${k}"><b>${EX[k].name}</b><span>${EX[k].addon}</span></button>`).join('')}
    <button class="tile" data-action="go" data-view="mobility"><b>Stretch 5–10 min</b><span>Opens mobility</span></button></div></details>` : '';
  return `<header class="sess-head ${gym ? 'w' + a.workout : ''}"><button class="back" data-action="go" data-view="today">‹</button>
      <div><div class="eyebrow">${gym ? (a.short ? 'Short session' : '45 min cap') : 'No-gym'}</div><h2>${gym ? 'Workout ' + a.workout : 'Bodyweight'}</h2></div><div id="clock" class="clock">0:00</div></header>
    <p class="muted pad">${gym ? '3 sets. Last set 1–2 reps shy of failure. Rest 90 sec after each a + b pair, 60 sec on core.' : '3 rounds. Last set 1–2 reps shy of failure. 60 sec rest. Hit the top of the range on all sets to level up.'}</p>
    ${gym && !a.short ? '' : ''}
    ${cards}${addons}
    <div class="card"><textarea class="notes" placeholder="Notes (optional): how it felt, form cues, soreness" data-f="notes">${esc(a.notes || '')}</textarea></div>
    <div class="finish-bar"><button class="btn ghost" data-action="discard">Discard</button><button class="btn primary" data-action="finish">Finish &amp; save</button></div>`;
};

VIEWS.summary = () => {
  const h = S.history.find(x => x.id === ui.summaryId);
  if (!h) return VIEWS.today();
  const mins = Math.round((h.end - h.start) / 60000);
  const rows = h.items.map(r => {
    const name = h.type === 'gym' ? EX[r.key].name : r.name;
    const sets = r.sets.map(s => s.w != null && h.type === 'gym' && !EX[r.key].repsOnly ? `${fmtW(s.w)}×${s.r}` : s.r).join(', ');
    return `<div class="sum-row">${badge(r.marker)}<div><b>${name}</b><div class="muted small">${sets}</div><div class="small">${esc(r.note)}</div></div></div>`;
  }).join('');
  return `<header class="top"><div class="eyebrow">Saved · ${mins} min</div><h1>${h.type === 'gym' ? 'WORKOUT ' + h.workout : 'NO-GYM'} DONE</h1></header>
    ${h.short ? '<div class="card note">Short session. It counts.</div>' : ''}
    <div class="card">${rows}</div>
    <p class="muted pad">${h.type === 'gym' ? `Next lifting day: Workout ${nextGymWorkout()}.` : ''}</p>
    <button class="btn primary wide" data-action="go" data-view="today">Done</button>`;
};

VIEWS.run = () => {
  const p = S.runActive ? { title: S.runActive.plan, desc: S.runActive.desc, mins: S.runActive.mins } : runPlan();
  const f = ui.form.run || {};
  if (S.runActive || f.logging) {
    const running = S.runActive && !f.logging;
    if (running) {
      return `<header class="sess-head wR"><button class="back" data-action="go" data-view="today">‹</button><div><div class="eyebrow">Guided run</div><h2>${esc(p.title)}</h2></div></header>
        <div class="card center"><div id="rclock" class="bigclock">0:00</div><p class="muted">Goal: ${p.mins} min</p><p>${esc(p.desc)}</p>
        <button class="btn primary wide" data-action="run-stop">Finish run</button><button class="link" data-action="run-cancel">Cancel run</button></div>`;
    }
  }
  if (f.logging) {
    return `<header class="sess-head wR"><button class="back" data-action="run-cancel">‹</button><div><div class="eyebrow">Log run</div><h2>${esc(p.title)}</h2></div></header>
      <div class="card form">
        <label>Date<input type="date" data-form="run" data-k="date" value="${esc(f.date || dstr())}"></label>
        <label>Minutes<input inputmode="decimal" data-form="run" data-k="mins" value="${esc(f.mins ?? '')}"></label>
        <label>Distance (miles, optional)<input inputmode="decimal" data-form="run" data-k="dist" value="${esc(f.dist ?? '')}"></label>
        <div class="lbl">How hard did it feel? (1–10)</div>${effortChips('run', f.effort)}
        <p class="muted small">6 or easier moves you to the next step. 7+ repeats this one.</p>
        <label>Notes<textarea data-form="run" data-k="notes">${esc(f.notes || '')}</textarea></label>
        <button class="btn primary wide" data-action="run-save">Save run</button></div>`;
  }
  const step = S.runStep || 0;
  return `<header class="sess-head wR"><button class="back" data-action="go" data-view="today">‹</button><div><div class="eyebrow">Guided run · step ${Math.min(step + 1, RUNS.length)}${step >= RUNS.length ? ' · maintenance' : ' of ' + RUNS.length}</div><h2>${p.title}</h2></div></header>
    <div class="card"><p>${p.desc}</p><p class="muted small">General fitness: easy runs that support your lifting. Runs build from 20 to 30 min, then rotate easy, strides, and a steady finish.</p>
    <button class="btn primary wide" data-action="run-start">Start timer</button>
    <button class="btn ghost wide" data-action="run-log">Log without timer</button></div>
    ${runHistory()}`;
};
function runHistory() {
  const rs = S.history.filter(h => h.type === 'run').slice(-5).reverse();
  if (!rs.length) return '';
  return `<div class="card"><h3>Recent runs</h3>${rs.map(r => `<div class="hrow"><span>${fmtDate(r.date)}</span><span>${fmtW(r.mins)} min${r.dist ? ' · ' + fmtW(r.dist) + ' mi · ' + pace(r) : ''}</span><span class="muted">${r.effort ? r.effort + '/10' : ''}</span></div>`).join('')}</div>`;
}
function pace(r) { if (!r.dist || !r.mins) return ''; const p = r.mins / r.dist; return `${Math.floor(p)}:${pad(Math.round((p % 1) * 60))}/mi`; }
function effortChips(form, val) {
  return `<div class="chips">${[...Array(10)].map((_, i) => `<button class="chip ${val == i + 1 ? 'on' : ''}" data-action="form-set" data-form="${form}" data-k="effort" data-v="${i + 1}">${i + 1}</button>`).join('')}</div>`;
}

VIEWS.mobility = () => `<header class="sess-head"><button class="back" data-action="go" data-view="today">‹</button><div><div class="eyebrow">Guided</div><h2>Mobility</h2></div></header>
  ${Object.entries(MOBILITY).map(([k, r]) => {
    const secs = r.steps.reduce((a, s) => a + s[1], 0);
    return `<div class="card"><div class="row between"><h3>${r.name}</h3><span class="muted">${Math.round(secs / 60)} min</span></div>
      <p class="muted small">${r.steps.map(s => s[0]).filter((n, i, arr) => arr.findIndex(x => x.split(',')[0] === n.split(',')[0]) === i).map(n => n.split(',')[0]).join(' · ')}</p>
      <button class="btn primary" data-action="mob-start" data-k="${k}">Start</button> <button class="btn ghost" data-action="mob-done" data-k="${k}">Mark done</button></div>`;
  }).join('')}`;

function mobStart(k) { ui.mob = { k, i: 0, end: Date.now() + MOBILITY[k].steps[0][1] * 1000, paused: false, startedAt: Date.now() }; keepAwake(true); go('mobplay'); }
function mobTick() {
  const m = ui.mob, r = MOBILITY[m.k];
  const left = m.end - Date.now();
  if (left <= 0) {
    beep(m.i === r.steps.length - 1 ? 3 : 1);
    if (m.i >= r.steps.length - 1) { logMobility(m.k, Math.round((Date.now() - m.startedAt) / 60000)); return; }
    m.i++; m.end = Date.now() + r.steps[m.i][1] * 1000; render(); return;
  }
  const el = document.getElementById('mclock'); if (el) el.textContent = mmss(left);
}
function logMobility(k, mins) {
  S.history.push({ id: uid(), type: 'mobility', routine: MOBILITY[k].name, mins: Math.max(1, mins || Math.round(MOBILITY[k].steps.reduce((a, s) => a + s[1], 0) / 60)), date: dstr() });
  save(); ui.mob = null; keepAwake(false); toast('Mobility logged'); go('today');
}
VIEWS.mobplay = () => {
  const m = ui.mob; if (!m) return VIEWS.mobility();
  const r = MOBILITY[m.k], s = r.steps[m.i], nx = r.steps[m.i + 1];
  return `<header class="sess-head"><button class="back" data-action="mob-quit">‹</button><div><div class="eyebrow">${r.name} · ${m.i + 1}/${r.steps.length}</div><h2>${s[0]}</h2></div></header>
    <div class="card center"><div id="mclock" class="bigclock">${mmss(m.paused ? m.remaining : m.end - Date.now())}</div><p>${s[2]}</p>
    ${nx ? `<p class="muted small">Next: ${nx[0]}</p>` : '<p class="muted small">Last one</p>'}
    <div class="row gap"><button class="btn ghost" data-action="mob-pause">${m.paused ? 'Resume' : 'Pause'}</button><button class="btn ghost" data-action="mob-skip">Skip</button></div></div>`;
};

VIEWS.activity = () => {
  const f = ui.form.act || (ui.form.act = { date: dstr() });
  return `<header class="sess-head"><button class="back" data-action="go" data-view="today">‹</button><div><div class="eyebrow">Log</div><h2>Activity</h2></div></header>
    <div class="card form"><div class="lbl">What</div>
      <div class="chips">${ACTIVITIES.map(a => `<button class="chip ${f.kind === a ? 'on' : ''}" data-action="form-set" data-form="act" data-k="kind" data-v="${a}">${a}</button>`).join('')}</div>
      ${f.kind === 'Other' || f.kind === 'Sports' ? `<label>Name<input data-form="act" data-k="custom" value="${esc(f.custom || '')}"></label>` : ''}
      <label>Date<input type="date" data-form="act" data-k="date" value="${esc(f.date)}"></label>
      <label>Minutes<input inputmode="numeric" data-form="act" data-k="mins" value="${esc(f.mins || '')}"></label>
      <div class="lbl">Effort (1–10)</div>${effortChips('act', f.effort)}
      <label>Notes<textarea data-form="act" data-k="notes">${esc(f.notes || '')}</textarea></label>
      <button class="btn primary wide" data-action="act-save">Save</button></div>`;
};

VIEWS.checkin = () => {
  const f = ui.form.chk || (ui.form.chk = {});
  const prev = lastCheckin();
  return `<header class="sess-head"><button class="back" data-action="go" data-view="today">‹</button><div><div class="eyebrow">Every 4 weeks</div><h2>Check-in</h2></div></header>
    <div class="card form">
      <p class="small">Photos: front, side, back. Same lighting, same time of day, same spot. They stay in your camera roll; just confirm you took them.</p>
      <label class="check"><input type="checkbox" data-form="chk" data-k="photos" ${f.photos ? 'checked' : ''}> Photos taken</label>
      <label>Waist (inches, at the navel)${prev && prev.waist ? ` <span class="muted">last: ${prev.waist}</span>` : ''}<input inputmode="decimal" data-form="chk" data-k="waist" value="${esc(f.waist || '')}"></label>
      <label>Bodyweight (lb, optional)${prev && prev.bw ? ` <span class="muted">last: ${prev.bw}</span>` : ''}<input inputmode="decimal" data-form="chk" data-k="bw" value="${esc(f.bw || '')}"></label>
      <label>Notes<textarea data-form="chk" data-k="notes">${esc(f.notes || '')}</textarea></label>
      <button class="btn primary wide" data-action="chk-save">Save check-in</button></div>`;
};

VIEWS.history = () => {
  if (!S.history.length) return `<header class="top"><h1>HISTORY</h1></header><div class="card"><p class="muted">Nothing logged yet.</p></div>`;
  const byDate = {};
  [...S.history].reverse().forEach(h => (byDate[h.date] = byDate[h.date] || []).push(h));
  return `<header class="top"><h1>HISTORY</h1></header>` + Object.entries(byDate).sort((a, b) => b[0].localeCompare(a[0])).map(([d, hs]) => `
    <div class="hday">${fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
    ${hs.map(h => `<div class="card hentry"><button class="hhead" data-action="toggle" data-id="${h.id}"><span class="dot t-${h.type} ${h.workout ? 'w' + h.workout : ''}">${entryLetter(h)}</span><b>${esc(entryLabel(h))}</b><span class="muted">${histMeta(h)}</span></button>
      ${ui.open[h.id] ? `<div class="hbody">${histDetail(h)}<button class="link danger" data-action="del" data-id="${h.id}">Delete entry</button></div>` : ''}</div>`).join('')}`).join('');
};
function histMeta(h) {
  if (h.start && h.end) return Math.round((h.end - h.start) / 60000) + ' min';
  if (h.mins) return fmtW(h.mins) + ' min';
  if (h.type === 'checkin') return h.waist ? h.waist + '"' : '';
  return '';
}
function histDetail(h) {
  let out = '';
  if (h.items) out += h.items.map(r => `<div class="sum-row">${badge(r.marker)}<div><b>${h.type === 'gym' ? EX[r.key].name : r.name}</b><div class="muted small">${r.sets.map(s => h.type === 'gym' && !EX[r.key].repsOnly ? `${fmtW(s.w)}×${s.r}` : s.r).join(', ')}</div></div></div>`).join('');
  if (h.type === 'run') out += `<p class="small">${h.dist ? fmtW(h.dist) + ' mi · ' + pace(h) + ' · ' : ''}effort ${h.effort || '–'}/10</p>`;
  if (h.type === 'activity') out += `<p class="small">Effort ${h.effort || '–'}/10</p>`;
  if (h.type === 'checkin') out += `<p class="small">Waist ${h.waist || '–'} in · bodyweight ${h.bw || '–'} lb · photos ${h.photos ? 'yes' : 'no'}</p>`;
  if (h.notes) out += `<p class="small notes-txt">${esc(h.notes)}</p>`;
  return out;
}

function spark(vals) {
  if (vals.length < 3) return '';
  const w = 64, hgt = 26, mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * w).toFixed(1)},${(hgt - 3 - (v - mn) / rg * (hgt - 6)).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${hgt}" width="${w}" height="${hgt}"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
VIEWS.lifts = () => {
  const block = (w) => {
    const keys = WORKOUTS[w].items.flatMap(it => it.opts);
    return `<h3 class="section">Workout ${w}</h3><div class="card">${keys.map(liftRow).join('')}</div>`;
  };
  const bw = `<h3 class="section">No-gym levels</h3><div class="card">${BW_ORDER.map(k => `<div class="lrow"><div><b>${BW[k].name}</b><div class="muted small">${BW[k].levels[bwLevel(k)]}</div></div><span class="muted">${bwLevel(k) + 1}/${BW[k].levels.length}</span></div>`).join('')}</div>`;
  const cks = S.history.filter(h => h.type === 'checkin' && h.waist);
  const waist = cks.length ? `<h3 class="section">Waist</h3><div class="card"><div class="lrow"><div><b>${cks[cks.length - 1].waist}"</b><div class="muted small">${cks.length > 1 ? (cks[cks.length - 1].waist - cks[0].waist > 0 ? '+' : '') + fmtW(cks[cks.length - 1].waist - cks[0].waist) + '" since ' + fmtDate(cks[0].date) : 'baseline'}</div></div>${spark(cks.map(c => +c.waist))}</div></div>` : '';
  const month = dstr().slice(0, 7);
  const acts = S.history.filter(h => h.date.startsWith(month));
  const counts = {}; acts.forEach(h => { const k = h.type === 'activity' ? h.kind : entryLabel(h).split(' ·')[0].replace(/ \(short\)/, ''); counts[k] = (counts[k] || 0) + 1; });
  const monthCard = `<h3 class="section">This month</h3><div class="card">${Object.keys(counts).length ? Object.entries(counts).map(([k, v]) => `<div class="lrow"><span>${esc(k)}</span><b>${v}</b></div>`).join('') : '<p class="muted">Nothing yet.</p>'}</div>`;
  return `<header class="top"><h1>PROGRESS</h1><p class="muted">Tap a weight to change it.</p></header>${monthCard}${block('A')}${block('B')}
    <h3 class="section">Add-ons</h3><div class="card">${ADDONS.map(liftRow).join('')}</div>${bw}${waist}`;
};
function liftRow(k) {
  const d = EX[k], t = target(k), lr = lastResult(k);
  const series = S.history.filter(h => h.type === 'gym' && h.items).map(h => h.items.find(x => x.key === k)).filter(Boolean).map(r => d.repsOnly ? r.sets.reduce((a, s) => a + s.r, 0) : r.w);
  return `<div class="lrow"><div><b>${d.name}</b><div class="muted small">${d.range.join('–')} reps${lr ? ' · last ' + fmtDate(S.history.find(h => h.items && h.items.includes(lr))?.date || dstr(), { month: 'short', day: 'numeric' }) : ''}</div></div>
    <div class="row gap">${spark(series)}${d.repsOnly ? '<span class="muted">reps</span>' : `<button class="wt" data-action="edit-target" data-k="${k}">${t ? fmtW(t.weight) : '—'}${t && t.est ? '<span class="est">est</span>' : ''}</button>`}${badge(lr && lr.marker)}</div></div>`;
}

VIEWS.settings = () => {
  const n = S.history.length;
  return `<header class="top"><h1>SETTINGS</h1></header>
    <div class="card"><h3>Next lifting day</h3><p class="muted small">Auto-alternates from your last gym session. Override if you need to.</p>
      <div class="chips">${['A', 'B'].map(w => `<button class="chip ${nextGymWorkout() === w ? 'on' : ''}" data-action="set-next" data-w="${w}">Workout ${w}</button>`).join('')}</div></div>
    <div class="card"><h3>Backup</h3><p class="muted small">Your ${n} entries live only on this phone. Export a backup monthly (save it to Files or email it to yourself). ${S.lastBackup ? 'Last backup: ' + new Date(S.lastBackup).toLocaleDateString() + '.' : 'No backup yet.'}</p>
      <button class="btn primary" data-action="export">Export backup</button>
      <label class="btn ghost filebtn">Import backup<input type="file" accept="application/json,.json" id="importFile"></label></div>
    <div class="card"><h3>Guided runs</h3><p class="muted small">Currently: ${runPlan().title} (step ${(S.runStep || 0) + 1}).</p>
      <button class="btn ghost" data-action="run-reset">Restart run progression</button></div>
    <div class="card"><h3>How progression works</h3><p class="small">Top of the range on all 3 sets → next time adds the smallest jump (↑). Anything less → repeat the weight (=). Missed the bottom of the range two sessions in a row at the same weight → drop one jump (↓). Each exercise variation is tracked separately.</p>
      <p class="small">Starting weights marked <span class="est">est</span> are conservative estimates from your 2024–25 PRs. Adjust them freely on the first session; the app learns from what you log.</p></div>
    <div class="card"><h3>Reset</h3><button class="btn danger" data-action="reset">Erase all data</button></div>
    <p class="muted small pad">Installed from Safari: Share → Add to Home Screen. Data is kept separately from Safari.</p>`;
};

// ---------- toast ----------
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10); setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2000);
}

// ---------- events ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-action]'); if (!b) return;
  const A = b.dataset.action, i = +b.dataset.i, j = +b.dataset.j;
  switch (A) {
    case 'tab': go(b.dataset.tab); break;
    case 'go': go(b.dataset.view); break;
    case 'start-gym':
      if (S.active) { if (!confirm('A session is already in progress. Replace it?')) { go('session'); break; } }
      startGym(b.dataset.w, !!b.dataset.short); break;
    case 'start-bw':
      if (S.active) { if (!confirm('A session is already in progress. Replace it?')) { go('session'); break; } }
      startBW(); break;
    case 'variant': {
      const it = S.active.items[i], k = b.dataset.k; if (it.key === k) break;
      it.key = k; S.variants[`${S.active.workout}${it.slot}`] = k;
      const t = target(k); it.sets.forEach(s => { if (!s.done) s.w = t ? fmtW(t.weight) : ''; });
      save(); render(); break;
    }
    case 'set-done': {
      const it = S.active.items[i], s = it.sets[j];
      if (s.done) { s.done = false; save(); render(); break; }
      const repsOnly = S.active.type !== 'gym' || EX[it.key].repsOnly;
      if (!num(s.r)) { toast('Enter reps first'); break; }
      if (!repsOnly && num(s.w) == null) { toast('Enter weight first'); break; }
      s.done = true;
      // carry weight forward to the next empty set
      if (!repsOnly && it.sets[j + 1] && !it.sets[j + 1].done) it.sets[j + 1].w = s.w;
      save();
      const pairA = /a$/.test(it.slot);
      if (pairA) toast(`→ ${it.slot.replace('a', 'b')} next`);
      else if (it.rest) startRest(it.rest, it.rest === 60 ? 'Rest · 60s' : 'Rest · 90s');
      render(); break;
    }
    case 'add-set': { const it = S.active.items[i]; const last = it.sets[it.sets.length - 1]; it.sets.push({ w: last ? last.w : '', r: '', done: false }); save(); render(); break; }
    case 'addon': addAddon(b.dataset.k); break;
    case 'finish': finishSession(); break;
    case 'discard': if (confirm('Discard this session? Nothing will be saved.')) { S.active = null; ui.timer = null; save(); keepAwake(false); go('today'); } break;
    case 'timer-add': if (ui.timer) { ui.timer.end += 15000; ui.timer.fired = false; } tick(); break;
    case 'timer-skip': ui.timer = null; tick(); break;
    case 'run-start': { const p = runPlan(); S.runActive = { start: Date.now(), plan: p.title, desc: p.desc, mins: p.mins }; save(); keepAwake(true); render(); break; }
    case 'run-stop': { const mins = Math.round((Date.now() - S.runActive.start) / 60000); ui.form.run = { logging: true, mins, date: dstr() }; keepAwake(false); render(); break; }
    case 'run-log': ui.form.run = { logging: true, date: dstr(), mins: runPlan().mins }; render(); break;
    case 'run-cancel': if (S.runActive && !confirm('Cancel this run?')) break; S.runActive = null; ui.form.run = null; save(); keepAwake(false); go('today'); break;
    case 'run-save': {
      const f = ui.form.run; if (!num(f.mins)) { toast('Enter minutes'); break; }
      const p = S.runActive ? { title: S.runActive.plan } : runPlan();
      S.history.push({ id: uid(), type: 'run', plan: p.title, date: f.date || dstr(), mins: num(f.mins), dist: num(f.dist), effort: num(f.effort), notes: f.notes || '' });
      const adv = !f.effort || +f.effort <= 6;
      if (adv) S.runStep = (S.runStep || 0) + 1;
      S.runActive = null; ui.form.run = null; save();
      toast(adv ? `Run saved. Next: ${runPlan().title}` : 'Run saved. Repeating this step next time.'); go('today'); break;
    }
    case 'run-reset': if (confirm('Restart guided runs at Easy 20?')) { S.runStep = 0; save(); render(); } break;
    case 'form-set': { const f = ui.form[b.dataset.form] = ui.form[b.dataset.form] || {}; f[b.dataset.k] = b.dataset.v; render(); break; }
    case 'act-save': {
      const f = ui.form.act; if (!f.kind) { toast('Pick an activity'); break; } if (!num(f.mins)) { toast('Enter minutes'); break; }
      S.history.push({ id: uid(), type: 'activity', kind: (f.kind === 'Other' || f.kind === 'Sports') && f.custom ? f.custom : f.kind, date: f.date || dstr(), mins: num(f.mins), effort: num(f.effort), notes: f.notes || '' });
      ui.form.act = null; save(); toast('Saved'); go('today'); break;
    }
    case 'chk-save': {
      const f = ui.form.chk; if (!num(f.waist) && !f.photos) { toast('Add waist or confirm photos'); break; }
      S.history.push({ id: uid(), type: 'checkin', date: dstr(), waist: num(f.waist), bw: num(f.bw), photos: !!f.photos, notes: f.notes || '' });
      ui.form.chk = null; save(); toast('Check-in saved. Next in 4 weeks.'); go('today'); break;
    }
    case 'mob-start': mobStart(b.dataset.k); break;
    case 'mob-done': logMobility(b.dataset.k); break;
    case 'mob-pause': { const m = ui.mob; if (m.paused) { m.end = Date.now() + m.remaining; m.paused = false; } else { m.remaining = m.end - Date.now(); m.paused = true; } render(); break; }
    case 'mob-skip': { const m = ui.mob; m.end = Date.now(); if (m.paused) { m.paused = false; } mobTick(); break; }
    case 'mob-quit': if (confirm('Stop mobility? Log what you did?')) logMobility(ui.mob.k, Math.round((Date.now() - ui.mob.startedAt) / 60000)); else { ui.mob = null; keepAwake(false); go('mobility'); } break;
    case 'toggle': ui.open[b.dataset.id] = !ui.open[b.dataset.id]; render(); break;
    case 'del': if (confirm('Delete this entry? Targets already set from it stay as they are.')) { S.history = S.history.filter(h => h.id !== b.dataset.id); save(); render(); } break;
    case 'edit-target': {
      const k = b.dataset.k, t = target(k);
      const v = prompt(`${EX[k].name}: target weight (${EX[k].unit || 'lb'})`, t ? fmtW(t.weight) : '');
      if (v === null) break;
      if (v.trim() === '') delete S.targets[k]; else if (num(v) != null) S.targets[k] = { weight: num(v), est: false };
      save(); render(); break;
    }
    case 'set-next': S.nextGym = b.dataset.w; save(); render(); break;
    case 'export': exportData(); break;
    case 'reset':
      if (confirm('Erase ALL data on this phone?') && confirm('Really erase everything? Export a backup first if unsure.')) { S = blank(); save(); go('today'); }
      break;
  }
});

document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.f && S.active) {
    if (el.dataset.f === 'notes') S.active.notes = el.value;
    else S.active.items[+el.dataset.i].sets[+el.dataset.j][el.dataset.f] = el.value;
    save();
  } else if (el.dataset.form) {
    const f = ui.form[el.dataset.form] = ui.form[el.dataset.form] || {};
    f[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value;
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'importFile' && e.target.files[0]) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        if (!d || !Array.isArray(d.history)) throw new Error('bad');
        if (confirm(`Import backup with ${d.history.length} entries? This replaces what's on this phone.`)) { S = Object.assign(blank(), d); save(); toast('Imported'); go('today'); }
      } catch (err) { alert('That file isn\'t a valid backup.'); }
    };
    r.readAsText(e.target.files[0]);
  }
});

async function exportData() {
  const json = JSON.stringify(S, null, 1);
  const name = `45min-build-backup-${dstr()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
    S.lastBackup = Date.now(); save(); render();
  } catch (err) { if (err.name !== 'AbortError') alert('Export failed: ' + err.message); }
}

// ---------- boot ----------
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');
if (S.active) ui.view = 'session';
else if (S.runActive) ui.view = 'run';
render();
