/**
 * StepEngine — 스텝 실행 시각화 엔진 코어
 *
 * 코드를 한 줄씩 스텝 실행하면서 코드 패널 + 달걀판 + Loop Stack을
 * 연동하는 핵심 엔진. 되감기/자동재생을 지원한다.
 *
 * ## JSON 스텝 데이터 형식
 * ```json
 * {
 *   "code": ["name = \"Kim\"", "age = 25", ...],
 *   "filename": "lesson4.py",
 *   "steps": [
 *     { "line": 1, "effects": [
 *       { "action": "assign", "variable": "name", "value": "Kim", "type": "str" }
 *     ]},
 *     { "line": 2, "effects": [
 *       { "action": "assign", "variable": "age", "value": 25, "type": "int" }
 *     ]}
 *   ]
 * }
 * ```
 *
 * ## action 종류
 *   "assign"     — 변수 생성 또는 값 변경
 *   "remove"     — 변수 삭제
 *   "loop_push"  — Loop Stack에 반복문 진입
 *   "loop_next"  — Loop Stack 다음 반복
 *   "loop_pop"   — Loop Stack 반복문 종료
 *
 * ## API
 *   loadSteps(stepsJSON)         — 스텝 데이터 로드
 *   nextStep()                   — 다음 스텝 실행
 *   prevStep()                   — 이전 스텝으로 되감기
 *   reset()                      — 처음으로 돌아가기
 *   goToStep(n)                  — n번째 스텝으로 이동
 *   autoPlay(interval?)          — 자동 재생 시작
 *   stopAutoPlay()               — 자동 재생 정지
 *   setSpeed(interval)           — 자동 재생 속도 변경
 *   getState()                   — 현재 상태 반환
 *   onStep(callback)             — 스텝 변경 콜백 등록
 *   onComplete(callback)         — 실행 완료 콜백 등록
 *   onReset(callback)            — 리셋 콜백 등록
 *   onAutoPlayChange(callback)   — 자동재생 상태 변경 콜백
 */

