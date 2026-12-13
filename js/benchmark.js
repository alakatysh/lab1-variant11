/**
 * benchmark.js — запуск усіх трьох методів, вимірювання часу та порівняльна таблиця.
 *
 * Час одного розв'язання для малих n — мікросекунди, а таймер браузера
 * (performance.now) має обмежену роздільність. Тому метод запускається
 * багато разів, доки сумарний час не перевищить minTotalMs, і береться середнє.
 * Під час заміру історія нев'язок не записується, щоб міряти лише сам алгоритм.
 */

const METHOD_IDS = ['gauss', 'jacobi', 'seidel'];
const METHOD_NAMES = Object.freeze({ gauss: 'Гаусс', jacobi: 'Якобі', seidel: 'Зейдель' });

/**
 * Середній час виконання fn у мілісекундах.
 * @param {Function} fn
 * @param {number} minTotalMs мінімальна сумарна тривалість замірів
 * @param {number} maxRuns    верхня межа кількості запусків
 */
function measureTime(fn, minTotalMs = 25, maxRuns = 5000) {
  fn(); // «прогрів» JIT-компілятора
  let runs = 0;
  const t0 = performance.now();
  let t = t0;
  do {
    fn();
    runs++;
    t = performance.now();
  } while (t - t0 < minTotalMs && runs < maxRuns);
  return (t - t0) / runs;
}

/** Створює розв'язувач за ідентифікатором методу. */
function createSolver(method, options = {}) {
  switch (method) {
    case 'gauss': return new GaussSolver(options);
    case 'jacobi': return new JacobiSolver(options);
    case 'seidel': return new SeidelSolver(options);
    default: throw new Error(`Невідомий метод: ${method}`);
  }
}

/**
 * Розв'язує систему одним методом і рахує метрики.
 * Помилки (вироджена матриця, нульова діагональ) не «падають», а повертаються як статус.
 */
function runMethod(system, method, options = {}) {
  const { eps = DEFAULT_EPS, maxIter = DEFAULT_MAX_ITER, measure = true, recordIterates = 0, trace = false } = options;
  try {
    const solver = createSolver(method, { eps, maxIter, recordIterates, trace });
    const result = solver.solve(system);
    result.residual = system.residualNorm(result.x);
    result.error = system.errorNorm(result.x);
    result.timeMs = null;
    if (measure) {
      const fast = createSolver(method, { eps, maxIter, recordHistory: false });
      result.timeMs = measureTime(() => fast.solve(system));
    }
    return result;
  } catch (e) {
    const status = e instanceof SingularMatrixError ? 'singular' : 'error';
    return {
      method, x: null, status, message: e.message,
      iterations: null, residual: null, error: null, timeMs: null,
      residuals: null, iterates: null, frames: null
    };
  }
}

/** Розв'язує систему всіма трьома методами. */
function solveAll(system, options = {}) {
  const results = {};
  for (const m of METHOD_IDS) results[m] = runMethod(system, m, options);
  return results;
}

/**
 * Порівняльна таблиця для n ∈ sizes та d ∈ dValues (варіант 11).
 * @returns {Array<{n, d, q, method, iterations, residual, error, timeMs, status}>}
 */
function runComparison(sizes = SYSTEM_SIZES, dValues = D_VALUES, options = {}) {
  const rows = [];
  for (const d of dValues) {
    for (const n of sizes) {
      const system = LinearSystem.fromVariant(n, d);
      const q = system.diagonalDominance().q;
      const results = solveAll(system, options);
      for (const m of METHOD_IDS) {
        const r = results[m];
        rows.push({
          n, d, q, method: m,
          iterations: r.iterations,
          residual: r.residual,
          error: r.error,
          timeMs: r.timeMs,
          status: r.status
        });
      }
    }
  }
  return rows;
}

/** Форматування числа в експоненційному вигляді (для таблиць). */
function fmtExp(v, digits = 2) {
  if (v === null || v === undefined) return '—';
  if (!Number.isFinite(v)) return String(v);
  return v.toExponential(digits);
}

/** Час у мікросекундах (вхід — мілісекунди): для n ≤ 20 розв'язання триває мікросекунди. */
function fmtTime(ms) {
  if (ms === null || ms === undefined) return '—';
  const us = ms * 1000;
  return us < 100 ? us.toFixed(2) : us.toFixed(1);
}

/** Експорт порівняльної таблиці у CSV (роздільник «;» — зручно для Excel з українською локаллю). */
function comparisonToCSV(rows) {
  const header = ['n', 'd', 'q', 'Метод', 'Ітерацій', '||Ax-b||2', '||x-x*||2', 'Час, мкс', 'Статус'];
  const lines = [header.join(';')];
  for (const r of rows) {
    lines.push([
      r.n, r.d, r.q.toFixed(4), METHOD_NAMES[r.method],
      r.iterations ?? '—', fmtExp(r.residual, 3), fmtExp(r.error, 3),
      fmtTime(r.timeMs), STATUS_LABELS[r.status] || r.status
    ].join(';'));
  }
  return lines.join('\n');
}
