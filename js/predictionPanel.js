/**
 * PredictionPanel — 실행 따라가기 예측 패널
 *
 * 코드 실행 전 "다음에 무슨 일이 일어날까?" 질문을 던지고,
 * 선택지를 제공해 사용자가 예측한 뒤 실제 결과와 비교한다.
 *
 * ## 데이터 형식 (step에 추가)
 * ```json
 * {
 *   "line": 3,
 *   "effects": [...],
 *   "prediction": {
 *     "question": "이 줄이 실행되면 무슨 일이 일어날까?",
 *     "choices": [
 *       { "text": "name이 \"Kim\"이 된다", "correct": true },
 *       { "text": "age가 1 증가한다", "correct": false },
 *       { "text": "아무 일도 안 일어난다", "correct": false }
 *     ],
 *     "explanation": "name = \"Kim\"은 name이라는 변수에 \"Kim\"을 넣는 거야!"
 *   }
 * }
 * ```
 *
 * ## API
 *   init(container)         — 패널 초기화
 *   show(prediction, step)  — 예측 질문 표시
 *   hide()                  — 패널 숨기기
 *   isVisible()             — 패널 표시 상태
 *   onAnswer(callback)      — 사용자 답변 콜백 (correct: boolean)
 *   getStats()              — 현재 스탯 반환
 *   resetStats()            — 스탯 초기화
 */

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const PredictionPanel = {
  _container: null,
  _panelEl: null,
  _questionEl: null,
  _choicesEl: null,
  _feedbackEl: null,
  _confirmBtn: null,
  _statsEl: null,
  _onAnswer: null,

  // 스탯
  _correct: 0,
  _total: 0,

  // 현재 상태
  _currentPrediction: null,
  _answered: false,
  _visible: false,
  _lastCorrect: false,

  // 이벤트 정리용
  _abortController: null,
  _choicesAbortController: null,

  /**
   * 예측 패널을 초기화한다
   * @param {string|HTMLElement} container - selector 또는 element
   */
  init(container) {
    const el = typeof container === 'string'
      ? document.querySelector(container)
      : container;

    if (!el) {
      console.error('PredictionPanel: 컨테이너를 찾을 수 없어!');
      return;
    }

    el.innerHTML = `
      <div class="prediction-panel prediction-panel--hidden">
        <div class="prediction-panel__header">
          <span class="prediction-panel__icon">🤔</span>
          <span class="prediction-panel__title">다음에 무슨 일이 일어날까?</span>
          <span class="prediction-panel__stats">0 / 0</span>
        </div>
        <div class="prediction-panel__body">
          <p class="prediction-panel__question"></p>
          <div class="prediction-panel__choices"></div>
          <div class="prediction-panel__feedback prediction-panel__feedback--hidden"></div>
          <button class="prediction-panel__confirm exec-btn exec-btn--accent prediction-panel__confirm--hidden">
            다음으로 진행 →
          </button>
        </div>
      </div>
    `;

    // 이전 인스턴스 정리
    this.destroy();

    this._container = el;
    this._panelEl = el.querySelector('.prediction-panel');
    this._questionEl = el.querySelector('.prediction-panel__question');
    this._choicesEl = el.querySelector('.prediction-panel__choices');
    this._feedbackEl = el.querySelector('.prediction-panel__feedback');
    this._confirmBtn = el.querySelector('.prediction-panel__confirm');
    this._statsEl = el.querySelector('.prediction-panel__stats');

    this._abortController = new AbortController();

    this._confirmBtn.addEventListener('click', () => {
      this.hide();
      if (this._onAnswer) {
        this._onAnswer({ correct: this._lastCorrect, proceed: true });
      }
    }, { signal: this._abortController.signal });

    this._correct = 0;
    this._total = 0;
    this._answered = false;
    this._visible = false;
    this._lastCorrect = false;
  },

  /**
   * 예측 질문을 표시한다
   * @param {object} prediction - { question, choices, explanation }
   * @param {object} stepInfo - { line, stepIndex, totalSteps, code }
   */
  show(prediction, stepInfo) {
    if (!this._panelEl || !this._questionEl || !this._choicesEl || !this._feedbackEl || !this._confirmBtn || !prediction) return;

    this._currentPrediction = prediction;
    this._answered = false;
    this._visible = true;
    this._lastCorrect = false;

    // 질문 텍스트
    this._questionEl.textContent = prediction.question;

    // 코드 줄 미리보기 (어떤 줄이 실행될지 보여줌)
    const codePreview = stepInfo.code
      ? `<div class="prediction-panel__code-preview">
           <span class="prediction-panel__code-line-num">${stepInfo.line}</span>
           <code>${escapeHtml(stepInfo.code)}</code>
         </div>`
      : '';

    // 선택지 렌더링
    const choicesHtml = prediction.choices.map((choice, idx) => `
      <button class="prediction-choice" data-index="${idx}">
        <span class="prediction-choice__marker">${String.fromCharCode(65 + idx)}</span>
        <span class="prediction-choice__text">${escapeHtml(choice.text)}</span>
      </button>
    `).join('');

    this._choicesEl.innerHTML = codePreview + choicesHtml;

    // 이전 선택지 리스너 정리
    if (this._choicesAbortController) {
      this._choicesAbortController.abort();
    }
    this._choicesAbortController = new AbortController();

    // 선택지 이벤트
    this._choicesEl.querySelectorAll('.prediction-choice').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget;
        const idx = parseInt(target.dataset.index, 10);
        this._handleChoice(idx);
      }, { signal: this._choicesAbortController.signal });
    });

    // 피드백 숨기기
    this._feedbackEl.classList.add('prediction-panel__feedback--hidden');
    this._feedbackEl.innerHTML = '';

    // 확인 버튼 숨기기
    this._confirmBtn.classList.add('prediction-panel__confirm--hidden');

    // 루프 관련이면 반복 횟수 힌트
    if (stepInfo.loopInfo) {
      const hint = document.createElement('div');
      hint.className = 'prediction-panel__loop-hint';
      hint.textContent = `🔄 현재 ${stepInfo.loopInfo.loopVar} 반복 ${stepInfo.loopInfo.currentIndex + 1}바퀴째`;
      const ref = this._choicesEl.firstChild?.nextSibling || null;
      this._choicesEl.insertBefore(hint, ref);
    }

    // 패널 보이기
    this._panelEl.classList.remove('prediction-panel--hidden');
    this._panelEl.classList.add('prediction-panel--entering');
    this._panelEl.addEventListener('animationend', () => {
      this._panelEl.classList.remove('prediction-panel--entering');
    }, { once: true });
  },

  /**
   * 패널을 숨긴다
   */
  hide() {
    if (!this._panelEl) return;

    this._visible = false;
    this._panelEl.classList.add('prediction-panel--hidden');
  },

  /**
   * 패널이 표시 중인지 반환
   * @returns {boolean}
   */
  isVisible() {
    return this._visible;
  },

  /**
   * 사용자 답변 콜백 등록
   * @param {function} cb - ({ correct: boolean, proceed: boolean }) => void
   */
  onAnswer(cb) {
    this._onAnswer = cb;
  },

  /**
   * 현재 스탯 반환
   * @returns {{ correct: number, total: number, rate: number }}
   */
  getStats() {
    return {
      correct: this._correct,
      total: this._total,
      rate: this._total > 0 ? Math.round((this._correct / this._total) * 100) : 0,
    };
  },

  /**
   * 스탯 초기화
   */
  resetStats() {
    this._correct = 0;
    this._total = 0;
    this._updateStats();
  },

  // --- Private ---

  _handleChoice(idx) {
    if (this._answered) return;

    const prediction = this._currentPrediction;
    if (!prediction || !prediction.choices || idx < 0 || idx >= prediction.choices.length) return;

    this._answered = true;

    const choice = prediction.choices[idx];
    const isCorrect = !!choice.correct;

    this._total++;
    if (isCorrect) this._correct++;
    this._lastCorrect = isCorrect;

    // 선택지 상태 업데이트
    const choiceBtns = this._choicesEl.querySelectorAll('.prediction-choice');
    choiceBtns.forEach((btn, i) => {
      btn.classList.add('prediction-choice--disabled');
      if (i === idx) {
        btn.classList.add(isCorrect ? 'prediction-choice--correct' : 'prediction-choice--wrong');
      }
      if (prediction.choices[i].correct) {
        btn.classList.add('prediction-choice--answer');
      }
    });

    // 피드백 표시
    const feedbackIcon = isCorrect ? '✅' : '❌';
    const feedbackClass = isCorrect ? 'prediction-panel__feedback--correct' : 'prediction-panel__feedback--wrong';
    const feedbackMsg = isCorrect
      ? this._getCorrectMessage()
      : this._getWrongMessage();

    let feedbackHtml = `
      <div class="${feedbackClass}">
        <span class="prediction-panel__feedback-icon">${feedbackIcon}</span>
        <span class="prediction-panel__feedback-msg">${feedbackMsg}</span>
      </div>
    `;

    if (prediction.explanation) {
      feedbackHtml += `
        <div class="prediction-panel__explanation">
          💡 ${escapeHtml(prediction.explanation)}
        </div>
      `;
    }

    this._feedbackEl.innerHTML = feedbackHtml;
    this._feedbackEl.classList.remove('prediction-panel__feedback--hidden');

    // 확인 버튼 보이기
    this._confirmBtn.classList.remove('prediction-panel__confirm--hidden');

    // 스탯 업데이트
    this._updateStats();
  },

  _updateStats() {
    if (this._statsEl) {
      const rate = this._total > 0 ? Math.round((this._correct / this._total) * 100) : 0;
      this._statsEl.textContent = `${this._correct}/${this._total} (${rate}%)`;
    }
  },

  _getCorrectMessage() {
    const messages = [
      '맞았어. 컴퓨터도 같은 답을 냈어. 우연의 일치일 수도 있지만.',
      '정답이야. 컴퓨터가 살짝 놀란 것 같아. (아마 착각이겠지만)',
      '맞아. 이 법이 뭘 하는지 읽을 줄 아는구나.',
      '정확해. 컴퓨터는 감동하지 않았지만, 나는 조금.',
      '맞았어. 세계의 법을 읽는 눈이 생기고 있어.',
    ];
    return messages[Math.floor(Math.random() * messages.length)];
  },

  _getWrongMessage() {
    const messages = [
      '아쉽게도, 컴퓨터는 다른 생각이었어. 정답을 확인해봐.',
      '거의 다 왔는데... 컴퓨터는 "거의"를 인정 안 해.',
      '틀렸어. 하지만 컴퓨터도 처음엔 0부터 시작했으니까.',
      '컴퓨터의 답이 좀 달라. 코드를 영어로 읽어봐.',
      '오답이야. 법을 다시 한 줄씩 따라가 봐.',
    ];
    return messages[Math.floor(Math.random() * messages.length)];
  },

  /**
   * 리소스 정리 — 모든 이벤트 리스너 해제
   */
  destroy() {
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
    if (this._choicesAbortController) {
      this._choicesAbortController.abort();
      this._choicesAbortController = null;
    }

    this._panelEl = null;
    this._questionEl = null;
    this._choicesEl = null;
    this._feedbackEl = null;
    this._confirmBtn = null;
    this._statsEl = null;
    this._currentPrediction = null;
    this._visible = false;
    // _container와 _onAnswer는 외부에서 관리
  },
};

export default PredictionPanel;
