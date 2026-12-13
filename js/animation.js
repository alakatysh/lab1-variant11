/**
 * animation.js — керування покроковою анімацією через requestAnimationFrame.
 *
 * Контролер нічого не знає про методи: він лише перебирає номери кадрів 0..count−1
 * з заданою швидкістю (кадрів за секунду) і викликає onFrame(index).
 * Що саме малювати для кадру, вирішує app.js (матриця Гаусса чи ітерація Якобі/Зейделя).
 */

class AnimationController {
  /**
   * @param {{onFrame: function(number), onStateChange?: function(string)}} callbacks
   */
  constructor({ onFrame, onStateChange = () => {} }) {
    this.onFrame = onFrame;
    this.onStateChange = onStateChange;
    this.count = 0;      // кількість кадрів
    this.index = 0;      // поточний кадр
    this.fps = 4;        // швидкість, кадрів/с
    this.playing = false;
    this._raf = null;
    this._last = 0;
    this._acc = 0;
  }

  /** Завантажує нову послідовність кадрів (без запуску). */
  load(count) {
    this.pause();
    this.count = count;
    this.index = 0;
    this.onFrame(this.index);
    this.onStateChange('loaded');
  }

  get loaded() {
    return this.count > 0;
  }

  play() {
    if (!this.loaded) return;
    if (this.index >= this.count - 1) this.index = 0; // повтор з початку
    this.playing = true;
    this._last = performance.now();
    this._acc = 0;
    this.onStateChange('playing');
    this._raf = requestAnimationFrame(t => this._tick(t));
  }

  pause() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    if (this.playing) {
      this.playing = false;
      this.onStateChange('paused');
    }
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  /** Крок уперед/назад на delta кадрів (анімація ставиться на паузу). */
  step(delta = 1) {
    if (!this.loaded) return;
    this.pause();
    this.seek(this.index + delta);
  }

  seek(index) {
    if (!this.loaded) return;
    this.index = Math.max(0, Math.min(this.count - 1, index));
    this.onFrame(this.index);
    if (this.index === this.count - 1) this.onStateChange('finished');
  }

  /** Повне скидання анімації. */
  stop() {
    this.pause();
    this.count = 0;
    this.index = 0;
    this.onStateChange('stopped');
  }

  setSpeed(fps) {
    this.fps = Math.max(0.5, Math.min(60, fps));
  }

  _tick(now) {
    if (!this.playing) return;
    this._acc += now - this._last;
    this._last = now;
    const interval = 1000 / this.fps;
    let changed = false;
    while (this._acc >= interval) {
      this._acc -= interval;
      if (this.index < this.count - 1) {
        this.index++;
        changed = true;
      }
    }
    if (changed) this.onFrame(this.index);
    if (this.index >= this.count - 1) {
      this.playing = false;
      this._raf = null;
      this.onStateChange('finished');
      return;
    }
    this._raf = requestAnimationFrame(t => this._tick(t));
  }
}
