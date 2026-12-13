/**
 * solver.js — спільна основа для всіх методів розв'язання СЛАР.
 *
 * Solver — абстрактний клас з методом solve(system), який повертає об'єкт SolveResult:
 * {
 *   method:     'gauss' | 'jacobi' | 'seidel',
 *   x:          number[]        — знайдений розв'язок,
 *   status:     'ok' | 'converged' | 'max_iter' | 'diverged',
 *   iterations: number | null   — кількість ітерацій (null для прямого методу),
 *   residuals:  number[] | null — історія ‖Ax⁽ᵏ⁾ − b‖₂ (для графіків збіжності),
 *   iterates:   number[][] | null — збережені наближення x⁽ᵏ⁾ (для анімації),
 *   frames:     object[] | null — кадри покрокової роботи методу Гаусса (для анімації)
 * }
 */

/** Помилка «вироджена матриця»: головний елемент на кроці k практично дорівнює нулю. */
class SingularMatrixError extends Error {
  constructor(message, step) {
    super(message);
    this.name = 'SingularMatrixError';
    this.step = step; // номер стовпця (з 0), на якому виявлено виродженість
  }
}

/** Помилка вхідних даних для ітераційного методу (наприклад, aᵢᵢ = 0). */
class IterativeMethodError extends Error {
  constructor(message) {
    super(message);
    this.name = 'IterativeMethodError';
  }
}

class Solver {
  /**
   * @param {string} id   технічний ідентифікатор методу
   * @param {string} name назва для інтерфейсу
   */
  constructor(id, name) {
    if (new.target === Solver) {
      throw new TypeError('Solver — абстрактний клас, створюйте GaussSolver, JacobiSolver або SeidelSolver.');
    }
    this.id = id;
    this.name = name;
  }

  /**
   * Розв'язати систему.
   * @param {LinearSystem} system
   * @returns {object} SolveResult
   */
  // eslint-disable-next-line no-unused-vars
  solve(system) {
    throw new Error('Метод solve() має бути реалізований у підкласі.');
  }
}

/** Людські назви статусів для інтерфейсу та звітів. */
const STATUS_LABELS = Object.freeze({
  ok: 'розв\'язано',
  converged: 'збіжність',
  max_iter: 'досягнуто maxIter',
  diverged: 'розбіжність',
  singular: 'вироджена матриця',
  error: 'помилка'
});
