/**
 * app.js — контролер інтерфейсу: зчитує параметри, запускає розв'язувачі,
 * оновлює таблиці та перемальовує графіки й анімації.
 *
 * Потік даних:
 *   параметри (n, d, ε, maxIter, джерело) → LinearSystem → solveAll() → state.results
 *   → картки «Система» / «Результати» + полотно (сцени зі scenes.js).
 * Будь-яка зміна параметра одразу перераховує систему, тому перемикання
 * між n = 5/10/20 і методами дає миттєве порівняння.
 */

document.addEventListener('DOMContentLoaded', () => {
  const $ = id => document.getElementById(id);

  // ---------- Стан застосунку ----------
  const state = {
    source: 'variant',          // 'variant' | 'custom'
    n: 5,
    d: 1,
    eps: DEFAULT_EPS,
    maxIter: DEFAULT_MAX_ITER,
    methods: [...METHOD_IDS],   // методи, що показуються на графіках
    view: 'convergence',        // 'convergence' | 'solution' | 'animation'
    solutionMode: 'values',     // 'values' | 'error'
    compareD: false,            // накласти на графік збіжності розрахунок з іншим d
    customSystem: null,
    system: null,
    dominance: null,
    results: null,
    comparison: null,
    anim: null                  // {method, frames} для Гаусса або {method, result, indices} для ітераційних
  };

  const chart = new ChartRenderer($('chart-canvas'), 'dark');
  const matrixView = new MatrixRenderer(chart);
  const animCtrl = new AnimationController({
    onFrame: () => {
      if (state.view === 'animation') render(); // на інших вкладках анімація йде «у фоні»
      updateAnimStatus();
    },
    onStateChange: () => updateAnimStatus()
  });

  // =====================================================================
  // Обчислення
  // =====================================================================

  function currentSystem() {
    return state.source === 'variant' ? LinearSystem.fromVariant(state.n, state.d) : state.customSystem;
  }

  /** Повний перерахунок поточної системи всіма методами. */
  function recompute() {
    resetAnimation();
    const system = currentSystem();
    state.system = system;
    if (!system) {
      state.results = null;
      state.dominance = null;
      updateSystemCard();
      updateResultsTable();
      showMessage('info', 'Введіть систему в поле вище, оберіть приклад або відкрийте файл і натисніть «Застосувати».');
      render();
      return;
    }
    state.dominance = system.diagonalDominance();
    state.results = solveAll(system, { eps: state.eps, maxIter: state.maxIter, measure: true });
    updateSystemCard();
    updateResultsTable();
    updateMessages();
    highlightComparison();
    render();
  }

  /** Порівняльна таблиця для n = 5, 10, 20 і d = 1; 0,1. */
  function recomputeComparison() {
    const tbody = $('comparison-table').querySelector('tbody');
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center">Обчислення…</td></tr>';
    // setTimeout — щоб браузер встиг показати «Обчислення…» до тривалих замірів часу.
    setTimeout(() => {
      state.comparison = runComparison(SYSTEM_SIZES, D_VALUES, { eps: state.eps, maxIter: state.maxIter, measure: true });
      renderComparison();
      document.body.dataset.ready = '1'; // ознака для автоматичних знімків екрана
    }, 30);
  }

  // =====================================================================
  // Відображення
  // =====================================================================

  function layoutCanvas() {
    const box = $('canvas-box');
    chart.resize(box.clientWidth, box.clientHeight);
  }

  /** Малює поточний режим перегляду на заданому рендерері (екран або PNG-експорт). */
  function drawView(target, view) {
    const sys = state.system;
    if (!sys || !state.results) {
      target.text('Немає даних для відображення', target.width / 2, target.height / 2,
        { align: 'center', color: target.theme.text, size: 15 });
      return;
    }
    const sizeLabel = sys.source === 'variant' ? `n = ${sys.n}, d = ${String(sys.d).replace('.', ',')}` : sys.label;

    if (view === 'convergence') {
      const overlay = compareOverlay();
      drawConvergenceScene(target, {
        results: state.results, methods: state.methods, overlay,
        mainSuffix: overlay ? ` (d = ${String(sys.d).replace('.', ',')})` : '',
        title: overlay
          ? `Збіжність Якобі та Зейделя: n = ${sys.n}, d = ${String(sys.d).replace('.', ',')} і d = ${String(overlay.d).replace('.', ',')} (ε = ${state.eps})`
          : `Збіжність Якобі та Зейделя (${sizeLabel}, ε = ${state.eps})`
      });
    } else if (view === 'solution') {
      drawSolutionScene(target, {
        system: sys, results: state.results, methods: state.methods, mode: state.solutionMode,
        title: state.solutionMode === 'error'
          ? `Похибка компонент |xᵢ − x*ᵢ| (${sizeLabel})`
          : `Компоненти розв'язку xᵢ (${sizeLabel})`
      });
    } else {
      const mv = target === chart ? matrixView : new MatrixRenderer(target);
      const anim = state.anim;
      if (!anim) {
        // Попередній перегляд: початкова розширена матриця.
        mv.draw({ phase: 'init', M: sys.A.map((row, i) => [...row, sys.b[i]]) });
      } else if (anim.method === 'gauss') {
        mv.draw(anim.frames[animCtrl.index]);
      } else {
        drawIterationScene(target, { system: sys, result: anim.result, k: anim.indices[animCtrl.index] });
      }
    }
  }

  /** Результати для іншого d (1 ↔ 0,1) — для режиму «Порівняти d». Кешуються за ключем n|d|ε. */
  let overlayCache = { key: null, value: null };
  function compareOverlay() {
    if (!state.compareD || state.source !== 'variant' || !state.system) return null;
    const d2 = state.d === 1 ? 0.1 : 1;
    const key = `${state.n}|${d2}|${state.eps}|${state.maxIter}`;
    if (overlayCache.key !== key) {
      const sys2 = LinearSystem.fromVariant(state.n, d2);
      overlayCache = {
        key,
        value: {
          d: d2,
          suffix: ` (d = ${String(d2).replace('.', ',')})`,
          results: solveAll(sys2, { eps: state.eps, maxIter: state.maxIter, measure: false })
        }
      };
    }
    return overlayCache.value;
  }

  function render() {
    chart.clear();
    drawView(chart, state.view);
  }

  function setView(view) {
    state.view = view;
    document.querySelectorAll('#view-tabs .btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    $('solution-mode').classList.toggle('hidden', view !== 'solution');
    $('btn-compare-d').classList.toggle('hidden', view !== 'convergence' || state.source !== 'variant');
    hideTooltip();
    render();
  }

  function updateSystemCard() {
    const sys = state.system;
    if (!sys) {
      $('system-label').textContent = '—';
      $('dominance-info').innerHTML = '';
      return;
    }
    $('system-label').textContent = sys.label;
    const dd = state.dominance;
    const g = state.results && state.results.gauss;
    const qText = Number.isFinite(dd.q) ? dd.q.toFixed(4) : '∞';
    let html = dd.strict
      ? `<span class="ok">✔ Строга діагональна перевага</span>: q = ${qText} &lt; 1 — Якобі та Зейдель гарантовано збігаються.`
      : `<span class="bad">⚠ Немає строгої діагональної переваги</span> (порушено в рядках ${dd.violations.slice(0, 12).map(i => i + 1).join(', ')}${dd.violations.length > 12 ? '…' : ''}; q = ${qText}). Збіжність Якобі та Зейделя не гарантована.`;
    if (g && g.status === 'ok') {
      html += `<br>det A = ${g.det.toExponential(4)}; перестановок рядків у Гауссі: ${g.swaps}.`;
    }
    $('dominance-info').innerHTML = html;
  }

  function updateResultsTable() {
    const tbody = $('results-table').querySelector('tbody');
    tbody.innerHTML = '';
    if (!state.results) return;
    for (const m of METHOD_IDS) {
      const r = state.results[m];
      const bad = !['ok', 'converged'].includes(r.status);
      const tr = document.createElement('tr');
      if (bad) tr.classList.add('status-bad');
      tr.title = r.message || STATUS_LABELS[r.status];
      tr.innerHTML = `<td>${METHOD_NAMES[m]}${bad ? ' ⚠' : ''}</td>` +
        `<td>${r.iterations ?? '—'}</td>` +
        `<td>${fmtExp(r.residual)}</td>` +
        `<td>${fmtExp(r.error)}</td>` +
        `<td>${fmtTime(r.timeMs)}</td>`;
      tbody.appendChild(tr);
    }
  }

  /** Попередження та помилки: вироджена матриця, відсутність переваги, розбіжність. */
  function updateMessages() {
    const parts = [];
    let level = 'warning';
    const res = state.results;
    if (res.gauss.status === 'singular') {
      level = 'error';
      parts.push(`<b>Метод Гаусса:</b> ${res.gauss.message}`);
    }
    if (!state.dominance.strict) {
      parts.push('<b>Немає строгої діагональної переваги.</b> Умова |aᵢᵢ| &gt; Σ|aᵢⱼ| порушена, тому збіжність методів Якобі та Зейделя не гарантована: перевіряйте результат за нев\'язкою.');
    }
    for (const m of ['jacobi', 'seidel']) {
      const r = res[m];
      if (r.status === 'diverged') parts.push(`<b>${METHOD_NAMES[m]}:</b> ітерації розбігаються (зупинено на k = ${r.iterations}).`);
      if (r.status === 'max_iter') parts.push(`<b>${METHOD_NAMES[m]}:</b> точність ε не досягнута за ${r.iterations} ітерацій.`);
      if (r.status === 'error') {
        level = 'error';
        parts.push(`<b>${METHOD_NAMES[m]}:</b> ${r.message}`);
      }
    }
    if (parts.length) showMessage(level, parts.join('<br>'));
    else hideMessage();
  }

  function showMessage(level, html) {
    const el = $('message');
    el.className = `message ${level}`;
    el.innerHTML = html;
  }

  function hideMessage() {
    $('message').className = 'message hidden';
  }

  function renderComparison() {
    const tbody = $('comparison-table').querySelector('tbody');
    tbody.innerHTML = '';
    let prevKey = null;
    for (const r of state.comparison) {
      const key = `${r.d}|${r.n}`;
      const tr = document.createElement('tr');
      tr.dataset.n = r.n;
      tr.dataset.d = r.d;
      if (key !== prevKey) tr.classList.add('group-start');
      const bad = !['ok', 'converged'].includes(r.status);
      tr.innerHTML = `<td>${String(r.d).replace('.', ',')}</td><td>${r.n}</td><td>${r.q.toFixed(4)}</td>` +
        `<td>${METHOD_NAMES[r.method]}</td><td>${r.iterations ?? '—'}</td>` +
        `<td>${fmtExp(r.residual)}</td><td>${fmtExp(r.error)}</td><td>${fmtTime(r.timeMs)}</td>` +
        `<td class="${bad ? 'status-bad' : ''}">${STATUS_LABELS[r.status]}</td>`;
      tbody.appendChild(tr);
      prevKey = key;
    }
    highlightComparison();
  }

  function highlightComparison() {
    document.querySelectorAll('#comparison-table tbody tr').forEach(tr => {
      const cur = state.source === 'variant' && Number(tr.dataset.n) === state.n && Number(tr.dataset.d) === state.d;
      tr.classList.toggle('current', cur);
    });
  }

  // =====================================================================
  // Анімація
  // =====================================================================

  /** Готує кадри анімації для методу і (за замовчуванням) запускає її. */
  function startAnimation(method, autoplay = true) {
    const sys = state.system;
    if (!sys) return;
    animCtrl.stop();
    state.anim = null;

    if (method === 'gauss') {
      const init = { phase: 'init', M: sys.A.map((row, i) => [...row, sys.b[i]]) };
      let frames;
      try {
        const res = new GaussSolver({ trace: true }).solve(sys);
        const last = res.frames[res.frames.length - 1];
        frames = [init, ...res.frames, { phase: 'done', M: last.M, x: res.x, residual: sys.residualNorm(res.x) }];
      } catch (e) {
        if (!(e instanceof SingularMatrixError)) throw e;
        frames = [init, ...(e.frames || [])]; // анімація до кроку, де виявлено виродженість
      }
      state.anim = { method, frames };
      animCtrl.load(frames.length);
    } else {
      const res = runMethod(sys, method, {
        eps: state.eps, maxIter: state.maxIter, measure: false, recordIterates: Math.min(state.maxIter, 20000)
      });
      if (!res.iterates) {
        showMessage('error', `<b>${METHOD_NAMES[method]}:</b> ${res.message}`);
        return;
      }
      state.anim = { method, result: res, indices: iterationFrameIndices(res.iterations) };
      animCtrl.load(state.anim.indices.length);
    }
    setView('animation');
    if (autoplay) animCtrl.play();
    updateAnimStatus();
  }

  function resetAnimation() {
    animCtrl.stop();
    state.anim = null;
    updateAnimStatus();
  }

  function updateAnimStatus() {
    const status = $('anim-status');
    const progress = $('anim-progress');
    ['gauss', 'jacobi', 'seidel'].forEach(m => {
      $(`btn-anim-${m}`).classList.toggle('running', !!state.anim && state.anim.method === m && animCtrl.playing);
    });
    if (!state.anim || !animCtrl.loaded) {
      status.textContent = 'Оберіть метод і натисніть ▶';
      progress.textContent = '';
      return;
    }
    const i = animCtrl.index;
    progress.textContent = `кадр ${i + 1} / ${animCtrl.count}${animCtrl.playing ? '' : ' (пауза)'}`;
    if (state.anim.method === 'gauss') {
      status.textContent = MatrixRenderer.describe(state.anim.frames[i], state.system.n);
    } else {
      const r = state.anim.result;
      const k = state.anim.indices[i];
      status.textContent = `${METHOD_NAMES[r.method]}: k = ${k} з ${r.iterations}, ‖Ax − b‖₂ = ${r.residuals[k].toExponential(3)}` +
        (i === animCtrl.count - 1 ? ` — ${STATUS_LABELS[r.status]}` : '');
    }
  }

  // =====================================================================
  // Підказки (tooltip) і експорт
  // =====================================================================

  function hideTooltip() {
    $('tooltip').classList.add('hidden');
  }

  $('chart-canvas').addEventListener('mousemove', e => {
    const rect = e.target.getBoundingClientRect();
    const hit = chart.findNearest(e.clientX - rect.left, e.clientY - rect.top, 10);
    const tip = $('tooltip');
    if (!hit) return hideTooltip();
    tip.textContent = hit.text;
    tip.classList.remove('hidden');
    const left = Math.min(hit.sx + 14, chart.width - tip.offsetWidth - 4);
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(4, hit.sy - 34)}px`;
  });
  $('chart-canvas').addEventListener('mouseleave', hideTooltip);

  function download(filename, blobOrText, type = 'text/plain;charset=utf-8') {
    const blob = blobOrText instanceof Blob ? blobOrText : new Blob([blobOrText], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
  }

  /** Експорт поточного графіка у PNG у світлій темі (зручно вставляти у звіт). */
  $('btn-export-png').addEventListener('click', () => {
    const off = document.createElement('canvas');
    const exportChart = new ChartRenderer(off, 'light');
    exportChart.resize(1200, state.view === 'animation' ? 720 : 620, 2);
    exportChart.clear();
    drawView(exportChart, state.view);
    const sys = state.system;
    const suffix = sys && sys.source === 'variant' ? `n${sys.n}_d${sys.d}` : 'custom';
    off.toBlob(blob => download(`lab2_${state.view}_${suffix}.png`, blob), 'image/png');
  });

  $('btn-export-csv').addEventListener('click', () => {
    if (!state.comparison) return;
    download('lab2_comparison.csv', '﻿' + comparisonToCSV(state.comparison), 'text/csv;charset=utf-8');
  });

  // =====================================================================
  // Обробники елементів керування
  // =====================================================================

  function setActive(groupId, attr, value) {
    document.querySelectorAll(`#${groupId} .btn`).forEach(b => b.classList.toggle('active', b.dataset[attr] === String(value)));
  }

  function setSource(source) {
    state.source = source;
    setActive('source-toggle', 'source', source);
    $('editor-panel').classList.toggle('hidden', source !== 'custom');
    document.querySelectorAll('.variant-only').forEach(el => el.classList.toggle('hidden', source !== 'variant'));
    if (source === 'custom' && !state.customSystem) {
      if (!$('system-text').value.trim()) $('system-text').value = EXAMPLES.dominant4.text;
      applyEditor(false);
    }
    recompute();
    setView(state.view); // оновлює видимість кнопок, залежних від джерела
  }

  /** Розбирає текст редактора; при помилці показує повідомлення і повертає false. */
  function applyEditor(doRecompute = true) {
    try {
      state.customSystem = parseSystemText($('system-text').value);
      if (doRecompute) recompute();
      return true;
    } catch (e) {
      state.customSystem = null;
      showMessage('error', `<b>Помилка введення:</b> ${e.message}`);
      return false;
    }
  }

  function setD(d) {
    state.d = d;
    $('d-input').value = d;
    setActive('d-toggle', 'd', d);
    recompute();
  }

  document.querySelectorAll('#source-toggle .btn').forEach(btn =>
    btn.addEventListener('click', () => setSource(btn.dataset.source)));

  document.querySelectorAll('#size-toggle .btn').forEach(btn =>
    btn.addEventListener('click', () => {
      state.n = Number(btn.dataset.n);
      setActive('size-toggle', 'n', state.n);
      recompute();
    }));

  document.querySelectorAll('#d-toggle .btn').forEach(btn =>
    btn.addEventListener('click', () => setD(Number(btn.dataset.d))));

  $('d-input').addEventListener('change', e => {
    const v = Number(String(e.target.value).replace(',', '.'));
    if (Number.isFinite(v)) setD(v);
  });

  $('eps-input').addEventListener('change', e => {
    const v = Number(String(e.target.value).replace(',', '.'));
    const ok = v > 0 && v < 1;
    e.target.classList.toggle('invalid', !ok);
    if (!ok) return showMessage('error', 'Точність ε має бути числом з інтервалу (0; 1), наприклад 1e-10.');
    state.eps = v;
    recompute();
    recomputeComparison();
  });

  $('maxiter-input').addEventListener('change', e => {
    let v = Math.round(Number(e.target.value));
    if (!Number.isFinite(v) || v < MIN_MAX_ITER) {
      v = MIN_MAX_ITER;
      e.target.value = v;
    }
    state.maxIter = Math.min(v, 10000000);
    recompute();
    recomputeComparison();
  });

  document.querySelectorAll('#method-toggle .btn').forEach(btn =>
    btn.addEventListener('click', () => {
      const m = btn.dataset.method;
      const active = state.methods.includes(m);
      if (active && state.methods.length === 1) return; // хоча б один метод лишається
      state.methods = active ? state.methods.filter(x => x !== m) : METHOD_IDS.filter(x => x === m || state.methods.includes(x));
      btn.classList.toggle('active', !active);
      render();
    }));

  $('btn-compare-d').addEventListener('click', () => {
    state.compareD = !state.compareD;
    $('btn-compare-d').classList.toggle('active', state.compareD);
    render();
  });

  document.querySelectorAll('#view-tabs .btn').forEach(btn =>
    btn.addEventListener('click', () => setView(btn.dataset.view)));

  document.querySelectorAll('#solution-mode .btn').forEach(btn =>
    btn.addEventListener('click', () => {
      state.solutionMode = btn.dataset.mode;
      setActive('solution-mode', 'mode', state.solutionMode);
      render();
    }));

  // Анімація
  ['gauss', 'jacobi', 'seidel'].forEach(m => $(`btn-anim-${m}`).addEventListener('click', () => startAnimation(m)));
  $('btn-play-pause').addEventListener('click', () => {
    if (!animCtrl.loaded) return startAnimation('gauss');
    animCtrl.toggle();
  });
  $('btn-step').addEventListener('click', () => {
    if (!animCtrl.loaded) return startAnimation('gauss', false);
    animCtrl.step(1);
  });
  $('btn-step-back').addEventListener('click', () => animCtrl.step(-1));
  $('btn-anim-reset').addEventListener('click', () => {
    resetAnimation();
    render();
  });
  $('anim-speed').addEventListener('input', e => {
    animCtrl.setSpeed(Number(e.target.value));
    $('anim-speed-value').textContent = e.target.value;
  });

  // Редактор системи
  const exampleSelect = $('example-select');
  for (const [key, ex] of Object.entries(EXAMPLES)) {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = ex.title;
    exampleSelect.appendChild(opt);
  }
  exampleSelect.addEventListener('change', () => {
    const ex = EXAMPLES[exampleSelect.value];
    if (!ex) return;
    $('system-text').value = ex.text;
    applyEditor();
  });
  $('btn-apply').addEventListener('click', () => applyEditor());
  $('btn-open-file').addEventListener('click', () => $('file-input').click());
  $('file-input').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      $('system-text').value = reader.result;
      exampleSelect.value = '';
      applyEditor();
    };
    reader.onerror = () => showMessage('error', `Не вдалося прочитати файл «${file.name}».`);
    reader.readAsText(file, 'utf-8');
    e.target.value = ''; // дозволяє повторно відкрити той самий файл
  });
  $('btn-insert-variant').addEventListener('click', () => {
    $('system-text').value = serializeSystem(LinearSystem.fromVariant(state.n, state.d));
    exampleSelect.value = '';
    applyEditor();
  });
  $('btn-save-file').addEventListener('click', () => download('system.txt', $('system-text').value));

  $('btn-recalc').addEventListener('click', () => {
    recompute();
    recomputeComparison();
  });

  window.addEventListener('resize', () => {
    layoutCanvas();
    render();
  });

  // =====================================================================
  // Початковий стан (у т. ч. з параметрів URL: ?n=10&d=0.1&view=solution&anim=gauss&frame=5)
  // =====================================================================

  function applyUrlParams() {
    const p = new URLSearchParams(location.search);
    if (p.has('n')) {
      const n = parseInt(p.get('n'), 10);
      if (n >= 1 && n <= 200) state.n = n;
    }
    if (p.has('d')) {
      const d = Number(p.get('d'));
      if (Number.isFinite(d)) state.d = d;
    }
    if (p.has('eps')) {
      const eps = Number(p.get('eps'));
      if (eps > 0 && eps < 1) state.eps = eps;
    }
    if (p.has('methods')) {
      const ms = p.get('methods').split(',').filter(m => METHOD_IDS.includes(m));
      if (ms.length) state.methods = ms;
    }
    if (p.get('mode') === 'error') state.solutionMode = 'error';
    if (p.get('compare') === '1') {
      state.compareD = true;
      $('btn-compare-d').classList.add('active');
    }
    if (p.has('example') && EXAMPLES[p.get('example')]) {
      state.source = 'custom';
      $('system-text').value = EXAMPLES[p.get('example')].text;
      exampleSelect.value = p.get('example');
      state.customSystem = parseSystemText($('system-text').value);
    }
    if (p.has('fps')) animCtrl.setSpeed(Number(p.get('fps')));

    // Синхронізація елементів керування зі станом
    setActive('size-toggle', 'n', state.n);
    setActive('d-toggle', 'd', state.d);
    $('d-input').value = state.d;
    $('eps-input').value = state.eps;
    setActive('solution-mode', 'mode', state.solutionMode);
    document.querySelectorAll('#method-toggle .btn').forEach(b => b.classList.toggle('active', state.methods.includes(b.dataset.method)));
    setActive('source-toggle', 'source', state.source);
    $('editor-panel').classList.toggle('hidden', state.source !== 'custom');
    document.querySelectorAll('.variant-only').forEach(el => el.classList.toggle('hidden', state.source !== 'variant'));
    return p;
  }

  const params = applyUrlParams();
  layoutCanvas();
  recompute();
  setView(['convergence', 'solution', 'animation'].includes(params.get('view')) ? params.get('view') : 'convergence');
  if (params.has('anim') && METHOD_IDS.includes(params.get('anim'))) {
    startAnimation(params.get('anim'), false);
    const f = params.get('frame');
    if (f === 'end') animCtrl.seek(animCtrl.count - 1);
    else if (f) animCtrl.seek(parseInt(f, 10) || 0);
  }
  recomputeComparison();
});
