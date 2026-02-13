/**
 * BugHunter — 실행 → 에러 확인 → 코드 수정 → 재실행
 *
 * 현실 디버깅과 동일한 흐름:
 * 1. 버그 있는 코드가 보인다
 * 2. [ ▶ 실행 ] 버튼을 누른다
 * 3. 에러 메시지가 뜬다 (파이썬 스타일 + 한글 번역)
 * 4. 에러 줄이 빨간 하이라이트
 * 5. 객관식으로 올바른 수정안을 고른다
 * 6. 자동 재실행 → 성공하면 통과
 *
 * ## 데이터 포맷
 * {
 *   prompt: "...",
 *   difficulty: "easy" | "medium" | "hard",
 *   code: 'pirnt("Hello")\nage = 25',
 *   bugs: [
 *     {
 *       bugText: "pirnt",
 *       fixText: "print",
 *       line: 1,
 *       hint: "...",
 *       errorType: "NameError",          // 선택
 *       errorMessage: "name 'pirnt' is not defined",  // 선택
 *       koreanHint: "...",               // 선택
 *     },
 *   ],
 *   solution: 'print("Hello")\nage = 25',  // 선택
 *   successMessage: "완벽해! ...",
 *   hintMessage: "...",
 * }
 */

const BugHunter = {
  _container: null,
  _feedbackEl: null,
  _resultEl: null,
  _runBtnEl: null,
  _codeBodyEl: null,
  _data: null,
  _onSolve: null,

  // 상태
  _hasRun: false,       // 최소 1번 실행했는지
  _solved: false,       // 모든 버그 해결됨

  // 이벤트 정리용
  _abortController: null,
  _timers: [],

  // ─── 에러 타입 한글 매핑 (8종) ───
  _errorMap: {
    NameError: {
      kr: '이 세계에 그런 이름은 없어. 오타 아니야?',
      flavor: '이 세계의 법전을 뒤져봤는데, 그런 단어는 없어. 정확한 이름을 써야 컴퓨터가 알아듣지.',
    },
    SyntaxError: {
      kr: '법 문법이 틀렸어. 컴퓨터가 이해를 못 했어.',
      flavor: '컴퓨터는 융통성이 없어. 법을 쓸 때 문법이 조금이라도 틀리면 거부해.',
    },
    TypeError: {
      kr: '이건 그렇게 쓸 수 있는 타입이 아니야.',
      flavor: '숫자랑 문자를 더하려는 건 사과와 자전거를 더하는 것과 같아.',
    },
    IndentationError: {
      kr: '들여쓰기가 어긋났어. 법의 영역이 헷갈려.',
      flavor: '파이썬에서 들여쓰기는 법의 영역을 구분하는 거야. 빈칸 하나 차이로 의미가 달라져.',
    },
    IndexError: {
      kr: '리스트에 그 번호는 없어. 범위를 벗어났어.',
      flavor: '3칸짜리 달걀판에서 4번째 칸을 열려고 한 거야. 존재하지 않는 칸이지.',
    },
    KeyError: {
      kr: '딕셔너리에 그 이름표는 없어.',
      flavor: '전화번호부에서 없는 이름을 찾는 거야. 이름표가 정확해야 해.',
    },
    AttributeError: {
      kr: '이 object에 그런 attribute는 없어.',
      flavor: '자전거한테 "날아!"라고 한 거야. 자전거는 그런 거 못 해.',
    },
    ZeroDivisionError: {
      kr: '0으로 나누기? 이 세계에서도 불가능해.',
      flavor: '피자 0조각을 3명이 나눠 먹어라. 어떻게? 불가능하지.',
    },
    ValueError: {
      kr: '이 값은 여기에 맞지 않아!',
      flavor: '잘못된 값을 넣었어. 이 세계에서 허용되는 값인지 다시 확인해봐.',
    },
    LogicError: {
      kr: '문법은 맞지만 의도한 대로 동작하지 않아.',
      flavor: '법은 통과했는데 세계가 이상하게 돌아가. 로직을 다시 살펴봐.',
    },
  },

  /**
   * 버그 헌터를 wrapper 안에 렌더링
   */
  render(wrapper, data, onSolve) {
    this.destroy();

    this._data = data;
    this._onSolve = onSolve;
    this._hasRun = false;
    this._solved = false;
    this._abortController = new AbortController();
    this._timers = [];

    const signal = this._abortController.signal;
    const container = document.createElement('div');
    container.className = 'bughunter-container';
    this._container = container;

    // ── 난이도 배지 ──
    const diffBadge = document.createElement('div');
    diffBadge.className = 'bughunter-difficulty';
    const diffLabels = { easy: '초급', medium: '중급', hard: '고급' };
    const diffIcons = { easy: '🐛', medium: '🐜', hard: '🕷️' };
    diffBadge.innerHTML = `
      <span class="bughunter-difficulty__icon">${diffIcons[data.difficulty] || '🐛'}</span>
      <span class="bughunter-difficulty__label bughunter-difficulty__label--${data.difficulty || 'easy'}">
        ${diffLabels[data.difficulty] || '초급'}
      </span>
      <span class="bughunter-difficulty__count">
        버그 <strong>${data.bugs.length}</strong>개
      </span>
    `;
    container.appendChild(diffBadge);

    // ── 안내 텍스트 ──
    const instruction = document.createElement('div');
    instruction.className = 'bughunter-instruction';
    instruction.textContent = '이 코드를 실행해봐. 뭔가 잘못되었을 거야.';
    container.appendChild(instruction);

    // ── 코드 에디터 영역 ──
    const codeArea = document.createElement('div');
    codeArea.className = 'bughunter-code';
    this._renderReadOnlyCode(codeArea, data);
    container.appendChild(codeArea);

    // ── 실행 버튼 영역 ──
    const runArea = document.createElement('div');
    runArea.className = 'bughunter-run-area';
    const runBtn = document.createElement('button');
    runBtn.className = 'bughunter-run-btn';
    runBtn.innerHTML = `<span class="bughunter-run-btn__icon">▶</span> 실행`;
    runBtn.addEventListener('click', () => this._onRun(), { signal });
    this._runBtnEl = runBtn;
    runArea.appendChild(runBtn);

    const runStatus = document.createElement('span');
    runStatus.className = 'bughunter-run-status';
    runArea.appendChild(runStatus);
    container.appendChild(runArea);

    // ── 실행 결과 패널 ──
    const resultPanel = document.createElement('div');
    resultPanel.className = 'bughunter-result bughunter-result--hidden';
    this._resultEl = resultPanel;
    container.appendChild(resultPanel);

    // ── 힌트 버튼 (실행 후에만 보임) ──
    if (data.hintMessage || data.bugs.some(b => b.hint || b.koreanHint)) {
      const hintArea = document.createElement('div');
      hintArea.className = 'bughunter-hint-area bughunter-hint-area--hidden';
      const hintBtn = document.createElement('button');
      hintBtn.className = 'bughunter-hint-btn';
      hintBtn.textContent = '💡 힌트';
      hintBtn.addEventListener('click', () => {
        const hint = this._getCurrentHint();
        this._showFeedback('hint', hint);
      }, { signal });
      hintArea.appendChild(hintBtn);
      container.appendChild(hintArea);
    }

    // ── 피드백 영역 ──
    const feedback = document.createElement('div');
    feedback.className = 'bughunter-feedback bughunter-feedback--hidden';
    this._feedbackEl = feedback;
    container.appendChild(feedback);

    wrapper.appendChild(container);
  },

  /**
   * 코드 에디터 렌더링 (읽기 전용 — 객관식 모드)
   */
  _renderReadOnlyCode(codeArea, data) {
    const lines = data.code.split('\n');

    const header = document.createElement('div');
    header.className = 'bughunter-code__header';
    header.innerHTML = `
      <span class="bughunter-code__dot bughunter-code__dot--red"></span>
      <span class="bughunter-code__dot bughunter-code__dot--yellow"></span>
      <span class="bughunter-code__dot bughunter-code__dot--green"></span>
      <span class="bughunter-code__dot-label">buggy.py</span>
    `;
    codeArea.appendChild(header);

    const body = document.createElement('div');
    body.className = 'bughunter-code__body';
    this._codeBodyEl = body;

    lines.forEach((lineText, lineIdx) => {
      const lineEl = document.createElement('div');
      lineEl.className = 'bughunter-code__line';
      lineEl.dataset.lineIdx = lineIdx;

      const lineNum = document.createElement('span');
      lineNum.className = 'bughunter-code__line-number';
      lineNum.textContent = lineIdx + 1;
      lineEl.appendChild(lineNum);

      // 읽기 전용 코드 내용
      const contentEl = document.createElement('span');
      contentEl.className = 'bughunter-code__line-content';
      contentEl.textContent = lineText;
      lineEl.appendChild(contentEl);

      body.appendChild(lineEl);
    });

    codeArea.appendChild(body);
  },


  /**
   * 현재 에디터의 코드 텍스트 가져오기
   */
  _getCurrentCode() {
    if (!this._codeBodyEl) return '';
    const lines = this._codeBodyEl.querySelectorAll('.bughunter-code__line-content');
    return Array.from(lines).map(el => el.textContent).join('\n');
  },

  /**
   * 실행 버튼 클릭 — 코드 검증 → 에러/성공 표시
   */
  _onRun() {
    if (!this._resultEl || !this._runBtnEl || this._solved) return;

    // 이전 에러 줄 하이라이트 해제
    this._clearErrorHighlights();
    this._closeFeedback();

    // 실행 중 상태
    this._runBtnEl.classList.add('bughunter-run-btn--running');
    this._runBtnEl.innerHTML = `<span class="bughunter-run-btn__icon">⟳</span> 실행 중...`;

    const statusEl = this._container?.querySelector('.bughunter-run-status');
    if (statusEl) statusEl.textContent = '코드를 검사하고 있어...';

    // 로딩 패널
    this._resultEl.className = 'bughunter-result bughunter-result--loading';
    this._resultEl.innerHTML = `
      <div class="bughunter-result__header">⟳ 실행 중...</div>
      <div class="bughunter-result__body">
        <div class="bughunter-result__loader">
          <div class="bughunter-result__loader-bar"></div>
        </div>
      </div>
    `;

    // 짧은 딜레이 후 결과 (애니메이션 효과)
    this._timers.push(setTimeout(() => {
      const currentCode = this._getCurrentCode();
      const errorResult = this._checkForErrors(currentCode);

      if (errorResult) {
        this._showErrorResult(errorResult);
        // 에러 줄 아래에 선택지 표시
        this._showBugOptions(errorResult);
        // 첫 실행 후 힌트 버튼 표시
        if (!this._hasRun) {
          this._hasRun = true;
          const hintArea = this._container?.querySelector('.bughunter-hint-area');
          if (hintArea) hintArea.classList.remove('bughunter-hint-area--hidden');
        }
      } else {
        this._showSuccessResult(currentCode);
        this._solved = true;
      }

      // 버튼 복원
      this._runBtnEl.classList.remove('bughunter-run-btn--running');
      this._runBtnEl.innerHTML = `<span class="bughunter-run-btn__icon">▶</span> 실행`;
      if (statusEl) statusEl.textContent = '';
    }, 800));
  },

  /**
   * 현재 코드에서 남은 에러 찾기
   *
   * 판정 기준:
   *   - solution이 있으면 → solution 일치만이 유일한 통과 조건
   *   - solution이 없으면 → bug 단위 검사로 판정
   *
   * bug 데이터는 에러 메시지 생성용으로만 사용 (pass/fail 판정에 쓰지 않음)
   */
  _checkForErrors(currentCode) {
    const currentLines = currentCode.split('\n');
    const bugs = this._data.bugs;

    // ── solution이 있는 경우: solution 일치가 유일한 통과 조건 ──
    if (this._data.solution) {
      if (this._normalizeCode(currentCode) === this._normalizeCode(this._data.solution)) {
        return null; // 정답 일치 → 유일한 성공 경로
      }

      // solution과 다름 → 무조건 에러 (bug 데이터는 메시지 결정용)
      // 1) solution과 다른 첫 번째 줄 찾기
      const solutionLines = this._data.solution.split('\n');
      let diffLineIdx = 0;
      for (let i = 0; i < Math.max(currentLines.length, solutionLines.length); i++) {
        const cur = (currentLines[i] || '').trimEnd();
        const sol = (solutionLines[i] || '').trimEnd();
        if (cur !== sol) {
          diffLineIdx = i;
          break;
        }
      }

      // 2) 해당 줄에 해당하는 bug 데이터가 있는지 찾기 (에러 메시지용)
      const diffLineNum = diffLineIdx + 1;
      const matchingBug = bugs.find(b => b.line === diffLineNum);

      if (matchingBug) {
        const lineText = currentLines[diffLineIdx] || '';
        return {
          bug: matchingBug,
          bugIdx: bugs.indexOf(matchingBug),
          lineNum: diffLineNum,
          wrongFix: !lineText.includes(matchingBug.bugText),
        };
      }

      // 3) 해당 줄에 매칭되는 bug가 없으면 → 일반 에러
      return {
        bug: {
          bugText: (currentLines[diffLineIdx] || '').trim(),
          fixText: (solutionLines[diffLineIdx] || '').trim(),
          line: diffLineNum,
          hint: '이 줄이 정답과 달라. 다시 확인해봐!',
        },
        bugIdx: 0,
        lineNum: diffLineNum,
        wrongFix: true,
      };
    }

    // ── solution이 없는 경우 → bug 단위로 검사 ──
    return this._findFirstUnfixedBug(currentLines, bugs);
  },

  /**
   * 아직 고쳐지지 않은 첫 번째 bug 찾기 (에러 메시지 표시용)
   */
  _findFirstUnfixedBug(currentLines, bugs) {
    for (let i = 0; i < bugs.length; i++) {
      const bug = bugs[i];
      const lineIdx = bug.line ? bug.line - 1 : this._findBugLine(currentLines, bug);

      if (lineIdx === -1) continue;

      const lineText = currentLines[lineIdx] || '';

      // fixText가 여러 줄인 경우 (break/return 추가)
      if (bug.fixText && bug.fixText.includes('\n')) {
        const remainingCode = currentLines.slice(lineIdx).join('\n');
        if (remainingCode.includes(bug.fixText.trim())) {
          continue; // 이 bug는 수정됨
        }
        return {
          bug,
          bugIdx: i,
          lineNum: lineIdx + 1,
          wrongFix: !lineText.includes(bug.bugText),
        };
      }

      // bugText가 아직 있으면 → 이 bug가 원인
      if (lineText.includes(bug.bugText)) {
        // fixText가 bugText를 포함하는 경우 (예: ")" vs "):")
        // fixText도 동시에 매칭되면 bugText 자체가 아직 미수정인지 정밀 검사
        if (bug.fixText && bug.fixText.includes(bug.bugText)) {
          // fixText가 있는지 확인 — 있으면 이 bug는 수정됨
          if (lineText.includes(bug.fixText.trim())) {
            continue;
          }
        } else {
          // fixText가 bugText를 포함하지 않는 일반 케이스
          return {
            bug,
            bugIdx: i,
            lineNum: lineIdx + 1,
          };
        }
        // 여기까지 왔으면 bugText는 있는데 fixText 형태가 아님 → 아직 에러
        return {
          bug,
          bugIdx: i,
          lineNum: lineIdx + 1,
        };
      }

      // bugText 사라졌지만 fixText도 없음 → 잘못 수정
      if (bug.fixText && !lineText.includes(bug.fixText.trim())) {
        return {
          bug,
          bugIdx: i,
          lineNum: lineIdx + 1,
          wrongFix: true,
        };
      }
    }

    // 모든 bug가 수정됨 (solution 없는 경우에만 여기 도달)
    return null;
  },

  /**
   * 코드 정규화 — 공백 차이 무시하고 비교
   */
  _normalizeCode(code) {
    return code.split('\n').map(l => l.trimEnd()).join('\n').trim();
  },

  /**
   * bugText로 해당 줄 번호 찾기 (line이 없을 때)
   */
  _findBugLine(lines, bug) {
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes(bug.bugText)) return i;
    }
    return -1;
  },

  /**
   * 에러 결과 패널 렌더링
   */
  _showErrorResult(errorResult) {
    if (!this._resultEl) return;

    const { bug, lineNum, wrongFix } = errorResult;
    const errorInfo = this._getErrorInfo(bug, wrongFix);

    // Traceback 스타일 구성
    const traceback = `Traceback (most recent call last):
  File "buggy.py", line ${lineNum}
${errorInfo.type}: ${errorInfo.en}`;

    this._resultEl.className = 'bughunter-result bughunter-result--error';
    this._resultEl.innerHTML = `
      <div class="bughunter-result__header">✗ 에러 발생</div>
      <div class="bughunter-result__body bughunter-result__body--fade-in">
        <pre class="bughunter-result__traceback">${this._escapeHtml(traceback)}</pre>
        <div class="bughunter-result__translated">
          <strong>${errorInfo.type}:</strong> ${errorInfo.kr}
        </div>
        <div class="bughunter-result__flavor">${errorInfo.flavor}</div>
      </div>
    `;

    // 에러 줄 하이라이트
    this._highlightErrorLine(lineNum);
  },

  /**
   * 객관식: 에러 줄 아래에 선택지 표시
   */
  _showBugOptions(errorResult) {
    if (!this._codeBodyEl) return;

    const { bug, lineNum } = errorResult;
    if (!bug.options || bug.options.length === 0) return;

    // 기존 선택지 패널 제거
    this._clearOptions();

    const lineIdx = lineNum - 1;
    const lineEls = this._codeBodyEl.querySelectorAll('.bughunter-code__line');
    // 해당 줄이 없으면 (추가되어야 하는 줄) 마지막 줄 아래에 삽입
    const targetLine = lineEls[lineIdx] || lineEls[lineEls.length - 1];
    if (!targetLine) return;

    const signal = this._abortController.signal;

    const optionsPanel = document.createElement('div');
    optionsPanel.className = 'bughunter-options';

    const optionsLabel = document.createElement('div');
    optionsLabel.className = 'bughunter-options__label';
    optionsLabel.textContent = '이 줄을 어떻게 고칠까?';
    optionsPanel.appendChild(optionsLabel);

    // 선택지 섞기 (순서 랜덤)
    const shuffled = [...bug.options].sort(() => Math.random() - 0.5);

    shuffled.forEach((opt) => {
      const btn = document.createElement('button');
      btn.className = 'bughunter-options__btn';
      // 여러 줄 코드는 <pre> 스타일로 표시
      if (opt.text.includes('\n')) {
        btn.style.whiteSpace = 'pre';
        btn.style.textAlign = 'left';
        btn.style.fontFamily = 'var(--font-mono)';
      }
      btn.textContent = opt.text;
      btn.addEventListener('click', () => {
        this._onOptionSelect(opt, bug, lineIdx, optionsPanel);
      }, { signal });
      optionsPanel.appendChild(btn);
    });

    // 에러 줄 다음에 삽입
    targetLine.insertAdjacentElement('afterend', optionsPanel);
  },

  /**
   * 객관식: 선택지 클릭 처리
   */
  _onOptionSelect(opt, bug, lineIdx, optionsPanel) {
    if (this._solved) return;

    const btns = optionsPanel.querySelectorAll('.bughunter-options__btn');

    if (opt.correct) {
      // 정답: 코드 교체 + 선택지 제거
      btns.forEach(b => {
        if (b.textContent === opt.text) {
          b.classList.add('bughunter-options__btn--correct');
        }
        b.disabled = true;
      });

      // 코드 줄 교체 (fixText가 여러 줄일 수 있음)
      this._applyFix(bug, lineIdx);

      // 피드백을 선택지 패널 안에 바로 표시
      if (opt.feedback) {
        let inlineFeedback = optionsPanel.querySelector('.bughunter-options__feedback');
        if (!inlineFeedback) {
          inlineFeedback = document.createElement('div');
          inlineFeedback.className = 'bughunter-options__feedback';
          optionsPanel.appendChild(inlineFeedback);
        }
        inlineFeedback.className = 'bughunter-options__feedback bughunter-options__feedback--success';
        inlineFeedback.textContent = opt.feedback;
      }

      // 선택지 패널 제거 후 자동 재실행
      this._timers.push(setTimeout(() => {
        this._clearOptions();
        this._clearErrorHighlights();
        this._onRun();
      }, 1200));

    } else {
      // 오답: 해당 버튼에 오답 표시
      btns.forEach(b => {
        if (b.textContent === opt.text) {
          b.classList.add('bughunter-options__btn--wrong');
          b.disabled = true;
        }
      });

      // 피드백을 선택지 패널 안에 바로 표시
      if (opt.feedback) {
        let inlineFeedback = optionsPanel.querySelector('.bughunter-options__feedback');
        if (!inlineFeedback) {
          inlineFeedback = document.createElement('div');
          inlineFeedback.className = 'bughunter-options__feedback';
          optionsPanel.appendChild(inlineFeedback);
        }
        inlineFeedback.className = 'bughunter-options__feedback bughunter-options__feedback--error';
        inlineFeedback.textContent = opt.feedback;
      }
    }
  },

  /**
   * 객관식: 코드에 수정 사항 적용
   */
  _applyFix(bug, lineIdx) {
    if (!this._codeBodyEl) return;

    const lineEls = this._codeBodyEl.querySelectorAll('.bughunter-code__line');

    if (bug.fixText && bug.fixText.includes('\n')) {
      // fixText가 여러 줄인 경우 (break/return 추가 등)
      const fixLines = bug.fixText.split('\n');

      if (lineEls[lineIdx]) {
        // 해당 줄이 존재하면: 첫 줄 교체 + 나머지 새 줄 삽입
        const targetLine = lineEls[lineIdx];
        const contentEl = targetLine.querySelector('.bughunter-code__line-content');
        if (contentEl) contentEl.textContent = fixLines[0];

        let insertAfter = targetLine;
        for (let i = 1; i < fixLines.length; i++) {
          const newLine = this._createAddedLine(lineIdx + i, fixLines[i]);
          insertAfter.insertAdjacentElement('afterend', newLine);
          insertAfter = newLine;
        }
      } else {
        // 해당 줄이 없으면 (줄 추가 케이스): 기존 코드에 이미 있는 줄은 스킵, 새 줄만 추가
        const lastLine = lineEls[lineEls.length - 1];
        if (!lastLine) return;

        const currentCode = this._getCurrentCode();
        let insertAfter = lastLine;
        for (let i = 0; i < fixLines.length; i++) {
          if (currentCode.includes(fixLines[i].trimEnd())) continue;
          const newLine = this._createAddedLine(lineEls.length + i, fixLines[i]);
          insertAfter.insertAdjacentElement('afterend', newLine);
          insertAfter = newLine;
        }
      }
    } else {
      // 단일 줄: 줄 전체를 solution 줄로 교체
      const targetLine = lineEls[lineIdx] || lineEls[lineEls.length - 1];
      if (!targetLine) return;

      const contentEl = targetLine.querySelector('.bughunter-code__line-content');
      if (!contentEl) return;

      // solution이 있으면 해당 줄 사용, 없으면 텍스트 치환
      if (this._data.solution) {
        const solutionLines = this._data.solution.split('\n');
        if (solutionLines[lineIdx] !== undefined) {
          contentEl.textContent = solutionLines[lineIdx];
        }
      } else {
        // bugText → fixText 텍스트 치환
        const currentText = contentEl.textContent;
        contentEl.textContent = currentText.replace(bug.bugText, bug.fixText);
      }
    }

    // 성공 하이라이트
    const highlightTarget = lineEls[lineIdx] || lineEls[lineEls.length - 1];
    if (highlightTarget) {
      highlightTarget.classList.remove('bughunter-code__line--error');
      highlightTarget.classList.add('bughunter-code__line--fixed');
      this._timers.push(setTimeout(() => {
        highlightTarget.classList.remove('bughunter-code__line--fixed');
      }, 1500));
    }
  },

  /**
   * 추가 줄 DOM 엘리먼트 생성
   */
  _createAddedLine(idx, text) {
    const newLine = document.createElement('div');
    newLine.className = 'bughunter-code__line bughunter-code__line--added';
    newLine.dataset.lineIdx = idx;

    const numEl = document.createElement('span');
    numEl.className = 'bughunter-code__line-number';
    numEl.textContent = '+';
    newLine.appendChild(numEl);

    const contentEl = document.createElement('span');
    contentEl.className = 'bughunter-code__line-content';
    contentEl.textContent = text;
    newLine.appendChild(contentEl);

    return newLine;
  },

  /**
   * 객관식: 선택지 패널 제거
   */
  _clearOptions() {
    if (!this._container) return;
    this._container.querySelectorAll('.bughunter-options').forEach(el => el.remove());
  },

  /**
   * 에러 정보 생성 — JSON 데이터 우선, 없으면 자동 추측
   */
  _getErrorInfo(bug, wrongFix) {
    // 1) JSON에 명시된 에러 정보 사용
    if (bug.errorType && bug.errorMessage) {
      const mapped = this._errorMap[bug.errorType] || this._errorMap.SyntaxError;
      return {
        type: bug.errorType,
        en: bug.errorMessage,
        kr: bug.koreanHint || mapped.kr,
        flavor: bug.hint || mapped.flavor,
      };
    }

    // 2) 잘못 수정한 경우
    if (wrongFix) {
      const guessed = this._guessErrorType(bug);
      return {
        type: guessed.type,
        en: guessed.en,
        kr: '수정이 아직 완벽하지 않아. 다시 확인해봐!',
        flavor: bug.hint || guessed.flavor,
      };
    }

    // 3) 자동 추측
    return this._guessErrorType(bug);
  },

  /**
   * 에러 타입 추측 — bugText 기반
   */
  _guessErrorType(bug) {
    const bugText = bug.bugText || '';
    const fixText = bug.fixText || '';

    const pythonKeywords = [
      'print', 'input', 'if', 'else', 'elif', 'for', 'while', 'def',
      'class', 'return', 'import', 'from', 'True', 'False', 'None',
      'and', 'or', 'not', 'in', 'is', 'try', 'except', 'finally',
      'with', 'as', 'pass', 'break', 'continue', 'del', 'global',
      'lambda', 'yield', 'raise', 'assert', 'self',
    ];

    // 키워드 오타 → NameError
    if (pythonKeywords.includes(fixText) && !pythonKeywords.includes(bugText)) {
      return {
        type: 'NameError',
        en: `name '${bugText}' is not defined`,
        kr: this._errorMap.NameError.kr,
        flavor: `이 세계의 법전에 '${bugText}'라는 단어는 없어. 혹시 '${fixText}'를 쓰려고 했어?`,
      };
    }

    // self. 빠뜨림 → AttributeError
    if (fixText.startsWith('self.') && !bugText.startsWith('self.')) {
      return {
        type: 'AttributeError',
        en: `local variable '${bugText.trim()}' referenced before assignment`,
        kr: this._errorMap.AttributeError.kr,
        flavor: `self 없이 쓰면 object의 attribute가 아니라 그냥 사라지는 변수가 돼.`,
      };
    }

    // __init__ 오타
    if (fixText === '__init__' && bugText !== '__init__') {
      return {
        type: 'TypeError',
        en: `__init__() takes 0 positional arguments but 1 was given`,
        kr: '생성자 이름이 틀렸어! 파이썬이 이걸 생성자로 인식 못 했어.',
        flavor: `'${bugText}'는 그냥 일반 method야. 양쪽 언더스코어 2개씩! __init__!`,
      };
    }

    // 콜론 누락 → SyntaxError
    if (fixText.endsWith(':') && !bugText.endsWith(':')) {
      return {
        type: 'SyntaxError',
        en: 'expected ":"',
        kr: this._errorMap.SyntaxError.kr,
        flavor: `def, if, for, while 뒤에는 콜론(:)을 붙여야 해. "여기부터 이 법의 영역이다"라는 뜻이거든.`,
      };
    }

    // 연산자/기호 오류
    if (/^[=!<>+\-*/%]+$/.test(bugText)) {
      return {
        type: 'SyntaxError',
        en: 'invalid syntax',
        kr: this._errorMap.SyntaxError.kr,
        flavor: '세계의 법을 쓸 때 기호도 정확해야 해. 컴퓨터는 융통성이 없거든.',
      };
    }

    // or/and 혼동
    if ((bugText === 'or' && fixText === 'and') || (bugText === 'and' && fixText === 'or')) {
      return {
        type: 'SyntaxError',
        en: 'logical operator mismatch',
        kr: `'${bugText}'와 '${fixText}'는 의미가 달라! 조건을 다시 생각해봐.`,
        flavor: `'and'는 "둘 다 만족해야", 'or'는 "하나만 만족하면 OK". 어떤 게 맞아?`,
      };
    }

    // 인덱스 에러
    if (/^\d+$/.test(bugText) && /^\d+$/.test(fixText)) {
      const bugNum = parseInt(bugText);
      const fixNum = parseInt(fixText);
      if (bugNum > fixNum) {
        return {
          type: 'IndexError',
          en: 'list index out of range',
          kr: this._errorMap.IndexError.kr,
          flavor: '리스트는 0번부터 시작해. 마지막 인덱스는 길이 - 1이야!',
        };
      }
      return {
        type: 'ValueError',
        en: `incorrect value: ${bugText}`,
        kr: '숫자가 맞지 않아!',
        flavor: '이 법에 적힌 숫자가 틀렸어. 세계의 규칙에 맞는 숫자를 넣어야 해.',
      };
    }

    // 딕셔너리 키 에러
    if (bugText.startsWith('"') && fixText.startsWith('"')) {
      return {
        type: 'KeyError',
        en: `KeyError: ${bugText}`,
        kr: this._errorMap.KeyError.kr,
        flavor: `${bugText}라는 이름표는 이 딕셔너리에 없어. 어떤 key가 있는지 확인해봐.`,
      };
    }

    // += / -= 혼동
    if ((bugText === '+=' && fixText === '-=') || (bugText === '-=' && fixText === '+=')) {
      return {
        type: 'SyntaxError',
        en: 'infinite loop detected',
        kr: '무한 루프에 빠졌어! 값이 끝없이 변하고 있어.',
        flavor: `${bugText}면 값이 계속 ${bugText === '+=' ? '커지기만' : '작아지기만'} 해. while 조건이 영원히 True가 될 수 있어!`,
      };
    }

    // break 누락
    if (fixText.includes('break')) {
      return {
        type: 'SyntaxError',
        en: 'infinite loop detected (missing break)',
        kr: '무한 루프! 탈출구가 없어.',
        flavor: '루프를 멈추는 조건이 충족돼도 빠져나가는 코드가 없어. break가 필요하지 않을까?',
      };
    }

    // return 누락
    if (fixText.includes('return') && !bugText.includes('return')) {
      return {
        type: 'TypeError',
        en: `function returned None (missing return statement)`,
        kr: '함수가 값을 돌려주지 않고 끝났어!',
        flavor: 'print는 화면에 보여주기만 해. 값을 돌려주려면 return이 필요해.',
      };
    }

    // 문자열 따옴표 관련
    if ((fixText.startsWith('"') || fixText.startsWith("'")) && !(bugText.startsWith('"') || bugText.startsWith("'"))) {
      return {
        type: 'NameError',
        en: `name '${bugText}' is not defined`,
        kr: this._errorMap.NameError.kr,
        flavor: `${bugText}를 변수가 아니라 문자열로 쓰려면 따옴표를 붙여야 해! "${bugText}"`,
      };
    }

    // 따옴표 제거 (숫자여야 하는데 문자열인 경우)
    if ((bugText.startsWith('"') || bugText.startsWith("'")) && !(fixText.startsWith('"') || fixText.startsWith("'"))) {
      return {
        type: 'TypeError',
        en: `can't convert 'str' to ${/^\d+$/.test(fixText) ? 'int' : 'the expected type'}`,
        kr: this._errorMap.TypeError.kr,
        flavor: `따옴표를 붙이면 문자열이 돼버려. ${fixText}는 숫자로 써야 하지 않아?`,
      };
    }

    // bool 대소문자
    if ((bugText === 'true' && fixText === 'True') || (bugText === 'false' && fixText === 'False')) {
      return {
        type: 'NameError',
        en: `name '${bugText}' is not defined. Did you mean: '${fixText}'?`,
        kr: this._errorMap.NameError.kr,
        flavor: `파이썬에서 bool은 대문자로 시작해! ${fixText}야, ${bugText}가 아니라.`,
      };
    }

    // f-string 누락
    if (fixText.startsWith('f"') || fixText.startsWith("f'")) {
      return {
        type: 'SyntaxError',
        en: 'f-string expected',
        kr: '문자열 안에 {변수}를 넣으려면 f-string을 써야 해!',
        flavor: `따옴표 앞에 f를 붙이면 {변수}가 실제 값으로 바뀌어. 안 붙이면 그냥 글자야.`,
      };
    }

    // 기본
    return {
      type: 'SyntaxError',
      en: 'invalid syntax',
      kr: this._errorMap.SyntaxError.kr,
      flavor: `거의 다 왔는데... '${bugText}'가 좀 이상하지 않아?`,
    };
  },

  /**
   * 성공 결과 패널 렌더링
   */
  _showSuccessResult(code) {
    if (!this._resultEl) return;

    const output = this._simulateOutput(code);

    this._resultEl.className = 'bughunter-result bughunter-result--success';
    this._resultEl.innerHTML = `
      <div class="bughunter-result__header">✓ 실행 성공</div>
      <div class="bughunter-result__body bughunter-result__body--fade-in">
        <div class="bughunter-result__translated">
          법이 정상적으로 집행되었습니다.
        </div>
        ${output ? `<div class="bughunter-result__output">${this._escapeHtml(output)}</div>` : ''}
        <div class="bughunter-result__flavor">컴퓨터가 이 법을 성실하게 집행했어. 완벽해!</div>
      </div>
    `;

    // 코드 영역 성공 효과
    const codeArea = this._container?.querySelector('.bughunter-code');
    if (codeArea) codeArea.classList.add('bughunter-code--solved');

    // onSolve 콜백 (lessonUI에서 성공 배너 표시)
    if (this._onSolve) {
      this._timers.push(setTimeout(() => this._onSolve(), 600));
    }
  },

  /**
   * 간단한 출력 시뮬레이션
   * — if/elif/else 분기와 변수 할당을 추적하여 올바른 print만 출력
   */
  _simulateOutput(code) {
    const lines = code.split('\n');
    const outputs = [];
    const vars = {};

    // 1단계: 톱레벨 변수 할당 수집
    for (const line of lines) {
      const text = line.trim();
      const indent = line.length - line.trimStart().length;
      if (indent === 0) {
        const assign = text.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
        if (assign && !text.startsWith('if ') && !text.startsWith('def ')) {
          const val = assign[2].trim();
          if (val === 'True') vars[assign[1]] = true;
          else if (val === 'False') vars[assign[1]] = false;
          else if (/^-?\d+(\.\d+)?$/.test(val)) vars[assign[1]] = parseFloat(val);
          else if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'")))
            vars[assign[1]] = val.slice(1, -1);
        }
      }
    }

    // 2단계: if/elif/else 블록 추적하며 print 수집
    let branchState = null; // null | 'taken' | 'skip'
    let branchIndent = -1;

    for (const line of lines) {
      const raw = line;
      const text = line.trim();
      const indent = raw.length - raw.trimStart().length;

      // 빈줄/주석 스킵
      if (!text || text.startsWith('#')) continue;

      // if/elif/else 블록 감지 (톱레벨 또는 함수 내부)
      const isIf = text.startsWith('if ') && text.endsWith(':');
      const isElif = text.startsWith('elif ') && text.endsWith(':');
      const isElse = text === 'else:';

      if (isIf) {
        branchIndent = indent;
        branchState = this._evalCondition(text.slice(3, -1).trim(), vars) ? 'taken' : 'skip';
        continue;
      }
      if (isElif && indent === branchIndent) {
        if (branchState === 'taken') { branchState = 'done'; }
        else if (branchState === 'skip') {
          branchState = this._evalCondition(text.slice(5, -1).trim(), vars) ? 'taken' : 'skip';
        }
        continue;
      }
      if (isElse && indent === branchIndent) {
        if (branchState === 'taken') { branchState = 'done'; }
        else if (branchState === 'skip') { branchState = 'taken'; }
        continue;
      }

      // 분기 블록 밖으로 나왔는지 확인
      if (branchIndent >= 0 && indent <= branchIndent && !isIf && !isElif && !isElse) {
        branchState = null;
        branchIndent = -1;
      }

      // skip/done 상태면 이 줄 무시
      if (branchState === 'skip' || branchState === 'done') continue;

      // print 추출
      const match = text.match(/^print\s*\((.+)\)\s*$/);
      if (match) {
        let val = match[1].trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        } else if (val.startsWith('f"') || val.startsWith("f'")) {
          // f-string 간이 처리
          const q = val[1];
          val = val.slice(2, -1).replace(/\{([^}]+)\}/g, (_, expr) => {
            const v = vars[expr.trim()];
            return v !== undefined ? String(v) : `{${expr}}`;
          });
        } else if (vars[val] !== undefined) {
          val = String(vars[val]);
        }
        outputs.push(val);
      }

      // 블록 내부 변수 할당 추적
      if (branchState === 'taken' || branchState === null) {
        const assign = text.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
        if (assign && !text.startsWith('if ') && !text.startsWith('def ')) {
          const v = assign[2].trim();
          if (v === 'True') vars[assign[1]] = true;
          else if (v === 'False') vars[assign[1]] = false;
          else if (/^-?\d+(\.\d+)?$/.test(v)) vars[assign[1]] = parseFloat(v);
          else if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
            vars[assign[1]] = v.slice(1, -1);
          else {
            // 간단한 산술: a + b, a - b, a * b, a / b
            const arith = v.match(/^([a-zA-Z_]\w*)\s*([+\-*/])\s*([a-zA-Z_]\w*|\d+(?:\.\d+)?)$/);
            if (arith) {
              const lhs = vars[arith[1]] !== undefined ? vars[arith[1]] : parseFloat(arith[1]);
              const rhs = vars[arith[3]] !== undefined ? vars[arith[3]] : parseFloat(arith[3]);
              if (typeof lhs === 'number' && typeof rhs === 'number') {
                const op = arith[2];
                if (op === '+') vars[assign[1]] = lhs + rhs;
                else if (op === '-') vars[assign[1]] = lhs - rhs;
                else if (op === '*') vars[assign[1]] = lhs * rhs;
                else if (op === '/') vars[assign[1]] = rhs !== 0 ? lhs / rhs : 0;
              }
            }
          }
        }
      }
    }
    return outputs.length > 0 ? outputs.join('\n') : '';
  },

  /**
   * 간이 조건 평가 (비교 + and/or/not)
   */
  _evalCondition(expr, vars) {
    try {
      // or로 분할
      const orParts = expr.split(/\bor\b/);
      for (const orPart of orParts) {
        // and로 분할
        const andParts = orPart.split(/\band\b/);
        let allTrue = true;
        for (let part of andParts) {
          part = part.trim();
          const negated = part.startsWith('not ');
          if (negated) part = part.slice(4).trim();
          const result = this._evalComparison(part, vars);
          allTrue = allTrue && (negated ? !result : result);
        }
        if (allTrue) return true;
      }
      return false;
    } catch (e) {
      return true; // 평가 실패 시 기본 true
    }
  },

  /**
   * 단일 비교 평가
   */
  _evalComparison(expr, vars) {
    // ==, !=, >=, <=, >, < 비교
    const cmpMatch = expr.match(/^(.+?)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
    if (cmpMatch) {
      const lhs = this._resolveValue(cmpMatch[1].trim(), vars);
      const op = cmpMatch[2];
      const rhs = this._resolveValue(cmpMatch[3].trim(), vars);
      if (op === '==') return lhs === rhs;
      if (op === '!=') return lhs !== rhs;
      if (op === '>=') return lhs >= rhs;
      if (op === '<=') return lhs <= rhs;
      if (op === '>')  return lhs > rhs;
      if (op === '<')  return lhs < rhs;
    }
    // 단독 변수 (truthy 체크)
    const val = this._resolveValue(expr.trim(), vars);
    return !!val;
  },

  /**
   * 값 해석: 변수명 → 값, 리터럴 → 파싱
   */
  _resolveValue(token, vars) {
    if (token === 'True') return true;
    if (token === 'False') return false;
    if (token === 'None') return null;
    if (/^-?\d+(\.\d+)?$/.test(token)) return parseFloat(token);
    if ((token.startsWith('"') && token.endsWith('"')) || (token.startsWith("'") && token.endsWith("'")))
      return token.slice(1, -1);
    if (vars[token] !== undefined) return vars[token];
    return token;
  },

  /**
   * 에러 줄 하이라이트
   */
  _highlightErrorLine(lineNum) {
    if (!this._codeBodyEl) return;
    const lines = this._codeBodyEl.querySelectorAll('.bughunter-code__line');
    const idx = lineNum - 1;
    // 해당 줄이 없으면 (추가되어야 하는 줄) 마지막 줄 하이라이트
    const targetLine = lines[idx] || lines[lines.length - 1];
    if (targetLine) {
      targetLine.classList.add('bughunter-code__line--error');
    }
  },

  /**
   * 에러 줄 하이라이트 해제 (페이드 아웃)
   */
  _clearErrorHighlights() {
    if (!this._container) return;
    this._container.querySelectorAll('.bughunter-code__line--error').forEach(el => {
      el.classList.add('bughunter-code__line--error-clearing');
      this._timers.push(setTimeout(() => {
        el.classList.remove('bughunter-code__line--error', 'bughunter-code__line--error-clearing');
      }, 400));
    });
  },

  /**
   * 현재 상태에 맞는 힌트 가져오기
   */
  _getCurrentHint() {
    const currentCode = this._getCurrentCode();
    const errorResult = this._checkForErrors(currentCode);
    if (errorResult) {
      const bug = errorResult.bug;
      return bug.koreanHint || bug.hint || this._data.hintMessage || '에러 메시지를 잘 읽어봐!';
    }
    return this._data.hintMessage || '거의 다 왔어!';
  },

  /**
   * HTML 이스케이프
   */
  _escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },

  /**
   * 피드백 표시
   */
  _showFeedback(type, message) {
    if (!this._feedbackEl) return;

    const icons = {
      success: '✓',
      error: '✗',
      complete: '🎉',
      hint: '💡',
    };

    const classes = {
      success: 'bughunter-feedback--success',
      error: 'bughunter-feedback--error',
      complete: 'bughunter-feedback--complete',
      hint: 'bughunter-feedback--hint',
    };

    this._feedbackEl.className = `bughunter-feedback ${classes[type] || ''}`;
    const iconEl = document.createElement('span');
    iconEl.className = 'bughunter-feedback__icon';
    iconEl.textContent = icons[type] || '';

    const msgEl = document.createElement('span');
    msgEl.textContent = message;

    this._feedbackEl.textContent = '';
    this._feedbackEl.appendChild(iconEl);
    this._feedbackEl.appendChild(msgEl);
  },

  _closeFeedback() {
    if (this._feedbackEl) {
      this._feedbackEl.className = 'bughunter-feedback bughunter-feedback--hidden';
    }
  },

  /**
   * 리소스 정리
   */
  destroy() {
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }

    if (this._timers) {
      this._timers.forEach(id => clearTimeout(id));
      this._timers = [];
    }

    if (this._container) {
      this._container.remove();
      this._container = null;
    }

    this._feedbackEl = null;
    this._resultEl = null;
    this._runBtnEl = null;
    this._codeBodyEl = null;
    this._data = null;
    this._onSolve = null;
    this._hasRun = false;
    this._solved = false;
  },
};

export default BugHunter;
