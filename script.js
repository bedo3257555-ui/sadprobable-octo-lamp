/* ==========================================================================
   BELGHAMDI TRACKER — application logic
   Vanilla ES6+, LocalStorage-backed, zero build step.
   ========================================================================== */
'use strict';

/* ---------------------------------------------------------------------- *
 *  STATE
 * ---------------------------------------------------------------------- */
const STORAGE_KEY = 'belghamdi:v1';

const DEFAULT_STATE = {
  settings: {
    theme: 'dark',
    accent: 'coral',
    fontScale: 1,
    lang: 'en',
    notifications: { workout: false, water: false, rest: true, pr: true, complete: true },
  },
  currentDayIndex: 0,
  history: [],          // finished sessions
  measurements: [],      // body measurements
  prs: {},               // exerciseName -> {weight, reps, est1rm, date}
  muscleLastTrained: {}, // muscleKey -> ISO timestamp
  activeSession: null,   // in-progress session (persists across refresh)
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return deepMerge(structuredClone(DEFAULT_STATE), parsed);
  } catch (e) {
    console.error('Failed to load state, starting fresh.', e);
    return structuredClone(DEFAULT_STATE);
  }
}
function deepMerge(base, extra) {
  for (const k in extra) {
    if (extra[k] && typeof extra[k] === 'object' && !Array.isArray(extra[k]) && base[k] && typeof base[k] === 'object') {
      deepMerge(base[k], extra[k]);
    } else {
      base[k] = extra[k];
    }
  }
  return base;
}

let STATE = loadState();
let saveTimeout = null;
function saveState() {
  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE)); }
    catch (e) { toast('Could not save — storage may be full.', 'warn', 'triangle-exclamation'); }
  }, 120);
}

/* ---------------------------------------------------------------------- *
 *  UTIL
 * ---------------------------------------------------------------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const fmtNum = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 1 });
const pad2 = (n) => String(n).padStart(2, '0');
const todayISO = () => new Date().toISOString().slice(0, 10);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${pad2(m)}:${pad2(s)}`;
}
function fmtDate(iso) {
  const d = new Date(iso);
  return { day: d.getDate(), mon: d.toLocaleDateString('en-US', { month: 'short' }), full: d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) };
}
function parseRestSeconds(rangeStr) {
  const m = String(rangeStr).match(/(\d+)(?:~(\d+))?/);
  if (!m) return 90;
  const hi = m[2] ? Number(m[2]) : Number(m[1]);
  return hi * 60;
}
function epley1RM(weight, reps) { return weight * (1 + reps / 30); }

function toast(msg, type = '', icon = 'circle-check') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<i class="fa-solid fa-${icon}"></i><span>${msg}</span>`;
  $('#toast-stack').appendChild(el);
  setTimeout(() => { el.style.animation = 'fadeIn .2s ease reverse'; setTimeout(() => el.remove(), 200); }, 3600);
}

function browserNotify(title, body) {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') new Notification(title, { body });
}

/* ---------------------------------------------------------------------- *
 *  DERIVED DATA HELPERS
 * ---------------------------------------------------------------------- */
function allExercises() {
  const list = [];
  PROGRAM.days.forEach(day => {
    if (day.type !== 'workout') return;
    day.exercises.forEach((ex, i) => list.push({ ...ex, dayId: day.id, dayLabel: day.label, exIndex: i }));
  });
  return list;
}
function uniqueExerciseNames() {
  return [...new Set(allExercises().map(e => e.name))];
}
function currentDay() { return PROGRAM.days[STATE.currentDayIndex % PROGRAM.days.length]; }
function dayById(id) { return PROGRAM.days.find(d => d.id === id); }

function sessionVolume(session) {
  let v = 0;
  session.exercises.forEach(e => e.sets.forEach(s => { if (s.done) v += (Number(s.weight) || 0) * (Number(s.reps) || 0); }));
  return v;
}
function sessionSetCount(session) {
  let c = 0;
  session.exercises.forEach(e => e.sets.forEach(s => { if (s.done) c++; }));
  return c;
}
function muscleVolumeTotals() {
  const totals = {};
  Object.keys(MUSCLES).forEach(m => totals[m] = 0);
  STATE.history.forEach(session => {
    session.exercises.forEach(e => {
      const vol = e.sets.reduce((acc, s) => s.done ? acc + (Number(s.weight) || 0) * (Number(s.reps) || 0) : acc, 0);
      (e.muscles || []).forEach(m => { totals[m] = (totals[m] || 0) + vol / (e.muscles.length || 1); });
    });
  });
  return totals;
}

/* ---------------------------------------------------------------------- *
 *  ROUTER / NAV
 * ---------------------------------------------------------------------- */
const VIEWS = ['dashboard', 'workout', 'statistics', 'history', 'progress', 'measurements', 'settings'];
let lastView = 'dashboard';
function showView(name) {
  lastView = name;
  VIEWS.forEach(v => { $(`#view-${v}`).hidden = v !== name; });
  $('#search-results').hidden = true;
  $$('.nav-link').forEach(l => l.classList.toggle('active', l.dataset.view === name));
  $('#sidebar').classList.remove('open');
  $('#sidebar-scrim').style.display = 'none';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (name === 'dashboard') renderDashboard();
  if (name === 'workout') renderWorkout();
  if (name === 'statistics') renderStatistics();
  if (name === 'history') renderHistory();
  if (name === 'progress') renderProgress();
  if (name === 'measurements') renderMeasurements();
  if (typeof gsap !== 'undefined') {
    gsap.fromTo(`#view-${name}`, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .38, ease: 'power2.out' });
  }
}
$$('.nav-link').forEach(link => link.addEventListener('click', () => showView(link.dataset.view)));
$('#menu-btn').addEventListener('click', () => {
  $('#sidebar').classList.add('open');
  $('#sidebar-scrim').style.display = 'block';
});
$('#sidebar-scrim').addEventListener('click', () => { $('#sidebar').classList.remove('open'); $('#sidebar-scrim').style.display = 'none'; });