const StepEngine = {
  // --- 내부 상태 ---
  _steps: [],           // 로드된 스텝 배열
  _code: [],            // 소스 코드 줄 배열
  _filename: 'main.py', // 파일명
  _currentStep: -1,     // 현재 스텝 인덱스 (-1 = 시작 전)
  _snapshots: [],       // 각 스텝 실행 후의 상태 스냅샷
  _autoPlayTimer: null,
  _autoPlayInterval: 1000,
  _isPlaying: false,

  // --- 예측 모드 ---
  _predictionMode: false,    // 예측 모드 활성화 여부
  _pendingStep: false,       // 예측 대기 중인 스텝이 있는지

  // --- 콜백 (배열 기반 EventEmitter 패턴) ---
  _onStepListeners: [],
  _onCompleteListeners: [],
  _onResetListeners: [],
  _onAutoPlayChangeListeners: [],
  _onBeforeStepListeners: [],

  // --- UI 모듈 참조 ---
  _codePanel: null,
  _eggCarton: null,
  _loopStack: null,

  /**
   * UI 모듈을 연결한다.
   * 엔진 초기화 시 한 번만 호출하면 돼!
   * @param {{ codePanel, eggCarton, loopStack }} modules
   */
  connect({ codePanel, eggCarton, loopStack }) {
    this._codePanel = codePanel;
    this._eggCarton = eggCarton;
    this._loopStack = loopStack;
  },

  /**
   * JSON 스텝 데이터를 로드한다.
   * @param {object} data - { code: string[], filename?: string, steps: StepDef[] }
   */
  loadSteps(data) {
    this.reset();

    this._code = data.code || [];
    this._filename = data.filename || 'main.py';
    this._steps = data.steps || [];
    this._currentStep = -1;
    this._snapshots = [];

    // 스냅샷 미리 계산 — 되감기 성능 보장
    this._buildSnapshots();

    // UI 초기화 — 코드만 세팅 (init은 외부에서 이미 했을 거야)
    if (this._codePanel) {
      this._codePanel.setCode(this._code);
      this._codePanel.clearHighlight();
    }

    if (this._eggCarton) this._eggCarton.clearAll();
    if (this._loopStack) this._loopStack.clearAll();
  },

  /**
   * 다음 스텝 실행
   * 예측 모드에서는 prediction이 있으면 먼저 콜백으로 알린다.
   * @returns {boolean} 실행 성공 여부
   */
  nextStep() {
    const nextIdx = this._currentStep + 1;
    if (nextIdx >= this._steps.length) return false;

    const step = this._steps[nextIdx];

    // 예측 모드: prediction이 있고 아직 대기 중이 아니면 먼저 질문
    if (this._predictionMode && step.prediction && !this._pendingStep) {
      this._pendingStep = true;
      const info = {
        stepIndex: nextIdx,
        step: step,
        prediction: step.prediction,
        line: step.line,
        code: this._code[step.line - 1] || '',
        loopInfo: this._getCurrentLoopInfo(),
      };
      for (const fn of this._onBeforeStepListeners) fn(info);
      return false; // 아직 실행 안 함 — 예측 답변 후 confirmStep()으로 진행
    }

    this._pendingStep = false;
    this._currentStep = nextIdx;

    // 코드 하이라이트
    if (this._codePanel) {
      this._codePanel.highlightLine(step.line);
    }

    // 이펙트 적용 (순차 애니메이션)
    this._applyEffects(step.effects);

    // 콜백
    this._fireStep();

    // 마지막 스텝이면 완료 — 달걀판 애니메이션을 볼 수 있도록 딜레이
    if (nextIdx === this._steps.length - 1) {
      const effectCount = (step.effects && step.effects.length) || 0;
      const delay = effectCount * 100 + 800;
      setTimeout(() => this._handleComplete(), delay);
    }

    return true;
  },

  /**
   * 예측 모드에서 사용자가 답변한 후 실제 스텝을 실행한다.
   * @returns {boolean}
   */
  confirmStep() {
    if (!this._pendingStep) return false;
    this._pendingStep = false;
    return this.nextStep();
  },

  /**
   * 이전 스텝으로 되감기
   * @returns {boolean} 되감기 성공 여부
   */
  prevStep() {
    if (this._currentStep < 0) return false;

    this._currentStep--;

    if (this._currentStep < 0) {
      // 시작 전 상태로 복원
      if (this._codePanel) this._codePanel.clearHighlight();
      if (this._eggCarton) this._eggCarton.clearAllImmediate();
      if (this._loopStack) this._loopStack.clearAllImmediate();
    } else {
      this._restoreSnapshot(this._currentStep);
    }

    this._fireStep();
    return true;
  },

  /**
   * 처음으로 돌아가기
   */
  reset() {
    this.stopAutoPlay();
    this._currentStep = -1;
    this._pendingStep = false;

    if (this._codePanel) this._codePanel.clearHighlight();
    if (this._eggCarton) this._eggCarton.clearAll();
    if (this._loopStack) this._loopStack.clearAll();

    for (const fn of this._onResetListeners) fn();
  },

  /**
   * n번째 스텝으로 직접 이동
   * @param {number} n - 0-based 스텝 인덱스
   */
  goToStep(n) {
    if (n < 0 || n >= this._steps.length) return;

    this._currentStep = n;
    this._restoreSnapshot(n);
    this._fireStep();

    if (n === this._steps.length - 1) {
      setTimeout(() => this._handleComplete(), 800);
    }
  },

  /**
   * 자동 재생 시작
   * @param {number} [interval] — ms 단위 스텝 간격 (기본 1000ms)
   */
  autoPlay(interval) {
    if (interval != null) this._autoPlayInterval = interval;
    if (this._isPlaying) return;
    if (this._currentStep >= this._steps.length - 1) return;

    this._isPlaying = true;
    this._fireAutoPlayChange();

    this._autoPlayTimer = setInterval(() => {
      const ok = this.nextStep();
      if (!ok) {
        this.stopAutoPlay();
      }
    }, this._autoPlayInterval);
  },

  /**
   * 자동 재생 정지
   */
  stopAutoPlay() {
    if (!this._isPlaying) return;

    clearInterval(this._autoPlayTimer);
    this._autoPlayTimer = null;
    this._isPlaying = false;
    this._fireAutoPlayChange();
  },

  /**
   * 자동 재생 속도 변경
   * @param {number} interval — ms 단위
   */
  setSpeed(interval) {
    this._autoPlayInterval = interval;
    if (this._isPlaying) {
      this.stopAutoPlay();
      this.autoPlay();
    }
  },

  /**
   * 현재 상태를 반환한다
   */
  getState() {
    const step = this._currentStep >= 0 ? this._steps[this._currentStep] : null;
    return {
      currentStep: this._currentStep,
      totalSteps: this._steps.length,
      isPlaying: this._isPlaying,
      isComplete: this._steps.length > 0 && this._currentStep >= this._steps.length - 1,
      isStarted: this._currentStep >= 0,
      currentLine: step ? step.line : -1,
      narration: step ? (step.narration || '') : '',
    };
  },

  // --- 예측 모드 API ---

  /**
   * 예측 모드를 켜거나 끈다
   * @param {boolean} enabled
   */
  setPredictionMode(enabled) {
    this._predictionMode = !!enabled;
    this._pendingStep = false;
  },

  /**
   * 예측 모드가 활성화되었는지 반환
   * @returns {boolean}
   */
  isPredictionMode() {
    return this._predictionMode;
  },

  // --- 콜백 등록 (배열 기반 — 여러 리스너 공존 가능) ---
  // null을 넘기면 해당 이벤트의 모든 리스너를 제거한다.
  // 함수를 넘기면 리스너를 추가하고, 해제 함수를 반환한다.
  onStep(cb)             { return this._addListener('_onStepListeners', cb); },
  onComplete(cb)         { return this._addListener('_onCompleteListeners', cb); },
  onReset(cb)            { return this._addListener('_onResetListeners', cb); },
  onAutoPlayChange(cb)   { return this._addListener('_onAutoPlayChangeListeners', cb); },
  onBeforeStep(cb)       { return this._addListener('_onBeforeStepListeners', cb); },

  /**
   * 리스너 등록/해제 헬퍼
   * - cb가 null이면 해당 이벤트의 모든 리스너를 제거
   * - cb가 함수이면 배열에 추가하고, 해제 함수 반환
   */
  _addListener(key, cb) {
    if (cb === null) {
      this[key] = [];
      return;
    }
    this[key].push(cb);
    return () => {
      this[key] = this[key].filter(fn => fn !== cb);
    };
  },

  // ============================================================
  // Private
  // ============================================================

  /**
   * 모든 스텝의 스냅샷을 미리 계산한다.
   * 스냅샷 = { variables: Map snapshot, loopStack: array snapshot }
   * 이렇게 해놓으면 prevStep이 즉시 복원 가능!
   */
  _buildSnapshots() {
    this._snapshots = [];
    const vars = new Map(); // name -> { value, type }
    const loops = [];       // [{ loopVar, iterable, loopType, currentIndex }]

    for (let i = 0; i < this._steps.length; i++) {
      const step = this._steps[i];
      const effects = step.effects || [];

      for (const fx of effects) {
        switch (fx.action) {
          case 'assign':
            vars.set(fx.variable, { value: fx.value, type: fx.type });
            break;
          case 'remove':
            vars.delete(fx.variable);
            break;
          case 'loop_push':
            loops.push({
              loopVar: fx.loopVar,
              iterable: [...fx.iterable],
              loopType: fx.loopType || 'for',
              currentIndex: 0,
            });
            break;
          case 'loop_next':
            if (loops.length > 0) {
              loops[loops.length - 1].currentIndex++;
            }
            break;
          case 'loop_pop':
            loops.pop();
            break;
        }
      }

      // 깊은 복사 스냅샷 저장
      this._snapshots.push({
        line: step.line,
        variables: new Map(
          [...vars.entries()].map(([k, v]) => [k, { ...v }])
        ),
        loopStack: loops.map(l => ({
          ...l,
          iterable: [...l.iterable],
        })),
      });
    }
  },

  /**
   * n번째 스냅샷으로 UI를 즉시 복원한다.
   * (애니메이션 없이 바로 세팅 — 되감기니까!)
   */
  _restoreSnapshot(n) {
    const snap = this._snapshots[n];
    if (!snap) return;

    // 코드 하이라이트
    if (this._codePanel) {
      this._codePanel.highlightLine(snap.line);
    }

    // 달걀판 복원 — clearAll 후 즉시 다시 세팅
    if (this._eggCarton) {
      this._eggCarton.clearAllImmediate();
      for (const [name, { value, type }] of snap.variables) {
        this._eggCarton.addVariableImmediate(name, value, type);
      }
    }

    // 루프스택 복원
    if (this._loopStack) {
      this._loopStack.clearAllImmediate();
      for (const loop of snap.loopStack) {
        this._loopStack.pushLoopImmediate(
          loop.loopVar,
          loop.iterable,
          loop.loopType,
          loop.currentIndex
        );
      }
    }
  },

  /**
   * 이펙트 배열을 순차 적용 (각 이펙트 사이에 약간의 딜레이)
   */
  _applyEffects(effects) {
    if (!effects || effects.length === 0) return;

    effects.forEach((fx, i) => {
      const delay = i * 100;
      setTimeout(() => {
        switch (fx.action) {
          case 'assign':
            if (this._eggCarton) {
              if (this._eggCarton.hasVariable(fx.variable)) {
                this._eggCarton.updateVariable(fx.variable, fx.value, fx.type);
              } else {
                this._eggCarton.addVariable(fx.variable, fx.value, fx.type);
              }
            }
            break;
          case 'remove':
            if (this._eggCarton) {
              this._eggCarton.removeVariable(fx.variable);
            }
            break;
          case 'loop_push':
            if (this._loopStack) {
              this._loopStack.pushLoop(fx.loopVar, fx.iterable, fx.loopType);
            }
            break;
          case 'loop_next':
            if (this._loopStack) {
              this._loopStack.nextIteration();
            }
            break;
          case 'loop_pop':
            if (this._loopStack) {
              this._loopStack.popLoop();
            }
            break;
        }
      }, delay);
    });
  },

  /** 현재 루프 정보 가져오기 (예측 모드용) */
  _getCurrentLoopInfo() {
    if (this._currentStep < 0) return null;
    const snap = this._snapshots[this._currentStep];
    if (!snap || snap.loopStack.length === 0) return null;
    const top = snap.loopStack[snap.loopStack.length - 1];
    return {
      loopVar: top.loopVar,
      currentIndex: top.currentIndex,
      total: top.iterable.length,
      iterable: top.iterable,
    };
  },

  /** 스텝 콜백 발사 */
  _fireStep() {
    const state = this.getState();
    for (const fn of this._onStepListeners) fn(state);
  },

  /** 완료 처리 */
  _handleComplete() {
    this.stopAutoPlay();
    const state = this.getState();
    for (const fn of this._onCompleteListeners) fn(state);
  },

  /** 자동재생 상태 콜백 */
  _fireAutoPlayChange() {
    for (const fn of this._onAutoPlayChangeListeners) fn(this._isPlaying);
  },
};

export default StepEngine;
