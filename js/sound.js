/**
 * SoundManager — Web Audio API 기반 경량 효과음
 *
 * 외부 파일 없이 코드로 사운드를 합성한다.
 * 서버리스 GitHub Pages 배포에 최적.
 */

const SoundManager = {
  _ctx: null,
  _enabled: true,
  _volume: 0.3,
  _activeOscillators: [],
  _maxOscillators: 5,

  /**
   * AudioContext를 초기화한다.
   * 유저 인터랙션(click) 후에 호출해야 한다.
   */
  _ensureContext() {
    if (!this._ctx) {
      this._ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this._ctx.state === 'suspended') {
      this._ctx.resume();
    }
    return this._ctx;
  },

  /** 사운드 on/off 토글 */
  toggle() {
    this._enabled = !this._enabled;
    return this._enabled;
  },

  /** 현재 상태 */
  isEnabled() {
    return this._enabled;
  },

  /**
   * 정답/성공 사운드 — 밝은 상행 2음
   */
  success() {
    if (!this._enabled) return;
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    // 첫 번째 음 (C5)
    this._playTone(ctx, 523.25, now, 0.12, 'sine', this._volume * 0.6);
    // 두 번째 음 (E5) — 살짝 뒤에
    this._playTone(ctx, 659.25, now + 0.1, 0.15, 'sine', this._volume * 0.8);
    // 세 번째 음 (G5) — 마무리
    this._playTone(ctx, 783.99, now + 0.2, 0.2, 'sine', this._volume * 0.5);
  },

  /**
   * 오답/실패 사운드 — 낮은 하행 buzz
   */
  error() {
    if (!this._enabled) return;
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    this._playTone(ctx, 200, now, 0.15, 'square', this._volume * 0.25);
    this._playTone(ctx, 150, now + 0.12, 0.2, 'square', this._volume * 0.2);
  },

  /**
   * 클릭/선택 사운드 — 가벼운 tick
   */
  click() {
    if (!this._enabled) return;
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    this._playTone(ctx, 800, now, 0.04, 'sine', this._volume * 0.3);
  },

  /**
   * 화면 전환 사운드 — 부드러운 whoosh
   */
  transition() {
    if (!this._enabled) return;
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    this._pruneOscillators();

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.exponentialRampToValueAtTime(200, now + 0.15);
      gain.gain.setValueAtTime(this._volume * 0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
        const idx = this._activeOscillators.indexOf(osc);
        if (idx !== -1) this._activeOscillators.splice(idx, 1);
      };

      this._activeOscillators.push(osc);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch (_) {
      // Web Audio 에러 — 조용히 무시
    }
  },

  /**
   * 레슨 완료 — 팡파레 느낌
   */
  complete() {
    if (!this._enabled) return;
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5-E5-G5-C6
    notes.forEach((freq, i) => {
      this._playTone(ctx, freq, now + i * 0.12, 0.25, 'sine', this._volume * (0.5 + i * 0.1));
    });
  },

  /**
   * 도감 해금 사운드 — 신비로운 느낌
   */
  unlock() {
    if (!this._enabled) return;
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    this._playTone(ctx, 440, now, 0.2, 'sine', this._volume * 0.4);
    this._playTone(ctx, 554.37, now + 0.15, 0.2, 'sine', this._volume * 0.5);
    this._playTone(ctx, 659.25, now + 0.3, 0.3, 'triangle', this._volume * 0.6);
  },

  /**
   * 스텝 진행 사운드 — 가벼운 blip
   */
  step() {
    if (!this._enabled) return;
    const ctx = this._ensureContext();
    const now = ctx.currentTime;

    this._playTone(ctx, 440, now, 0.06, 'sine', this._volume * 0.15);
  },

  // --- 내부 헬퍼 ---

  /** 가장 오래된 오실레이터를 강제 정리한다 */
  _pruneOscillators() {
    while (this._activeOscillators.length >= this._maxOscillators) {
      const oldest = this._activeOscillators.shift();
      try { oldest.stop(); } catch (_) { /* 이미 멈춘 경우 무시 */ }
      oldest.disconnect();
    }
  },

  _playTone(ctx, freq, startTime, duration, type, volume) {
    this._pruneOscillators();

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(volume, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
        const idx = this._activeOscillators.indexOf(osc);
        if (idx !== -1) this._activeOscillators.splice(idx, 1);
      };

      this._activeOscillators.push(osc);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.01);
    } catch (_) {
      // startTime이 과거거나 기타 Web Audio 에러 — 조용히 무시
    }
  },
};

export default SoundManager;
