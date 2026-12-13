/**
 * iterative.js — ітераційні методи Якобі та Зейделя.
 *
 * Обидва методи будують послідовність x⁽⁰⁾, x⁽¹⁾, … і зупиняються, коли
 *   δₖ = ‖x⁽ᵏ⁾ − x⁽ᵏ⁻¹⁾‖∞ < ε          → статус 'converged';
 *   k = maxIter                         → статус 'max_iter';
 *   δₖ = NaN/∞ або δₖ > divergenceLimit → статус 'diverged'.
 *
 * IterativeSolver реалізує спільний цикл (шаблонний метод), а підкласи
 * визначають лише один «прохід» sweep() — формулу оновлення компонент.
 */

const DEFAULT_EPS = 1e-10;
const DEFAULT_MAX_ITER = 20000;
const MIN_MAX_ITER = 20000; // вимога ТЗ: дозволена кількість ітерацій — не менше 20 000

class IterativeSolver extends Solver {
  /**
   * @param {string} id
   * @param {string} name
   * @param {object} options
   * @param {number} [options.eps=1e-10]            точність ε
   * @param {number} [options.maxIter=20000]        максимальна кількість ітерацій
   * @param {boolean} [options.recordHistory=true]  чи зберігати історію нев'язок
   * @param {number} [options.recordIterates=0]     скільки наближень x⁽ᵏ⁾ зберегти для анімації
   * @param {number[]} [options.x0]                 початкове наближення (за замовчуванням — нулі)
   * @param {number} [options.divergenceLimit=1e100] поріг, вище якого ітерації вважаються розбіжними
   */
  constructor(id, name, options = {}) {
    super(id, name);
    this.eps = options.eps ?? DEFAULT_EPS;
    this.maxIter = options.maxIter ?? DEFAULT_MAX_ITER;
    this.recordHistory = options.recordHistory ?? true;
    this.recordIterates = options.recordIterates ?? 0;
    this.x0 = options.x0 ?? null;
    this.divergenceLimit = options.divergenceLimit ?? 1e100;

    if (!(this.eps > 0)) throw new RangeError('Точність ε має бути додатним числом.');
    if (!Number.isInteger(this.maxIter) || this.maxIter < 1) {
      throw new RangeError('Максимальна кількість ітерацій має бути натуральним числом.');
    }
  }

  solve(system) {
    const { A, b } = system;
    const n = A.length;

    // Ітераційна формула ділить на aᵢᵢ — нульова діагональ робить метод неможливим.
    for (let i = 0; i < n; i++) {
      if (A[i][i] === 0) {
        throw new IterativeMethodError(
          `Діагональний елемент a[${i + 1}][${i + 1}] = 0 — метод ${this.name} не можна застосувати. ` +
          'Переставте рядки або скористайтеся методом Гаусса.'
        );
      }
    }
    if (this.x0 && this.x0.length !== n) {
      throw new RangeError('Довжина початкового наближення x⁽⁰⁾ не дорівнює n.');
    }

    let x = this.x0 ? this.x0.slice() : zerosVector(n);
    let next = zerosVector(n);

    const residuals = this.recordHistory ? [residualNorm(A, x, b)] : null;
    const deltas = this.recordHistory ? [] : null;
    const iterates = this.recordIterates > 0 ? [x.slice()] : null;

    let status = 'max_iter';
    let k = 0;
    let delta = Infinity;

    while (k < this.maxIter) {
      k++;
      delta = this.sweep(A, b, x, next); // next ← x⁽ᵏ⁾, повертає ‖x⁽ᵏ⁾ − x⁽ᵏ⁻¹⁾‖∞
      [x, next] = [next, x];             // обмін буферів без копіювання

      if (residuals) residuals.push(residualNorm(A, x, b));
      if (deltas) deltas.push(delta);
      if (iterates && iterates.length <= this.recordIterates) iterates.push(x.slice());

      if (!Number.isFinite(delta) || delta > this.divergenceLimit) {
        status = 'diverged';
        break;
      }
      if (delta < this.eps) {
        status = 'converged';
        break;
      }
    }

    return {
      method: this.id,
      x,
      status,
      iterations: k,
      residuals,
      deltas,
      iterates,
      frames: null,
      lastDelta: delta
    };
  }

  /**
   * Один ітераційний прохід. Має записати x⁽ᵏ⁾ у next і повернути ‖x⁽ᵏ⁾ − x⁽ᵏ⁻¹⁾‖∞.
   * @abstract
   */
  // eslint-disable-next-line no-unused-vars
  sweep(A, b, x, next) {
    throw new Error('sweep() має бути реалізований у підкласі.');
  }
}

/**
 * Метод Якобі: усі компоненти x⁽ᵏ⁾ обчислюються лише через x⁽ᵏ⁻¹⁾.
 *   xᵢ⁽ᵏ⁾ = (bᵢ − Σ_{j≠i} aᵢⱼ xⱼ⁽ᵏ⁻¹⁾) / aᵢᵢ
 */
class JacobiSolver extends IterativeSolver {
  constructor(options = {}) {
    super('jacobi', 'Якобі', options);
  }

  sweep(A, b, x, next) {
    const n = A.length;
    let delta = 0;
    for (let i = 0; i < n; i++) {
      const row = A[i];
      let s = b[i];
      for (let j = 0; j < n; j++) {
        if (j !== i) s -= row[j] * x[j];
      }
      const v = s / row[i];
      next[i] = v;
      delta = Math.max(delta, Math.abs(v - x[i])); // Math.max поширює NaN ⇒ розбіжність буде помічена
    }
    return delta;
  }
}

/**
 * Метод Зейделя (Гаусса–Зейделя): щойно обчислені компоненти одразу
 * використовуються в тому ж проході.
 *   xᵢ⁽ᵏ⁾ = (bᵢ − Σ_{j<i} aᵢⱼ xⱼ⁽ᵏ⁾ − Σ_{j>i} aᵢⱼ xⱼ⁽ᵏ⁻¹⁾) / aᵢᵢ
 */
class SeidelSolver extends IterativeSolver {
  constructor(options = {}) {
    super('seidel', 'Зейдель', options);
  }

  sweep(A, b, x, next) {
    const n = A.length;
    for (let i = 0; i < n; i++) next[i] = x[i];
    let delta = 0;
    for (let i = 0; i < n; i++) {
      const row = A[i];
      let s = b[i];
      for (let j = 0; j < n; j++) {
        if (j !== i) s -= row[j] * next[j]; // для j < i тут уже нові значення
      }
      const v = s / row[i];
      delta = Math.max(delta, Math.abs(v - next[i]));
      next[i] = v;
    }
    return delta;
  }
}