/* ---------------------------------------------------------------------- *
 *  MUSCLE HEAT MAP + RECOVERY
 * ---------------------------------------------------------------------- */
let heatmapView = 'front';
$$('.heatmap-toggle button').forEach(btn => btn.addEventListener('click', () => {
  heatmapView = btn.dataset.hview;
  $$('.heatmap-toggle button').forEach(b => b.classList.toggle('active', b === btn));
  $('#hm-front').style.display = heatmapView === 'front' ? '' : 'none';
  $('#hm-back').style.display = heatmapView === 'back' ? '' : 'none';
  paintHeatmap();
}));

function hoursSince(iso) { if (!iso) return Infinity; return (Date.now() - new Date(iso).getTime()) / 36e5; }

function paintHeatmap() {
  $$('.muscle-path').forEach(path => {
    const m = path.dataset.muscle;
    const hrs = hoursSince(STATE.muscleLastTrained[m]);
    let fill = 'var(--surface-3)', opacity = 1;
    if (hrs < 6) { fill = 'var(--accent)'; opacity = 1; }
    else if (hrs < 48) { fill = 'var(--accent-2)'; opacity = Math.max(.28, 1 - hrs / 48); }
    path.setAttribute('fill', fill);
    path.style.opacity = opacity;
  });
}

function renderRecoveryList() {
  const list = $('#recovery-list');
  list.innerHTML = '';
  const rows = Object.entries(MUSCLES).map(([key, m]) => {
    const hrs = hoursSince(STATE.muscleLastTrained[key]);
    const pct = hrs === Infinity ? 100 : Math.min(100, (hrs / 48) * 100);
    const status = hrs === Infinity ? 'Untrained' : hrs < 6 ? 'Trained today' : hrs < 48 ? 'Recovering' : 'Fresh';
    const color = hrs === Infinity ? 'var(--surface-3)' : hrs < 6 ? 'var(--accent)' : hrs < 48 ? 'var(--accent-2)' : 'var(--accent-2)';
    return { key, m, hrs, pct, status, color };
  }).sort((a, b) => a.hrs - b.hrs);

  let recoveringCount = 0;
  rows.forEach(r => {
    if (r.status === 'Recovering' || r.status === 'Trained today') recoveringCount++;
    const row = document.createElement('div');
    row.className = 'heatmap-row';
    row.innerHTML = `<span class="name">${r.m.label}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${r.pct}%; background:${r.color};"></div></div>
      <span class="val">${r.status === 'Untrained' ? '—' : r.status === 'Trained today' ? 'now' : r.hrs < 48 ? Math.round(48 - r.hrs) + 'h' : 'rdy'}</span>`;
    list.appendChild(row);
  });
  $('#recovery-summary').textContent = recoveringCount ? `${recoveringCount} recovering` : 'All fresh';
}

/* ---------------------------------------------------------------------- *
 *  DASHBOARD
 * ---------------------------------------------------------------------- */
function computeStreak() {
  const dates = [...new Set(STATE.history.map(s => s.date))].sort();
  if (!dates.length) return { current: 0, longest: 0 };
  let longest = 1, run = 1;
  for (let i = 1; i < dates.length; i++) {
    const diff = (new Date(dates[i]) - new Date(dates[i - 1])) / 86400000;
    run = diff <= 2 ? run + 1 : 1; // allow a rest day gap
    longest = Math.max(longest, run);
  }
  const lastDiff = (new Date() - new Date(dates[dates.length - 1])) / 86400000;
  const current = lastDiff <= 2.5 ? run : 0;
  return { current, longest };
}

function renderDashboard() {
  const day = currentDay();
  const isRest = day.type === 'rest';
  $('#hero-orb').textContent = isRest ? '💤' : day.label.split(' ').map(w => w[0]).join('');
  $('#hero-orb').classList.toggle('rest', isRest);
  $('#hero-eyebrow').textContent = isRest ? "Today's plan" : "Today's session";
  $('#hero-title').textContent = day.label;
  $('#hero-sub').textContent = isRest
    ? (day.note || 'Recovery day — no lifting scheduled.')
    : `${day.exercises.length} exercises · ${[...new Set(day.exercises.flatMap(e => e.muscles))].slice(0, 3).map(m => MUSCLES[m].label).join(', ')} focus`;
  $('#hero-start-btn').innerHTML = isRest ? '<i class="fa-solid fa-bed"></i> View rest day' : '<i class="fa-solid fa-play"></i> Start workout';

  $('#stat-total-workouts').textContent = STATE.history.length;
  $('#stat-total-workouts-delta').textContent = STATE.history.length ? `Last: ${fmtDate(STATE.history[STATE.history.length - 1].date).full}` : "Let's get the first one in";

  const weekAgo = Date.now() - 7 * 86400000;
  const weekVol = STATE.history.filter(s => new Date(s.date).getTime() >= weekAgo).reduce((a, s) => a + sessionVolume(s), 0);
  $('#stat-week-volume').innerHTML = `${fmtNum(weekVol)} <span style="font-size:13px;color:var(--text-faint);">kg</span>`;
  $('#stat-week-volume-delta').textContent = `${STATE.history.filter(s => new Date(s.date).getTime() >= weekAgo).length} sessions this week`;

  const streak = computeStreak();
  $('#stat-streak').innerHTML = `${streak.current} <span style="font-size:13px;color:var(--text-faint);">days</span>`;
  $('#stat-streak-note').textContent = `Longest: ${streak.longest}`;
  $('#streak-count').textContent = streak.current;

  const prCount = Object.keys(STATE.prs).length;
  $('#stat-pr-count').textContent = prCount;
  const prDates = Object.values(STATE.prs).map(p => p.date).sort();
  $('#stat-pr-recent').textContent = prDates.length ? `Latest: ${fmtDate(prDates[prDates.length - 1]).full}` : 'No PRs yet';

  renderRecoveryList();
  paintHeatmap();

  const list = $('#today-list');
  list.innerHTML = '';
  if (isRest) {
    list.innerHTML = `<div class="empty-state"><i class="fa-solid fa-bed"></i><h4>Rest day</h4><p>${day.note || 'No exercises scheduled — let your muscles recover.'}</p></div>`;
    $('#today-count-pill').textContent = 'Rest day';
  } else {
    $('#today-count-pill').textContent = `${day.exercises.length} exercises`;
    day.exercises.forEach((ex, i) => {
      const el = document.createElement('div');
      el.className = 'today-item';
      el.innerHTML = `<span class="idx num">${pad2(i + 1)}</span>
        <div class="info"><b>${ex.name}</b><span>${ex.sets} sets × ${ex.reps} reps · rest ${ex.rest}</span></div>
        <div class="muscle-tags">${ex.muscles.map(m => `<span class="pill">${MUSCLES[m].label}</span>`).join('')}</div>`;
      list.appendChild(el);
    });
  }
}
$('#hero-start-btn').addEventListener('click', () => {
  const day = currentDay();
  if (day.type !== 'rest') startOrResumeSession(day.id);
  showView('workout');
});

