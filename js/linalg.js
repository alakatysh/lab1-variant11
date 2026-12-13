/**
 * linalg.js — базові операції лінійної алгебри.
 *
 * Тут зібрано «чисті» функції без стану: множення матриці на вектор,
 * норми векторів, копіювання матриць і перевірка діагональної переваги.
 * Їх використовують усі розв'язувачі (gauss.js, iterative.js) і модуль system.js.
 */

/** Створює нульовий вектор довжини n. */
function zerosVector(n) {
  return new Array(n).fill(0);
}

/** Глибока копія матриці (масиву рядків), щоб розв'язувачі не змінювали вхідні дані. */
function cloneMatrix(A) {
  return A.map(row => row.slice());
}

/** Добуток матриці A (n×m) на вектор x (довжини m). */
function matVec(A, x) {
  const n = A.length;
  const y = new Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const row = A[i];
    for (let j = 0; j < row.length; j++) s += row[j] * x[j];
    y[i] = s;
  }
  return y;
}

/** Різниця векторів a − b. */
function vecSub(a, b) {
  return a.map((v, i) => v - b[i]);
}

/** Евклідова норма ‖v‖₂. */
function norm2(v) {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  return Math.sqrt(s);
}

/** Максимум-норма ‖v‖∞ (використовується у критерії зупинки ітерацій). */
function normInf(v) {
  let m = 0;
  for (let i = 0; i < v.length; i++) {
    const a = Math.abs(v[i]);
    if (a > m || Number.isNaN(a)) m = a;
  }
  return m;
}

/** Норма нев'язки ‖Ax − b‖₂. */
function residualNorm(A, x, b) {
  const n = A.length;
  let s = 0;
  for (let i = 0; i < n; i++) {
    let r = -b[i];
    const row = A[i];
    for (let j = 0; j < n; j++) r += row[j] * x[j];
    s += r * r;
  }
  return Math.sqrt(s);
}

/** Похибка ‖x − x*‖₂ відносно точного розв'язку. */
function errorNorm(x, xExact) {
  return norm2(vecSub(x, xExact));
}

/**
 * Перевірка діагональної переваги матриці A.
 *
 * Для кожного рядка i рахується Sᵢ = Σ_{j≠i} |aᵢⱼ| і порівнюється з |aᵢᵢ|.
 * Строга перевага: |aᵢᵢ| > Sᵢ для всіх i — достатня умова збіжності Якобі та Зейделя.
 * q = max Sᵢ / |aᵢᵢ| — коефіцієнт переваги (q < 1 ⇔ строга перевага);
 * чим ближче q до 1, тим повільніше гарантована збіжність.
 *
 * @param {number[][]} A квадратна матриця
 * @returns {{strict: boolean, weak: boolean, q: number, rows: Array, violations: number[]}}
 */
function checkDiagonalDominance(A) {
  const n = A.length;
  const rows = [];
  const violations = [];
  let strict = true;
  let weak = true;
  let q = 0;

  for (let i = 0; i < n; i++) {
    let offSum = 0;
    for (let j = 0; j < n; j++) {
      if (j !== i) offSum += Math.abs(A[i][j]);
    }
    const diag = Math.abs(A[i][i]);
    const ratio = diag === 0 ? Infinity : offSum / diag;
    const ok = diag > offSum;
    if (!ok) {
      strict = false;
      violations.push(i);
    }
    if (diag < offSum) weak = false;
    q = Math.max(q, ratio);
    rows.push({ row: i, diag, offSum, ratio, ok });
  }

  return { strict, weak, q, rows, violations };
}
