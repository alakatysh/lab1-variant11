/**
 * gauss.js — метод Гаусса з вибором головного елемента по стовпцю (partial pivoting).
 *
 * Прямий хід: для кожного стовпця k серед рядків k..n−1 шукається елемент
 * з найбільшим модулем (головний елемент), рядок з ним переставляється на місце k,
 * після чого елементи під діагоналлю обнуляються: Rᵢ ← Rᵢ − mᵢₖ·Rₖ, mᵢₖ = aᵢₖ / aₖₖ.
 * Зворотний хід: xᵢ = (bᵢ − Σ_{j>i} aᵢⱼ xⱼ) / aᵢᵢ, i = n−1..0.
 *
 * Вибір головного елемента:
 *   • дозволяє розв'язувати системи з aₖₖ = 0 (без нього — ділення на нуль);
 *   • обмежує множники |mᵢₖ| ≤ 1, що зменшує накопичення похибок округлення.
 */

class GaussSolver extends Solver {
  /**
   * @param {{tol?: number, trace?: boolean}} options
   *   tol   — відносний поріг виродженості (|головний| ≤ tol·max|aᵢⱼ| ⇒ вироджена);
   *   trace — чи записувати кадри для анімації.
   */
  constructor(options = {}) {
    super('gauss', 'Гаусс (з вибором головного елемента)');
    this.tol = options.tol ?? 1e-12;
    this.trace = options.trace ?? false;
  }

  solve(system) {
    const { A, b } = system;
    const n = A.length;
    const frames = this.trace ? [] : null;

    // Розширена матриця M = [A | b] — копія, вхідні дані не змінюються.
    const M = A.map((row, i) => [...row, b[i]]);

    // Масштаб матриці для відносного порогу виродженості.
    let scale = 0;
    for (const row of A) for (const v of row) scale = Math.max(scale, Math.abs(v));
    if (scale === 0) scale = 1;
    const threshold = this.tol * scale;

    let swaps = 0;
    const snapshot = () => M.map(row => row.slice());

    // ---------- Прямий хід ----------
    for (let k = 0; k < n; k++) {
      // 1) Пошук головного елемента у стовпці k (рядки k..n−1).
      let p = k;
      let maxAbs = Math.abs(M[k][k]);
      for (let i = k + 1; i < n; i++) {
        const v = Math.abs(M[i][k]);
        if (v > maxAbs) {
          maxAbs = v;
          p = i;
        }
      }
      if (frames) frames.push({ phase: 'pivot', k, pivotRow: p, pivotValue: M[p][k], M: snapshot() });

      // 2) Перевірка виродженості.
      if (maxAbs <= threshold) {
        if (frames) frames.push({ phase: 'singular', k, M: snapshot() });
        const err = new SingularMatrixError(
          `Матриця вироджена (або майже вироджена): у стовпці ${k + 1} усі можливі головні елементи ≈ 0 ` +
          `(max |aᵢₖ| = ${maxAbs.toExponential(2)}).`,
          k
        );
        err.frames = frames; // кадри до моменту виявлення — для анімації
        throw err;
      }

      // 3) Перестановка рядків k ↔ p.
      if (p !== k) {
        [M[k], M[p]] = [M[p], M[k]];
        swaps++;
        if (frames) frames.push({ phase: 'swap', k, pivotRow: p, M: snapshot() });
      }

      // 4) Виключення елементів під головним.
      const pivot = M[k][k];
      for (let i = k + 1; i < n; i++) {
        const m = M[i][k] / pivot;
        M[i][k] = 0;
        if (m !== 0) {
          for (let j = k + 1; j <= n; j++) M[i][j] -= m * M[k][j];
        }
        if (frames) frames.push({ phase: 'eliminate', k, row: i, factor: m, M: snapshot() });
      }
    }

    // ---------- Зворотний хід ----------
    const x = zerosVector(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = M[i][n];
      for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
      x[i] = s / M[i][i];
      if (frames) frames.push({ phase: 'back', row: i, x: x.slice(), M: snapshot() });
    }

    // Визначник: добуток діагоналі трикутної матриці зі знаком (−1)^swaps.
    let det = swaps % 2 === 0 ? 1 : -1;
    for (let i = 0; i < n; i++) det *= M[i][i];

    return {
      method: this.id,
      x,
      status: 'ok',
      iterations: null,
      residuals: null,
      iterates: null,
      frames,
      swaps,
      det
    };
  }
}
