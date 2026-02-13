/**
 * Code Editor — 코드 입력 + 신택스 하이라이팅 오버레이
 *
 * textarea 위에 투명한 <pre> 오버레이를 올려서
 * 신택스 하이라이팅을 보여주는 방식이야.
 * (textarea는 순수 텍스트만 지원하니까!)
 *
 * ## 기능
 * - Tab 키 들여쓰기
 * - 자동 들여쓰기 (Enter 시 이전 줄 인덴트 유지)
 * - 실시간 신택스 하이라이팅
 * - placeholder 지원
 * - 줄 번호 표시
 */

// codePanel.js에서 사용하는 동일한 문법 규칙 재사용
const SYNTAX_RULES = [
  { pattern: /(#.*)$/gm,                                          className: 'syn-comment' },
  { pattern: /("""[\s\S]*?"""|'''[\s\S]*?''')/g,                   className: 'syn-string' },
  { pattern: /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g,            className: 'syn-string' },
  { pattern: /(@\w+)/g,                                            className: 'syn-decorator' },
  { pattern: /\b(self)\b/g,                                        className: 'syn-self' },
  { pattern: /\b(True|False|None)\b/g,                             className: 'syn-bool' },
  { pattern: /\b(def|if|elif|else|for|while|class|return|import|from|as|in|not|and|or|is|try|except|finally|raise|with|pass|break|continue|yield|lambda)\b/g, className: 'syn-keyword' },
  { pattern: /\b(print|len|range|int|str|float|bool|list|dict|set|tuple|type|input|open|super|isinstance|enumerate|zip|map|filter|sorted|reversed|abs|max|min|sum|round|hasattr|getattr|setattr)\b/g, className: 'syn-builtin' },
  { pattern: /\b(\d+\.?\d*)\b/g,                                   className: 'syn-number' },
  { pattern: /(==|!=|<=|>=|<|>|\+=|-=|\*=|\/=|=)/g,               className: 'syn-operator' },
];

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlightCode(code) {
  const lines = code.split('\n');
  return lines.map(line => highlightLine(line)).join('\n');
}

function highlightLine(line) {
  if (!line) return '';

  // placeholder로 토큰을 보호하면서 순서대로 적용
  // 주의: placeholder는 어떤 SYNTAX_RULES regex에도 매칭되면 안 된다!
  // \x01\x02 + 알파벳 인코딩 인덱스 + \x01\x02 형식으로 보호한다.
  const tokens = [];

  function idxToAlpha(n) {
    let s = '';
    do {
      s = String.fromCharCode(65 + (n % 26)) + s;
      n = Math.floor(n / 26);
    } while (n > 0);
    return s;
  }

  function protect(text) {
    return text.replace(/\x01\x02([A-Z]+)\x01\x02/g, (_, alphaIdx) => {
      let idx = 0;
      for (let i = 0; i < alphaIdx.length; i++) {
        idx = idx * 26 + (alphaIdx.charCodeAt(i) - 65);
      }
      return tokens[idx] || '';
    });
  }

  // 원본 텍스트에 regex를 적용한 뒤, 매칭된 토큰 내부만 escape
  let result = line;

  for (const rule of SYNTAX_RULES) {
    rule.pattern.lastIndex = 0;
    result = result.replace(rule.pattern, (match) => {
      const idx = tokens.length;
      tokens.push(`<span class="${rule.className}">${escapeHtml(match)}</span>`);
      return `\x01\x02${idxToAlpha(idx)}\x01\x02`;
    });
  }

  // 토큰으로 보호되지 않은 나머지 텍스트도 escape
  result = escapeHtml(result);

  // placeholder를 실제 HTML로 복원
  let prev = '';
  while (prev !== result) {
    prev = result;
    result = protect(result);
  }

  return result;
}

const CodeEditor = {
  _container: null,
  _textarea: null,
  _highlightEl: null,
  _lineNumbersEl: null,
  _onChange: null,
  _placeholder: '',

  // 이벤트 정리용
  _abortController: null,
  _scrollRafId: null,

  /**
   * 에디터를 초기화한다
   * @param {string|HTMLElement} container - 셀렉터 또는 엘리먼트
   * @param {object} options - { placeholder?, initialCode?, lineCount? }
   */
  init(container, options = {}) {
    // 이전 인스턴스 정리 (재초기화 시 리스너 누수 방지)
    this.destroy();

    const el = typeof container === 'string'
      ? document.querySelector(container)
      : container;

    if (!el) {
      console.error('CodeEditor: 컨테이너를 찾을 수 없어!');
      return;
    }

    this._container = el;
    this._placeholder = options.placeholder || '여기에 코드를 입력해봐!';
    this._abortController = new AbortController();
    const initialCode = options.initialCode || '';
    const lineCount = options.lineCount || 6;

    el.innerHTML = `
      <div class="code-editor">
        <div class="code-editor__header">
          <span class="code-panel__dot code-panel__dot--red"></span>
          <span class="code-panel__dot code-panel__dot--yellow"></span>
          <span class="code-panel__dot code-panel__dot--green"></span>
          <span class="code-editor__label">코드 입력</span>
          <span class="code-editor__hint">Tab = 안쪽으로 밀기 · Shift+Tab = 되돌리기</span>
        </div>
        <div class="code-editor__body">
          <div class="code-editor__line-numbers" aria-hidden="true"></div>
          <div class="code-editor__input-area">
            <pre class="code-editor__highlight" aria-hidden="true"><code></code></pre>
            <textarea
              class="code-editor__textarea"
              spellcheck="false"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              placeholder="${escapeHtml(this._placeholder)}"
              rows="${lineCount}"
            >${escapeHtml(initialCode)}</textarea>
          </div>
        </div>
      </div>
    `;

    this._textarea = el.querySelector('.code-editor__textarea');
    this._highlightEl = el.querySelector('.code-editor__highlight code');
    this._lineNumbersEl = el.querySelector('.code-editor__line-numbers');

    // 이벤트 바인딩 (signal로 일괄 해제 가능)
    const signal = this._abortController.signal;
    this._textarea.addEventListener('input', () => this._handleInput(), { signal });
    this._textarea.addEventListener('keydown', (e) => this._handleKeydown(e), { signal });
    this._textarea.addEventListener('scroll', () => this._syncScroll(), { signal });

    // 초기 렌더링
    this._handleInput();
  },

  /**
   * 현재 코드를 반환한다
   * @returns {string}
   */
  getValue() {
    return this._textarea ? this._textarea.value : '';
  },

  /**
   * 에디터를 비활성화한다
   */
  disable() {
    if (this._textarea) this._textarea.disabled = true;
  },

  /**
   * 에디터에 포커스를 준다
   */
  focus() {
    if (this._textarea) this._textarea.focus();
  },

  /**
   * 에디터를 숨긴다
   */
  hide() {
    if (this._container) {
      this._container.style.display = 'none';
    }
  },

  // ============================================================
  // Private
  // ============================================================

  _handleInput() {
    const code = this._textarea.value;

    // 신택스 하이라이팅 업데이트
    // 마지막에 \n 추가해서 높이가 안 밀리게!
    this._highlightEl.innerHTML = highlightCode(code) + '\n';

    // 줄 번호 업데이트
    this._updateLineNumbers(code);

    // 스크롤 동기화
    this._syncScroll();

    // 콜백
    if (this._onChange) this._onChange(code);
  },

  _handleKeydown(e) {
    // Tab 키 — 들여쓰기
    if (e.key === 'Tab') {
      e.preventDefault();

      const start = this._textarea.selectionStart;
      const end = this._textarea.selectionEnd;
      const value = this._textarea.value;

      if (e.shiftKey) {
        // Shift+Tab: 내어쓰기
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        const lineText = value.substring(lineStart, start);

        if (lineText.startsWith('    ')) {
          this._textarea.value = value.substring(0, lineStart) +
            value.substring(lineStart + 4);
          this._textarea.selectionStart = this._textarea.selectionEnd = start - 4;
        } else if (lineText.startsWith('\t')) {
          this._textarea.value = value.substring(0, lineStart) +
            value.substring(lineStart + 1);
          this._textarea.selectionStart = this._textarea.selectionEnd = start - 1;
        }
      } else {
        // Tab: 4칸 스페이스 삽입
        this._textarea.value = value.substring(0, start) +
          '    ' + value.substring(end);
        this._textarea.selectionStart = this._textarea.selectionEnd = start + 4;
      }

      this._handleInput();
      return;
    }

    // Enter 키 — 자동 들여쓰기
    if (e.key === 'Enter') {
      e.preventDefault();

      const start = this._textarea.selectionStart;
      const value = this._textarea.value;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const currentLine = value.substring(lineStart, start);

      // 현재 줄의 들여쓰기를 가져와
      const indent = currentLine.match(/^(\s*)/)[1];

      // 콜론으로 끝나면 한 레벨 더 들여쓰기
      const trimmed = currentLine.trimEnd();
      const extra = trimmed.endsWith(':') ? '    ' : '';

      const insertion = '\n' + indent + extra;
      this._textarea.value = value.substring(0, start) +
        insertion + value.substring(start);
      this._textarea.selectionStart = this._textarea.selectionEnd =
        start + insertion.length;

      this._handleInput();
    }
  },

  _updateLineNumbers(code) {
    const lineCount = code.split('\n').length;
    const numbers = [];
    for (let i = 1; i <= lineCount; i++) {
      numbers.push(`<span>${i}</span>`);
    }
    this._lineNumbersEl.innerHTML = numbers.join('');
  },

  _syncScroll() {
    if (!this._textarea || !this._highlightEl) return;

    // rAF 디바운싱 — 매 스크롤 픽셀마다 호출 방지
    if (this._scrollRafId) return;
    this._scrollRafId = requestAnimationFrame(() => {
      this._scrollRafId = null;
      if (!this._textarea || !this._highlightEl) return;
      const pre = this._highlightEl.parentElement;
      pre.scrollTop = this._textarea.scrollTop;
      pre.scrollLeft = this._textarea.scrollLeft;
    });
  },

  /**
   * 리소스 정리 — 모든 이벤트 리스너 해제
   */
  destroy() {
    // AbortController로 모든 리스너 일괄 해제
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }

    // 보류 중인 rAF 취소
    if (this._scrollRafId) {
      cancelAnimationFrame(this._scrollRafId);
      this._scrollRafId = null;
    }

    this._textarea = null;
    this._highlightEl = null;
    this._lineNumbersEl = null;
    this._onChange = null;
    // _container는 외부에서 관리하므로 remove하지 않음
  },
};

export default CodeEditor;
