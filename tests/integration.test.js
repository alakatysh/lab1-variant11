/**
 * integration.test.js — інтеграційні тести (рівень V-моделі «архітектура ↔ інтеграційне тестування»).
 * Перевіряється взаємодія модулів: введення → LinearSystem → розв'язувачі → метрики → таблиця.
 */

describe('Інтеграція: файл → розв\'язувачі → метрики', () => {
  it('текст файлу → solveAll: усі три методи дають (1, 2, 3, 4)', () => {
    const s = parseSystemText(EXAMPLES.dominant4.text);
    const res = solveAll(s, { measure: false });
    for (const m of METHOD_IDS) {
      assert.ok(['ok', 'converged'].includes(res[m].status), `${m}: ${res[m].status}`);
      assert.lessThan(res[m].error, 1e-8, `${m}:`);
    }
  });

  it('вироджена система: Гаусс повертає статус singular з поясненням, програма не «падає»', () => {
    const res = solveAll(parseSystemText(EXAMPLES.singular.text), { measure: false });
    assert.equal(res.gauss.status, 'singular');
    assert.ok(res.gauss.message.includes('вироджена'));
    assert.equal(res.gauss.x, null);
  });

  it('нульова діагональ: Якобі/Зейдель → статус error, Гаусс розв\'язує', () => {
    const res = solveAll(parseSystemText(EXAMPLES.zeroPivot.text), { measure: false });
    assert.equal(res.jacobi.status, 'error');
    assert.equal(res.seidel.status, 'error');
    assert.vectorClose(res.gauss.x, [1, 2, 3], 1e-13);
  });

  it('serializeSystem(варіант) → parseSystemText → Гаусс: той самий розв\'язок', () => {
    const s = LinearSystem.fromVariant(10, 1);
    const t = parseSystemText(serializeSystem(s));
    const x1 = new GaussSolver().solve(s).x;
    const x2 = new GaussSolver().solve(t).x;
    assert.vectorClose(x2, x1, 1e-13);
  });
});

describe('Інтеграція: варіант 11 → три методи', () => {
  it('для n = 5, 10, 20 і d = 1; 0,1 розв\'язки трьох методів збігаються між собою (до 1e−8)', () => {
    for (const d of D_VALUES) {
      for (const n of SYSTEM_SIZES) {
        const res = solveAll(LinearSystem.fromVariant(n, d), { measure: false });
        assert.vectorClose(res.jacobi.x, res.gauss.x, 1e-8, `Якобі, n = ${n}, d = ${d}:`);
        assert.vectorClose(res.seidel.x, res.gauss.x, 1e-8, `Зейдель, n = ${n}, d = ${d}:`);
      }
    }
  });

  it('перестановка рядків 1 ↔ 2 не змінює розв\'язок Гаусса', () => {
    const s = LinearSystem.fromVariant(5, 1);
    const x1 = new GaussSolver().solve(s).x;
    const x2 = new GaussSolver().solve(s.withSwappedRows(0, 1)).x;
    assert.vectorClose(x2, x1, 1e-13);
  });

  it('recordIterates зберігає наближення для анімації (x⁽⁰⁾ = 0 … x⁽ᵏ⁾)', () => {
    const s = LinearSystem.fromVariant(5, 1);
    const r = runMethod(s, 'seidel', { measure: false, recordIterates: 1000 });
    assert.equal(r.iterates.length, r.iterations + 1);
    assert.vectorClose(r.iterates[0], [0, 0, 0, 0, 0]);
    assert.vectorClose(r.iterates[r.iterates.length - 1], r.x, 0);
  });
});

describe('Інтеграція: вимірювання часу та порівняльна таблиця', () => {
  it('measureTime повертає додатне скінченне значення', () => {
    const t = measureTime(() => new GaussSolver().solve(LinearSystem.fromVariant(5, 1)), 5);
    assert.ok(Number.isFinite(t) && t > 0, `t = ${t}`);
  });

  it('runComparison: 2 × 3 × 3 = 18 рядків з коректними полями', () => {
    const rows = runComparison(SYSTEM_SIZES, D_VALUES, { measure: false });
    assert.equal(rows.length, 18);
    for (const r of rows) {
      assert.ok(SYSTEM_SIZES.includes(r.n) && D_VALUES.includes(r.d));
      assert.ok(r.q > 0 && r.q < 1);
      assert.lessThan(r.residual, 1e-7, `${r.method}, n = ${r.n}, d = ${r.d}:`);
    }
  });

  it('comparisonToCSV: заголовок + 18 рядків, роздільник «;»', () => {
    const csv = comparisonToCSV(runComparison(SYSTEM_SIZES, D_VALUES, { measure: false }));
    const lines = csv.split('\n');
    assert.equal(lines.length, 19);
    assert.equal(lines[0].split(';').length, 9);
  });
});
