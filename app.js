(function () {
  'use strict';

  var STORAGE_KEY = 'atb-day-tracker-v4';
  var DRUG_OPTIONS = [
    'Ampicillin 1 g inj.', 'Ceftazidime 1 g inj.', 'Cefazolin 1 g inj.', 'Ceftriaxone 1 g inj.',
    'Cloxacillin 1 g inj.', 'Metronidazole 500 mg inj.', 'Cefotaxime 1 g inj.', 'Meropenem 1 g inj.',
    'Piperacillin/Tazobactam 1 g inj.', 'Clindamycin 600 mg inj.', 'Benzathine penicillin G 1.2 mU inj.',
    'Gentamycin inj. 80 mg./2 mL amp.', 'Azithromycin 250 mg. tab', 'Levofloxacin 500 mg. tab'
  ];
  var MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

  function presets() {
    return [
      { freq: 'Q4H', variants: ['02-06-10-14-18-22'] },
      { freq: 'Q6H', variants: ['6-12-18-24'] },
      { freq: 'Q8H', variants: ['2-10-18', '6-14-22'] },
      { freq: 'Q12H', variants: ['2-14', '6-18', '10-22', '12-24'] },
      { freq: 'Q24H', variants: ['2', '6', '10', '12', '14', '18', '22', '24'] }
    ];
  }

  function pad(x) { return String(x).padStart(2, '0'); }

  function isoDaysAgo(n) {
    var d = new Date();
    d.setDate(d.getDate() - n);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }

  function thaiDate(iso, withWeekday) {
    var parts = iso.split('-').map(Number);
    var y = parts[0], m = parts[1], d = parts[2];
    var dt = new Date(y, m - 1, d);
    var wd = withWeekday ? WEEKDAYS[dt.getDay()] + ' ' : '';
    return wd + d + ' ' + MONTHS[m - 1] + ' ' + ((y + 543) % 100);
  }

  function parseRounds(rounds) {
    return String(rounds).split(/[-,\s]+/).map(function (x) { return x.trim(); }).filter(Boolean)
      .map(Number).filter(function (n) { return !isNaN(n); }).sort(function (a, b) { return a - b; });
  }

  function dayNum(startIso) {
    var parts = startIso.split('-').map(Number);
    var start = new Date(parts[0], parts[1] - 1, parts[2]);
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.floor((today - start) / 86400000) + 1;
  }

  // Last dose: start day at startRound, total doses = days * roundsPerDay
  function endInfo(med) {
    var rounds = parseRounds(med.rounds);
    if (!rounds.length) return null;
    var k = rounds.indexOf(Number(med.startRound));
    if (k < 0) k = 0;
    var n = rounds.length;
    var total = (Number(med.days) || 7) * n;
    var lastIdx = k + total - 1;
    var daysAdvance = Math.floor(lastIdx / n);
    var lastRound = rounds[lastIdx % n];
    var parts = med.start.split('-').map(Number);
    var end = new Date(parts[0], parts[1] - 1, parts[2]);
    end.setDate(end.getDate() + daysAdvance);
    var off = end.getTimezoneOffset();
    end.setMinutes(end.getMinutes() - off);
    var endIso = end.toISOString().slice(0, 10);
    return { endIso: endIso, lastRound: lastRound, totalDoses: total };
  }

  function freqLabel(rounds) {
    var p = presets().find(function (x) { return x.variants.indexOf(rounds) >= 0; });
    if (p) return p.freq;
    var n = parseRounds(rounds).length;
    return n > 1 ? (n + ' รอบ/วัน') : 'วันละครั้ง';
  }

  function loadSaved() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && Array.isArray(saved.meds)) return saved.meds;
    } catch (e) {}
    return null;
  }

  function persist(meds) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ meds: meds })); } catch (e) {}
  }

  // ---- State ----

  var savedMeds = loadSaved();
  var state = {
    meds: savedMeds || [
      { id: 1, name: 'Ceftriaxone 2 g IV', start: isoDaysAgo(3), rounds: '10', startRound: '10', days: 7 },
      { id: 2, name: 'Meropenem 1 g IV', start: isoDaysAgo(0), rounds: '2-10-18', startRound: '10', days: 14 }
    ],
    fDrug: '',
    fDrugOther: '',
    fStart: isoDaysAgo(0),
    fDays: 7,
    fRounds: '',
    fStartRound: '',
    fPresetFreq: '',
    formError: ''
  };

  function setState(patch) {
    Object.assign(state, patch);
    render();
  }

  // ---- DOM refs ----

  var els = {
    todayLabel: document.getElementById('today-label'),
    fDrug: document.getElementById('f-drug'),
    otherDrugWrap: document.getElementById('other-drug-wrap'),
    fDrugOther: document.getElementById('f-drug-other'),
    fStart: document.getElementById('f-start'),
    fDays: document.getElementById('f-days'),
    presetGrid: document.getElementById('preset-grid'),
    variantBox: document.getElementById('variant-box'),
    startRoundSection: document.getElementById('start-round-section'),
    startRoundRow: document.getElementById('start-round-row'),
    previewBox: document.getElementById('preview-box'),
    errorBox: document.getElementById('error-box'),
    addBtn: document.getElementById('add-btn'),
    emptyState: document.getElementById('empty-state'),
    medList: document.getElementById('med-list')
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---- Actions ----

  function onPickPreset(p) {
    if (p.variants.length === 1) {
      var rs = parseRounds(p.variants[0]);
      setState({ fPresetFreq: p.freq, fRounds: p.variants[0], fStartRound: rs.length === 1 ? String(rs[0]) : '', formError: '' });
    } else {
      setState({ fPresetFreq: p.freq, fRounds: '', fStartRound: '', formError: '' });
    }
  }

  function onPickVariant(v) {
    var rs = parseRounds(v);
    setState({ fRounds: v, fStartRound: rs.length === 1 ? String(rs[0]) : '', formError: '' });
  }

  function onPickStartRound(r) {
    setState({ fStartRound: String(r), formError: '' });
  }

  function onRemoveMed(id) {
    var next = state.meds.filter(function (x) { return x.id !== id; });
    setState({ meds: next });
    persist(next);
  }

  function onAdd() {
    var s = state;
    var drugName = s.fDrug === '__other__' ? s.fDrugOther.trim() : s.fDrug.trim();
    if (!drugName) { setState({ formError: 'กรุณาเลือกหรือพิมพ์ชื่อยา' }); return; }
    var rs = parseRounds(s.fRounds);
    if (!rs.length) { setState({ formError: 'กรุณาเลือกรอบเวลาบริหารยา' }); return; }
    var sr = s.fStartRound !== '' ? s.fStartRound : String(rs[0]);
    var next = [{
      id: Date.now(), name: drugName, start: s.fStart,
      rounds: s.fRounds.trim(), startRound: sr, days: Number(s.fDays) || 7
    }].concat(s.meds);
    setState({
      meds: next, fDrug: '', fDrugOther: '', fRounds: '', fStartRound: '',
      fPresetFreq: '', fDays: 7, fStart: isoDaysAgo(0), formError: ''
    });
    persist(next);
  }

  // ---- Render ----

  function render() {
    var s = state;
    var now = new Date();

    els.todayLabel.textContent = 'วันนี้ ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + ' ' + ((now.getFullYear() + 543) % 100);

    // Form fields
    els.fDrug.value = s.fDrug;
    var isOtherDrug = s.fDrug === '__other__';
    els.otherDrugWrap.hidden = !isOtherDrug;
    if (els.fDrugOther.value !== s.fDrugOther) els.fDrugOther.value = s.fDrugOther;
    if (els.fStart.value !== s.fStart) els.fStart.value = s.fStart;
    if (String(els.fDays.value) !== String(s.fDays)) els.fDays.value = s.fDays;

    // Preset grid
    var pList = presets();
    els.presetGrid.innerHTML = pList.map(function (p) {
      var active = s.fPresetFreq === p.freq;
      var times = p.variants.length > 1 ? ((active && s.fRounds) ? s.fRounds : ('มี ' + p.variants.length + ' ชุดเวลา')) : p.variants[0];
      return '<button type="button" class="preset-btn' + (active ? ' active' : '') + '" data-action="preset" data-freq="' + esc(p.freq) + '">' +
        '<span class="freq">' + esc(p.freq) + '</span><span class="sub">' + esc(times) + '</span></button>';
    }).join('');

    // Variant box
    var activePreset = pList.find(function (x) { return x.freq === s.fPresetFreq; });
    var hasVariantChoices = !!(activePreset && activePreset.variants.length > 1);
    els.variantBox.hidden = !hasVariantChoices;
    if (hasVariantChoices) {
      var variantBtns = activePreset.variants.map(function (v) {
        var active = s.fRounds === v;
        return '<button type="button" class="variant-btn' + (active ? ' active' : '') + '" data-action="variant" data-value="' + esc(v) + '">' + esc(v) + '</button>';
      }).join('');
      els.variantBox.innerHTML = '<span class="variant-label">เลือกรอบเวลา ' + esc(s.fPresetFreq) + '</span><div class="chip-row">' + variantBtns + '</div>';
    } else {
      els.variantBox.innerHTML = '';
    }

    // Start round choices
    var formRounds = parseRounds(s.fRounds);
    var hasStartRoundChoices = formRounds.length > 1;
    els.startRoundSection.hidden = !hasStartRoundChoices;
    if (hasStartRoundChoices) {
      els.startRoundRow.innerHTML = formRounds.map(function (r) {
        var active = String(s.fStartRound) === String(r);
        return '<button type="button" class="start-round-btn' + (active ? ' active' : '') + '" data-action="start-round" data-value="' + esc(r) + '">' + esc(pad(r)) + ' น.</button>';
      }).join('');
    } else {
      els.startRoundRow.innerHTML = '';
    }

    // Preview
    var previewText = '';
    if (formRounds.length && s.fStart && s.fStartRound !== '') {
      var info = endInfo({ start: s.fStart, rounds: s.fRounds, startRound: s.fStartRound, days: s.fDays });
      if (info) {
        previewText = 'ครบ ' + (Number(s.fDays) || 7) + ' วัน · ' + info.totalDoses + ' dose → dose สุดท้าย ' + thaiDate(info.endIso, true) + ' รอบ ' + pad(info.lastRound) + ' น.';
      }
    }
    els.previewBox.hidden = !previewText;
    els.previewBox.textContent = previewText;

    // Error
    els.errorBox.hidden = !s.formError;
    els.errorBox.textContent = s.formError || '';

    // Med list
    els.emptyState.hidden = s.meds.length !== 0;
    els.medList.innerHTML = s.meds.map(function (m) {
      var dn = dayNum(m.start);
      var days = Number(m.days) || 7;
      var info = endInfo(m);
      var done = dn > days;
      var isLastDay = dn === days;

      var dayText = dn < 1 ? '—' : (done ? '✓' : (dn + '/' + days));
      var dayCaption = done ? 'ครบแล้ว' : 'DAY';
      var startLabel = thaiDate(m.start, false);
      var startRoundLabel = pad(m.startRound);
      var freq = freqLabel(m.rounds);
      var roundChips = parseRounds(m.rounds).map(pad);
      var endPrefix = done
        ? ('ครบคอร์สแล้ว · ' + days + ' วัน · ' + (info ? info.totalDoses : '-') + ' dose')
        : (isLastDay ? '⚠ วันนี้วันสุดท้าย — dose สุดท้าย' : ('รวม ' + days + ' วัน · ' + (info ? info.totalDoses : '-') + ' dose · dose สุดท้าย'));
      var endText = info ? (thaiDate(info.endIso, true) + ' รอบ ' + pad(info.lastRound) + ' น.') : '—';

      var cardClass = 'med-card' + (done ? ' done' : '');
      var endBarClass = 'med-end-bar' + (done ? ' done' : (isLastDay ? ' last-day' : ''));

      return '' +
        '<div class="' + cardClass + '">' +
          '<div class="med-card-top">' +
            '<div class="day-badge"><div class="day-text">' + esc(dayText) + '</div><div class="day-caption">' + esc(dayCaption) + '</div></div>' +
            '<div class="med-info">' +
              '<div class="med-name">' + esc(m.name) + '</div>' +
              '<div class="med-meta">เริ่ม ' + esc(startLabel) + ' รอบ ' + esc(startRoundLabel) + ' น. · ' + esc(freq) + '</div>' +
              '<div class="round-chips">' + roundChips.map(function (rc) { return '<span class="round-chip">' + esc(rc) + ' น.</span>'; }).join('') + '</div>' +
            '</div>' +
            '<button type="button" class="remove-btn" aria-label="ลบยา" data-action="remove" data-id="' + esc(m.id) + '">✕</button>' +
          '</div>' +
          '<div class="' + endBarClass + '"><span class="end-prefix">' + esc(endPrefix) + '</span><span class="end-text">' + esc(endText) + '</span></div>' +
        '</div>';
    }).join('');
  }

  // ---- Event wiring ----

  var form = document.getElementById('med-form');
  var app = document.getElementById('app');

  function handleFieldChange(e) {
    var name = e.target.name;
    if (!name) return;
    var patch = {};
    patch[name] = e.target.value;
    patch.formError = '';
    setState(patch);
  }

  form.addEventListener('input', handleFieldChange);
  form.addEventListener('change', handleFieldChange);

  app.addEventListener('click', function (e) {
    var target = e.target.closest('[data-action]');
    if (!target) return;
    var action = target.getAttribute('data-action');
    if (action === 'preset') {
      var p = presets().find(function (x) { return x.freq === target.getAttribute('data-freq'); });
      if (p) onPickPreset(p);
    } else if (action === 'variant') {
      onPickVariant(target.getAttribute('data-value'));
    } else if (action === 'start-round') {
      onPickStartRound(target.getAttribute('data-value'));
    } else if (action === 'remove') {
      onRemoveMed(Number(target.getAttribute('data-id')));
    }
  });

  els.addBtn.addEventListener('click', onAdd);

  render();

  // ---- PWA service worker ----

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./service-worker.js').catch(function () {});
    });
  }
})();
