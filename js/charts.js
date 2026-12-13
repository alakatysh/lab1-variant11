/**
 * charts.js — побудова графіків на HTML5 Canvas без сторонніх бібліотек.
 *
 * Основні можливості:
 *  • автоматичне масштабування осей X та Y: мінімум і максимум рахуються з даних
 *    усіх серій, додається відступ, тож графік завжди лишається у видимій зоні;
 *  • логарифмічна шкала Y (для графіків збіжності);
 *  • «красиві» поділки осей (крок 1, 2 або 5 × 10ᵏ);
 *  • кілька підграфіків на одному полотні (area);
 *  • дві теми: темна (інтерфейс) і світла (експорт у PNG для звіту);
 *  • збереження координат точок для підказок (tooltip) при наведенні миші.
 */

const CHART_THEMES = Object.freeze({
  dark: {
    background: '#0f172a',
    plotBackground: '#111c33',
    grid: '#1e293b',
    axis: '#475569',
    text: '#94a3b8',
    title: '#e2e8f0',
    legendBg: 'rgba(15, 23, 42, 0.85)',
    series: { exact: '#e2e8f0', gauss: '#38bdf8', jacobi: '#fb923c', seidel: '#4ade80', eps: '#f87171', ghost: '#64748b' }
  },
  light: {
    background: '#ffffff',
    plotBackground: '#ffffff',
    grid: '#e5e7eb',
    axis: '#6b7280',
    text: '#374151',
    title: '#111827',
    legendBg: 'rgba(255, 255, 255, 0.92)',
    series: { exact: '#111827', gauss: '#0284c7', jacobi: '#ea580c', seidel: '#16a34a', eps: '#dc2626', ghost: '#9ca3af' }
  }
});

const SUPERSCRIPT = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };

/** «10⁻⁸» замість 1e-8 — підпис степеня для логарифмічної осі. */
function powerOfTenLabel(exp) {
  if (exp === 0) return '1';
  return '10' + String(exp).split('').map(ch => SUPERSCRIPT[ch] || ch).join('');
}

/**
 * «Красиві» поділки на відрізку [min, max]: крок 1·10ᵏ, 2·10ᵏ або 5·10ᵏ.
 * @returns {{ticks: number[], step: number}}
 */
function niceTicks(min, max, maxCount = 8, integerOnly = false) {
  const span = max - min;
  if (!(span > 0)) return { ticks: [min], step: 1 };
  const rough = span / Math.max(1, maxCount);
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / mag;
  let step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  if (integerOnly) step = Math.max(1, Math.round(step));
  const ticks = [];
  const start = Math.ceil(min / step - 1e-9) * step;
  for (let v = start; v <= max + step * 1e-9; v += step) {
    ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  }
  return { ticks, step };
}

