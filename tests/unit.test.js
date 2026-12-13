/**
 * unit.test.js — модульні тести (рівень V-моделі «детальне проєктування ↔ модульне тестування»).
 * Кожен модуль і кожен метод розв'язання перевіряється окремо на системах з відомим розв'язком.
 */

// Допоміжна функція: система з тексту прикладу.
const fromExample = key => parseSystemText(EXAMPLES[key].text, key);

describe('linalg.js — операції лінійної алгебри', () => {
  it('matVec: добуток матриці на вектор', () => {
    assert.vectorClose(matVec([[1, 2], [3, 4]], [1, 1]), [3, 7]);
  });

  it('norm2 і normInf', () => {
    assert.close(norm2([3, -4]), 5);
    assert.close(normInf([3, -4, 1]), 4);
  });

  it('residualNorm = 0 для точного розв\'язку', () => {
    assert.close(residualNorm([[2, 1], [1, 3]], [0.8, 1.4], [3, 5]), 0, 1e-15);
  });

  it('checkDiagonalDominance: строга перевага і коефіцієнт q', () => {
    const r = checkDiagonalDominance([[4, 1], [1, 3]]);
    assert.ok(r.strict, 'очікувалась строга перевага');
    assert.close(r.q, 1 / 3, 1e-15);
  });

  it('checkDiagonalDominance: порушення в рядку 1', () => {
    const r = checkDiagonalDominance([[1, 2], [3, 4]]);
    assert.ok(!r.strict);
    assert.equal(r.violations.length, 1);
    assert.equal(r.violations[0], 0);
  });

  it('checkDiagonalDominance: нульова діагональ дає q = ∞', () => {
    const r = checkDiagonalDominance([[0, 1], [1, 2]]);
    assert.equal(r.q, Infinity);
    assert.ok(!r.strict);
  });
});

describe('system.js — генерація системи за варіантом 11', () => {
  it('позадіагональні елементи aᵢⱼ = sin(i − j) (індекси з 1)', () => {
    const s = LinearSystem.fromVariant(4, 1);
    assert.close(s.A[0][1], Math.sin(1 - 2));
    assert.close(s.A[2][0], Math.sin(3 - 1));
    assert.close(s.A[3][1], Math.sin(4 - 2));
  });

  it('діагональ aᵢᵢ = Σ|aᵢⱼ| + d для d = 1 і d = 0,1', () => {
    for (const d of [1, 0.1]) {
      const s = LinearSystem.fromVariant(5, d);
      for (let i = 0; i < 5; i++) {
        let sum = 0;
        for (let j = 0; j < 5; j++) if (j !== i) sum += Math.abs(Math.sin((i + 1) - (j + 1)));
        assert.close(s.A[i][i], sum + d, 1e-14, `рядок ${i + 1}, d = ${d}:`);
      }
    }
  });

  it('точний розв\'язок x* = 1 і b = A·x* (суми рядків)', () => {
    const s = LinearSystem.fromVariant(10, 1);
    assert.vectorClose(s.xExact, new Array(10).fill(1));
    s.A.forEach((row, i) => assert.close(s.b[i], row.reduce((a, v) => a + v, 0), 1e-13));
  });

  it('строга діагональна перевага для n = 5, 10, 20 при d = 1 і d = 0,1', () => {
    for (const d of D_VALUES) {
      for (const n of SYSTEM_SIZES) {
        const dd = LinearSystem.fromVariant(n, d).diagonalDominance();
        assert.ok(dd.strict && dd.q < 1, `n = ${n}, d = ${d}: q = ${dd.q}`);
      }
    }
  });

  it('некоректний розмір n → RangeError', () => {
    assert.throws(() => LinearSystem.fromVariant(0, 1), RangeError);
    assert.throws(() => LinearSystem.fromVariant(2.5, 1), RangeError);
  });

  it('валідація: неквадратна матриця та невідповідна довжина b', () => {
    assert.throws(() => new LinearSystem([[1, 2], [3]], [1, 2]), Error);
    assert.throws(() => new LinearSystem([[1, 2], [3, 4]], [1]), Error);
  });

  it('withSwappedRows переставляє рядки A і елементи b', () => {
    const s = LinearSystem.fromVariant(3, 1).withSwappedRows(0, 1);
    const o = LinearSystem.fromVariant(3, 1);
    assert.vectorClose(s.A[0], o.A[1]);
    assert.close(s.b[1], o.b[0]);
  });
});

