/**
 * Loop Stack — 반복문 시각화
 * 반복문(for/while) 실행 시 현재 반복 횟수와 변수 변화를 스택 형태로 추적한다.
 *
 * API:
 *   init(container)                         — Loop Stack 초기화
 *   pushLoop(loopVar, iterable, loopType)   — 반복문 진입 (스택에 push)
 *   nextIteration()                         — 다음 반복으로 이동
 *   popLoop()                               — 반복문 종료 (스택에서 pop)
 *   getStack()                              — 현재 스택 반환
 *   clearAll()                              — 전체 스택 초기화
 */

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 파이썬 값 표시 형식으로 포맷 */
function formatPyValue(value) {
  if (typeof value === 'string') return `"${value}"`;
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (Array.isArray(value)) return `[${value.map(v => formatPyValue(v)).join(', ')}]`;
  return String(value);
}

const LoopStack = {
  _container: null,
  _bodyEl: null,
  _stack: [],  // [{ loopVar, iterable, loopType, currentIndex, el }]

  /**
   * Loop Stack을 초기화한다
   * @param {string|HTMLElement} container - selector 또는 element
   */
  init(container) {
    const el = typeof container === 'string'
      ? document.querySelector(container)
      : container;

    if (!el) {
      console.error('LoopStack: 컨테이너를 찾을 수 없어!');
      return;
    }

    el.innerHTML = `
      <div class="loop-stack" role="region" aria-label="반복 법 적용 스택">
        <div class="loop-stack__header">
          <span class="loop-stack__title">🔄 법 반복 적용</span>
          <span class="loop-stack__depth" aria-live="polite">depth: 0</span>
        </div>
        <div class="loop-stack__body" aria-live="polite" aria-relevant="additions removals">
          <div class="loop-stack__empty">반복할 법이 없어요</div>
        </div>
      </div>
    `;

    this._container = el;
    this._bodyEl = el.querySelector('.loop-stack__body');
    this._depthEl = el.querySelector('.loop-stack__depth');
    this._stack = [];
  },

  /**
   * 반복문 진입 — 스택에 새 루프를 push
   * @param {string} loopVar - 반복 변수명 (예: 'i', 'item')
   * @param {Array} iterable - 순회 대상 (예: [0, 1, 2] 또는 ['a', 'b', 'c'])
   * @param {string} [loopType='for'] - 'for' 또는 'while'
   */
  pushLoop(loopVar, iterable, loopType = 'for') {
    if (!this._bodyEl) return;

    // 빈 상태 메시지 제거
    const emptyMsg = this._bodyEl.querySelector('.loop-stack__empty');
    if (emptyMsg) emptyMsg.remove();

    const depth = this._stack.length;
    const loopEntry = {
      loopVar,
      iterable,
      loopType,
      currentIndex: 0,
    };

    // 루프 프레임 DOM 생성
    const frameEl = document.createElement('div');
    frameEl.className = `loop-frame loop-frame--entering`;
    frameEl.dataset.depth = depth;
    frameEl.innerHTML = this._renderFrame(loopEntry, depth);

    this._bodyEl.appendChild(frameEl);

    frameEl.addEventListener('animationend', () => {
      frameEl.classList.remove('loop-frame--entering');
    }, { once: true });

    loopEntry.el = frameEl;
    this._stack.push(loopEntry);
    this._updateDepth();
  },

  /**
   * 현재 가장 안쪽 루프의 다음 반복으로 이동
   * @returns {*} 현재 반복의 값, 또는 루프 끝이면 null
   */
  nextIteration() {
    if (this._stack.length === 0) return null;

    const top = this._stack[this._stack.length - 1];
    top.currentIndex++;

    if (top.currentIndex >= top.iterable.length) {
      return null; // 반복 끝
    }

    // DOM 업데이트
    this._updateFrame(top);
    return top.iterable[top.currentIndex];
  },

  /**
   * 가장 안쪽 루프를 종료 — 스택에서 pop
   */
  popLoop() {
    if (!this._bodyEl || this._stack.length === 0) return;

    const entry = this._stack.pop();
    const frameEl = entry.el;

    frameEl.classList.add('loop-frame--leaving');

    frameEl.addEventListener('animationend', () => {
      frameEl.remove();
      this._showEmptyIfNeeded();
    }, { once: true });

    this._updateDepth();
  },

  /**
   * 현재 스택 정보 반환
   * @returns {Array<{loopVar, iterable, loopType, currentIndex}>}
   */
  getStack() {
    return this._stack.map(({ loopVar, iterable, loopType, currentIndex }) => ({
      loopVar,
      iterable,
      loopType,
      currentIndex,
      currentValue: iterable[currentIndex],
    }));
  },

  /**
   * 현재 가장 안쪽 루프 정보 반환
   * @returns {{loopVar, currentValue, currentIndex, total}|null}
   */
  getCurrentLoop() {
    if (this._stack.length === 0) return null;
    const top = this._stack[this._stack.length - 1];
    return {
      loopVar: top.loopVar,
      currentValue: top.iterable[top.currentIndex],
      currentIndex: top.currentIndex,
      total: top.iterable.length,
    };
  },

  /**
   * 전체 스택 초기화
   */
  clearAll() {
    if (!this._bodyEl) return;

    // 즉시 내부 상태 리셋 (rebuild 타이밍 이슈 방지)
    this._stack = [];
    this._updateDepth();

    const frames = this._bodyEl.querySelectorAll('.loop-frame');

    if (frames.length === 0) {
      this._showEmptyIfNeeded();
      return;
    }

    let remaining = frames.length;
    frames.forEach((frame, i) => {
      frame.style.animationDelay = `${i * 50}ms`;
      frame.classList.add('loop-frame--clearing');

      frame.addEventListener('animationend', () => {
        frame.remove();
        remaining--;
        if (remaining === 0) {
          this._showEmptyIfNeeded();
        }
      }, { once: true });
    });
  },

  // — Private —

  /** 루프 프레임의 HTML을 생성 */
  _renderFrame(entry, depth) {
    const { loopVar, iterable, loopType, currentIndex } = entry;
    const currentValue = iterable[currentIndex];
    const total = iterable.length;
    const progress = ((currentIndex + 1) / total) * 100;

    const typeLabel = loopType === 'for' ? 'for' : 'while';
    const depthLabel = depth > 0 ? ` (depth: ${depth})` : '';

    // 반복 대상 아이템들 — 현재 위치 하이라이트
    const itemsHtml = iterable.map((item, idx) => {
      const activeClass = idx === currentIndex ? 'loop-item--active' : '';
      const doneClass = idx < currentIndex ? 'loop-item--done' : '';
      return `<span class="loop-item ${activeClass} ${doneClass}">${escapeHtml(formatPyValue(item))}</span>`;
    }).join('');

    return `
      <div class="loop-frame__header">
        <span class="loop-frame__type">${typeLabel}</span>
        <span class="loop-frame__label">${escapeHtml(loopVar)} in [...]${depthLabel}</span>
      </div>
      <div class="loop-frame__var">
        <span class="loop-frame__var-name">${escapeHtml(loopVar)}</span>
        <span class="loop-frame__var-eq">=</span>
        <span class="loop-frame__var-value">${escapeHtml(formatPyValue(currentValue))}</span>
      </div>
      <div class="loop-frame__progress-bar">
        <div class="loop-frame__progress-fill" style="width: ${progress}%"></div>
      </div>
      <div class="loop-frame__counter">
        법 적용 ${currentIndex + 1} / ${total}회
      </div>
      <div class="loop-frame__items">
        ${itemsHtml}
      </div>
    `;
  },

  /** 기존 프레임 DOM을 업데이트 */
  _updateFrame(entry) {
    const { el } = entry;
    const depth = this._stack.indexOf(entry);
    el.innerHTML = this._renderFrame(entry, depth);

    // 값 변경 애니메이션
    const varValue = el.querySelector('.loop-frame__var-value');
    if (varValue) {
      varValue.classList.add('loop-frame__var-value--changing');
      varValue.addEventListener('animationend', () => {
        varValue.classList.remove('loop-frame__var-value--changing');
      }, { once: true });
    }
  },

  /** depth 표시 업데이트 */
  _updateDepth() {
    if (this._depthEl) {
      this._depthEl.textContent = `depth: ${this._stack.length}`;
    }
  },

  /**
   * 애니메이션 없이 즉시 루프를 push한다 (되감기용)
   * @param {string} loopVar
   * @param {Array} iterable
   * @param {string} loopType
   * @param {number} currentIndex
   */
  pushLoopImmediate(loopVar, iterable, loopType = 'for', currentIndex = 0) {
    if (!this._bodyEl) return;

    const emptyMsg = this._bodyEl.querySelector('.loop-stack__empty');
    if (emptyMsg) emptyMsg.remove();

    const depth = this._stack.length;
    const loopEntry = {
      loopVar,
      iterable,
      loopType,
      currentIndex,
    };

    const frameEl = document.createElement('div');
    frameEl.className = 'loop-frame';
    frameEl.dataset.depth = depth;
    frameEl.innerHTML = this._renderFrame(loopEntry, depth);

    this._bodyEl.appendChild(frameEl);

    loopEntry.el = frameEl;
    this._stack.push(loopEntry);
    this._updateDepth();
  },

  /**
   * 애니메이션 없이 즉시 전체 초기화 (되감기용)
   */
  clearAllImmediate() {
    if (!this._bodyEl) return;

    this._bodyEl.innerHTML = '';
    this._stack = [];
    this._updateDepth();
  },

  /** 스택이 비면 빈 상태 메시지 표시 */
  _showEmptyIfNeeded() {
    if (this._stack.length === 0 && this._bodyEl) {
      const empty = document.createElement('div');
      empty.className = 'loop-stack__empty';
      empty.textContent = '반복할 법이 없어요';
      this._bodyEl.appendChild(empty);
    }
  },
};

export default LoopStack;
