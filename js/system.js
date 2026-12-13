/**
 * system.js — опис системи лінійних рівнянь Ax = b і генерація матриці за варіантом.
 *
 * Варіант 11:
 *   позадіагональні елементи  aᵢⱼ = sin(i − j),           i ≠ j;
 *   діагональні елементи      aᵢᵢ = Σ_{j≠i} |aᵢⱼ| + d;
 *   точний розв'язок          x*ᵢ = 1;
 *   права частина             b = A·x*.
 * Індекси i, j у формулах нумеруються з 1 (як у завданні), у масивах — з 0.
 */

const VARIANT_11 = Object.freeze({
  number: 11,
  gLabel: 'sin(i − j)',
  exactLabel: 'x*ᵢ = 1',
  /** Позадіагональний елемент g(i, j), i та j — з 1. */
  g: (i, j) => Math.sin(i - j),
  /** Компонента точного розв'язку x*ᵢ. */
  exact: (i, n) => 1
});

/** Розміри систем, які досліджуються в лабораторній роботі. */
const SYSTEM_SIZES = [5, 10, 20];
/** Значення d: 1 — основний розрахунок, 0.1 — дослідження послабленої переваги. */
const D_VALUES = [1, 0.1];

class LinearSystem {
  /**
   * @param {number[][]} A матриця n×n
   * @param {number[]} b права частина
   * @param {number[]|null} xExact точний розв'язок (якщо відомий)
   * @param {{d?: number, source?: string, label?: string}} meta додаткові відомості
   */
  constructor(A, b, xExact = null, meta = {}) {
    LinearSystem.validate(A, b, xExact);
    this.A = A;
    this.b = b;
    this.xExact = xExact;
    this.n = A.length;
    this.d = meta.d ?? null;
    this.source = meta.source ?? 'custom';
    this.label = meta.label ?? `Система ${this.n}×${this.n}`;
  }

  /** Перевіряє розмірності та числовість даних; кидає Error з поясненням українською. */
  static validate(A, b, xExact) {
    if (!Array.isArray(A) || A.length === 0) {
      throw new Error('Матриця A порожня.');
    }
    const n = A.length;
    A.forEach((row, i) => {
      if (!Array.isArray(row) || row.length !== n) {
        throw new Error(`Матриця має бути квадратною: рядок ${i + 1} містить ${row ? row.length : 0} елементів замість ${n}.`);
      }
      row.forEach((v, j) => {
        if (!Number.isFinite(v)) throw new Error(`Елемент a[${i + 1}][${j + 1}] не є скінченним числом.`);
      });
    });
    if (!Array.isArray(b) || b.length !== n) {
      throw new Error(`Довжина вектора b (${b ? b.length : 0}) не дорівнює n = ${n}.`);
    }
    b.forEach((v, i) => {
      if (!Number.isFinite(v)) throw new Error(`Елемент b[${i + 1}] не є скінченним числом.`);
    });
    if (xExact !== null && xExact !== undefined) {
      if (!Array.isArray(xExact) || xExact.length !== n) {
        throw new Error(`Довжина точного розв'язку x* має дорівнювати n = ${n}.`);
      }
    }
  }

  /**
   * Генерує систему за правилом варіанту.
   * @param {number} n розмір системи
   * @param {number} d добавка до діагоналі (d > 0 ⇒ строга діагональна перевага)
   * @param {object} variant опис варіанту (за замовчуванням — варіант 11)
   */
  static fromVariant(n, d = 1, variant = VARIANT_11) {
    if (!Number.isInteger(n) || n < 1) throw new RangeError('Розмір системи n має бути натуральним числом.');
    if (!Number.isFinite(d)) throw new RangeError('Параметр d має бути числом.');

    const A = [];
    for (let i = 1; i <= n; i++) {
      const row = new Array(n).fill(0);
      let offSum = 0;
      for (let j = 1; j <= n; j++) {
        if (i === j) continue;
        row[j - 1] = variant.g(i, j);
        offSum += Math.abs(row[j - 1]);
      }
      row[i - 1] = offSum + d; // aᵢᵢ = Σ|aᵢⱼ| + d
      A.push(row);
    }

    const xExact = [];
    for (let i = 1; i <= n; i++) xExact.push(variant.exact(i, n));
    const b = matVec(A, xExact); // b = A·x*

    return new LinearSystem(A, b, xExact, {
      d,
      source: 'variant',
      label: `Варіант ${variant.number}: n = ${n}, d = ${d}`
    });
  }

  /** ‖Ax − b‖₂ */
  residualNorm(x) {
    return residualNorm(this.A, x, this.b);
  }

  /** ‖x − x*‖₂ або null, якщо точний розв'язок невідомий. */
  errorNorm(x) {
    return this.xExact ? errorNorm(x, this.xExact) : null;
  }

  /** Результат перевірки діагональної переваги (див. linalg.js). */
  diagonalDominance() {
    return checkDiagonalDominance(this.A);
  }

  /** Нова система з переставленими рядками i та j (нумерація з 0); x* не змінюється. */
  withSwappedRows(i, j) {
    const A = cloneMatrix(this.A);
    const b = this.b.slice();
    [A[i], A[j]] = [A[j], A[i]];
    [b[i], b[j]] = [b[j], b[i]];
    return new LinearSystem(A, b, this.xExact ? this.xExact.slice() : null, {
      d: this.d,
      source: this.source,
      label: `${this.label} (рядки ${i + 1} ↔ ${j + 1})`
    });
  }
}