describe('GaussSolver — метод Гаусса з вибором головного елемента', () => {
  const gauss = () => new GaussSolver();

  it('розв\'язує систему 2×2', () => {
    const r = gauss().solve(new LinearSystem([[2, 1], [1, 3]], [3, 5]));
    assert.vectorClose(r.x, [0.8, 1.4], 1e-14);
  });

  it('розв\'язує систему 4×4 з відомим розв\'язком (1, 2, 3, 4)', () => {
    const r = gauss().solve(fromExample('dominant4'));
    assert.vectorClose(r.x, [1, 2, 3, 4], 1e-13);
  });

  it('a₁₁ = 0: вибір головного елемента переставляє рядки і дає правильний розв\'язок', () => {
    const r = gauss().solve(fromExample('zeroPivot'));
    assert.ok(r.swaps >= 1, 'мала бути хоча б одна перестановка');
    assert.vectorClose(r.x, [1, 2, 3], 1e-13);
  });

  it('головним обирається елемент з найбільшим модулем у стовпці', () => {
    const solver = new GaussSolver({ trace: true });
    const r = solver.solve(new LinearSystem([[1, 2], [3, 4]], [5, 11]));
    assert.equal(r.frames[0].phase, 'pivot');
    assert.equal(r.frames[0].pivotRow, 1);
    assert.vectorClose(r.x, [1, 2], 1e-14);
  });

  it('вироджена матриця → SingularMatrixError', () => {
    const e = assert.throws(() => gauss().solve(fromExample('singular')), SingularMatrixError);
    assert.equal(e.step, 2, 'виродженість виявляється у 3-му стовпці:');
  });

  it('нульова матриця → SingularMatrixError на першому кроці', () => {
    const e = assert.throws(() => gauss().solve(new LinearSystem([[0, 0], [0, 0]], [1, 1])), SingularMatrixError);
    assert.equal(e.step, 0);
  });

  it('варіант 11, n = 5, 10, 20: нев\'язка і похибка на рівні машинної точності', () => {
    for (const n of SYSTEM_SIZES) {
      const s = LinearSystem.fromVariant(n, 1);
      const r = gauss().solve(s);
      assert.lessThan(s.residualNorm(r.x), 1e-12, `n = ${n}, нев'язка:`);
      assert.lessThan(s.errorNorm(r.x), 1e-12, `n = ${n}, похибка:`);
    }
  });

  it('не змінює вхідну матрицю і праву частину', () => {
    const s = LinearSystem.fromVariant(5, 1);
    const A0 = cloneMatrix(s.A);
    const b0 = s.b.slice();
    gauss().solve(s);
    s.A.forEach((row, i) => assert.vectorClose(row, A0[i], 0));
    assert.vectorClose(s.b, b0, 0);
  });

  it('визначник з урахуванням знаку перестановок', () => {
    assert.close(gauss().solve(new LinearSystem([[2, 1], [1, 3]], [1, 1])).det, 5, 1e-14);
    assert.close(gauss().solve(new LinearSystem([[0, 1], [1, 0]], [1, 1])).det, -1, 1e-14);
  });

  it('кадри анімації: пошук головного, виключення, зворотний хід', () => {
    const r = new GaussSolver({ trace: true }).solve(LinearSystem.fromVariant(3, 1));
    const phases = new Set(r.frames.map(f => f.phase));
    ['pivot', 'eliminate', 'back'].forEach(p => assert.ok(phases.has(p), `немає фази ${p}`));
    const last = r.frames[r.frames.length - 1];
    assert.equal(last.phase, 'back');
    assert.equal(last.row, 0);
  });
});

