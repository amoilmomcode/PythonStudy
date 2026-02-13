/**
 * Code Panel — 코드 표시 + 줄 하이라이트 + 신택스 하이라이팅
 */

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

/**
 * 파이썬 코드 한 줄을 신택스 하이라이팅 처리하여 HTML로 반환
 */
function highlightSyntax(line) {
  if (!line) return '';

  // placeholder로 토큰을 보호하면서 순서대로 적용
  // 주의: placeholder는 어떤 SYNTAX_RULES regex에도 매칭되면 안 된다!
  // \x01\x02 + 알파벳 인코딩 인덱스 + \x01\x02 형식으로 보호한다.
  const tokens = [];

  function idxToAlpha(n) {
    // 0 → "A", 1 → "B", 26 → "BA" (숫자 없이 알파벳만 사용)
    let s = '';
    do {
      s = String.fromCharCode(65 + (n % 26)) + s;
      n = Math.floor(n / 26);
    } while (n > 0);
    return s;
  }

  function protect(text) {
    return text.replace(/\x01\x02([A-Z]+)\x01\x02/g, (_, alphaIdx) => {
      // 알파벳 → 숫자 인덱스 역변환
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

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * CodePanel 모듈
 */
const CodePanel = {
  _container: null,
  _bodyEl: null,
  _lines: [],
  _activeLine: -1,

  /**
   * 코드 패널을 초기화한다
   * @param {string|HTMLElement} container - 패널을 넣을 컨테이너 selector 또는 element
   * @param {object} options - { filename: string }
   */
  init(container, options = {}) {
    const el = typeof container === 'string'
      ? document.querySelector(container)
      : container;

    if (!el) {
      console.error('CodePanel: 컨테이너를 찾을 수 없어!');
      return;
    }

    const filename = options.filename || 'main.py';

    el.innerHTML = `
      <div class="code-panel">
        <div class="code-panel__header">
          <span class="code-panel__dot code-panel__dot--red"></span>
          <span class="code-panel__dot code-panel__dot--yellow"></span>
          <span class="code-panel__dot code-panel__dot--green"></span>
          <span class="code-panel__filename">${escapeHtml(filename)}</span>
          <span class="code-panel__label">📜 법전</span>
        </div>
        <div class="code-panel__body"></div>
      </div>
    `;

    this._container = el;
    this._bodyEl = el.querySelector('.code-panel__body');
    this._lines = [];
    this._activeLine = -1;
  },

  /**
   * 코드를 설정한다
   * @param {string[]} lines - 코드 줄 배열
   */
  setCode(lines) {
    if (!this._bodyEl) {
      console.error('CodePanel: 먼저 init()을 호출해줘!');
      return;
    }

    this._lines = lines;
    this._activeLine = -1;

    const html = lines.map((line, i) => {
      const num = i + 1;
      return `<div class="code-panel__line" data-line="${num}">` +
        `<span class="code-panel__line-number">${num}</span>` +
        `<span class="code-panel__line-content">${highlightSyntax(line)}</span>` +
        `</div>`;
    }).join('');

    this._bodyEl.innerHTML = html;
  },

  /**
   * 특정 줄을 하이라이트한다 (1-based)
   * @param {number} lineNumber - 하이라이트할 줄 번호 (1부터 시작)
   */
  highlightLine(lineNumber) {
    if (!this._bodyEl) return;

    this.clearHighlight();

    const lineEl = this._bodyEl.querySelector(
      `.code-panel__line[data-line="${lineNumber}"]`
    );

    if (lineEl) {
      lineEl.classList.add('code-panel__line--active');
      this._activeLine = lineNumber;

      // 뷰포트 안에 보이도록 스크롤
      lineEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  },

  /**
   * 모든 하이라이트를 제거한다
   */
  clearHighlight() {
    if (!this._bodyEl) return;

    const active = this._bodyEl.querySelector('.code-panel__line--active');
    if (active) {
      active.classList.remove('code-panel__line--active');
    }
    this._activeLine = -1;
  },

  /**
   * 현재 활성 줄 번호를 반환한다
   * @returns {number} 활성 줄 번호 (-1이면 없음)
   */
  getActiveLine() {
    return this._activeLine;
  },

};

export default CodePanel;