/* ---------------------------------------------------------------------- *
 *  WORKOUT SESSION
 * ---------------------------------------------------------------------- */
let selectedDayId = null;

function startOrResumeSession(dayId) {
  selectedDayId = dayId;
  if (!STATE.activeSession || STATE.activeSession.dayId !== dayId) {
    const day = dayById(dayId);
    STATE.activeSession = {
      dayId,
      startedAt: Date.now(),
      exercises: day.exercises.map(ex => ({
        name: ex.name, muscles: ex.muscles,
        sets: Array.from({ length: ex.sets }, () => ({ weight: '', reps: '', done: false })),
      })),
    };
    saveState();
  }
}

function renderDaySelector() {
  const wrap = $('#day-selector');
  wrap.innerHTML = '';
  PROGRAM.days.forEach((day, i) => {
    const chip = document.createElement('div');
    chip.className = 'day-chip' + (day.type === 'rest' ? ' rest' : '') + (selectedDayId === day.id ? ' active' : '');
    chip.innerHTML = `<b>${day.label}</b><span>${day.type === 'rest' ? 'Rest' : day.exercises.length + ' exercises'}${i === STATE.currentDayIndex % PROGRAM.days.length ? ' · today' : ''}</span>`;
    chip.addEventListener('click', () => {
      selectedDayId = day.id;
      if (day.type !== 'rest') startOrResumeSession(day.id);
      renderWorkout();
    });
    wrap.appendChild(chip);
  });
}

function renderWorkout() {
  if (!selectedDayId) selectedDayId = currentDay().id;
  renderDaySelector();
  const day = dayById(selectedDayId);
  $('#workout-day-title').textContent = day.label;
  const isRest = day.type === 'rest';
  $('#rest-day-panel').hidden = !isRest;
  $('#finish-bar').hidden = isRest;
  $('#exercise-list').style.display = isRest ? 'none' : '';
  $('.session-bar').style.display = isRest ? 'none' : '';
  if (isRest) return;

  if (!STATE.activeSession || STATE.activeSession.dayId !== day.id) startOrResumeSession(day.id);
  const session = STATE.activeSession;

  const container = $('#exercise-list');
  container.innerHTML = '';
  day.exercises.forEach((ex, exIdx) => {
    const entry = session.exercises[exIdx];
    const card = document.createElement('div');
    card.className = 'card exercise-card anim-in';
    card.innerHTML = `
      <div class="exercise-head">
        <div class="exercise-title">
          <div class="exercise-num num">${pad2(exIdx + 1)}</div>
          <div>
            <h4>${ex.name}</h4>
            ${ex.video ? `<a href="${ex.video}" target="_blank" rel="noopener"><i class="fa-brands fa-youtube"></i> Watch form video</a>` : ''}
          </div>
        </div>
        <div class="muscle-tags">${ex.muscles.map(m => `<span class="pill pill-accent">${MUSCLES[m].label}</span>`).join('')}</div>
      </div>
      <div class="exercise-meta">
        <div class="meta-block">Warm-up sets<b>${ex.warmupSets === '0' ? '—' : ex.warmupSets}</b></div>
        <div class="meta-block">Working sets<b>${ex.sets}</b></div>
        <div class="meta-block">Reps<b>${ex.reps}</b></div>
        <div class="meta-block">Rest<b>${ex.rest === '—' ? '—' : ex.rest + ' min'}</b></div>
      </div>
      ${ex.note ? `<div class="exercise-note"><i class="fa-solid fa-circle-info"></i> ${ex.note}</div>` : ''}
      <div class="alt-row">
        ${ex.alt1 !== '—' && ex.alt1 !== '*' ? `<span class="pill"><i class="fa-solid fa-shuffle"></i> ${ex.alt1}</span>` : ''}
        ${ex.alt2 !== '—' && ex.alt2 !== '*' ? `<span class="pill"><i class="fa-solid fa-shuffle"></i> ${ex.alt2}</span>` : ''}
      </div>
      <div class="set-table" data-ex="${exIdx}"></div>
      <button class="btn btn-outline btn-sm set-add" data-ex="${exIdx}"><i class="fa-solid fa-plus"></i> Add set</button>
    `;
    container.appendChild(card);
    renderSetRows(card.querySelector('.set-table'), exIdx);
  });

  container.querySelectorAll('.set-add').forEach(btn => btn.addEventListener('click', () => {
    const exIdx = Number(btn.dataset.ex);
    session.exercises[exIdx].sets.push({ weight: '', reps: '', done: false });
    saveState();
    renderSetRows(container.querySelector(`.set-table[data-ex="${exIdx}"]`), exIdx);
    updateFinishSummary();
  }));

  updateFinishSummary();
}