describe('JacobiSolver — метод Якобі', () => {
  it('збігається для варіанту 11 (n = 5, d = 1) з похибкою < 1e−9', () => {
    const s = LinearSystem.fromVariant(5, 1);
    const r = new JacobiSolver({ eps: 1e-10 }).solve(s);
    assert.equal(r.status, 'converged');
    assert.lessThan(s.errorNorm(r.x), 1e-9);
  });

  it('розв\'язує систему 4×4 з діагональною перевагою', () => {
    const r = new JacobiSolver({ eps: 1e-12 }).solve(fromExample('dominant4'));
    assert.vectorClose(r.x, [1, 2, 3, 4], 1e-10);
  });

  it('один крок обчислюється лише через x⁽ᵏ⁻¹⁾', () => {
    const r = new JacobiSolver({ maxIter: 1 }).solve(new LinearSystem([[4, 1], [1, 3]], [5, 4]));
    assert.vectorClose(r.x, [5 / 4, 4 / 3], 1e-15);
  });

  it('критерій зупинки: останнє δ < ε, попереднє δ ≥ ε', () => {
    const eps = 1e-8;
    const r = new JacobiSolver({ eps }).solve(LinearSystem.fromVariant(10, 1));
    const n = r.deltas.length;
    assert.lessThan(r.deltas[n - 1], eps);
    assert.ok(r.deltas[n - 2] >= eps);
  });

  it('історія нев\'язок: k + 1 значень, остання = ‖Ax − b‖₂', () => {
    const s = LinearSystem.fromVariant(5, 1);
    const r = new JacobiSolver().solve(s);
    assert.equal(r.residuals.length, r.iterations + 1);
    assert.close(r.residuals[r.residuals.length - 1], s.residualNorm(r.x), 1e-15);
  });

  it('дотримується maxIter → статус max_iter', () => {
    const r = new JacobiSolver({ maxIter: 5 }).solve(LinearSystem.fromVariant(5, 1));
    assert.equal(r.iterations, 5);
    assert.equal(r.status, 'max_iter');
  });

  it('розбіжність без діагональної переваги (ρ = √5/2 > 1) → diverged', () => {
    const r = new JacobiSolver().solve(fromExample('jacobiDiverges'));
    assert.equal(r.status, 'diverged');
  });

  it('збігається без діагональної переваги, якщо ρ(B) < 1 (перевага — лише достатня умова)', () => {
    const r = new JacobiSolver().solve(fromExample('seidelDiverges'));
    assert.equal(r.status, 'converged');
    assert.vectorClose(r.x, [1, 1, 1], 1e-12);
  });

  it('нульовий діагональний елемент → IterativeMethodError', () => {
    assert.throws(() => new JacobiSolver().solve(fromExample('zeroPivot')), IterativeMethodError);
  });

  it('некоректні ε або maxIter → RangeError', () => {
    assert.throws(() => new JacobiSolver({ eps: 0 }), RangeError);
    assert.throws(() => new JacobiSolver({ maxIter: 0 }), RangeError);
  });

  it('x⁽⁰⁾ = x* → зупинка після першої ітерації', () => {
    const r = new JacobiSolver({ x0: [1, 1, 1, 1, 1] }).solve(LinearSystem.fromVariant(5, 1));
    assert.equal(r.iterations, 1);
    assert.equal(r.status, 'converged');
  });
});

