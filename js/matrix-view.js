/**
 * matrix-view.js — візуалізація покрокової роботи методу Гаусса.
 *
 * Малює розширену матрицю [A | b] у вигляді таблиці на полотні та підсвічує:
 *  • синім      — стовпець, у якому шукається головний елемент;
 *  • помаранчевим — сам головний елемент (max |aᵢₖ|);
 *  • фіолетовим — рядки, що переставляються;
 *  • зеленим    — ведучий рядок Rₖ під час виключення;
 *  • жовтим     — рядок Rᵢ, з якого віднімається mᵢₖ·Rₖ;
 *  • праворуч   — вектор x, що заповнюється під час зворотного ходу.
 * Розміри клітинок і шрифту підбираються автоматично під n та розмір полотна.
 */

const MATRIX_COLORS = Object.freeze({
  dark: {
    cell: '#1e293b', zero: '#151f33', border: '#334155', text: '#e2e8f0', muted: '#64748b',
    search: 'rgba(56, 189, 248, 0.22)', pivot: '#fb923c', pivotText: '#0f172a',
    swap: 'rgba(192, 132, 252, 0.35)', pivotRow: 'rgba(74, 222, 128, 0.22)', target: 'rgba(250, 204, 21, 0.28)',
    back: 'rgba(56, 189, 248, 0.28)', xCell: '#0c4a6e'
  },
  light: {
    cell: '#f8fafc', zero: '#eef2f7', border: '#cbd5e1', text: '#0f172a', muted: '#94a3b8',
    search: 'rgba(2, 132, 199, 0.18)', pivot: '#f97316', pivotText: '#ffffff',
    swap: 'rgba(147, 51, 234, 0.22)', pivotRow: 'rgba(22, 163, 74, 0.18)', target: 'rgba(234, 179, 8, 0.30)',
    back: 'rgba(2, 132, 199, 0.22)', xCell: '#dbeafe'
  }
});

class MatrixRenderer {
  /**
   * @param {ChartRenderer} chart рендерер, чиє полотно та тема використовуються
   */
  constructor(chart) {
    this.chart = chart;
  }

  get colors() {
    return this.chart.theme === CHART_THEMES.light ? MATRIX_COLORS.light : MATRIX_COLORS.dark;
  }

  /** Текстовий опис кадру (виводиться над матрицею і в панелі стану). */
  static describe(frame, n) {
    switch (frame.phase) {
      case 'init':
        return `Початкова розширена матриця [A | b], n = ${n}`;
      case 'pivot':
        return `Крок k = ${frame.k + 1}: головний елемент у стовпці ${frame.k + 1} — ` +
          `a = ${frame.pivotValue.toFixed(4)} (рядок ${frame.pivotRow + 1})`;
      case 'swap':
        return `Перестановка рядків R${frame.k + 1} ↔ R${frame.pivotRow + 1}`;
      case 'eliminate':
        return `R${frame.row + 1} ← R${frame.row + 1} − m·R${frame.k + 1},  m = ${frame.factor.toFixed(5)}`;
      case 'back':
        return `Зворотний хід: x${frame.row + 1} = ${frame.x[frame.row].toFixed(8)}`;
      case 'singular':
        return `Крок k = ${frame.k + 1}: у стовпці ${frame.k + 1} немає ненульового головного елемента — матриця вироджена`;
      case 'done':
        return `Готово: верхня трикутна матриця, x знайдено (‖Ax − b‖₂ = ${frame.residual.toExponential(2)})`;
      default:
        return '';
    }
  }

  /** Форматування числа під ширину клітинки. */
  static format(v, cellW) {
    if (Math.abs(v) < 1e-12) return '0';
    if (cellW >= 70) return v.toFixed(3);
    if (cellW >= 46) return v.toFixed(2);
    return v.toFixed(1);
  }

  /**
   * Малює один кадр анімації.
   * @param {object} frame кадр із GaussSolver (phase, k, row, pivotRow, M, x)
   * @param {{x:number, y:number, w:number, h:number}} [area]
   */
  draw(frame, area) {
    const chart = this.chart;
    const { ctx } = chart;
    const c = this.colors;
    const M = frame.M;
    const n = M.length;
    const a = area || { x: 0, y: 0, w: chart.width, h: chart.height };

    const showX = frame.phase === 'back' || frame.phase === 'done';
    const cols = n + 1 + (showX ? 1 : 0);
    const left = a.x + 46;
    const top = a.y + 64;
    const gap = 10; // відступ між A і b та між b і x
    const cellW = Math.min(112, (a.w - 46 - 34 - gap * (showX ? 2 : 1)) / cols);
    const cellH = Math.min(52, (a.h - 64 - 12) / n);
    const fontSize = Math.max(8, Math.min(16, Math.floor(Math.min(cellH * 0.45, cellW * 0.22))));
    const showNumbers = cellW >= 26 && cellH >= 12;

    // Підпис кадру
    chart.text(MatrixRenderer.describe(frame, n), a.x + 10, a.y + 22, { size: 14, weight: '600' });

    const colX = j => left + j * cellW + (j >= n ? gap : 0) + (j >= n + 1 ? gap : 0);
    const rowY = i => top + i * cellH;

    // Заголовки стовпців
    ctx.font = chart.font(Math.max(9, fontSize - 1));
    ctx.fillStyle = c.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let j = 0; j <= n; j++) {
      if (n <= 25 || j % 5 === 0 || j === n) ctx.fillText(j < n ? String(j + 1) : 'b', colX(j) + cellW / 2, top - 4);
    }
    if (showX) ctx.fillText('x', colX(n + 1) + cellW / 2, top - 4);

