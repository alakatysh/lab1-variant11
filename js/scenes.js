/**
 * scenes.js — «сцени»: що саме малюється на полотні для кожного режиму перегляду.
 *
 * Функції отримують ChartRenderer і дані, тому однаково працюють і в інтерфейсі
 * (темна тема), і під час експорту PNG для звіту (світла тема).
 */

const METHOD_STYLE = Object.freeze({
  gauss: { name: 'Гаусс', marker: 'circle', offset: -0.2 },
  jacobi: { name: 'Якобі', marker: 'square', offset: 0 },
  seidel: { name: 'Зейдель', marker: 'triangle', offset: 0.2 }
});

/**
 * Графік збіжності: ‖Ax⁽ᵏ⁾ − b‖₂ від номера ітерації k, логарифмічна шкала,
 * Якобі та Зейдель на одних осях (Гаусс — горизонтальна лінія для порівняння).
 */
function drawConvergenceScene(chart, data) {
  const { results, methods = METHOD_IDS, area, title, overlay = null, mainSuffix = '' } = data;
  const colors = chart.theme.series;
  const series = [];
  const hLines = [];
  const yExtra = [];

  // overlay — результати тієї ж системи з іншим d (пунктирні лінії) для порівняння.
  const sets = [{ res: results, suffix: mainSuffix, dash: [] }];
  if (overlay) sets.push({ res: overlay.results, suffix: overlay.suffix, dash: [7, 5] });

  for (const set of sets) {
    for (const m of ['jacobi', 'seidel']) {
      const r = set.res[m];
      if (!methods.includes(m) || !r || !r.residuals) continue;
      const name = METHOD_STYLE[m].name;
      series.push({
        label: `${name}${set.suffix}: ${r.iterations} ітер. (${STATUS_LABELS[r.status]})`,
        color: colors[m],
        width: 2,
        dash: set.dash,
        marker: r.residuals.length <= 120 && set.dash.length === 0 ? METHOD_STYLE[m].marker : null,
        markerSize: 3,
        points: r.residuals.map((y, k) => ({ x: k, y })),
        tooltipText: p => `${name}${set.suffix}: k = ${p.x}, ‖Ax − b‖₂ = ${p.y.toExponential(3)}`
      });
    }
  }

  const g = results.gauss;
  if (methods.includes('gauss') && g && g.residual !== null && g.residual > 0) {
    hLines.push({ y: g.residual, color: colors.gauss, label: `Гаусс: ‖Ax − b‖₂ = ${g.residual.toExponential(2)}` });
    yExtra.push(g.residual);
  }

  return chart.plot(series, {
    area,
    title: title || 'Збіжність ітераційних методів',
    xLabel: 'Номер ітерації k',
    yLabel: '‖Ax⁽ᵏ⁾ − b‖₂ (логарифмічна шкала)',
    logY: true,
    integerX: true,
    hLines,
    yExtra
  });
}

/**
 * Графік розв'язку: компоненти xᵢ від i — точний розв'язок і розв'язки трьома методами.
 * mode = 'error' — замість значень показується |xᵢ − x*ᵢ| (логарифмічна шкала).
 * Маркери методів трохи зсунуті по горизонталі, щоб збіжні точки не перекривались.
 */
function drawSolutionScene(chart, data) {
  const { system, results, methods = METHOD_IDS, mode = 'values', area, title } = data;
  const colors = chart.theme.series;
  const exact = system.xExact;
  const series = [];

  if (mode === 'values' && exact) {
    series.push({
      label: 'Точний розв\'язок x*',
      color: colors.exact,
      width: 1.5,
      dash: [6, 4],
      marker: 'diamond',
      hollow: true,
      markerSize: 5,
      points: exact.map((v, i) => ({ x: i + 1, y: v })),
      tooltipText: p => `x*${p.x} = ${p.y}`
    });
  }

  for (const m of METHOD_IDS) {
    const r = results[m];
    if (!methods.includes(m) || !r || !r.x) continue;
    const st = METHOD_STYLE[m];
    let points;
    if (mode === 'error') {
      if (!exact) continue;
      points = r.x.map((v, i) => ({ x: i + 1, y: Math.abs(v - exact[i]) }));
    } else {
      points = r.x.map((v, i) => ({ x: i + 1, y: v }));
    }
    series.push({
      label: st.name,
      color: colors[m],
      line: mode === 'error',
      width: 1,
      marker: st.marker,
      markerSize: 4.5,
      xOffset: st.offset,
      points,
      tooltipText: p => mode === 'error'
        ? `${st.name}: |x${p.x} − x*${p.x}| = ${p.y.toExponential(3)}`
        : `${st.name}: x${p.x} = ${p.y.toPrecision(15)}`
    });
  }

  return chart.plot(series, {
    area,
    title: title || (mode === 'error' ? 'Похибка компонент розв\'язку' : 'Компоненти розв\'язку xᵢ'),
    xLabel: 'Номер компоненти i',
    yLabel: mode === 'error' ? '|xᵢ − x*ᵢ| (логарифмічна шкала)' : 'xᵢ',
    logY: mode === 'error',
    integerX: true
  });
}

