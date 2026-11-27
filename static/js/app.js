/* ═══════════════════════════════════════════════════════════════════
   Postmadson — frontend
   Estado, chamadas de API, renderização e polling de progresso.
   ═══════════════════════════════════════════════════════════════════ */
'use strict';

// ---------- helpers ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const fmtCompact = (n) =>
  new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0);

const fmtDuration = (s) => {
  if (s == null) return '';
  const t = Math.round(Number(s));
  const m = Math.floor(t / 60);
  return `${m}:${String(t % 60).padStart(2, '0')}`;
};

const fmtBytes = (b) => {
  if (b == null) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = Number(b), i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v >= 100 || i === 0 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
};

const fmtDateTime = (ts) =>
  ts ? new Date(Number(ts) * 1000).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

const fmtYMD = (iso) => {
  if (!iso) return '';
  const [y, m, d] = String(iso).split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
};

async function api(path, opts) {
  const res = await fetch(path, opts);
  let data = null;
  try { data = await res.json(); } catch { /* corpo vazio */ }
  if (!res.ok) throw new Error((data && data.error) || `Erro inesperado (${res.status})`);
  return data;
}
const postJSON = (path, body) =>
  api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });

// ---------- toast ----------
let toastTimer = null;
function toast(message, isError = false) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.toggle('toast-error', !!isError);
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => { el.hidden = true; }, 350);
  }, 4600);
}

// ---------- estado global ----------
const state = {
  meta: null,
  handle: '',
  videos: [],
  filtered: [],
  selected: new Set(),
  filter: '',
  sort: 'date-desc',
  jobsTimer: null,
  prevDoneCount: 0,
};

const SCAN_LINES = [
  'Conectando ao TikTok…',
  'Lendo o perfil…',
  'Listando vídeos públicos…',
  'Coletando estatísticas…',
  'Montando a galeria…',
];

// ---------- meta & config ----------
async function loadMeta() {
  try {
    state.meta = await api('/api/meta');
    $('#status-ytdlp-ver').textContent = state.meta.ytdlp || 'ausente';
    const ff = state.meta.ffmpeg || {};
    $('#ffmpeg-dot').className = 'dot ' + (ff.available ? 'dot-ok' : 'dot-warn');
    $('#status-ffmpeg-src').textContent = ff.available ? (ff.source === 'embutido' ? 'ok · embutido' : 'ok') : 'ausente';

    const audio = $('#opt-audio');
    if (!ff.available) {
      audio.disabled = true;
      $('#audio-note').textContent = 'ffmpeg não encontrado — MP3 desativado';
    } else {
      $('#audio-note').textContent = ff.source === 'embutido'
        ? 'Pronto: ffmpeg embutido via imageio-ffmpeg'
        : 'Pronto: ffmpeg do sistema';
    }
  } catch {
    $('#status-ytdlp-ver').textContent = 'erro';
  }
}

let diskTimer = null;
async function refreshDiskspace() {
  const path = $('#opt-output').value.trim();
  try {
    const d = await api('/api/diskspace?path=' + encodeURIComponent(path));
    $('#diskspace-line').textContent = `Espaço livre na pasta: ${d.free_gb} GB de ${d.total_gb} GB`;
  } catch {
    $('#diskspace-line').textContent = 'Espaço livre: não foi possível medir este caminho';
  }
}

async function saveConfig(partial) {
  try { await postJSON('/api/config', partial); } catch { /* não fatal */ }
}

async function loadConfig() {
  try {
    const cfg = await api('/api/config');
    $('#opt-output').value = cfg.output_dir || '';
    $('#opt-cookies').value = cfg.cookies_browser || '';
    $('#opt-sleep').value = cfg.sleep_interval ?? 1;
    $('#sleep-value').textContent = `${Number(cfg.sleep_interval ?? 1).toFixed(1)}s`;
    $('#opt-audio').checked = !!cfg.audio_only && !!(state.meta && state.meta.ffmpeg && state.meta.ffmpeg.available);
    if (cfg.scan_limit) $('#opt-limit').value = cfg.scan_limit;
    refreshDiskspace();
  } catch { /* usa defaults */ }
}