describe('SeidelSolver — метод Зейделя', () => {
  it('збігається для варіанту 11 (n = 5, d = 1) з похибкою < 1e−9', () => {
    const s = LinearSystem.fromVariant(5, 1);
    const r = new SeidelSolver({ eps: 1e-10 }).solve(s);
    assert.equal(r.status, 'converged');
    assert.lessThan(s.errorNorm(r.x), 1e-9);
  });

  it('один крок використовує щойно обчислені компоненти', () => {
    const r = new SeidelSolver({ maxIter: 1 }).solve(new LinearSystem([[4, 1], [1, 3]], [5, 4]));
    assert.vectorClose(r.x, [5 / 4, (4 - 5 / 4) / 3], 1e-15);
  });

  it('потребує менше ітерацій, ніж Якобі (n = 5, 10, 20; d = 1 і 0,1)', () => {
    for (const d of D_VALUES) {
      for (const n of SYSTEM_SIZES) {
        const s = LinearSystem.fromVariant(n, d);
        const j = new JacobiSolver().solve(s).iterations;
        const z = new SeidelSolver().solve(s).iterations;
        assert.lessThan(z, j, `n = ${n}, d = ${d}:`);
      }
    }
  });

  it('розбіжність без діагональної переваги (ρ = 2) → diverged', () => {
    const r = new SeidelSolver().solve(fromExample('seidelDiverges'));
    assert.equal(r.status, 'diverged');
  });

  it('збігається там, де Якобі розбігається (ρ = 1/2)', () => {
    const r = new SeidelSolver().solve(fromExample('jacobiDiverges'));
    assert.equal(r.status, 'converged');
    assert.vectorClose(r.x, [1, 1, 1], 1e-9);
  });

  it('нульовий діагональний елемент → IterativeMethodError', () => {
    assert.throws(() => new SeidelSolver().solve(fromExample('zeroPivot')), IterativeMethodError);
  });
});

describe('fileio.js — введення системи з файлу', () => {
  it('розширена матриця з рядком n і x*', () => {
    const s = parseSystemText('2\n2 1 | 3\n1 3 | 5\nx* = 0.8 1.4');
    assert.equal(s.n, 2);
    assert.vectorClose(s.A[1], [1, 3]);
    assert.vectorClose(s.b, [3, 5]);
    assert.vectorClose(s.xExact, [0.8, 1.4]);
  });

  it('без рядка n, коментарі та порожні рядки ігноруються', () => {
    const s = parseSystemText('# коментар\n\n2 1 3\n1 3 5 // ще коментар\n');
    assert.equal(s.n, 2);
    assert.equal(s.xExact, null);
  });

  it('десяткова кома і роздільник «;»', () => {
    const s = parseSystemText('2,5 1 | 3,5\n1;3;4');
    assert.vectorClose(s.A[0], [2.5, 1]);
    assert.close(s.b[0], 3.5);
    assert.vectorClose(s.A[1], [1, 3]);
  });

  it('кома як роздільник чисел (CSV)', () => {
    const s = parseSystemText('2,1,3\n1,3,5');
    assert.vectorClose(s.A[0], [2, 1]);
    assert.vectorClose(s.b, [3, 5]);
  });

  it('окремий рядок b = …', () => {
    const s = parseSystemText('2 1\n1 3\nb = 3 5');
    assert.vectorClose(s.b, [3, 5]);
  });

  it('формат JSON', () => {
    const s = parseSystemText('{"A": [[2, 1], [1, 3]], "b": [3, 5], "xExact": [0.8, 1.4]}');
    assert.equal(s.n, 2);
    assert.vectorClose(s.xExact, [0.8, 1.4]);
  });

  it('помилки: неправильна кількість чисел, нечислове значення, порожній ввід', () => {
    assert.throws(() => parseSystemText('1 2 3\n4 5'), Error);
    assert.throws(() => parseSystemText('1 abc | 3\n4 5 | 6'), Error);
    assert.throws(() => parseSystemText('   '), Error);
    assert.throws(() => parseSystemText('{"A": [[1, 2]], "b": [1]}'), Error);
  });

  it('serializeSystem → parseSystemText зберігає систему', () => {
    const s = LinearSystem.fromVariant(5, 0.1);
    const t = parseSystemText(serializeSystem(s));
    s.A.forEach((row, i) => assert.vectorClose(t.A[i], row, 1e-14));
    assert.vectorClose(t.b, s.b, 1e-14);
    assert.vectorClose(t.xExact, s.xExact);
  });
});
