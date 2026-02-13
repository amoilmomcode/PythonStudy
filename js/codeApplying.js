/**
 * CodeApplying — 코드 수정형 연습
 *
 * 동작하는 코드가 표시되고, 특정 줄만 수정 가능.
 * "이 코드에서 OO을 바꾸려면 어디를 고쳐야 해?" 형태.
 *
 * ## 데이터 포맷
 * {
 *   prompt: "이 코드에서 이름을 'Park'으로 바꾸려면?",
 *   code: [
 *     { text: 'name = "Kim"', editable: true },
 *     { text: 'age = 25',     editable: false },
 *     { text: 'print(name)',  editable: false },
 *   ],
 *   validation: {
 *     // editable 줄 인덱스별 검증 (editable 줄만 순서대로)
 *     answers: [
 *       {
 *         // 정규식 패턴 매칭 (하나라도 통과하면 정답)
 *         patterns: ["^\\s*name\\s*=\\s*[\"']Park[\"']\\s*$"],
 *         // 또는 정확한 일치
 *         exact: ['name = "Park"', "name = 'Park'"],
 *         hint: "name 변수에 'Park'을 넣어봐!",
 *       }
 *     ],
 *   },
 *   successMessage: "완벽해! 이름이 바뀌었어!",
 *   hintMessage: "수정 가능한 줄을 잘 봐봐!",
 * }
 */