// ---------- busca / escaneamento ----------
function setScanningUI(on, rawInput) {
  $('#scan-btn').classList.toggle('is-loading', on);
  $('#scanning').hidden = !on;
  if (on) {
    $('#results').hidden = true;
    $('#empty-state').hidden = true;
    const stripped = String(rawInput || '')
      .replace(/^https?:\/\/(www\.)?tiktok\.com\//i, '')
      .replace(/^@/, '')
      .split(/[/?]/)[0];
    $('#scan-handle').textContent = '@' + (stripped || 'perfil');
    $('#scan-elapsed').textContent = '0.0';
    $('#scan-status-line').textContent = SCAN_LINES[0];
  }
}

async function startScan(rawInput) {
  const input = rawInput.trim();
  if (!input) { toast('Cole a URL do perfil ou o @usuário.', true); return; }

  setScanningUI(true, input);
  try {
    const limit = $('#opt-limit').value.trim();
    const { scan_id } = await postJSON('/api/scan', {
      input,
      limit: limit || null,
      cookies_browser: $('#opt-cookies').value,
    });
    pollScan(scan_id);
  } catch (err) {
    setScanningUI(false);
    toast(err.message, true);
  }
}

function pollScan(scanId) {
  const started = Date.now();
  const timer = setInterval(async () => {
    const elapsed = (Date.now() - started) / 1000;
    $('#scan-elapsed').textContent = elapsed.toFixed(1);
    $('#scan-status-line').textContent = SCAN_LINES[Math.floor(elapsed / 2.4) % SCAN_LINES.length];
    try {
      const scan = await api('/api/scan/' + encodeURIComponent(scanId));
      if (scan.status === 'done') {
        clearInterval(timer);
        setScanningUI(false);
        showResults(scan.result);
      } else if (scan.status === 'error') {
        clearInterval(timer);
        setScanningUI(false);
        toast(scan.error || 'Falha ao escanear o perfil.', true);
      }
    } catch { /* oscilação de rede: continua tentando */ }
  }, 900);
}

function showResults(result) {
  state.handle = result.handle;
  state.videos = result.videos || [];
  state.selected.clear();
  state.filter = '';
  $('#filter-input').value = '';

  $('#res-handle').textContent = result.handle;
  const seed = String(result.uploader || result.handle || 'TT').replace(/[^A-Za-z0-9]/g, '');
  $('#res-avatar').textContent = (seed.slice(0, 2) || 'TT').toUpperCase();
  $('#res-count').textContent = fmtCompact(result.video_count);
  $('#res-views').textContent = fmtCompact(result.total_views);

  $('#results').hidden = false;
  if (!state.videos.length) {
    $('#empty-state').hidden = false;
    $('#results').hidden = true;
    return;
  }
  applyFilterSort();
  const top = $('#results').getBoundingClientRect().top + window.scrollY - 76;
  window.scrollTo({ top, behavior: 'smooth' });
}

// ---------- grid filtrado / ordenado ----------
function applyFilterSort() {
  let vids = [...state.videos];
  const q = state.filter.trim().toLowerCase();
  if (q) vids = vids.filter((v) => String(v.title || '').toLowerCase().includes(q));
  switch (state.sort) {
    case 'date-asc': vids.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0)); break;
    case 'views-desc': vids.sort((a, b) => b.views - a.views); break;
    case 'likes-desc': vids.sort((a, b) => b.likes - a.likes); break;
    case 'duration-desc': vids.sort((a, b) => (b.duration || 0) - (a.duration || 0)); break;
    default: vids.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  }
  state.filtered = vids;
  renderGrid();
}

function fallbackThumb() {
  const div = document.createElement('div');
  div.className = 'vc-fallback';
  div.innerHTML =
    '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M10.2 9.6v4.8l4-2.4-4-2.4Z" fill="currentColor" stroke="none"/></svg>' +
    '<span>SEM THUMB</span>';
  return div;
}