function renderSetRows(tableEl, exIdx) {
  const entry = STATE.activeSession.exercises[exIdx];
  tableEl.innerHTML = '';
  entry.sets.forEach((set, sIdx) => {
    const row = document.createElement('div');
    row.className = 'set-row' + (set.done ? ' done' : '');
    row.innerHTML = `
      <span class="set-label">${sIdx + 1}</span>
      <input type="number" inputmode="decimal" placeholder="kg" value="${set.weight}" data-field="weight">
      <input type="number" inputmode="numeric" placeholder="reps" value="${set.reps}" data-field="reps">
      <button class="check-btn ${set.done ? 'checked' : ''}"><i class="fa-solid fa-check"></i></button>
    `;
    const [wIn, rIn] = row.querySelectorAll('input');
    wIn.addEventListener('input', () => { set.weight = wIn.value; saveState(); });
    rIn.addEventListener('input', () => { set.reps = rIn.value; saveState(); });
    row.querySelector('.check-btn').addEventListener('click', () => {
      if (!set.weight || !set.reps) { toast('Log weight and reps first.', 'warn', 'triangle-exclamation'); return; }
      set.done = !set.done;
      saveState();
      renderSetRows(tableEl, exIdx);
      updateFinishSummary();
      if (set.done) {
        const exDef = dayById(selectedDayId).exercises[exIdx];
        checkPR(exDef, set);
        if (exDef.rest !== '—') startRestForExercise(exDef.rest);
      }
    });
    tableEl.appendChild(row);
  });
}

function checkPR(exDef, set) {
  const w = Number(set.weight), r = Number(set.reps);
  const est = epley1RM(w, r);
  const prev = STATE.prs[exDef.name];
  if (!prev || est > prev.est1rm) {
    STATE.prs[exDef.name] = { weight: w, reps: r, est1rm: est, date: todayISO() };
    saveState();
    if (STATE.settings.notifications.pr) {
      $('#pr-modal-title').textContent = 'New personal record!';
      $('#pr-modal-body').textContent = `${exDef.name} — ${w}kg × ${r} reps (est. 1RM ${fmtNum(est)}kg)`;
      $('#pr-modal').style.display = 'flex';
      browserNotify('New PR 🎉', `${exDef.name}: ${w}kg × ${r}`);
    }
  }
}
$('#pr-modal-close').addEventListener('click', () => $('#pr-modal').style.display = 'none');

function updateFinishSummary() {
  const day = dayById(selectedDayId);
  if (!day || day.type === 'rest') return;
  const session = STATE.activeSession;
  const loggedCount = session.exercises.filter(e => e.sets.some(s => s.done)).length;
  $('#finish-summary').textContent = `${loggedCount} / ${day.exercises.length} exercises logged`;
}

/* -- rest timer -- */
let restInterval = null, restRemaining = 0, restTotal = 90;
$('#rest-toggle-btn').addEventListener('click', () => {
  if (restInterval) { pauseRest(); return; }
  if (restRemaining <= 0) restRemaining = restTotal;
  restInterval = setInterval(tickRest, 1000);
  $('#rest-toggle-btn').innerHTML = '<i class="fa-solid fa-pause"></i> Pause';
});
$('#rest-reset-btn').addEventListener('click', () => { pauseRest(); restRemaining = restTotal; updateRestUI(); });
function pauseRest() { clearInterval(restInterval); restInterval = null; $('#rest-toggle-btn').innerHTML = '<i class="fa-solid fa-play"></i> Start rest'; }
function startRestForExercise(restRangeStr) {
  restTotal = parseRestSeconds(restRangeStr);
  restRemaining = restTotal;
  updateRestUI();
  clearInterval(restInterval);
  restInterval = setInterval(tickRest, 1000);
  $('#rest-toggle-btn').innerHTML = '<i class="fa-solid fa-pause"></i> Pause';
}
function tickRest() {
  restRemaining--;
  updateRestUI();
  if (restRemaining <= 0) {
    pauseRest();
    toast('Rest complete — next set.', 'success', 'bell');
    if (STATE.settings.notifications.rest) browserNotify('Rest finished', 'Time for your next set.');
  }
}
function updateRestUI() {
  $('#rest-timer').textContent = fmtClock(restRemaining);
  const circumference = 119.4;
  const pct = restTotal ? restRemaining / restTotal : 0;
  $('#rest-ring-fg').setAttribute('stroke-dashoffset', String(circumference * (1 - pct)));
}
updateRestUI();

/* -- session elapsed timer -- */
setInterval(() => {
  if (STATE.activeSession && !$('#view-workout').hidden) {
    const el = Math.floor((Date.now() - STATE.activeSession.startedAt) / 1000);
    $('#session-elapsed').textContent = fmtClock(el);
  }
}, 1000);