const CodeApplying = {
  _container: null,
  _feedbackEl: null,
  _data: null,
  _onSolve: null,

  // 수정 가능 줄의 input 엘리먼트들
  _editableInputs: [],

  // 이벤트 정리용
  _abortController: null,
  _timers: [],

  /**
   * 코드 수정형 연습을 wrapper 안에 렌더링
   * @param {HTMLElement} wrapper
   * @param {object} data - 연습 데이터
   * @param {function} onSolve - 정답 시 콜백
   */
  render(wrapper, data, onSolve) {
    this.destroy();

    this._data = data;
    this._onSolve = onSolve;
    this._editableInputs = [];
    this._abortController = new AbortController();
    this._timers = [];

    // choices가 있으면 객관식 모드
    if (data.choices && data.choices.length > 0) {
      this._renderChoiceMode(wrapper, data, onSolve);
      return;
    }

    const container = document.createElement('div');
    container.className = 'applying-container';
    this._container = container;

    // 안내 텍스트
    const instruction = document.createElement('div');
    instruction.className = 'applying-instruction';
    instruction.textContent = '수정 가능한 줄만 편집할 수 있어. 나머지는 읽기 전용!';
    container.appendChild(instruction);

    // 코드 영역
    const codeArea = document.createElement('div');
    codeArea.className = 'applying-code';
    this._renderCode(codeArea, data);
    container.appendChild(codeArea);

    // 제출 영역
    const submitArea = document.createElement('div');
    submitArea.className = 'applying-submit-area';

    const submitBtn = document.createElement('button');
    submitBtn.className = 'applying-submit-btn';
    submitBtn.textContent = '확인';
    submitArea.appendChild(submitBtn);

    const attemptsEl = document.createElement('span');
    attemptsEl.className = 'applying-attempts';
    submitArea.appendChild(attemptsEl);

    container.appendChild(submitArea);

    // 힌트 버튼
    if (data.hintMessage) {
      const hintArea = document.createElement('div');
      hintArea.className = 'applying-hint-area';
      const hintBtn = document.createElement('button');
      hintBtn.className = 'applying-hint-btn';
      hintBtn.textContent = '💡 힌트';
      hintBtn.addEventListener('click', () => {
        this._showFeedback('hint', data.hintMessage);
      }, { signal: this._abortController.signal });
      hintArea.appendChild(hintBtn);
      container.appendChild(hintArea);
    }

    // 피드백 영역
    const feedback = document.createElement('div');
    feedback.className = 'applying-feedback applying-feedback--hidden';
    this._feedbackEl = feedback;
    container.appendChild(feedback);

    // 이벤트 바인딩
    const signal = this._abortController.signal;
    let attempts = 0;

    submitBtn.addEventListener('click', () => {
      attempts++;
      this._closeFeedback();
      const result = this._checkAnswers();

      if (result.allCorrect) {
        // 전부 정답!
        submitBtn.disabled = true;
        submitBtn.textContent = '완료! ✓';

        // 모든 입력 비활성화
        this._editableInputs.forEach(input => {
          input.disabled = true;
          input.closest('.applying-line').classList.add('applying-line--correct');
        });

        // 코드 영역 성공 효과
        const codeEl = container.querySelector('.applying-code');
        if (codeEl) codeEl.classList.add('applying-code--solved');

        this._showFeedback('complete', data.successMessage || '완벽해! 코드를 제대로 수정했어!');

        if (this._onSolve) {
          this._timers.push(setTimeout(() => this._onSolve(), 600));
        }
      } else {
        // 오답 — 틀린 줄 표시
        attemptsEl.textContent = `시도 ${attempts}회`;

        result.lineResults.forEach((lr, idx) => {
          const lineEl = this._editableInputs[idx]?.closest('.applying-line');
          if (!lineEl) return;

          // 이전 상태 초기화
          lineEl.classList.remove('applying-line--correct', 'applying-line--wrong');

          if (lr.correct) {
            lineEl.classList.add('applying-line--correct');
          } else {
            lineEl.classList.add('applying-line--wrong');
            // 흔들림 후 원복
            this._timers.push(setTimeout(() => {
              lineEl.classList.remove('applying-line--wrong');
            }, 800));
          }
        });

        // 첫 번째 틀린 줄의 힌트 표시
        const firstWrong = result.lineResults.find(lr => !lr.correct);
        const hintMsg = firstWrong?.hint || '다시 한번 살펴봐!';
        this._showFeedback('error', hintMsg);

        submitBtn.classList.add('applying-submit-btn--shake');
        this._timers.push(setTimeout(() => {
          submitBtn.classList.remove('applying-submit-btn--shake');
        }, 400));
      }
    }, { signal });

    // Enter 키로 제출
    container.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitBtn.click();
      }
    }, { signal });

    wrapper.appendChild(container);

    // 첫 번째 수정 가능 줄에 포커스
    if (this._editableInputs.length > 0) {
      this._timers.push(setTimeout(() => this._editableInputs[0].focus(), 100));
    }
  },

  /**
   * 코드를 줄 단위로 렌더링 (읽기 전용 / 수정 가능 구분)
   */
  _renderCode(codeArea, data) {
    // 헤더 (파일명 느낌 — bughunter와 통일)
    const header = document.createElement('div');
    header.className = 'applying-code__header';
    header.innerHTML = `
      <span class="applying-code__dot applying-code__dot--red"></span>
      <span class="applying-code__dot applying-code__dot--yellow"></span>
      <span class="applying-code__dot applying-code__dot--green"></span>
      <span class="applying-code__dot-label">edit.py</span>
    `;
    codeArea.appendChild(header);

    const body = document.createElement('div');
    body.className = 'applying-code__body';

    const lines = data.code;
    let editableIdx = 0;

    lines.forEach((lineData, lineIdx) => {
      const lineEl = document.createElement('div');
      lineEl.className = 'applying-line';

      // 줄 번호
      const lineNum = document.createElement('span');
      lineNum.className = 'applying-line__number';
      lineNum.textContent = lineIdx + 1;
      lineEl.appendChild(lineNum);

      // 내용
      const contentEl = document.createElement('span');
      contentEl.className = 'applying-line__content';

      if (lineData.editable) {
        // 수정 가능한 줄 — input 필드
        lineEl.classList.add('applying-line--editable');

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'applying-line__input';
        input.value = lineData.text;
        input.placeholder = lineData.text;
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.dataset.editableIdx = editableIdx;

        // Tab으로 다음 수정 가능 줄로 이동
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Tab') {
            e.preventDefault();
            const curIdx = parseInt(input.dataset.editableIdx);
            const nextInput = this._editableInputs[curIdx + (e.shiftKey ? -1 : 1)];
            if (nextInput) nextInput.focus();
          }
        }, { signal: this._abortController.signal });

        contentEl.appendChild(input);
        this._editableInputs.push(input);
        editableIdx++;
      } else {
        // 읽기 전용 줄
        lineEl.classList.add('applying-line--readonly');
        contentEl.textContent = lineData.text;
      }

      lineEl.appendChild(contentEl);
      body.appendChild(lineEl);
    });

    codeArea.appendChild(body);
  },

  /**
   * 정답 검증 — editable 줄별로 패턴 매칭
   * @returns {{ allCorrect: boolean, lineResults: Array<{correct: boolean, hint?: string}> }}
   */
  _checkAnswers() {
    const answers = this._data.validation?.answers || [];
    const lineResults = [];
    let allCorrect = true;

    this._editableInputs.forEach((input, idx) => {
      const userText = input.value.trimEnd();
      const answer = answers[idx];

      if (!answer) {
        // 검증 데이터가 없으면 통과
        lineResults.push({ correct: true });
        return;
      }

      let correct = false;

      // 1) exact 매칭 (공백 유연 처리)
      if (answer.exact) {
        const exactList = Array.isArray(answer.exact) ? answer.exact : [answer.exact];
        for (const ex of exactList) {
          if (this._flexMatch(userText, ex)) {
            correct = true;
            break;
          }
        }
      }

      // 2) patterns 정규식 매칭 (하나라도 통과하면 정답)
      if (!correct && answer.patterns) {
        for (const pat of answer.patterns) {
          const regex = new RegExp(pat);
          if (regex.test(userText)) {
            correct = true;
            break;
          }
        }
      }

      if (!correct) allCorrect = false;
      lineResults.push({ correct, hint: answer.hint });
    });

    return { allCorrect, lineResults };
  },

  /**
   * 공백 유연 비교 — 줄 내부 연속 공백만 정규화
   */
  _flexMatch(userText, answerText) {
    const normalize = (s) => s.trim().replace(/\s+/g, ' ');
    return normalize(userText) === normalize(answerText);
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
      success: 'applying-feedback--success',
      error: 'applying-feedback--error',
      complete: 'applying-feedback--complete',
      hint: 'applying-feedback--hint',
    };

    this._feedbackEl.className = `applying-feedback ${classes[type] || ''}`;

    const iconEl = document.createElement('span');
    iconEl.className = 'applying-feedback__icon';
    iconEl.textContent = icons[type] || '';

    const msgEl = document.createElement('span');
    msgEl.textContent = message;

    this._feedbackEl.textContent = '';
    this._feedbackEl.appendChild(iconEl);
    this._feedbackEl.appendChild(msgEl);
  },

  _closeFeedback() {
    if (this._feedbackEl) {
      this._feedbackEl.className = 'applying-feedback applying-feedback--hidden';
    }
  },

  /**
   * 객관식 모드 — code(문자열) + question + targetLine + choices
   */
  _renderChoiceMode(wrapper, data, onSolve) {
    const container = document.createElement('div');
    container.className = 'applying-container';
    this._container = container;

    // 코드 블록 (읽기 전용, targetLine 하이라이트)
    const codeArea = document.createElement('div');
    codeArea.className = 'applying-code';

    const header = document.createElement('div');
    header.className = 'applying-code__header';
    header.innerHTML = `
      <span class="applying-code__dot applying-code__dot--red"></span>
      <span class="applying-code__dot applying-code__dot--yellow"></span>
      <span class="applying-code__dot applying-code__dot--green"></span>
      <span class="applying-code__dot-label">edit.py</span>
    `;
    codeArea.appendChild(header);

    const body = document.createElement('div');
    body.className = 'applying-code__body';

    const codeStr = typeof data.code === 'string' ? data.code : data.code.map(l => l.text || l).join('\n');
    const lines = codeStr.split('\n');
    const targetIdx = (data.targetLine || 1) - 1;

    lines.forEach((lineText, idx) => {
      const lineEl = document.createElement('div');
      lineEl.className = 'applying-line applying-line--readonly';
      if (idx === targetIdx) lineEl.classList.add('applying-line--target');

      const lineNum = document.createElement('span');
      lineNum.className = 'applying-line__number';
      lineNum.textContent = idx + 1;
      lineEl.appendChild(lineNum);

      const contentEl = document.createElement('span');
      contentEl.className = 'applying-line__content';
      contentEl.textContent = lineText;
      lineEl.appendChild(contentEl);

      body.appendChild(lineEl);
    });

    codeArea.appendChild(body);
    container.appendChild(codeArea);

    // 질문
    const questionEl = document.createElement('div');
    questionEl.className = 'applying-question';
    questionEl.textContent = data.question;
    container.appendChild(questionEl);

    // 선택지
    const choicesEl = document.createElement('div');
    choicesEl.className = 'applying-choices';

    const shuffled = [...data.choices].sort(() => Math.random() - 0.5);

    shuffled.forEach(choice => {
      const btn = document.createElement('button');
      btn.className = 'applying-choice-btn';
      btn.textContent = choice.label;

      btn.addEventListener('click', () => {
        if (btn.dataset.disabled) return;

        // 모든 버튼 비활성화
        choicesEl.querySelectorAll('.applying-choice-btn').forEach(b => {
          b.dataset.disabled = 'true';
        });

        if (choice.correct) {
          btn.classList.add('applying-choice-btn--correct');
          feedbackEl.className = 'applying-feedback applying-feedback--success';
          feedbackEl.textContent = choice.feedback || '정답!';

          // 코드에 정답 적용
          const targetLine = body.querySelector('.applying-line--target');
          if (targetLine) {
            const contentSpan = targetLine.querySelector('.applying-line__content');
            if (contentSpan) contentSpan.textContent = choice.label;
            targetLine.classList.remove('applying-line--target');
            targetLine.classList.add('applying-line--correct');
          }

          if (onSolve) {
            this._timers.push(setTimeout(() => onSolve(), 1500));
          }
        } else {
          btn.classList.add('applying-choice-btn--wrong');
          feedbackEl.className = 'applying-feedback applying-feedback--error';
          feedbackEl.textContent = choice.feedback || '다시 생각해봐!';

          this._timers.push(setTimeout(() => {
            btn.classList.remove('applying-choice-btn--wrong');
            btn.classList.add('applying-choice-btn--used');
            feedbackEl.className = 'applying-feedback applying-feedback--hidden';
            feedbackEl.textContent = '';
            choicesEl.querySelectorAll('.applying-choice-btn').forEach(b => {
              delete b.dataset.disabled;
            });
          }, 1200));
        }
      }, { signal: this._abortController.signal });

      choicesEl.appendChild(btn);
    });

    container.appendChild(choicesEl);

    // 피드백
    const feedbackEl = document.createElement('div');
    feedbackEl.className = 'applying-feedback applying-feedback--hidden';
    this._feedbackEl = feedbackEl;
    container.appendChild(feedbackEl);

    wrapper.appendChild(container);
  },

  /**
   * 리소스 정리 — 모든 이벤트 리스너 + 타이머 해제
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
    this._data = null;
    this._onSolve = null;
    this._editableInputs = [];
  },
};

export default CodeApplying;