const EYE_SVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3.1"/></svg>';
const CHECK_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

function buildCard(v) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'video-card' + (state.selected.has(v.id) ? ' selected' : '');
  card.setAttribute('role', 'listitem');
  card.setAttribute('aria-pressed', String(state.selected.has(v.id)));
  card.dataset.id = v.id;
  card.title = v.title || v.id;

  // thumb
  if (v.thumbnail) {
    const img = document.createElement('img');
    img.className = 'vc-thumb';
    img.src = v.thumbnail;
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => { if (img.parentNode) img.replaceWith(fallbackThumb()); });
    card.appendChild(img);
  } else {
    card.appendChild(fallbackThumb());
  }

  const shade = document.createElement('div');
  shade.className = 'vc-shade';
  card.appendChild(shade);

  if (v.duration != null) {
    const badge = document.createElement('span');
    badge.className = 'vc-badge vc-duration';
    badge.textContent = fmtDuration(v.duration);
    card.appendChild(badge);
  }

  const views = document.createElement('span');
  views.className = 'vc-badge vc-views';
  views.innerHTML = EYE_SVG + esc(fmtCompact(v.views));
  card.appendChild(views);

  const check = document.createElement('span');
  check.className = 'vc-check';
  check.innerHTML = CHECK_SVG;
  card.appendChild(check);

  const info = document.createElement('span');
  info.className = 'vc-info';
  const title = document.createElement('span');
  title.className = 'vc-title';
  title.textContent = v.title || '(sem título)';
  info.appendChild(title);
  if (v.date) {
    const date = document.createElement('span');
    date.className = 'vc-date';
    date.textContent = fmtYMD(v.date);
    info.appendChild(date);
  }
  card.appendChild(info);

  card.addEventListener('click', () => {
    if (state.selected.has(v.id)) state.selected.delete(v.id); else state.selected.add(v.id);
    card.classList.toggle('selected', state.selected.has(v.id));
    card.setAttribute('aria-pressed', String(state.selected.has(v.id)));
    syncSelectionUI();
  });
  return card;
}

function renderGrid() {
  const grid = $('#video-grid');
  grid.innerHTML = '';
  $('#grid-empty').hidden = state.filtered.length !== 0;
  const frag = document.createDocumentFragment();
  for (const v of state.filtered) frag.appendChild(buildCard(v));
  grid.appendChild(frag);
  syncSelectionUI();
}

function syncSelectionUI() {
  const n = state.selected.size;
  $('#sel-count').textContent = n;
  $('#sel-count-label').textContent = n;
  $('#sel-download-count').textContent = n;
  $('#selection-bar').hidden = n === 0;

  const visible = state.filtered;
  const visibleSelected = visible.filter((v) => state.selected.has(v.id)).length;
  const box = $('#select-all');
  box.checked = visible.length > 0 && visibleSelected === visible.length;
  box.indeterminate = visibleSelected > 0 && visibleSelected < visible.length;
}

// ---------- downloads: enfileirar ----------
async function enqueueSelected() {
  const vids = state.videos.filter((v) => state.selected.has(v.id));
  if (!vids.length) return;
  const btn = $('#sel-download-btn');
  btn.disabled = true;
  try {
    const res = await postJSON('/api/enqueue', {
      videos: vids.map((v) => ({ id: v.id, title: v.title, thumbnail: v.thumbnail, duration: v.duration })),
      handle: '@' + state.handle,
      output_dir: $('#opt-output').value.trim(),
      cookies_browser: $('#opt-cookies').value,
      sleep_interval: parseFloat($('#opt-sleep').value || '1'),
      audio_only: $('#opt-audio').checked,
    });
    toast(`${res.queued} vídeo(s) na fila — acompanhe em “Fila de downloads”.`);
    state.selected.clear();
    renderGrid();
    startJobsPolling();
    $('#sec-fila').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    toast(err.message, true);
  } finally {
    btn.disabled = false;
  }
}