    for (let i = 0; i < n; i++) {
      // Підпис рядка
      ctx.fillStyle = c.muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`R${i + 1}`, left - 6, rowY(i) + cellH / 2);

      for (let j = 0; j <= n; j++) {
        const x = colX(j);
        const y = rowY(i);
        const v = M[i][j];
        ctx.fillStyle = Math.abs(v) < 1e-12 ? c.zero : c.cell;
        ctx.fillRect(x, y, cellW, cellH);

        // Підсвічування відповідно до фази
        let overlay = null;
        if ((frame.phase === 'pivot' || frame.phase === 'singular') && j === frame.k && i >= frame.k) overlay = c.search;
        if (frame.phase === 'singular' && j === frame.k && i >= frame.k) overlay = 'rgba(248, 113, 113, 0.35)';
        if (frame.phase === 'swap' && (i === frame.k || i === frame.pivotRow)) overlay = c.swap;
        if (frame.phase === 'eliminate') {
          if (i === frame.k && j >= frame.k) overlay = c.pivotRow;
          if (i === frame.row && j >= frame.k) overlay = c.target;
        }
        if (frame.phase === 'back' && i === frame.row && j >= i) overlay = c.back;
        if (overlay) {
          ctx.fillStyle = overlay;
          ctx.fillRect(x, y, cellW, cellH);
        }

        const isPivot = (frame.phase === 'pivot' && i === frame.pivotRow && j === frame.k) ||
          ((frame.phase === 'swap' || frame.phase === 'eliminate') && i === frame.k && j === frame.k);
        if (isPivot) {
          ctx.fillStyle = c.pivot;
          ctx.fillRect(x + 1, y + 1, cellW - 2, cellH - 2);
        }

        ctx.strokeStyle = c.border;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);

        if (showNumbers) {
          ctx.font = chart.font(fontSize, isPivot ? '700' : 'normal');
          ctx.fillStyle = isPivot ? c.pivotText : (Math.abs(v) < 1e-12 ? c.muted : c.text);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(MatrixRenderer.format(v, cellW), x + cellW / 2, y + cellH / 2 + 1);
        }
      }

      // Стовпець x під час зворотного ходу
      if (showX) {
        const x = colX(n + 1);
        const y = rowY(i);
        const known = frame.phase === 'done' || i >= frame.row;
        ctx.fillStyle = known ? c.xCell : c.zero;
        ctx.fillRect(x, y, cellW, cellH);
        ctx.strokeStyle = c.border;
        ctx.strokeRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
        if (known && showNumbers) {
          ctx.font = chart.font(fontSize, '600');
          ctx.fillStyle = c.text;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(MatrixRenderer.format(frame.x[i], cellW), x + cellW / 2, y + cellH / 2 + 1);
        }
      }
    }

    // Вертикальна риска між A та b
    const sepX = colX(n) - gap / 2;
    ctx.strokeStyle = c.muted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sepX, top - 2);
    ctx.lineTo(sepX, rowY(n - 1) + cellH + 2);
    ctx.stroke();

    // Стрілка перестановки рядків
    if (frame.phase === 'swap') {
      const xArrow = colX(n) + cellW + 8 + (showX ? cellW + gap : 0);
      const y1 = rowY(frame.k) + cellH / 2;
      const y2 = rowY(frame.pivotRow) + cellH / 2;
      ctx.strokeStyle = c.pivot;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(xArrow, y1);
      ctx.lineTo(xArrow + 12, y1);
      ctx.lineTo(xArrow + 12, y2);
      ctx.lineTo(xArrow, y2);
      ctx.stroke();
      ctx.fillStyle = c.pivot;
      for (const yy of [y1, y2]) {
        ctx.beginPath();
        ctx.moveTo(xArrow, yy);
        ctx.lineTo(xArrow + 6, yy - 4);
        ctx.lineTo(xArrow + 6, yy + 4);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}