/* -- finish workout -- */
$('#finish-workout-btn').addEventListener('click', () => {
  const day = dayById(selectedDayId);
  const session = STATE.activeSession;
  if (!session || sessionSetCount({ exercises: session.exercises }) === 0) {
    toast('Log at least one set before finishing.', 'warn', 'triangle-exclamation');
    return;
  }
  const finished = {
    id: uid(), dayId: day.id, dayLabel: day.label, date: todayISO(),
    durationSec: Math.floor((Date.now() - session.startedAt) / 1000),
    exercises: session.exercises.map((e, i) => ({ ...e, sets: e.sets.filter(s => s.done) })).filter(e => e.sets.length),
  };
  STATE.history.push(finished);
  finished.exercises.forEach(e => (e.muscles || []).forEach(m => { STATE.muscleLastTrained[m] = new Date().toISOString(); }));
  if (day.id === currentDay().id) STATE.currentDayIndex = (STATE.currentDayIndex + 1) % PROGRAM.days.length;
  STATE.activeSession = null;
  saveState();
  toast('Workout saved to history.', 'success', 'circle-check');
  if (STATE.settings.notifications.complete) browserNotify('Workout completed', `${day.label} saved — ${fmtNum(sessionVolume(finished))}kg total volume.`);
  showView('dashboard');
});

/* -- warm-up modal -- */
$('#warmup-btn').addEventListener('click', () => {
  const c = $('#warmup-content');
  c.innerHTML = `
    <p style="font-size:12.5px;color:var(--text-dim);margin-bottom:14px;">${PROGRAM.warmup.intro}</p>
    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px;">
      ${PROGRAM.warmup.general.map(g => `<div class="today-item"><i class="fa-solid fa-person-running" style="color:var(--accent);width:20px;"></i><div class="info"><b>${g.name}</b><span>${g.reps}</span></div></div>`).join('')}
    </div>
    <div style="display:flex;flex-direction:column;gap:10px;">
      ${PROGRAM.warmup.protocols.map(p => `<div class="exercise-note" style="border-style:solid;"><b style="display:block;margin-bottom:4px;color:var(--text);">${p.level} — ${p.sets}</b>${p.detail}</div>`).join('')}
    </div>`;
  $('#warmup-modal').style.display = 'flex';
});
$('#warmup-close').addEventListener('click', () => $('#warmup-modal').style.display = 'none');

/* ---------------------------------------------------------------------- *
 *  STATISTICS
 * ---------------------------------------------------------------------- */
let charts = {};
function destroyChart(key) { if (charts[key]) { charts[key].destroy(); delete charts[key]; } }
function chartTextColor() { return getComputedStyle(document.body).getPropertyValue('--text-dim').trim(); }
function chartGridColor() { return getComputedStyle(document.body).getPropertyValue('--border-soft').trim(); }

function renderStatistics() {
  const totalVolume = STATE.history.reduce((a, s) => a + sessionVolume(s), 0);
  const totalSets = STATE.history.reduce((a, s) => a + sessionSetCount(s), 0);
  const avgDur = STATE.history.length ? STATE.history.reduce((a, s) => a + s.durationSec, 0) / STATE.history.length / 60 : 0;
  $('#s-total-volume').textContent = `${fmtNum(totalVolume)} kg`;
  $('#s-total-sets').textContent = totalSets;
  $('#s-avg-duration').textContent = `${Math.round(avgDur)} min`;

  // weekly volume (last 8 weeks)
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const start = new Date(); start.setDate(start.getDate() - i * 7 - start.getDay());
    const end = new Date(start); end.setDate(start.getDate() + 7);
    const vol = STATE.history.filter(s => { const d = new Date(s.date); return d >= start && d < end; }).reduce((a, s) => a + sessionVolume(s), 0);
    weeks.push({ label: `${start.getMonth() + 1}/${start.getDate()}`, vol });
  }
  destroyChart('volume');
  charts.volume = new Chart($('#chart-volume'), {
    type: 'bar',
    data: { labels: weeks.map(w => w.label), datasets: [{ label: 'Volume (kg)', data: weeks.map(w => w.vol), backgroundColor: getComputedStyle(document.body).getPropertyValue('--accent').trim(), borderRadius: 6, maxBarThickness: 34 }] },
    options: baseChartOpts(),
  });

  const muscleTotals = muscleVolumeTotals();
  const entries = Object.entries(muscleTotals).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  destroyChart('split');
  charts.split = new Chart($('#chart-muscle-split'), {
    type: 'doughnut',
    data: {
      labels: entries.length ? entries.map(([k]) => MUSCLES[k].label) : ['No data yet'],
      datasets: [{ data: entries.length ? entries.map(([, v]) => v) : [1], backgroundColor: entries.length ? donutPalette(entries.length) : ['var(--surface-3)'], borderWidth: 0 }],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { color: chartTextColor(), boxWidth: 10, font: { size: 11 } } } } },
  });

  const byType = {};
  STATE.history.forEach(s => { byType[s.dayLabel] = (byType[s.dayLabel] || 0) + sessionSetCount(s); });
  destroyChart('type');
  charts.type = new Chart($('#chart-day-type'), {
    type: 'bar',
    data: { labels: Object.keys(byType).length ? Object.keys(byType) : ['No data yet'], datasets: [{ label: 'Sets', data: Object.keys(byType).length ? Object.values(byType) : [0], backgroundColor: getComputedStyle(document.body).getPropertyValue('--accent-2').trim(), borderRadius: 6, maxBarThickness: 40 }] },
    options: { ...baseChartOpts(), indexAxis: 'y' },
  });
}
function donutPalette(n) {
  const base = ['--accent', '--accent-2', '--gold', '--danger', '--warn'];
  const colors = [];
  for (let i = 0; i < n; i++) colors.push(getComputedStyle(document.body).getPropertyValue(base[i % base.length]).trim());
  return colors;
}
function baseChartOpts() {
  return {
    responsive: true, maintainAspectRatio: false,
    scales: {
      x: { ticks: { color: chartTextColor(), font: { size: 10.5 } }, grid: { color: chartGridColor() } },
      y: { ticks: { color: chartTextColor(), font: { size: 10.5 } }, grid: { color: chartGridColor() }, beginAtZero: true },
    },
    plugins: { legend: { display: false } },
  };
}