// ---------- fila: render + polling ----------
const JOB_STATUS = {
  done: { label: 'Concluído', cls: 'done' },
  downloading: { label: 'Baixando', cls: 'downloading' },
  queued: { label: 'Na fila', cls: 'queued' },
  error: { label: 'Erro', cls: 'error' },
  cancelled: { label: 'Cancelado', cls: 'cancelled' },
};

function jobThumbCell(job) {
  if (job.thumbnail) {
    return `<img class="job-thumb" src="${esc(job.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer" />`;
  }
  return `<span class="job-thumb" style="display:flex;align-items:center;justify-content:center;color:#5c6274"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10.2 9.6v4.8l4-2.4-4-2.4Z" fill="currentColor" stroke="none"/></svg></span>`;
}

function jobMetaLine(job) {
  const chip = JOB_STATUS[job.status] || JOB_STATUS.queued;
  let detail = '';
  if (job.status === 'downloading') {
    const pct = (job.progress || 0).toFixed(0);
    detail = `<span>${pct}%</span>${job.speed ? `<span>${esc(job.speed)}</span>` : ''}${job.eta ? `<span>ETA ${esc(job.eta)}</span>` : ''}`;
  } else if (job.status === 'done') {
    detail = `<span>${fmtBytes(job.size_bytes)}</span>${job.filename ? `<span class="mono" style="overflow:hidden;text-overflow:ellipsis;max-width:38vw;white-space:nowrap">${esc(job.filename)}</span>` : ''}`;
  } else if (job.status === 'error') {
    detail = `<span class="err" title="${esc(job.error || '')}">${esc(job.error || 'erro')}</span>`;
  } else if (job.status === 'queued') {
    detail = '<span>aguardando worker…</span>';
  } else if (job.status === 'cancelled') {
    detail = '<span>cancelado pelo usuário</span>';
  }
  return `<span class="job-chip ${chip.cls}">${chip.label}</span>${detail}`;
}

function renderJobs(jobs) {
  const list = $('#jobs-list');
  const total = jobs.length;
  const done = jobs.filter((j) => j.status === 'done').length;
  $('#fila-total').textContent = total;
  $('#fila-done').textContent = done;
  $('#jobs-empty').hidden = total !== 0;

  const overall = $('#overall-wrap');
  if (total > 0) {
    overall.hidden = false;
    const pct = jobs.reduce((acc, j) => acc + (j.progress || 0), 0) / total;
    $('#overall-fill').style.width = `${pct.toFixed(1)}%`;
    $('#overall-pct').textContent = `${pct.toFixed(0)}%`;
    const remaining = jobs.filter((j) => j.status === 'downloading' || j.status === 'queued').length;
    const errors = jobs.filter((j) => j.status === 'error').length;
    $('#overall-meta').textContent = remaining > 0
      ? `${remaining} restante(s)${errors ? ` · ${errors} com erro` : ''}`
      : (errors ? `Concluído com ${errors} erro(s)` : 'Concluído');
  } else {
    overall.hidden = true;
  }

  list.innerHTML = jobs.map((job) => `
    <li class="job-row status-${esc(job.status)}" data-id="${esc(job.id)}">
      ${jobThumbCell(job)}
      <div class="job-body">
        <span class="job-title" title="${esc(job.title)}">${esc(job.title)}</span>
        <div class="job-track"><div class="job-fill" style="width:${Math.min(100, Math.max(0, job.progress || 0)).toFixed(1)}%"></div></div>
        <div class="job-meta">${jobMetaLine(job)}</div>
      </div>
      <div class="job-side">
        ${job.status === 'downloading' || job.status === 'queued'
          ? `<button class="job-icon-btn danger" data-action="cancel" data-id="${esc(job.id)}" title="Cancelar" aria-label="Cancelar download">
               <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>
             </button>`
          : ''}
        ${job.status === 'done' && job.filepath
          ? `<button class="job-icon-btn" data-action="reveal" data-id="${esc(job.id)}" title="Abrir pasta do arquivo" aria-label="Abrir pasta do arquivo">
               <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4l2 2.4h7A2.5 2.5 0 0 1 21 9.9v8.6a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5v-11Z"/></svg>
             </button>`
          : ''}
      </div>
    </li>`).join('');

  // thumbnails quebradas viram placeholder
  list.querySelectorAll('img.job-thumb').forEach((img) => {
    img.addEventListener('error', () => {
      const span = document.createElement('span');
      span.className = 'job-thumb';
      span.style.cssText = 'display:flex;align-items:center;justify-content:center;color:#5c6274';
      span.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10.2 9.6v4.8l4-2.4-4-2.4Z" fill="currentColor" stroke="none"/></svg>';
      img.replaceWith(span);
    }, { once: true });
  });

  // guardar filepaths para a ação "reveal"
  list.dataset.payload = JSON.stringify(jobs.filter((j) => j.filepath).map((j) => [j.id, j.filepath]));

  const badge = $('#nav-fila-badge');
  const active = jobs.filter((j) => j.status === 'downloading' || j.status === 'queued').length;
  badge.hidden = active === 0;
  badge.textContent = active;

  if (done > state.prevDoneCount) {
    state.prevDoneCount = done;
    loadHistory();
  }
}

