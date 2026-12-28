import { LOCATIONS, REFERENCE_LOCATION } from './locations.js';
import {
  computeLocationSnapshot,
  getLocalParts,
  resolveLocalDateTime,
} from './timezone.js';

const state = {
  mode: 'live', // 'live' | 'convert'
  selectedLocationId: REFERENCE_LOCATION.id,
  selectedDate: '',
  selectedTime: '',
  selectedOccurrenceIndex: 0,
  conversionResult: null,
  activeUtcMs: Date.now(),
};

const els = {
  liveBadge: document.getElementById('header-mode-badge'),
  headerResetBtn: document.getElementById('header-reset-btn'),
  citySelect: document.getElementById('converter-city'),
  dateInput: document.getElementById('converter-date'),
  timeInput: document.getElementById('converter-time'),
  resetBtn: document.getElementById('converter-reset-btn'),
  modeBanner: document.getElementById('conversion-banner'),
  modeBannerText: document.getElementById('conversion-banner-text'),
  bannerResetBtn: document.getElementById('banner-reset-btn'),
  edgeAlert: document.getElementById('edge-case-alert'),
  pinnedGrid: document.getElementById('pinned-grid'),
  otherGrid: document.getElementById('other-grid'),
  cardsSection: document.getElementById('clocks-section'),
};

const cardRefs = new Map();
let tickTimerId = null;