/* ---------------------------------------------------------------------- *
 *  HISTORY
 * ---------------------------------------------------------------------- */
function renderHistory() {
  const wrap = $('#history-list');
  wrap.innerHTML = '';
  if (!STATE.history.length) {
    wrap.innerHTML = `<div class="empty-state"><i class="fa-solid fa-box-open"></i><h4>No sessions yet</h4><p>Finish a workout and it'll show up here.</p></div>`;
    return;
  }
  [...STATE.history].reverse().forEach(session => {
    const d = fmtDate(session.date);
    const el = document.createElement('div');
    el.className = 'card history-item';
    el.innerHTML = `
      <div class="history-item-top">
        <div class="left">
          <div class="history-date"><b>${d.day}</b><span>${d.mon}</span></div>
          <div><b style="font-size:14px;">${session.dayLabel}</b><div style="font-size:11.5px;color:var(--text-faint);margin-top:2px;">${sessionSetCount(session)} sets · ${fmtNum(sessionVolume(session))}kg · ${fmtClock(session.durationSec)}</div></div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <button class="btn btn-outline btn-sm del-history" data-id="${session.id}"><i class="fa-solid fa-trash"></i></button>
          <i class="fa-solid fa-chevron-down chev"></i>
        </div>
      </div>
      <div class="history-detail">
        ${session.exercises.map(e => `
          <div style="margin-bottom:10px;">
            <b style="font-size:12.5px;">${e.name}</b>
            ${e.sets.map((s, i) => `<div class="mini-set-row"><span>Set ${i + 1}</span><b>${s.weight}kg × ${s.reps}</b></div>`).join('')}
          </div>`).join('')}
      </div>`;
    el.addEventListener('click', (ev) => { if (ev.target.closest('.del-history')) return; el.classList.toggle('open'); });
    el.querySelector('.del-history').addEventListener('click', () => {
      STATE.history = STATE.history.filter(s => s.id !== session.id);
      saveState(); renderHistory(); toast('Session deleted.', '', 'trash');
    });
    wrap.appendChild(el);
  });
}

/* ---------------------------------------------------------------------- *
 *  PROGRESS
 * ---------------------------------------------------------------------- */
let progressExercise = null;
function renderProgress() {
  const names = uniqueExerciseNames();
  const picker = $('#progress-picker');
  picker.innerHTML = '';
  if (!progressExercise) progressExercise = names[0];
  names.forEach(n => {
    const chip = document.createElement('div');
    chip.className = 'tag-chip' + (n === progressExercise ? ' active' : '');
    chip.textContent = n;
    chip.addEventListener('click', () => { progressExercise = n; renderProgress(); });
    picker.appendChild(chip);
  });

  const points = [];
  STATE.history.forEach(s => s.exercises.forEach(e => {
    if (e.name !== progressExercise) return;
    const best = e.sets.reduce((m, st) => Math.max(m, Number(st.weight) || 0), 0);
    if (best > 0) points.push({ date: s.date, weight: best });
  }));
  points.sort((a, b) => new Date(a.date) - new Date(b.date));

  $('#progress-chart-title').textContent = progressExercise || 'Select an exercise';
  const pr = STATE.prs[progressExercise];
  $('#progress-pr').textContent = pr ? `PR: ${pr.weight}kg × ${pr.reps}` : 'No PR yet';

  destroyChart('progress');
  charts.progress = new Chart($('#chart-progress'), {
    type: 'line',
    data: { labels: points.map(p => fmtDate(p.date).full), datasets: [{ label: 'Working weight (kg)', data: points.map(p => p.weight), borderColor: getComputedStyle(document.body).getPropertyValue('--accent').trim(), backgroundColor: 'transparent', tension: .35, pointRadius: 4, pointBackgroundColor: getComputedStyle(document.body).getPropertyValue('--accent').trim(), borderWidth: 2.5 }] },
    options: baseChartOpts(),
  });

  const tbody = $('#pr-table-body');
  tbody.innerHTML = '';
  const prEntries = Object.entries(STATE.prs).sort((a, b) => b[1].est1rm - a[1].est1rm);
  if (!prEntries.length) { tbody.innerHTML = `<tr><td colspan="5" style="color:var(--text-faint);text-align:center;padding:24px;">No personal records logged yet.</td></tr>`; return; }
  prEntries.forEach(([name, pr]) => {
    tbody.innerHTML += `<tr><td>${name}</td><td class="num">${pr.weight}kg</td><td class="num">${pr.reps}</td><td class="num">${fmtNum(pr.est1rm)}kg</td><td>${fmtDate(pr.date).full}</td></tr>`;
  });
}

/* ---------------------------------------------------------------------- *
 *  MEASUREMENTS
 * ---------------------------------------------------------------------- */
$('#m-date').value = todayISO();
$('#add-measurement-btn').addEventListener('click', () => {
  const date = $('#m-date').value || todayISO();
  const rec = { id: uid(), date, weight: $('#m-weight').value, waist: $('#m-waist').value, chest: $('#m-chest').value, arm: $('#m-arm').value, thigh: $('#m-thigh').value };
  if (!rec.weight && !rec.waist && !rec.chest && !rec.arm && !rec.thigh) { toast('Enter at least one measurement.', 'warn', 'triangle-exclamation'); return; }
  STATE.measurements.push(rec);
  STATE.measurements.sort((a, b) => new Date(a.date) - new Date(b.date));
  saveState();
  ['m-weight', 'm-waist', 'm-chest', 'm-arm', 'm-thigh'].forEach(id => $('#' + id).value = '');
  toast('Measurement logged.', 'success', 'ruler');
  renderMeasurements();
});

