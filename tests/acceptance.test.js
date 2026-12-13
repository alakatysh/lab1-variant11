/**
 * acceptance.test.js — приймальні тести (рівень V-моделі «вимоги ↔ приймальне тестування»).
 * Кожен тест відповідає пункту технічного завдання (ТЗ, README.md, розділ 1).
 */

describe('Приймальні тести за ТЗ', () => {
  it('ТЗ-1. Матриця будується за правилом варіанту 11 для n = 5, 10, 20', () => {
    for (const n of SYSTEM_SIZES) {
      const s = LinearSystem.fromVariant(n, 1);
      assert.equal(s.n, n);
      assert.close(s.A[n - 1][0], Math.sin(n - 1), 1e-15);
    }
  });

  it('ТЗ-2. Усі три методи дають похибку ‖x − x*‖₂ < 1e−8 (n = 5, 10, 20; d = 1; ε = 1e−10)', () => {
    for (const n of SYSTEM_SIZES) {
      const s = LinearSystem.fromVariant(n, 1);
      const res = solveAll(s, { eps: 1e-10, measure: false });
      for (const m of METHOD_IDS) assert.lessThan(res[m].error, 1e-8, `${m}, n = ${n}:`);
    }
  });

  it('ТЗ-3. При d = 0,1 ітераційні методи збігаються, але Якобі потребує більше ітерацій, ніж при d = 1', () => {
    for (const n of SYSTEM_SIZES) {
      const j1 = new JacobiSolver().solve(LinearSystem.fromVariant(n, 1));
      const j01 = new JacobiSolver().solve(LinearSystem.fromVariant(n, 0.1));
      assert.equal(j01.status, 'converged');
      assert.lessThan(j1.iterations, j01.iterations, `n = ${n}:`);
    }
  });

  it('ТЗ-4. Дозволено не менше 20 000 ітерацій: за ρ(B) = 1 метод виконує рівно maxIter кроків', () => {
    assert.ok(DEFAULT_MAX_ITER >= 20000 && MIN_MAX_ITER === 20000);
    // Матриця Якобі B = [[0, −1], [1, 0]] — поворот: наближення не збігаються і не розбігаються.
    const s = new LinearSystem([[1, 1], [-1, 1]], [2, 0], [1, 1]);
    const r = new JacobiSolver({ maxIter: 20000, recordHistory: false }).solve(s);
    assert.equal(r.iterations, 20000);
    assert.equal(r.status, 'max_iter');
  });

  it('ТЗ-5. Вироджена матриця обробляється: статус singular і зрозуміле повідомлення', () => {
    const r = runMethod(parseSystemText(EXAMPLES.singular.text), 'gauss', { measure: false });
    assert.equal(r.status, 'singular');
    assert.ok(r.message.length > 20);
  });

  it('ТЗ-6. Відсутність діагональної переваги виявляється і повідомляється', () => {
    for (const key of ['singular', 'jacobiDiverges', 'seidelDiverges']) {
      const dd = parseSystemText(EXAMPLES[key].text).diagonalDominance();
      assert.ok(!dd.strict, key);
      assert.ok(dd.violations.length > 0, key);
    }
  });

  it('ТЗ-7. Усі приклади вхідних файлів читаються', () => {
    for (const [key, ex] of Object.entries(EXAMPLES)) {
      const s = parseSystemText(ex.text, key);
      assert.ok(s.n >= 2, key);
    }
  });

  it('ТЗ-8. Для кожного методу вимірюється час виконання', () => {
    const res = solveAll(LinearSystem.fromVariant(5, 1), { measure: true });
    for (const m of METHOD_IDS) assert.ok(res[m].timeMs > 0, `${m}: ${res[m].timeMs}`);
  });
});
