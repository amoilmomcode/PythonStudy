/**
 * Egg Carton — 달걀판 메모리 시각화
 * 변수의 생성/변경/삭제를 달걀판 형태로 보여준다.
 *
 * API:
 *   init(container)           — 달걀판을 초기화
 *   addVariable(name, value, type)  — 변수 추가 (type: 'int'|'str'|'bool'|'float'|'list'|'dict')
 *   updateVariable(name, newValue)  — 변수 값 변경
 *   removeVariable(name)      — 변수 삭제
 *   clearAll()                — 전체 초기화
 *   getVariables()            — 현재 변수 목록 반환
 */

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 파이썬 값 표시 형식으로 포맷 */
function formatValue(value, type) {
  if (type === 'str') return `"${value}"`;
  if (type === 'bool') return value ? 'True' : 'False';
  if (type === 'list') return String(value);
  if (type === 'dict') return String(value);
  return String(value);
}

const EggCarton = {
  _container: null,
  _bodyEl: null,
  _countEl: null,
  _variables: new Map(), // name -> { value, type, el }

  /**
   * 달걀판을 초기화한다
   * @param {string|HTMLElement} container - selector 또는 element
   */
  init(container) {
    const el = typeof container === 'string'
      ? document.querySelector(container)
      : container;

    if (!el) {
      console.error('EggCarton: 컨테이너를 찾을 수 없어!');
      return;
    }

    el.innerHTML = `
      <div class="egg-carton" role="region" aria-label="세계의 현재 상태 — 변수 시각화">
        <div class="egg-carton__header">
          <span class="egg-carton__title">🌍 세계의 현재 상태</span>
          <span class="egg-carton__count" aria-live="polite">0개</span>
        </div>
        <div class="egg-carton__body" aria-live="polite" aria-relevant="additions removals">
          <div class="egg-carton__empty">아직 아무것도 없는 빈 세계...</div>
        </div>
      </div>
    `;

    this._container = el;
    this._bodyEl = el.querySelector('.egg-carton__body');
    this._countEl = el.querySelector('.egg-carton__count');
    this._variables = new Map();
  },

  /**
   * 변수를 추가한다
   * @param {string} name - 변수명
   * @param {*} value - 값
   * @param {string} type - 'int' | 'str' | 'bool' | 'float'
   */
  addVariable(name, value, type = 'str') {
    if (!this._bodyEl) return;

    // 이미 존재하면 업데이트로 전환
    if (this._variables.has(name)) {
      this.updateVariable(name, value, type);
      return;
    }

    // 빈 상태 메시지 제거
    const emptyMsg = this._bodyEl.querySelector('.egg-carton__empty');
    if (emptyMsg) emptyMsg.remove();

    const cellEl = document.createElement('div');
    cellEl.className = `egg-cell egg-cell--${type} egg-cell--entering`;
    cellEl.dataset.name = name;
    cellEl.innerHTML = `
      <div class="egg-cell__label">${escapeHtml(name)}</div>
      <div class="egg-cell__value">${escapeHtml(formatValue(value, type))}</div>
      <span class="egg-cell__type-badge">${type}</span>
    `;

    this._bodyEl.appendChild(cellEl);

    // 애니메이션 끝나면 entering 클래스 제거
    cellEl.addEventListener('animationend', () => {
      cellEl.classList.remove('egg-cell--entering');
    }, { once: true });

    this._variables.set(name, { value, type, el: cellEl });
    this._updateCount();
  },

  /**
   * 변수 값을 변경한다
   * @param {string} name - 변수명
   * @param {*} newValue - 새 값
   * @param {string} [newType] - 타입이 바뀔 경우
   */
  updateVariable(name, newValue, newType) {
    if (!this._bodyEl) return;

    const entry = this._variables.get(name);
    if (!entry) {
      console.warn(`EggCarton: "${name}" 변수를 찾을 수 없어!`);
      return;
    }

    const type = newType || entry.type;
    const valueEl = entry.el.querySelector('.egg-cell__value');

    // 타입이 바뀌었으면 셀 색상도 업데이트
    if (newType && newType !== entry.type) {
      entry.el.className = `egg-cell egg-cell--${type}`;
      const badge = entry.el.querySelector('.egg-cell__type-badge');
      if (badge) badge.textContent = type;
    }

    // 값 변경 애니메이션
    valueEl.classList.remove('egg-cell__value--changing');
    // reflow 트리거 — 애니메이션 재시작을 위해
    void valueEl.offsetWidth;
    valueEl.classList.add('egg-cell__value--changing');
    valueEl.textContent = formatValue(newValue, type);

    valueEl.addEventListener('animationend', () => {
      valueEl.classList.remove('egg-cell__value--changing');
    }, { once: true });

    entry.value = newValue;
    entry.type = type;
  },

  /**
   * 변수를 삭제한다
   * @param {string} name - 변수명
   */
  removeVariable(name) {
    if (!this._bodyEl) return;

    const entry = this._variables.get(name);
    if (!entry) return;

    const cellEl = entry.el;
    cellEl.classList.add('egg-cell--leaving');

    cellEl.addEventListener('animationend', () => {
      cellEl.remove();
      this._variables.delete(name);
      this._updateCount();
      this._showEmptyIfNeeded();
    }, { once: true });
  },

  /**
   * 모든 변수를 초기화한다
   */
  clearAll() {
    if (!this._bodyEl) return;

    const cells = this._bodyEl.querySelectorAll('.egg-cell');

    if (cells.length === 0) return;

    let remaining = cells.length;
    cells.forEach((cell, i) => {
      cell.style.animationDelay = `${i * 50}ms`;
      cell.classList.add('egg-cell--clearing');

      cell.addEventListener('animationend', () => {
        cell.remove();
        remaining--;
        if (remaining === 0) {
          this._variables.clear();
          this._updateCount();
          this._showEmptyIfNeeded();
        }
      }, { once: true });
    });
  },

  /**
   * 현재 변수 목록을 반환한다
   * @returns {Array<{name: string, value: *, type: string}>}
   */
  getVariables() {
    const result = [];
    for (const [name, { value, type }] of this._variables) {
      result.push({ name, value, type });
    }
    return result;
  },

  /** 카운트 표시 업데이트 */
  _updateCount() {
    if (this._countEl) {
      this._countEl.textContent = `${this._variables.size}개`;
    }
  },

  /**
   * 변수가 존재하는지 확인한다
   * @param {string} name - 변수명
   * @returns {boolean}
   */
  hasVariable(name) {
    return this._variables.has(name);
  },

  /**
   * 애니메이션 없이 즉시 변수를 추가한다 (되감기용)
   * @param {string} name - 변수명
   * @param {*} value - 값
   * @param {string} type - 타입
   */
  addVariableImmediate(name, value, type = 'str') {
    if (!this._bodyEl) return;

    const emptyMsg = this._bodyEl.querySelector('.egg-carton__empty');
    if (emptyMsg) emptyMsg.remove();

    const cellEl = document.createElement('div');
    cellEl.className = `egg-cell egg-cell--${type}`;
    cellEl.dataset.name = name;
    cellEl.innerHTML = `
      <div class="egg-cell__label">${escapeHtml(name)}</div>
      <div class="egg-cell__value">${escapeHtml(formatValue(value, type))}</div>
      <span class="egg-cell__type-badge">${type}</span>
    `;

    this._bodyEl.appendChild(cellEl);
    this._variables.set(name, { value, type, el: cellEl });
    this._updateCount();
  },

  /**
   * 애니메이션 없이 즉시 전체 초기화 (되감기용)
   */
  clearAllImmediate() {
    if (!this._bodyEl) return;

    this._bodyEl.innerHTML = '';
    this._variables.clear();
    this._updateCount();
  },

  /** 변수 0개면 빈 상태 메시지 표시 */
  _showEmptyIfNeeded() {
    if (this._variables.size === 0 && this._bodyEl) {
      const empty = document.createElement('div');
      empty.className = 'egg-carton__empty';
      empty.textContent = '아직 아무것도 없는 빈 세계...';
      this._bodyEl.appendChild(empty);
    }
  },
};

export default EggCarton;