async function pollJobs() {
  try {
    const { jobs } = await api('/api/jobs');
    renderJobs(jobs);
    const anyActive = jobs.some((j) => j.status === 'downloading' || j.status === 'queued');
    if (state.jobsTimer && !anyActive) {
      clearInterval(state.jobsTimer);
      state.jobsTimer = null;
    }
  } catch { /* servidor temporariamente fora: tenta de novo */ }
}

function startJobsPolling() {
  clearInterval(state.jobsTimer);
  pollJobs();
  state.jobsTimer = setInterval(pollJobs, 800);
}

// ---------- histórico ----------
async function loadHistory() {
  try {
    const { history } = await api('/api/history');
    $('#hist-count').textContent = history.length;
    $('#history-empty').hidden = history.length !== 0;
    $('#history-list').innerHTML = history.slice(0, 60).map((h) => `
      <li class="history-row">
        <span class="history-name" title="${esc(h.filepath || h.filename || '')}">
          ${h.audio_only
            ? '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v12.5"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="15.5" r="2.5"/></svg>'
            : '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10.2 9.6v4.8l4-2.4-4-2.4Z"/></svg>'}
          <span>${esc(h.filename || `${h.handle || 'tiktok'}_${h.video_id}`)}</span>
        </span>
        <span class="history-size">${fmtBytes(h.size_bytes)}</span>
        <span class="history-date">${fmtDateTime(h.finished_at)}</span>
        <button class="job-icon-btn" data-action="reveal" data-path="${esc(h.filepath || '')}" title="Abrir pasta" aria-label="Abrir pasta">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4l2 2.4h7A2.5 2.5 0 0 1 21 9.9v8.6a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5v-11Z"/></svg>
        </button>
      </li>`).join('');
  } catch { /* histórico indisponível */ }
}

// ---------- botão de confirmação em 2 cliques ----------
function armButton(btn, armedLabel, fn) {
  const original = btn.textContent;
  let armed = false, timer = null;
  btn.addEventListener('click', async () => {
    if (!armed) {
      armed = true;
      btn.textContent = armedLabel;
      btn.classList.add('is-armed');
      timer = setTimeout(() => { armed = false; btn.textContent = original; btn.classList.remove('is-armed'); }, 3200);
      return;
    }
    clearTimeout(timer);
    armed = false;
    btn.textContent = original;
    btn.classList.remove('is-armed');
    await fn();
  });
}

// ---------- wiring ----------
$('#scan-form').addEventListener('submit', (e) => {
  e.preventDefault();
  startScan($('#profile-input').value);
});

$('#paste-btn').addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      $('#profile-input').value = text.trim();
      $('#profile-input').focus();
    }
  } catch {
    toast('Sem permissão de leitura — cole com Ctrl+V.', true);
  }
});

$$('.chip[data-handle]').forEach((chip) => {
  chip.addEventListener('click', () => {
    $('#profile-input').value = chip.dataset.handle;
    startScan(chip.dataset.handle);
  });
});

