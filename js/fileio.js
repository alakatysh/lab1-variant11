/**
 * fileio.js — введення системи з тексту або файлу та її збереження.
 *
 * Підтримувані формати:
 * 1) Текстовий (.txt, .csv): кожен рядок — рядок розширеної матриці [A | b]:
 *        # коментар
 *        3                      ← необов'язково: розмір n
 *        4  -1  1 | 4           ← n коефіцієнтів, потім bᵢ (символ «|» необов'язковий)
 *        ...
 *        x* = 1 1 1             ← необов'язково: точний розв'язок для обчислення похибки
 *    Роздільники чисел: пробіл, табуляція, «;» або «,». Якщо числа розділені
 *    пробілами чи «;», кома всередині числа сприймається як десяткова (1,5 = 1.5).
 * 2) JSON: {"A": [[...], ...], "b": [...], "xExact": [...]}.
 */

/** Розбиває рядок тексту на числа; lineNo — для повідомлень про помилки. */
function parseNumberLine(line, lineNo) {
  const cleaned = line.replace(/\|/g, ' ').trim();
  let tokens = cleaned.split(/[\s;]+/).filter(Boolean);
  if (tokens.length === 1 && tokens[0].includes(',')) {
    tokens = tokens[0].split(',').filter(Boolean); // «1,2,3» — кома як роздільник
  } else {
    tokens = tokens.map(t => t.replace(',', '.'));   // «1,5 2,5» — десяткова кома
  }
  return tokens.map(tok => {
    const v = Number(tok);
    if (tok === '' || !Number.isFinite(v)) {
      throw new Error(`Рядок ${lineNo}: «${tok}» не є числом.`);
    }
    return v;
  });
}

/**
 * Перетворює текст (вміст файлу або поля введення) на LinearSystem.
 * @param {string} text
 * @param {string} [label] підпис системи
 * @returns {LinearSystem}
 */
function parseSystemText(text, label = 'Система з файлу') {
  if (typeof text !== 'string' || text.trim() === '') {
    throw new Error('Порожні вхідні дані: введіть матрицю або завантажте файл.');
  }
  const trimmed = text.trim();

  // ---- JSON ----
  if (trimmed.startsWith('{')) {
    let data;
    try {
      data = JSON.parse(trimmed);
    } catch (e) {
      throw new Error('Некоректний JSON: ' + e.message);
    }
    const xExact = data.xExact ?? data.x ?? null;
    return new LinearSystem(data.A, data.b, xExact, { source: 'file', label });
  }

  // ---- Текстовий формат ----
  const rows = [];
  let xExact = null;
  let bLine = null;
  const lines = text.split(/\r?\n/);

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = raw.replace(/(#|\/\/).*$/, '').trim();
    if (!line) return;

    const exactMatch = line.match(/^x\s*\*?\s*[:=](.*)$/i);
    if (exactMatch) {
      xExact = parseNumberLine(exactMatch[1], lineNo);
      return;
    }
    const bMatch = line.match(/^b\s*[:=](.*)$/i);
    if (bMatch) {
      bLine = parseNumberLine(bMatch[1], lineNo);
      return;
    }
    rows.push({ lineNo, values: parseNumberLine(line, lineNo) });
  });

  if (rows.length === 0) throw new Error('Не знайдено жодного рядка з коефіцієнтами.');

  // Необов'язковий перший рядок з розміром n.
  if (rows[0].values.length === 1 && Number.isInteger(rows[0].values[0]) && rows.length === rows[0].values[0] + 1) {
    rows.shift();
  }

  const n = rows.length;
  const A = [];
  const b = [];
  const expected = bLine ? n : n + 1;
  for (const r of rows) {
    if (r.values.length !== expected) {
      throw new Error(
        `Рядок ${r.lineNo}: очікується ${expected} чисел (${bLine ? 'коефіцієнти A' : 'n коефіцієнтів і bᵢ'}), ` +
        `отримано ${r.values.length}. Матриця має бути квадратною (${n}×${n}).`
      );
    }
    A.push(r.values.slice(0, n));
    if (!bLine) b.push(r.values[n]);
  }

  return new LinearSystem(A, bLine ?? b, xExact, { source: 'file', label });
}

/** Форматує число компактно, без втрати точності. */
function formatNumber(v) {
  if (Number.isInteger(v)) return String(v);
  return String(Number(v.toPrecision(15)));
}

/** Перетворює систему на текст у форматі, який читає parseSystemText. */
function serializeSystem(system) {
  const lines = [
    `# ${system.label}`,
    '# Формат: a_i1 ... a_in | b_i ; останній рядок (необов\'язково) — точний розв\'язок',
    String(system.n)
  ];
  for (let i = 0; i < system.n; i++) {
    lines.push(system.A[i].map(formatNumber).join(' ') + ' | ' + formatNumber(system.b[i]));
  }
  if (system.xExact) lines.push('x* = ' + system.xExact.map(formatNumber).join(' '));
  return lines.join('\n');
}

/**
 * Вбудовані приклади (ті самі файли лежать у папці data/).
 * Вбудовано в код, бо з file:// браузер не дозволяє читати сусідні файли без вибору користувачем.
 */
const EXAMPLES = Object.freeze({
  dominant4: {
    title: '4×4 з діагональною перевагою (x* = 1, 2, 3, 4)',
    text: `# Система 4×4 зі строгою діагональною перевагою
4
10 -1  2  0 | 14
-1 11 -1  3 | 30
 2 -1 10 -1 | 26
 0  3 -1  8 | 35
x* = 1 2 3 4`
  },
  zeroPivot: {
    title: '3×3 з a₁₁ = 0 (потрібен вибір головного елемента)',
    text: `# a11 = 0: Гаусс без вибору головного елемента ділить на нуль
3
0  2 1 | 7
1 -1 2 | 5
3  1 1 | 8
x* = 1 2 3`
  },
  singular: {
    title: '3×3 вироджена (det A = 0)',
    text: `# Рядки лінійно залежні: R3 = 2·R2 − R1
3
1 2 3 | 6
4 5 6 | 15
7 8 9 | 24`
  },
  jacobiDiverges: {
    title: 'Без переваги: Якобі розбігається, Зейдель збігається',
    text: `# Немає діагональної переваги; ρ(Якобі) = √5/2 > 1, ρ(Зейдель) = 1/2
3
 2 -1 1 | 2
 2  2 2 | 6
-1 -1 2 | 0
x* = 1 1 1`
  },
  seidelDiverges: {
    title: 'Без переваги: Якобі збігається, Зейдель розбігається',
    text: `# Немає діагональної переваги; ρ(Якобі) = 0, ρ(Зейдель) = 2
3
1 2 -2 | 1
1 1  1 | 3
2 2  1 | 5
x* = 1 1 1`
  }
});