function renderMeasurements() {
  const rows = STATE.measurements;
  destroyChart('weight');
  charts.weight = new Chart($('#chart-weight'), {
    type: 'line',
    data: { labels: rows.map(r => fmtDate(r.date).full), datasets: [{ label: 'Weight (kg)', data: rows.map(r => Number(r.weight) || null), borderColor: getComputedStyle(document.body).getPropertyValue('--accent').trim(), tension: .35, pointRadius: 3, borderWidth: 2.5, spanGaps: true }] },
    options: baseChartOpts(),
  });
  destroyChart('measurements');
  const series = ['waist', 'chest', 'arm', 'thigh'];
  const colors = ['--accent-2', '--gold', '--danger', '--warn'];
  charts.measurements = new Chart($('#chart-measurements'), {
    type: 'line',
    data: { labels: rows.map(r => fmtDate(r.date).full), datasets: series.map((k, i) => ({ label: k[0].toUpperCase() + k.slice(1), data: rows.map(r => Number(r[k]) || null), borderColor: getComputedStyle(document.body).getPropertyValue(colors[i]).trim(), tension: .35, pointRadius: 3, borderWidth: 2, spanGaps: true })) },
    options: { ...baseChartOpts(), plugins: { legend: { display: true, position: 'bottom', labels: { color: chartTextColor(), boxWidth: 10, font: { size: 10.5 } } } } },
  });

  const tbody = $('#measure-table-body');
  tbody.innerHTML = '';
  if (!rows.length) { tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-faint);padding:24px;">No measurements logged yet.</td></tr>`; return; }
  [...rows].reverse().forEach(r => {
    tbody.innerHTML += `<tr><td>${fmtDate(r.date).full}</td><td>${r.weight || '—'}</td><td>${r.waist || '—'}</td><td>${r.chest || '—'}</td><td>${r.arm || '—'}</td><td>${r.thigh || '—'}</td>
      <td><button class="btn btn-outline btn-sm del-measure" data-id="${r.id}"><i class="fa-solid fa-trash"></i></button></td></tr>`;
  });
  $$('.del-measure').forEach(btn => btn.addEventListener('click', () => {
    STATE.measurements = STATE.measurements.filter(m => m.id !== btn.dataset.id);
    saveState(); renderMeasurements();
  }));
}

/* ---------------------------------------------------------------------- *
 *  SEARCH
 * ---------------------------------------------------------------------- */
$('#global-search').addEventListener('input', (e) => {
  const q = e.target.value.trim().toLowerCase();
  if (!q) { $('#search-results').hidden = true; showView(lastView); return; }
  const matches = allExercises().filter(ex => ex.name.toLowerCase().includes(q));
  VIEWS.forEach(v => $(`#view-${v}`).hidden = true);
  $('#search-results').hidden = false;
  $('#search-query-label').textContent = `Results for "${e.target.value}"`;
  const list = $('#search-results-list');
  list.innerHTML = matches.length ? '' : `<div class="empty-state"><i class="fa-solid fa-magnifying-glass"></i><h4>No matches</h4><p>Try a different exercise name.</p></div>`;
  matches.forEach(ex => {
    const card = document.createElement('div');
    card.className = 'card exercise-card';
    card.innerHTML = `<div class="exercise-title"><div>
        <h4>${ex.name}</h4><span style="font-size:11.5px;color:var(--text-faint);">${ex.dayLabel}</span>
      </div></div>
      <div class="exercise-meta"><div class="meta-block">Sets<b>${ex.sets}</b></div><div class="meta-block">Reps<b>${ex.reps}</b></div><div class="meta-block">Rest<b>${ex.rest}</b></div></div>
      <div class="muscle-tags">${ex.muscles.map(m => `<span class="pill pill-accent">${MUSCLES[m].label}</span>`).join('')}</div>
      <button class="btn btn-ghost btn-sm" style="margin-top:12px;" data-day="${ex.dayId}"><i class="fa-solid fa-arrow-right"></i> Go to ${ex.dayLabel}</button>`;
    card.querySelector('button').addEventListener('click', () => { $('#global-search').value = ''; selectedDayId = ex.dayId; startOrResumeSession(ex.dayId); showView('workout'); });
    list.appendChild(card);
  });
});
/* ---------------------------------------------------------------------- *
 *  SETTINGS
 * ---------------------------------------------------------------------- */