$('#advanced-toggle').addEventListener('click', () => {
  const panel = $('#advanced-panel');
  const expanded = $('#advanced-toggle').getAttribute('aria-expanded') === 'true';
  $('#advanced-toggle').setAttribute('aria-expanded', String(!expanded));
  panel.hidden = expanded;
});

$('#opt-output').addEventListener('input', () => {
  clearTimeout(diskTimer);
  diskTimer = setTimeout(refreshDiskspace, 550);
});
$('#opt-sleep').addEventListener('input', () => {
  $('#sleep-value').textContent = `${Number($('#opt-sleep').value).toFixed(1)}s`;
});
$('#opt-sleep').addEventListener('change', () => saveConfig({ sleep_interval: parseFloat($('#opt-sleep').value) }));
$('#opt-cookies').addEventListener('change', () => saveConfig({ cookies_browser: $('#opt-cookies').value }));
$('#opt-audio').addEventListener('change', () => saveConfig({ audio_only: $('#opt-audio').checked }));
$('#opt-limit').addEventListener('change', () => saveConfig({ scan_limit: $('#opt-limit').value.trim() || null }));

$('#browse-btn').addEventListener('click', async () => {
  try {
    const res = await postJSON('/api/browse', {});
    if (res.cancelled) return;
    if (res.path) {
      $('#opt-output').value = res.path;
      saveConfig({ output_dir: res.path });
      refreshDiskspace();
    }
  } catch (err) {
    toast(err.message, true);
  }
});

$('#filter-input').addEventListener('input', (e) => {
  state.filter = e.target.value;
  applyFilterSort();
});
$('#sort-select').addEventListener('change', (e) => {
  state.sort = e.target.value;
  applyFilterSort();
});
$('#select-all').addEventListener('change', (e) => {
  const check = e.target.checked;
  for (const v of state.filtered) {
    if (check) state.selected.add(v.id); else state.selected.delete(v.id);
  }
  renderGrid();
});
$('#sel-clear-btn').addEventListener('click', () => {
  state.selected.clear();
  renderGrid();
});
$('#sel-download-btn').addEventListener('click', enqueueSelected);

$('#jobs-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'cancel') {
    await postJSON('/api/jobs/cancel', { id: btn.dataset.id });
    pollJobs();
  } else if (action === 'reveal') {
    const pairs = JSON.parse($('#jobs-list').dataset.payload || '[]');
    const hit = pairs.find(([id]) => id === btn.dataset.id);
    if (hit) await postJSON('/api/open_folder', { path: hit[1] });
  }
});

$('#history-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action="reveal"]');
  if (!btn) return;
  const path = btn.dataset.path;
  if (path) {
    try { await postJSON('/api/open_folder', { path }); }
    catch (err) { toast(err.message, true); }
  }
});

$('#open-folder-btn').addEventListener('click', async () => {
  try { await postJSON('/api/open_folder', {}); }
  catch (err) { toast(err.message, true); }
});
$('#res-open-folder').addEventListener('click', async () => {
  try { await postJSON('/api/open_folder', {}); }
  catch (err) { toast(err.message, true); }
});

armButton($('#cancel-all-btn'), 'Confirmar cancelamento?', async () => {
  const res = await postJSON('/api/jobs/cancel_all', {});
  toast(`${res.cancelled} job(s) cancelados.`);
  pollJobs();
});
armButton($('#clear-finished-btn'), 'Confirmar limpeza?', async () => {
  await postJSON('/api/jobs/clear_finished', {});
  pollJobs();
});
armButton($('#clear-history-btn'), 'Confirmar exclusão?', async () => {
  await api('/api/history', { method: 'DELETE' });
  state.prevDoneCount = 0;
  loadHistory();
  toast('Histórico apagado.');
});

document.addEventListener('keydown', (e) => {
  const tag = document.activeElement && document.activeElement.tagName;
  if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(tag || '')) {
    e.preventDefault();
    $('#filter-input').focus();
  }
});

// ---------- boot ----------
loadMeta();
loadConfig();
loadHistory();
startJobsPolling();