/** Номери ітерацій, які показуються в анімації (не більше ~400 кадрів). */
function iterationFrameIndices(total) {
  if (total <= 400) return Array.from({ length: total + 1 }, (_, k) => k);
  const idx = [];
  for (let k = 0; k <= 100; k++) idx.push(k);
  const rest = 300;
  for (let s = 1; s <= rest; s++) idx.push(Math.round(100 + (total - 100) * s / rest));
  return [...new Set(idx)];
}

/**
 * Кадр анімації ітераційного методу:
 *  зверху — наближення x⁽ᵏ⁾ (і тінню x⁽ᵏ⁻¹⁾) порівняно з x*;
 *  знизу — нев'язка до поточної ітерації. Осі фіксуються за всією історією,
 *  тому під час анімації масштаб не «стрибає».
 */
function drawIterationScene(chart, data) {
  const { system, result, k, area } = data;
  const a = area || { x: 0, y: 0, w: chart.width, h: chart.height };
  const colors = chart.theme.series;
  const m = result.method;
  const st = METHOD_STYLE[m];
  const xk = result.iterates[Math.min(k, result.iterates.length - 1)];
  const xprev = k > 0 ? result.iterates[Math.min(k - 1, result.iterates.length - 1)] : null;

  const delta = k > 0 && result.deltas ? result.deltas[k - 1] : null;
  const caption = `${st.name}: ітерація k = ${k} з ${result.iterations}` +
    (delta !== null ? `   ·   δ = ‖x⁽ᵏ⁾ − x⁽ᵏ⁻¹⁾‖∞ = ${delta.toExponential(2)}` : '') +
    `   ·   ‖Ax⁽ᵏ⁾ − b‖₂ = ${result.residuals[k].toExponential(2)}`;
  chart.text(caption, a.x + 10, a.y + 20, { size: 14, weight: '600' });

  // Діапазон Y верхнього графіка — за всіма збереженими наближеннями.
  const allValues = [];
  for (const it of result.iterates) for (const v of it) if (Number.isFinite(v)) allValues.push(v);
  if (system.xExact) allValues.push(...system.xExact);
  const yExtra = [Math.min(...allValues), Math.max(...allValues)];

  const topArea = { x: a.x, y: a.y + 28, w: a.w, h: (a.h - 28) * 0.55 };
  const botArea = { x: a.x, y: a.y + 28 + (a.h - 28) * 0.55, w: a.w, h: (a.h - 28) * 0.45 };

  const seriesTop = [];
  if (system.xExact) {
    seriesTop.push({
      label: 'x*', color: colors.exact, width: 1.5, dash: [6, 4],
      points: system.xExact.map((v, i) => ({ x: i + 1, y: v })), tooltip: false
    });
  }
  if (xprev) {
    seriesTop.push({
      label: 'x⁽ᵏ⁻¹⁾', color: colors.ghost, line: false, marker: st.marker, hollow: true, markerSize: 4,
      points: xprev.map((v, i) => ({ x: i + 1, y: v })), tooltip: false
    });
  }
  seriesTop.push({
    label: 'x⁽ᵏ⁾', color: colors[m], width: 1.2, marker: st.marker, markerSize: 4.5,
    points: xk.map((v, i) => ({ x: i + 1, y: v })),
    tooltipText: p => `x${p.x}⁽${k}⁾ = ${p.y.toPrecision(12)}`
  });
  chart.plot(seriesTop, {
    area: topArea, title: 'Наближення x⁽ᵏ⁾', xLabel: 'i', yLabel: 'xᵢ', integerX: true, yExtra,
    legendPos: 'bottom-right'
  });

  const hist = result.residuals.slice(0, k + 1).map((y, i) => ({ x: i, y }));
  const finite = result.residuals.filter(v => Number.isFinite(v) && v > 0);
  chart.plot([
    {
      label: `${st.name}`, color: colors[m], width: 2, points: hist,
      tooltipText: p => `k = ${p.x}, ‖Ax − b‖₂ = ${p.y.toExponential(3)}`
    },
    {
      label: '', color: colors[m], line: false, marker: 'circle', markerSize: 5,
      points: hist.slice(-1), tooltip: false
    }
  ], {
    area: botArea,
    title: 'Нев\'язка',
    xLabel: 'k',
    yLabel: '‖Ax − b‖₂',
    logY: true,
    integerX: true,
    xRange: [0, Math.max(1, result.iterations)],
    yExtra: finite.length ? [Math.min(...finite), Math.max(...finite)] : [],
    legend: false
  });
}