function getLocationById(id) {
  return LOCATIONS.find((loc) => loc.id === id) || REFERENCE_LOCATION;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function createWorkIcon(isWorking) {
  if (isWorking) {
    return `<svg class="badge-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4.5" width="12" height="9" rx="1.6"/><path d="M5.5 4.5V3.2A1.2 1.2 0 0 1 6.7 2h2.6a1.2 1.2 0 0 1 1.2 1.2v1.3"/><path d="M2 8.5h12"/></svg>`;
  }
  return `<svg class="badge-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 10.2A5.2 5.2 0 0 1 5.8 3.5a5.2 5.2 0 1 0 6.7 6.7Z"/></svg>`;
}

function createDstIcon(code) {
  if (code === 'dst') {
    return `<svg class="meta-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="2.8"/><path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1"/></svg>`;
  }
  if (code === 'standard') {
    return `<svg class="meta-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M8 2v12M2.8 5l10.4 6M13.2 5L2.8 11"/></svg>`;
  }
  return `<svg class="meta-icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 8h11"/><circle cx="8" cy="8" r="2.2" fill="currentColor" stroke="none"/></svg>`;
}

function buildCityOptions() {
  const fragment = document.createDocumentFragment();
  for (const loc of LOCATIONS) {
    const opt = document.createElement('option');
    opt.value = loc.id;
    const roleSuffix = loc.badge ? ` · ${loc.badge}` : '';
    opt.textContent = `${loc.nameZh} ${loc.nameEn}${roleSuffix}`;
    fragment.appendChild(opt);
  }
  els.citySelect.innerHTML = '';
  els.citySelect.appendChild(fragment);
  els.citySelect.value = state.selectedLocationId;
}

function createCardElement(location) {
  const article = document.createElement('article');
  article.className = `clock-card${location.isPinned ? ' clock-card--pinned' : ''}${location.isReference ? ' clock-card--reference' : ''}`;
  article.dataset.locationId = location.id;

  const badgeHtml = location.badge
    ? `<span class="role-tag${location.isReference ? ' role-tag--home' : ' role-tag--hq'}">${escapeHtml(location.badge)}</span>`
    : '';

  article.innerHTML = `
    <div class="card-top">
      <div class="city-heading">
        <div class="city-title-row">
          <h3 class="city-zh">${escapeHtml(location.nameZh)}</h3>
          ${badgeHtml}
        </div>
        <div class="city-en-row">
          <span class="city-en">${escapeHtml(location.nameEn)}</span>
          <span class="city-tz" title="IANA 时区">${escapeHtml(location.timeZone)}</span>
        </div>
      </div>
      <div class="work-badge" data-role="work-badge"></div>
    </div>

    <div class="time-row">
      <time class="clock-time" data-role="time">--:--:--</time>
      <span class="day-diff-badge" data-role="day-diff" hidden></span>
    </div>

    <div class="date-meta-row">
      <span class="date-text" data-role="date">---- -- --</span>
      <span class="meta-sep" aria-hidden="true">·</span>
      <span class="diff-text" data-role="diff">--</span>
      <span class="meta-sep" aria-hidden="true">·</span>
      <span class="utc-text" data-role="utc">UTC</span>
      <span class="dst-pill" data-role="dst"></span>
    </div>

    <div class="card-footer">
      <div class="dst-next" data-role="next-dst"></div>
      <button type="button" class="set-base-btn" data-action="set-base" data-location-id="${escapeHtml(location.id)}" title="以该城市为基准换算时间">
        设为基准
      </button>
    </div>
  `;

  const refs = {
    card: article,
    workBadge: article.querySelector('[data-role="work-badge"]'),
    time: article.querySelector('[data-role="time"]'),
    dayDiff: article.querySelector('[data-role="day-diff"]'),
    date: article.querySelector('[data-role="date"]'),
    diff: article.querySelector('[data-role="diff"]'),
    utc: article.querySelector('[data-role="utc"]'),
    dst: article.querySelector('[data-role="dst"]'),
    nextDst: article.querySelector('[data-role="next-dst"]'),
  };
  cardRefs.set(location.id, refs);
  return article;
}

function buildCards() {
  els.pinnedGrid.innerHTML = '';
  els.otherGrid.innerHTML = '';

  const pinnedFrag = document.createDocumentFragment();
  const otherFrag = document.createDocumentFragment();

  for (const loc of LOCATIONS) {
    const el = createCardElement(loc);
    if (loc.isPinned) {
      pinnedFrag.appendChild(el);
    } else {
      otherFrag.appendChild(el);
    }
  }

  els.pinnedGrid.appendChild(pinnedFrag);
  els.otherGrid.appendChild(otherFrag);
}

function syncConverterInputsToInstant(utcMs) {
  const loc = getLocationById(state.selectedLocationId);
  const parts = getLocalParts(loc.timeZone, utcMs);
  state.selectedDate = parts.dateStr;
  state.selectedTime = parts.hmStr;
  els.dateInput.value = state.selectedDate;
  els.timeInput.value = state.selectedTime;
}

function updateModeChrome() {
  const isConvert = state.mode === 'convert';
  const loc = getLocationById(state.selectedLocationId);

  document.body.classList.toggle('is-converting', isConvert);

  if (isConvert) {
    els.liveBadge.className = 'mode-pill mode-pill--convert';
    els.liveBadge.innerHTML = `<span class="mode-dot mode-dot--convert" aria-hidden="true"></span><span>换算模式 · 非当前时间</span>`;
    els.headerResetBtn.hidden = false;
    els.resetBtn.disabled = false;
    els.resetBtn.classList.add('btn-primary--active');

    els.modeBanner.hidden = false;
    const isInvalid = state.conversionResult && state.conversionResult.status === 'nonexistent';
    if (isInvalid) {
      els.modeBannerText.textContent = `当前处于时间换算模式（非实时时间）：所选「${loc.nameZh} ${loc.nameEn}」${state.selectedDate} ${state.selectedTime} 因夏令时切换不存在，请调整时间。`;
    } else {
      let extra = '';
      if (state.conversionResult && state.conversionResult.status === 'ambiguous') {
        const chosen = state.conversionResult.matches[state.selectedOccurrenceIndex];
        if (chosen) {
          extra = `（${chosen.occurrenceLabel}）`;
        }
      }
      els.modeBannerText.textContent = `当前显示的是换算结果，并非实时时间 · 基准：${loc.nameZh} ${loc.nameEn} ${state.selectedDate} ${state.selectedTime}${extra}`;
    }
  } else {
    els.liveBadge.className = 'mode-pill mode-pill--live';
    els.liveBadge.innerHTML = `<span class="mode-dot mode-dot--live" aria-hidden="true"></span><span>实时同步 · 每秒更新</span>`;
    els.headerResetBtn.hidden = true;
    els.resetBtn.disabled = true;
    els.resetBtn.classList.remove('btn-primary--active');
    els.modeBanner.hidden = true;
  }
}

function renderEdgeCaseAlert() {
  if (state.mode !== 'convert' || !state.conversionResult || state.conversionResult.status === 'unique') {
    els.edgeAlert.hidden = true;
    els.edgeAlert.innerHTML = '';
    els.cardsSection.classList.remove('clocks-section--paused');
    return;
  }

  const loc = getLocationById(state.selectedLocationId);
  const res = state.conversionResult;

  if (res.status === 'nonexistent') {
    els.cardsSection.classList.add('clocks-section--paused');
    const tr = res.transition;
    const detail = tr
      ? `当地于 ${tr.localDate} ${tr.localTime} 开始夏令时，时钟直接${tr.shiftLabel}至 ${tr.afterLocalTime}，该时间段被跳过。`
      : '该当地时间处于夏令时开始跳过区间内。';
    const buttonsHtml = (res.suggestions || [])
      .map(
        (s) =>
          `<button type="button" class="edge-action-btn" data-suggest-date="${escapeHtml(s.dateStr)}" data-suggest-time="${escapeHtml(s.hmStr)}">${escapeHtml(s.label)}</button>`
      )
      .join('');

    els.edgeAlert.hidden = false;
    els.edgeAlert.className = 'edge-alert edge-alert--error';
    els.edgeAlert.innerHTML = `
      <div class="edge-alert-title">所选当地时间不存在（夏令时跳过）</div>
      <p class="edge-alert-desc">
        <strong>${escapeHtml(loc.nameZh)} ${escapeHtml(loc.nameEn)}</strong> 的
        <code>${escapeHtml(state.selectedDate)} ${escapeHtml(state.selectedTime)}</code> 不存在。${escapeHtml(detail)}
      </p>
      <div class="edge-alert-actions">${buttonsHtml}</div>
    `;
    return;
  }

  if (res.status === 'ambiguous') {
    els.cardsSection.classList.remove('clocks-section--paused');
    const optionsHtml = res.matches
      .map((m, idx) => {
        const checked = idx === state.selectedOccurrenceIndex;
        return `
          <label class="ambiguous-option${checked ? ' is-selected' : ''}">
            <input type="radio" name="dst-occurrence" value="${idx}" ${checked ? 'checked' : ''} />
            <span>${escapeHtml(m.occurrenceLabel)}</span>
          </label>
        `;
      })
      .join('');

    els.edgeAlert.hidden = false;
    els.edgeAlert.className = 'edge-alert edge-alert--warn';
    els.edgeAlert.innerHTML = `
      <div class="edge-alert-title">所选当地时间出现两次（夏令时结束回拨）</div>
      <p class="edge-alert-desc">
        <strong>${escapeHtml(loc.nameZh)} ${escapeHtml(loc.nameEn)}</strong> 在
        <code>${escapeHtml(state.selectedDate)} ${escapeHtml(state.selectedTime)}</code> 因夏令时结束时钟拨慢 1 小时而重复出现，请选择您要换算的那一次：
      </p>
      <div class="ambiguous-choices" role="radiogroup" aria-label="选择重复出现的时间">
        ${optionsHtml}
      </div>
    `;
  }
}

function renderClocks(utcMs) {
  const isConvert = state.mode === 'convert';
  const refTz = REFERENCE_LOCATION.timeZone;

  for (const loc of LOCATIONS) {
    const refs = cardRefs.get(loc.id);
    if (!refs) continue;

    const snap = computeLocationSnapshot(loc, utcMs, refTz);

    // Highlight active converter source card
    const isSource = isConvert && loc.id === state.selectedLocationId;
    refs.card.classList.toggle('clock-card--source', isSource);
    refs.card.classList.toggle('clock-card--working', snap.work.isWorking);

    // Work badge (text + icon + border style, never color alone)
    refs.workBadge.className = `work-badge ${
      snap.work.isWorking ? 'work-badge--working' : 'work-badge--off'
    }`;
    refs.workBadge.innerHTML = `${createWorkIcon(snap.work.isWorking)}<span>${escapeHtml(
      snap.work.label
    )}</span>`;

    // 24-hour clock
    refs.time.textContent = isConvert ? snap.local.hmStr : snap.local.timeStr;
    refs.time.setAttribute('datetime', `${snap.local.dateStr}T${snap.local.timeStr}`);

    // Day diff vs Beijing
    if (snap.dayDiff.diffDays !== 0) {
      refs.dayDiff.hidden = false;
      refs.dayDiff.className = `day-diff-badge ${
        snap.dayDiff.diffDays < 0 ? 'day-diff-badge--prev' : 'day-diff-badge--next'
      }`;
      const arrow = snap.dayDiff.diffDays < 0 ? '← ' : '';
      const suffix = snap.dayDiff.diffDays > 0 ? ' →' : '';
      refs.dayDiff.textContent = `${arrow}${snap.dayDiff.label}${suffix}`;
    } else {
      refs.dayDiff.hidden = true;
      refs.dayDiff.textContent = '';
    }

    // Date & weekday
    refs.date.textContent = `${snap.local.dateStr} ${snap.local.weekdayZh}`;

    // Offset vs Beijing
    refs.diff.textContent = snap.location.isReference
      ? '基准时区'
      : `${snap.diffInfo.short} (${snap.diffInfo.numeric})`;

    // UTC offset
    refs.utc.textContent = snap.utcOffsetLabel;

    // DST status
    refs.dst.className = `dst-pill dst-pill--${snap.dst.code}`;
    refs.dst.innerHTML = `${createDstIcon(snap.dst.code)}<span>${escapeHtml(snap.dst.label)}</span>`;

    // Next DST transition
    if (snap.nextTransition) {
      const tr = snap.nextTransition;
      const prefix = isConvert ? '此后下次切换' : '下次切换';
      const afterDiffText = snap.location.isReference
        ? tr.newUtcOffset
        : `切换后与北京时差：${tr.newDiffLabel} (${tr.newDiffNumeric})`;
      refs.nextDst.className = 'dst-next';
      refs.nextDst.innerHTML = `
        <span class="dst-next-main">
          <strong>${prefix}：</strong>${escapeHtml(tr.localDate)} ${escapeHtml(tr.localTime)}
          <span class="dst-dir dst-dir--${tr.direction}">${escapeHtml(tr.shiftLabel)}</span>
          <span class="dst-jump">(${escapeHtml(tr.localTime)} → ${escapeHtml(tr.afterLocalTime)})</span>
        </span>
        <span class="dst-next-after">${escapeHtml(afterDiffText)}</span>
      `;
    } else {
      refs.nextDst.className = 'dst-next dst-next--none';
      refs.nextDst.innerHTML = `
        <span class="dst-next-main"><strong>不实行夏令时</strong></span>
        <span class="dst-next-after">全年保持 ${escapeHtml(snap.utcOffsetLabel)}</span>
      `;
    }
  }
}

function applyConversion() {
  const dateVal = els.dateInput.value;
  const timeVal = els.timeInput.value;
  if (!dateVal || !timeVal) return;

  const [y, m, d] = dateVal.split('-').map(Number);
  const [hh, mm] = timeVal.split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return;

  state.mode = 'convert';
  state.selectedLocationId = els.citySelect.value;
  state.selectedDate = dateVal;
  state.selectedTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

  const loc = getLocationById(state.selectedLocationId);
  const result = resolveLocalDateTime(loc.timeZone, y, m, d, hh, mm, 0);
  state.conversionResult = result;

  if (result.status === 'unique') {
    state.selectedOccurrenceIndex = 0;
    state.activeUtcMs = result.matches[0].utcMs;
  } else if (result.status === 'ambiguous') {
    if (state.selectedOccurrenceIndex >= result.matches.length) {
      state.selectedOccurrenceIndex = 0;
    }
    state.activeUtcMs = result.matches[state.selectedOccurrenceIndex].utcMs;
  }

  stopLiveTick();
  updateModeChrome();
  renderEdgeCaseAlert();

  if (result.status !== 'nonexistent') {
    renderClocks(state.activeUtcMs);
  }
}

function stopLiveTick() {
  if (tickTimerId !== null) {
    clearTimeout(tickTimerId);
    tickTimerId = null;
  }
}

function scheduleNextTick() {
  stopLiveTick();
  if (state.mode !== 'live') return;
  const now = Date.now();
  const delay = 1000 - (now % 1000) + 15;
  tickTimerId = setTimeout(() => {
    if (state.mode !== 'live') return;
    state.activeUtcMs = Date.now();
    renderClocks(state.activeUtcMs);
    scheduleNextTick();
  }, delay);
}

function returnToLive() {
  state.mode = 'live';
  state.conversionResult = null;
  state.selectedOccurrenceIndex = 0;
  state.activeUtcMs = Date.now();

  syncConverterInputsToInstant(state.activeUtcMs);
  updateModeChrome();
  renderEdgeCaseAlert();
  renderClocks(state.activeUtcMs);
  scheduleNextTick();
}

function bindEvents() {
  els.citySelect.addEventListener('change', () => {
    state.selectedLocationId = els.citySelect.value;
    state.selectedOccurrenceIndex = 0;
    if (state.mode === 'live') {
      // 在实时模式下切换城市，先同步该城市当前日期时间，方便用户直接修改
      syncConverterInputsToInstant(Date.now());
    } else {
      applyConversion();
    }
  });

  els.dateInput.addEventListener('change', () => {
    state.selectedOccurrenceIndex = 0;
    applyConversion();
  });

  els.timeInput.addEventListener('change', () => {
    state.selectedOccurrenceIndex = 0;
    applyConversion();
  });

  els.timeInput.addEventListener('input', () => {
    if (els.dateInput.value && els.timeInput.value && els.timeInput.value.length >= 5) {
      state.selectedOccurrenceIndex = 0;
      applyConversion();
    }
  });

  els.resetBtn.addEventListener('click', returnToLive);
  els.headerResetBtn.addEventListener('click', returnToLive);
  els.bannerResetBtn.addEventListener('click', returnToLive);

  els.edgeAlert.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-suggest-date]');
    if (!btn) return;
    els.dateInput.value = btn.dataset.suggestDate;
    els.timeInput.value = btn.dataset.suggestTime;
    state.selectedOccurrenceIndex = 0;
    applyConversion();
  });

  els.edgeAlert.addEventListener('change', (e) => {
    if (e.target && e.target.name === 'dst-occurrence') {
      state.selectedOccurrenceIndex = Number(e.target.value) || 0;
      applyConversion();
    }
  });

  els.cardsSection.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="set-base"]');
    if (!btn) return;
    const locId = btn.dataset.locationId;
    state.selectedLocationId = locId;
    els.citySelect.value = locId;
    state.selectedOccurrenceIndex = 0;

    if (state.mode === 'live') {
      syncConverterInputsToInstant(Date.now());
      els.timeInput.focus();
    } else {
      syncConverterInputsToInstant(state.activeUtcMs);
      applyConversion();
    }
    els.citySelect.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.mode === 'live') {
      state.activeUtcMs = Date.now();
      renderClocks(state.activeUtcMs);
      scheduleNextTick();
    }
  });
}

function init() {
  buildCityOptions();
  buildCards();
  bindEvents();
  returnToLive();
}

init();