function applySettings() {
  const s = STATE.settings;
  document.documentElement.setAttribute('data-theme', s.theme);
  document.documentElement.setAttribute('data-accent', s.accent);
  document.documentElement.style.setProperty('--font-scale', s.fontScale);
  document.documentElement.dir = s.lang === 'ar' ? 'rtl' : 'ltr';
  $('#theme-btn i').className = s.theme === 'dark' ? 'fa-solid fa-moon' : 'fa-solid fa-sun';
  $('#lang-label').textContent = s.lang === 'ar' ? 'AR' : 'EN';
  $$('.settings-row [data-theme-opt]').forEach(b => b.classList.toggle('active', b.dataset.themeOpt === s.theme));
  $$('.swatch').forEach(sw => sw.classList.toggle('selected', sw.dataset.accent === s.accent));
  $$('[data-font-opt]').forEach(b => b.classList.toggle('active', Number(b.dataset.fontOpt) === s.fontScale));
  $$('[data-lang-opt]').forEach(b => b.classList.toggle('active', b.dataset.langOpt === s.lang));
  $('#notif-workout').checked = s.notifications.workout;
  $('#notif-water').checked = s.notifications.water;
  $('#notif-rest').checked = s.notifications.rest;
  $('#notif-pr').checked = s.notifications.pr;
  $('#notif-complete').checked = s.notifications.complete;
}
$('#theme-btn').addEventListener('click', () => { STATE.settings.theme = STATE.settings.theme === 'dark' ? 'light' : 'dark'; saveState(); applySettings(); });
$('#lang-btn').addEventListener('click', () => { STATE.settings.lang = STATE.settings.lang === 'en' ? 'ar' : 'en'; saveState(); applySettings(); });
$$('[data-theme-opt]').forEach(b => b.addEventListener('click', () => { STATE.settings.theme = b.dataset.themeOpt; saveState(); applySettings(); }));
$$('.swatch').forEach(sw => sw.addEventListener('click', () => { STATE.settings.accent = sw.dataset.accent; saveState(); applySettings(); paintHeatmap(); }));
$$('[data-font-opt]').forEach(b => b.addEventListener('click', () => { STATE.settings.fontScale = Number(b.dataset.fontOpt); saveState(); applySettings(); }));
$$('[data-lang-opt]').forEach(b => b.addEventListener('click', () => { STATE.settings.lang = b.dataset.langOpt; saveState(); applySettings(); }));
['workout', 'water', 'rest', 'pr', 'complete'].forEach(key => {
  $(`#notif-${key}`).addEventListener('change', (e) => {
    STATE.settings.notifications[key] = e.target.checked;
    saveState();
    if (e.target.checked && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  });
});
$('#notif-btn').addEventListener('click', () => { showView('settings'); toast('Manage notification preferences below.', '', 'bell'); });

/* -- reset -- */
$('#reset-btn').addEventListener('click', () => {
  if (!confirm('This clears every workout, measurement and setting on this device. Continue?')) return;
  localStorage.removeItem(STORAGE_KEY);
  STATE = structuredClone(DEFAULT_STATE);
  saveState();
  applySettings();
  showView('dashboard');
  toast('All data cleared.', '', 'trash');
});

/* ---------------------------------------------------------------------- *
 *  EXPORT / IMPORT
 * ---------------------------------------------------------------------- */
function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
function flattenHistory() {
  const rows = [];
  STATE.history.forEach(s => s.exercises.forEach(e => e.sets.forEach((set, i) => {
    rows.push({ date: s.date, day: s.dayLabel, exercise: e.name, set: i + 1, weight_kg: set.weight, reps: set.reps });
  })));
  return rows;
}
$$('[data-export]').forEach(btn => btn.addEventListener('click', () => {
  const type = btn.dataset.export;
  const stamp = todayISO();
  if (type === 'json') {
    downloadBlob(JSON.stringify(STATE, null, 2), `belghamdi-backup-${stamp}.json`, 'application/json');
  } else if (type === 'csv') {
    const rows = flattenHistory();
    const header = 'date,day,exercise,set,weight_kg,reps';
    const csv = [header, ...rows.map(r => [r.date, `"${r.day}"`, `"${r.exercise}"`, r.set, r.weight_kg, r.reps].join(','))].join('\n');
    downloadBlob(csv, `belghamdi-log-${stamp}.csv`, 'text/csv');
  } else if (type === 'xlsx') {
    if (typeof XLSX === 'undefined') { toast('Excel export library failed to load.', 'warn', 'triangle-exclamation'); return; }
    const rows = flattenHistory();
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Workout Log');
    const wsM = XLSX.utils.json_to_sheet(STATE.measurements);
    XLSX.utils.book_append_sheet(wb, wsM, 'Measurements');
    XLSX.writeFile(wb, `belghamdi-log-${stamp}.xlsx`);
  } else if (type === 'pdf') {
    if (typeof jspdf === 'undefined') { toast('PDF export library failed to load.', 'warn', 'triangle-exclamation'); return; }
    const { jsPDF } = jspdf;
    const doc = new jsPDF();
    doc.setFontSize(16); doc.text('Belghamdi — Training Log', 14, 18);
    doc.setFontSize(9); doc.setTextColor(120);
    doc.text(`Exported ${stamp}`, 14, 24);
    let y = 34;
    doc.setTextColor(20);
    STATE.history.forEach(s => {
      if (y > 270) { doc.addPage(); y = 20; }
      doc.setFontSize(11); doc.text(`${s.date} — ${s.dayLabel}`, 14, y); y += 6;
      doc.setFontSize(9);
      s.exercises.forEach(e => {
        const setsStr = e.sets.map(st => `${st.weight}kg×${st.reps}`).join(', ');
        const line = `${e.name}: ${setsStr}`;
        doc.text(line.length > 95 ? line.slice(0, 95) + '…' : line, 18, y);
        y += 5;
        if (y > 280) { doc.addPage(); y = 20; }
      });
      y += 4;
    });
    if (!STATE.history.length) doc.text('No sessions logged yet.', 14, y);
    doc.save(`belghamdi-log-${stamp}.pdf`);
  }
  toast(`Exported as ${type.toUpperCase()}.`, 'success', 'download');
}));

$('#import-btn').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || typeof data !== 'object') throw new Error('bad shape');
      STATE = deepMerge(structuredClone(DEFAULT_STATE), data);
      saveState();
      applySettings();
      showView('dashboard');
      toast('Backup restored.', 'success', 'circle-check');
    } catch (err) {
      toast('That file could not be read as a backup.', 'warn', 'triangle-exclamation');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});

/* ---------------------------------------------------------------------- *
 *  INIT
 * ---------------------------------------------------------------------- */
function init() {
  applySettings();
  showView('dashboard');
  if (STATE.activeSession) selectedDayId = STATE.activeSession.dayId;
  if ('Notification' in window && Notification.permission === 'granted') $('#notif-dot').style.display = 'none';
}
init();