/** Підпис поділки з кількістю знаків після коми, що відповідає кроку. */
function formatTick(v, step) {
  const decimals = Math.min(8, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
  return v.toFixed(decimals);
}

class ChartRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {'dark'|'light'} theme
   */
  constructor(canvas, theme = 'dark') {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.theme = CHART_THEMES[theme] || CHART_THEMES.dark;
    this.width = canvas.width;
    this.height = canvas.height;
    this.hitPoints = []; // точки для підказок: {sx, sy, text}
    this.fontFamily = "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif";
  }

  /** Змінює розмір полотна з урахуванням devicePixelRatio (чіткість на Retina-екранах). */
  resize(width, height, pixelRatio = (typeof window !== 'undefined' && window.devicePixelRatio) || 1) {
    this.width = Math.max(200, Math.floor(width));
    this.height = Math.max(150, Math.floor(height));
    this.canvas.width = Math.round(this.width * pixelRatio);
    this.canvas.height = Math.round(this.height * pixelRatio);
    this.canvas.style.width = this.width + 'px';
    this.canvas.style.height = this.height + 'px';
    this.ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  /** Очищує полотно та заливає фон теми. */
  clear() {
    const { ctx } = this;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
    ctx.fillStyle = this.theme.background;
    ctx.fillRect(0, 0, this.width, this.height);
    this.hitPoints = [];
  }

  font(size, weight = 'normal') {
    return `${weight} ${size}px ${this.fontFamily}`;
  }

  /**
   * Автомасштабування: обчислює межі осей за всіма точками всіх серій.
   * @param {Array} series серії {points: [{x, y}]}
   * @param {{logY?: boolean, xRange?: [number, number], yExtra?: number[]}} opts
   */
  computeBounds(series, opts = {}) {
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    const consider = (x, y) => {
      const ty = opts.logY ? (y > 0 ? Math.log10(y) : NaN) : y;
      if (!Number.isFinite(x) || !Number.isFinite(ty)) return;
      if (x < xMin) xMin = x;
      if (x > xMax) xMax = x;
      if (ty < yMin) yMin = ty;
      if (ty > yMax) yMax = ty;
    };
    for (const s of series) for (const p of s.points) consider(p.x, p.y);
    for (const y of opts.yExtra || []) consider(Number.isFinite(xMin) ? xMin : 0, y);

    if (!Number.isFinite(xMin)) { xMin = 0; xMax = 1; }
    if (!Number.isFinite(yMin)) { yMin = 0; yMax = 1; }
    if (opts.xRange) [xMin, xMax] = opts.xRange;

    // Вісь Y: якщо всі значення (майже) однакові — штучно розширюємо діапазон,
    // інакше додаємо 8 % зверху і знизу, щоб точки не прилипали до рамки.
    let dy = yMax - yMin;
    const scale = Math.max(1, Math.abs(yMax), Math.abs(yMin));
    if (dy < 1e-9 * scale) {
      const c = (yMin + yMax) / 2;
      const half = opts.logY ? 1 : Math.max(Math.abs(c) * 0.1, 0.1);
      yMin = c - half;
      yMax = c + half;
    } else {
      yMin -= dy * 0.08;
      yMax += dy * 0.08;
    }

    // Вісь X: 3 % відступу (для дискретних індексів — пів кроку).
    let dx = xMax - xMin;
    if (!(dx > 0)) { xMin -= 1; xMax += 1; dx = 2; }
    const padX = opts.integerX ? Math.max(0.5, dx * 0.03) : dx * 0.03;
    if (!opts.xRange) {
      xMin -= padX;
      xMax += padX;
    }
    return { xMin, xMax, yMin, yMax, logY: !!opts.logY };
  }

  /** Перетворення координат задачі в піксельні координати поточного підграфіка. */
  toScreen(x, y) {
    const { pa, bounds } = this;
    const ty = bounds.logY ? Math.log10(y) : y;
    return {
      x: pa.left + ((x - bounds.xMin) / (bounds.xMax - bounds.xMin)) * (pa.right - pa.left),
      y: pa.bottom - ((ty - bounds.yMin) / (bounds.yMax - bounds.yMin)) * (pa.bottom - pa.top)
    };
  }

  /** Сітка, поділки, підписи осей та заголовок. */
  drawAxes(opts = {}) {
    const { ctx, pa, bounds, theme } = this;
    ctx.fillStyle = theme.plotBackground;
    ctx.fillRect(pa.left, pa.top, pa.right - pa.left, pa.bottom - pa.top);

    ctx.lineWidth = 1;
    ctx.font = this.font(11);
    ctx.fillStyle = theme.text;

    // Поділки X
    const xt = niceTicks(bounds.xMin, bounds.xMax, Math.max(3, Math.floor((pa.right - pa.left) / 80)), opts.integerX);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const v of xt.ticks) {
      const sx = pa.left + ((v - bounds.xMin) / (bounds.xMax - bounds.xMin)) * (pa.right - pa.left);
      ctx.strokeStyle = theme.grid;
      ctx.beginPath();
      ctx.moveTo(sx, pa.top);
      ctx.lineTo(sx, pa.bottom);
      ctx.stroke();
      ctx.fillText(opts.integerX ? String(Math.round(v)) : formatTick(v, xt.step), sx, pa.bottom + 6);
    }

    // Поділки Y (на логарифмічній шкалі — цілі степені десяти)
    const maxYTicks = Math.max(3, Math.floor((pa.bottom - pa.top) / 38));
    let yt;
    if (bounds.logY) {
      const lo = Math.ceil(bounds.yMin), hi = Math.floor(bounds.yMax);
      const stepE = Math.max(1, Math.ceil((hi - lo + 1) / maxYTicks));
      const ticks = [];
      for (let e = lo; e <= hi; e++) if ((e - lo) % stepE === 0) ticks.push(e);
      yt = { ticks, step: stepE };
    } else {
      yt = niceTicks(bounds.yMin, bounds.yMax, maxYTicks);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const v of yt.ticks) {
      const sy = pa.bottom - ((v - bounds.yMin) / (bounds.yMax - bounds.yMin)) * (pa.bottom - pa.top);
      ctx.strokeStyle = theme.grid;
      ctx.beginPath();
      ctx.moveTo(pa.left, sy);
      ctx.lineTo(pa.right, sy);
      ctx.stroke();
      ctx.fillText(bounds.logY ? powerOfTenLabel(v) : formatTick(v, yt.step), pa.left - 8, sy);
    }

    // Рамка області побудови
    ctx.strokeStyle = theme.axis;
    ctx.strokeRect(pa.left, pa.top, pa.right - pa.left, pa.bottom - pa.top);

    // Підписи осей і заголовок
    ctx.fillStyle = theme.text;
    ctx.font = this.font(12);
    if (opts.xLabel) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(opts.xLabel, (pa.left + pa.right) / 2, this.area.y + this.area.h - 4);
    }
    if (opts.yLabel) {
      ctx.save();
      ctx.translate(this.area.x + 14, (pa.top + pa.bottom) / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.yLabel, 0, 0);
      ctx.restore();
    }
    if (opts.title) {
      ctx.fillStyle = theme.title;
      ctx.font = this.font(14, '600');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(opts.title, pa.left, pa.top - 10);
    }
  }

  /** Маркер точки: коло, квадрат, трикутник або ромб. */
  drawMarker(sx, sy, shape, size, color, filled = true) {
    const { ctx } = this;
    ctx.beginPath();
    switch (shape) {
      case 'square':
        ctx.rect(sx - size, sy - size, size * 2, size * 2);
        break;
      case 'triangle':
        ctx.moveTo(sx, sy - size * 1.2);
        ctx.lineTo(sx + size * 1.1, sy + size * 0.9);
        ctx.lineTo(sx - size * 1.1, sy + size * 0.9);
        ctx.closePath();
        break;
      case 'diamond':
        ctx.moveTo(sx, sy - size * 1.3);
        ctx.lineTo(sx + size * 1.1, sy);
        ctx.lineTo(sx, sy + size * 1.3);
        ctx.lineTo(sx - size * 1.1, sy);
        ctx.closePath();
        break;
      default:
        ctx.arc(sx, sy, size, 0, Math.PI * 2);
    }
    if (filled) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  /**
   * Малює підграфік.
   * @param {Array} series серії: {label, color, points, line?, width?, dash?, marker?, markerSize?, xOffset?, hollow?, tooltip?}
   * @param {object} opts {area, title, xLabel, yLabel, logY, integerX, xRange, yExtra, hLines, legend}
   * @returns {object} межі осей (для перевірки автомасштабування)
   */
  plot(series, opts = {}) {
    const { ctx } = this;
    this.area = opts.area || { x: 0, y: 0, w: this.width, h: this.height };
    const a = this.area;
    this.pa = { left: a.x + 70, right: a.x + a.w - 20, top: a.y + 34, bottom: a.y + a.h - 46 };
    this.bounds = this.computeBounds(series, opts);
    this.drawAxes(opts);

    // Усе, що виходить за межі області побудови, обрізається (clip).
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.pa.left, this.pa.top, this.pa.right - this.pa.left, this.pa.bottom - this.pa.top);
    ctx.clip();

    // Горизонтальні допоміжні лінії (наприклад, рівень ε)
    for (const h of opts.hLines || []) {
      if (this.bounds.logY && !(h.y > 0)) continue;
      const p = this.toScreen(this.bounds.xMin, h.y);
      ctx.strokeStyle = h.color;
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(this.pa.left, p.y);
      ctx.lineTo(this.pa.right, p.y);
      ctx.stroke();
      ctx.setLineDash([]);
      if (h.label) {
        ctx.fillStyle = h.color;
        ctx.font = this.font(11);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(h.label, this.pa.right - 6, p.y - 3);
      }
    }

    this.plotted = []; // екранні координати всіх точок підграфіка — для вибору місця легенди
    for (const s of series) {
      const visible = s.points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y) && (!this.bounds.logY || p.y > 0));
      const off = s.xOffset || 0;
      if (s.line !== false && visible.length > 1) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width || 2;
        ctx.setLineDash(s.dash || []);
        ctx.beginPath();
        visible.forEach((p, i) => {
          const sp = this.toScreen(p.x + off, p.y);
          if (i === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }
      for (const p of visible) {
        const sp = this.toScreen(p.x + off, p.y);
        this.plotted.push(sp);
        if (s.marker) this.drawMarker(sp.x, sp.y, s.marker, s.markerSize || 4, s.color, !s.hollow);
        if (s.tooltip !== false) {
          this.hitPoints.push({ sx: sp.x, sy: sp.y, text: s.tooltipText ? s.tooltipText(p) : `${s.label}: (${p.x}; ${p.y})` });
        }
      }
    }
    ctx.restore();

    if (opts.legend !== false) this.drawLegend(series.filter(s => s.label), opts.legendPos);
    return this.bounds;
  }

  /**
   * Легенда всередині області побудови. position = 'auto' (типово) — обирається той кут,
   * де легенда закриває найменше точок даних; можна задати 'top-right', 'bottom-right' тощо.
   */
  drawLegend(series, position = 'auto') {
    if (series.length === 0) return;
    const { ctx, pa, theme } = this;
    ctx.font = this.font(12);
    const rowH = 18;
    const w = Math.max(...series.map(s => ctx.measureText(s.label).width)) + 44;
    const h = series.length * rowH + 10;
    const spots = {
      'top-right': [pa.right - w - 8, pa.top + 8],
      'top-left': [pa.left + 8, pa.top + 8],
      'bottom-right': [pa.right - w - 8, pa.bottom - h - 8],
      'bottom-left': [pa.left + 8, pa.bottom - h - 8],
      'middle-right': [pa.right - w - 8, (pa.top + pa.bottom - h) / 2]
    };
    let [x, y] = spots[position] || spots['top-right'];
    if (!spots[position]) {
      // Автовибір: рахуємо, скільки точок потрапляє під прямокутник легенди (із запасом 8 px).
      let best = Infinity;
      for (const [sx, sy] of Object.values(spots)) {
        const covered = (this.plotted || []).filter(p =>
          p.x >= sx - 8 && p.x <= sx + w + 8 && p.y >= sy - 8 && p.y <= sy + h + 8).length;
        if (covered < best) {
          best = covered;
          [x, y] = [sx, sy];
        }
      }
    }
    ctx.fillStyle = theme.legendBg;
    ctx.strokeStyle = theme.axis;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    series.forEach((s, i) => {
      const cy = y + 5 + rowH * i + rowH / 2;
      if (s.line !== false) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width || 2;
        ctx.setLineDash(s.dash || []);
        ctx.beginPath();
        ctx.moveTo(x + 8, cy);
        ctx.lineTo(x + 30, cy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (s.marker) this.drawMarker(x + 19, cy, s.marker, 4, s.color, !s.hollow);
      ctx.fillStyle = theme.title;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.label, x + 36, cy);
    });
  }

  /** Текстовий рядок (підпис стану, формула тощо). */
  text(str, x, y, { size = 13, color = null, align = 'left', weight = 'normal', baseline = 'alphabetic' } = {}) {
    const { ctx } = this;
    ctx.font = this.font(size, weight);
    ctx.fillStyle = color || this.theme.title;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(str, x, y);
  }

  /** Найближча до курсора точка в радіусі radius пікселів (для підказок). */
  findNearest(mx, my, radius = 10) {
    let best = null;
    let bestD = radius * radius;
    for (const p of this.hitPoints) {
      const d = (p.sx - mx) ** 2 + (p.sy - my) ** 2;
      if (d <= bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }
}
