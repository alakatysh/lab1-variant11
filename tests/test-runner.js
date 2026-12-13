/**
 * test-runner.js — мінімальний фреймворк для модульних тестів у браузері
 * (без залежностей, тому тести запускаються простим відкриттям tests/tests.html).
 *
 * API: describe(name, fn), it(name, fn), assert.*
 */

const TestRunner = (() => {
  const suites = [];
  let current = null;

  class AssertionError extends Error {
    constructor(message) {
      super(message);
      this.name = 'AssertionError';
    }
  }

  function describe(name, fn) {
    current = { name, tests: [] };
    suites.push(current);
    fn();
    current = null;
  }

  function it(name, fn) {
    if (!current) throw new Error('it() має викликатися всередині describe()');
    current.tests.push({ name, fn });
  }

  const fmt = v => (Array.isArray(v) ? `[${v.map(x => (typeof x === 'number' ? +x.toPrecision(6) : x)).join(', ')}]` : String(v));

  const assert = {
    ok(value, msg = 'очікувалось true') {
      if (!value) throw new AssertionError(msg);
    },
    equal(actual, expected, msg = '') {
      if (actual !== expected) throw new AssertionError(`${msg} очікувалось ${fmt(expected)}, отримано ${fmt(actual)}`.trim());
    },
    close(actual, expected, tol = 1e-12, msg = '') {
      if (!(Math.abs(actual - expected) <= tol)) {
        throw new AssertionError(`${msg} |${actual} − ${expected}| > ${tol}`.trim());
      }
    },
    vectorClose(actual, expected, tol = 1e-12, msg = '') {
      if (!actual || actual.length !== expected.length) {
        throw new AssertionError(`${msg} різна довжина векторів: ${fmt(actual)} vs ${fmt(expected)}`.trim());
      }
      for (let i = 0; i < expected.length; i++) {
        if (!(Math.abs(actual[i] - expected[i]) <= tol)) {
          throw new AssertionError(`${msg} компонента ${i + 1}: ${actual[i]} ≠ ${expected[i]} (tol ${tol})`.trim());
        }
      }
    },
    lessThan(actual, bound, msg = '') {
      if (!(actual < bound)) throw new AssertionError(`${msg} очікувалось ${actual} < ${bound}`.trim());
    },
    throws(fn, ErrorType = Error, msg = '') {
      try {
        fn();
      } catch (e) {
        if (!(e instanceof ErrorType)) {
          throw new AssertionError(`${msg} очікувалась помилка ${ErrorType.name}, отримано ${e.name}: ${e.message}`.trim());
        }
        return e;
      }
      throw new AssertionError(`${msg} очікувалась помилка ${ErrorType.name}, але її не було`.trim());
    }
  };

  /** Запускає всі тести; повертає підсумок. */
  function run() {
    const report = { passed: 0, failed: 0, suites: [], durationMs: 0 };
    const t0 = performance.now();
    for (const s of suites) {
      const sr = { name: s.name, tests: [] };
      for (const t of s.tests) {
        try {
          t.fn();
          sr.tests.push({ name: t.name, ok: true });
          report.passed++;
        } catch (e) {
          sr.tests.push({ name: t.name, ok: false, error: `${e.name}: ${e.message}` });
          report.failed++;
        }
      }
      report.suites.push(sr);
    }
    report.durationMs = performance.now() - t0;
    return report;
  }

  /** Виводить звіт у DOM-елемент. */
  function renderTo(el, report) {
    const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    let html = `<p class="summary ${report.failed ? 'fail' : 'pass'}">` +
      `${report.failed ? '✘' : '✔'} Пройдено ${report.passed} з ${report.passed + report.failed} тестів ` +
      `(${report.durationMs.toFixed(0)} мс)</p>`;
    for (const s of report.suites) {
      html += `<h2>${esc(s.name)}</h2><ul>`;
      for (const t of s.tests) {
        html += `<li class="${t.ok ? 'pass' : 'fail'}">${t.ok ? '✔' : '✘'} ${esc(t.name)}` +
          (t.ok ? '' : `<div class="err">${esc(t.error)}</div>`) + '</li>';
      }
      html += '</ul>';
    }
    el.innerHTML = html;
  }

  return { describe, it, assert, run, renderTo, AssertionError };
})();

const { describe, it, assert } = TestRunner;
