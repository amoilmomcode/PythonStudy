/**
 * Code Escape — App Entry Point
 * 레슨 프레임워크 + StepEngine 기반 코드 실행 시각화를 구동한다.
 *
 * 화면 구조:
 *   1. lesson-list   — 레슨 목록
 *   2. lesson-view   — 레슨 학습 (6단계 패턴)
 *   3. visualizer    — 코드 실행 시각화 (기존)
 */

import CodePanel from './codePanel.js';
import EggCarton from './eggCarton.js';
import LoopStack from './loopStack.js';
import StepEngine from './engine/stepEngine.js';
import PredictionPanel from './predictionPanel.js';
import CodeEditor from './codeEditor.js';
import CodeValidator from './codeValidator.js';
import PRACTICE_DATA from './data/practiceData.js';
import LessonManager from './lessonManager.js';
import LessonUI from './lessonUI.js';
import Codex from './codex.js';
import CodexUI from './codexUI.js';
import Confetti from './confetti.js';
import SoundManager from './sound.js';

// ============================================
// 데모용 스텝 데이터 (새로운 JSON 포맷)
// ============================================
const DEMO_DATA = {
  filename: 'loop_demo.py',
  code: [
    '# 반복문 시각화 데모',                     // 1
    '',                                          // 2
    'menu = ["김치찌개", "된장찌개", "비빔밥"]',   // 3
    'total = 0',                                 // 4
    '',                                          // 5
    'for item in menu:',                         // 6
    '    print(item)',                            // 7
    '',                                          // 8
    'prices = [8000, 7000, 9000]',               // 9
    '',                                          // 10
    'for i in range(3):',                        // 11
    '    total = total + prices[i]',             // 12
    '',                                          // 13
    'print(total)  # 24000',                     // 14
    '',                                          // 15
    '# 중첩 반복문',                              // 16
    'rows = [1, 2]',                             // 17
    'cols = ["A", "B", "C"]',                    // 18
    '',                                          // 19
    'for row in rows:',                          // 20
    '    for col in cols:',                      // 21
    '        seat = str(row) + col',             // 22
    '',                                          // 23
    'print("끝!")  # 끝!',                       // 24
  ],
  steps: [
    // 주석 줄
    { line: 1, effects: [] },

    // menu = [...]
    { line: 3, effects: [
      { action: 'assign', variable: 'menu', value: '["김치찌개", "된장찌개", "비빔밥"]', type: 'list' },
    ]},

    // total = 0
    { line: 4, effects: [
      { action: 'assign', variable: 'total', value: 0, type: 'int' },
    ]},

    // === 첫 번째 for문: for item in menu (3회 반복) ===
    // 1회차 진입
    { line: 6, effects: [
      { action: 'loop_push', loopVar: 'item', iterable: ['김치찌개', '된장찌개', '비빔밥'], loopType: 'for' },
      { action: 'assign', variable: 'item', value: '김치찌개', type: 'str' },
    ]},
    { line: 7, effects: [] },  // print(item)

    // 2회차
    { line: 6, effects: [
      { action: 'loop_next' },
      { action: 'assign', variable: 'item', value: '된장찌개', type: 'str' },
    ]},
    { line: 7, effects: [] },

    // 3회차
    { line: 6, effects: [
      { action: 'loop_next' },
      { action: 'assign', variable: 'item', value: '비빔밥', type: 'str' },
    ]},
    { line: 7, effects: [] },

    // 루프 종료 (실제 Python에서는 item이 마지막 값으로 남지만, 시각화에서는 정리)
    { line: 6, effects: [
      { action: 'loop_pop' },
      { action: 'remove', variable: 'item' },
    ]},

    // prices = [...]
    { line: 9, effects: [
      { action: 'assign', variable: 'prices', value: '[8000, 7000, 9000]', type: 'list' },
    ]},

    // === 두 번째 for문: for i in range(3) ===
    // i=0
    { line: 11, effects: [
      { action: 'loop_push', loopVar: 'i', iterable: [0, 1, 2], loopType: 'for' },
      { action: 'assign', variable: 'i', value: 0, type: 'int' },
    ]},
    { line: 12, effects: [
      { action: 'assign', variable: 'total', value: 8000, type: 'int' },
    ]},

    // i=1
    { line: 11, effects: [
      { action: 'loop_next' },
      { action: 'assign', variable: 'i', value: 1, type: 'int' },
    ]},
    { line: 12, effects: [
      { action: 'assign', variable: 'total', value: 15000, type: 'int' },
    ]},

    // i=2
    { line: 11, effects: [
      { action: 'loop_next' },
      { action: 'assign', variable: 'i', value: 2, type: 'int' },
    ]},
    { line: 12, effects: [
      { action: 'assign', variable: 'total', value: 24000, type: 'int' },
    ]},

    // 루프 종료 (실제 Python에서는 i가 마지막 값으로 남지만, 시각화에서는 정리)
    { line: 11, effects: [
      { action: 'loop_pop' },
      { action: 'remove', variable: 'i' },
    ]},

    // print(total)
    { line: 14, effects: [] },

    // rows, cols
    { line: 17, effects: [
      { action: 'assign', variable: 'rows', value: '[1, 2]', type: 'list' },
    ]},
    { line: 18, effects: [
      { action: 'assign', variable: 'cols', value: '["A", "B", "C"]', type: 'list' },
    ]},

    // === 중첩 for문 ===
    // row=1 진입
    { line: 20, effects: [
      { action: 'loop_push', loopVar: 'row', iterable: [1, 2], loopType: 'for' },
      { action: 'assign', variable: 'row', value: 1, type: 'int' },
    ]},

    // col=A 진입
    { line: 21, effects: [
      { action: 'loop_push', loopVar: 'col', iterable: ['A', 'B', 'C'], loopType: 'for' },
      { action: 'assign', variable: 'col', value: 'A', type: 'str' },
    ]},
    { line: 22, effects: [
      { action: 'assign', variable: 'seat', value: '1A', type: 'str' },
    ]},

    // col=B
    { line: 21, effects: [
      { action: 'loop_next' },
      { action: 'assign', variable: 'col', value: 'B', type: 'str' },
    ]},
    { line: 22, effects: [
      { action: 'assign', variable: 'seat', value: '1B', type: 'str' },
    ]},

    // col=C
    { line: 21, effects: [
      { action: 'loop_next' },
      { action: 'assign', variable: 'col', value: 'C', type: 'str' },
    ]},
    { line: 22, effects: [
      { action: 'assign', variable: 'seat', value: '1C', type: 'str' },
    ]},

    // 내부 루프 종료 (실제 Python에서는 col이 마지막 값으로 남지만, 시각화에서는 정리)
    { line: 21, effects: [
      { action: 'loop_pop' },
      { action: 'remove', variable: 'col' },
    ]},

    // row=2
    { line: 20, effects: [
      { action: 'loop_next' },
      { action: 'assign', variable: 'row', value: 2, type: 'int' },
    ]},

    // col=A (두 번째 행)
    { line: 21, effects: [
      { action: 'loop_push', loopVar: 'col', iterable: ['A', 'B', 'C'], loopType: 'for' },
      { action: 'assign', variable: 'col', value: 'A', type: 'str' },
    ]},
    { line: 22, effects: [
      { action: 'assign', variable: 'seat', value: '2A', type: 'str' },
    ]},

    // col=B
    { line: 21, effects: [
      { action: 'loop_next' },
      { action: 'assign', variable: 'col', value: 'B', type: 'str' },
    ]},
    { line: 22, effects: [
      { action: 'assign', variable: 'seat', value: '2B', type: 'str' },
    ]},

    // col=C
    { line: 21, effects: [
      { action: 'loop_next' },
      { action: 'assign', variable: 'col', value: 'C', type: 'str' },
    ]},
    { line: 22, effects: [
      { action: 'assign', variable: 'seat', value: '2C', type: 'str' },
    ]},

    // 내부 루프 종료 (실제 Python에서는 col이 마지막 값으로 남지만, 시각화에서는 정리)
    { line: 21, effects: [
      { action: 'loop_pop' },
      { action: 'remove', variable: 'col' },
    ]},

    // 외부 루프 종료 (실제 Python에서는 row, seat이 마지막 값으로 남지만, 시각화에서는 정리)
    { line: 20, effects: [
      { action: 'loop_pop' },
      { action: 'remove', variable: 'row' },
      { action: 'remove', variable: 'seat' },
    ]},

    // print("끝!")
    { line: 24, effects: [] },
  ],
};

// ============================================
// 에디터 연습 문제 데이터
// ============================================
const EDITOR_EXERCISES = [
  {
    id: 'print_hello',
    prompt: '컴퓨터에게 인사를 해보자! <code>print</code>를 사용해서 <strong>"Hello!"</strong>를 출력해봐.',
    placeholder: 'print(...)',
    validation: {
      patterns: [
        {
          regex: '^\\s*print\\s*\\(\\s*["\']Hello!?["\']\\s*\\)\\s*$',
          flags: 'm',
          description: 'print("Hello!") 형태',
        },
      ],
      alternates: [
        [
          '^\\s*print\\s*\\(\\s*"Hello!"\\s*\\)\\s*$',
          '^\\s*print\\s*\\(\\s*\'Hello!\'\\s*\\)\\s*$',
          '^\\s*print\\s*\\(\\s*"Hello"\\s*\\)\\s*$',
          '^\\s*print\\s*\\(\\s*\'Hello\'\\s*\\)\\s*$',
        ],
      ],
      hints: [
        { check: 'print', message: 'print라는 단어를 써봐! 출력하라는 뜻이야.' },
        { check: '\\(', message: '괄호 ( )가 필요해! print 뒤에 괄호를 열어봐.' },
        { check: '["\']', message: '글자는 따옴표로 감싸야 해! "Hello!" 이렇게.' },
        { check: 'Hello', message: 'Hello라고 써봐!' },
      ],
    },
    // 정답 시 실행할 시각화 데이터
    visualization: {
      filename: 'hello.py',
      code: ['print("Hello!")'],
      steps: [
        { line: 1, effects: [] },
      ],
    },
  },
  {
    id: 'variable_assign',
    prompt: '변수를 만들어보자! <code>name</code>이라는 변수에 네 이름을 넣어봐.<br><strong>예시:</strong> <code>name = "Kim"</code>',
    placeholder: 'name = "..."',
    validation: {
      patterns: [
        {
          regex: '^\\s*name\\s*=\\s*["\'].+["\']\\s*$',
          flags: 'm',
          description: 'name에 문자열 할당',
        },
      ],
      hints: [
        { check: 'name', message: 'name이라는 단어를 써봐!' },
        { check: '=', message: '= 기호로 값을 넣어줘! name = 이렇게.' },
        { check: '["\']', message: '이름은 따옴표로 감싸야 해! "Kim" 이렇게.' },
      ],
    },
    visualization: {
      filename: 'variable.py',
      code: ['name = "Kim"'],
      steps: [
        { line: 1, effects: [
          { action: 'assign', variable: 'name', value: 'Kim', type: 'str' },
        ]},
      ],
    },
  },
  {
    id: 'age_assign',
    prompt: '이번엔 숫자를 넣어보자! <code>age</code> 변수에 나이를 넣어봐.<br><strong>예시:</strong> <code>age = 25</code>',
    placeholder: 'age = ...',
    validation: {
      patterns: [
        {
          regex: '^\\s*age\\s*=\\s*\\d+\\s*$',
          flags: 'm',
          description: 'age에 숫자 할당',
        },
      ],
      hints: [
        { check: 'age', message: 'age라는 변수 이름을 써봐!' },
        { check: '=', message: '= 기호로 값을 넣어줘!' },
        { check: '\\d', message: '숫자는 따옴표 없이 그냥 써! 25 이렇게.' },
      ],
    },
    visualization: {
      filename: 'variable.py',
      code: ['age = 25'],
      steps: [
        { line: 1, effects: [
          { action: 'assign', variable: 'age', value: 25, type: 'int' },
        ]},
      ],
    },
  },
];

// ============================================
// 자동 재생 속도 프리셋
// ============================================
const SPEED_PRESETS = [
  { label: '0.5x', interval: 2000 },
  { label: '1x', interval: 1000 },
  { label: '1.5x', interval: 650 },
  { label: '2x', interval: 500 },
];

// ============================================
// App
// ============================================
const App = {
  _speedIndex: 1, // 기본 1x
  _mode: 'demo',  // 'demo' | 'practice' | 'editor'
  _screen: 'list', // 'list' | 'lesson' | 'visualizer'

  // 에디터 모드 상태
  _editorExerciseIndex: 0,
  _editorAttempts: 0,
  _editorSolved: false,

  init() {
    // ============================================
    // 레슨 프레임워크 + 도감 초기화
    // ============================================
    LessonManager.init();
    Codex.init();

    // 레슨 목록 렌더링
    const listContainer = document.getElementById('lesson-list-container');
    if (listContainer) {
      LessonUI.renderList(listContainer);
    }

    // 레슨 시작 콜백
    LessonUI.onStartLesson(async (lessonId) => {
      await this._startLesson(lessonId);
    });

    // 레슨 학습 화면에서 목록으로 돌아가기
    LessonUI.onBackToList(() => {
      // 인터랙티브 컴포넌트 정리 (메모리 누수 방지)
      LessonUI.destroyInteractiveComponents();

      this._showScreen('list');
      // 목록 갱신
      if (listContainer) {
        LessonUI.renderList(listContainer);
      }
    });

    // 도감 열기
    LessonUI.onOpenCodex(() => {
      this._showScreen('codex');
      const codexContainer = document.getElementById('codex-container');
      if (codexContainer) {
        CodexUI.render(codexContainer);
      }
    });

    // 도감에서 돌아가기
    CodexUI.onBack(() => {
      this._showScreen('list');
      if (listContainer) {
        LessonUI.renderList(listContainer);
      }
    });

    // 단계 변경 시 렌더링
    LessonManager.onStepChange((stepData) => {
      const viewContainer = document.getElementById('lesson-view-container');
      if (viewContainer) {
        LessonUI.renderStep(viewContainer, stepData);
      }
    });

    // 레슨 완료 시 — 도감 자동 해금 + 알림 + confetti!
    LessonManager.onLessonComplete((lessonId) => {
      // 인터랙티브 컴포넌트 정리
      LessonUI.destroyInteractiveComponents();

      // 도감에 새 키워드 해금
      const newUnlocks = Codex.unlockByLesson(lessonId);

      // confetti rain + 팡파레로 축하! 🎉
      Confetti.rain({ count: 60, duration: 2500 });
      SoundManager.complete();

      this._showScreen('list');
      if (listContainer) {
        LessonUI.renderList(listContainer);
      }

      // 새로 해금된 키워드가 있으면 알림 표시 + 해금 사운드
      if (newUnlocks > 0) {
        setTimeout(() => {
          SoundManager.unlock();
          CodexUI.showUnlockNotification(document.body, lessonId);
        }, 300);
      }
    });

    // ============================================
    // 실행 시각화 (기존 코드)
    // ============================================
    CodePanel.init('#code-panel-container', { filename: 'loop_demo.py' });
    EggCarton.init('#egg-carton-container');
    LoopStack.init('#loop-stack-container');
    PredictionPanel.init('#prediction-panel-container');

    // 엔진 연결
    StepEngine.connect({
      codePanel: CodePanel,
      eggCarton: EggCarton,
      loopStack: LoopStack,
    });

    // DOM 참조
    this.btnPrev = document.getElementById('btn-prev');
    this.btnNext = document.getElementById('btn-next');
    this.btnReset = document.getElementById('btn-reset');
    this.btnAutoPlay = document.getElementById('btn-autoplay');
    this.btnSpeed = document.getElementById('btn-speed');
    this.indicator = document.getElementById('line-indicator');
    this.overlay = document.getElementById('complete-overlay');
    this.overlayRestart = document.getElementById('overlay-restart');
    this.btnModeToggle = document.getElementById('btn-mode-toggle');
    this.btnEditorToggle = document.getElementById('btn-editor-toggle');
    this.btnBackToList = document.getElementById('btn-back-to-list');

    // 에디터 관련 DOM
    this.editorExercise = document.getElementById('editor-exercise-container');
    this.editorPrompt = document.getElementById('editor-prompt');
    this.btnSubmitCode = document.getElementById('btn-submit-code');
    this.editorAttemptsEl = document.getElementById('editor-attempts');
    this.editorFeedbackEl = document.getElementById('editor-feedback');

    // 이벤트 바인딩
    this.btnNext.addEventListener('click', () => StepEngine.nextStep());
    this.btnPrev.addEventListener('click', () => StepEngine.prevStep());
    this.btnReset.addEventListener('click', () => this._handleReset());

    if (this.btnAutoPlay) {
      this.btnAutoPlay.addEventListener('click', () => this._toggleAutoPlay());
    }

    if (this.btnSpeed) {
      this.btnSpeed.addEventListener('click', () => this._cycleSpeed());
    }

    if (this.overlayRestart) {
      this.overlayRestart.addEventListener('click', () => {
        this._handleReset();
        this._hideOverlay();
      });
    }

    if (this.btnModeToggle) {
      this.btnModeToggle.addEventListener('click', () => this._toggleMode());
    }

    if (this.btnEditorToggle) {
      this.btnEditorToggle.addEventListener('click', () => this._toggleEditorMode());
    }

    if (this.btnSubmitCode) {
      this.btnSubmitCode.addEventListener('click', () => this._submitCode());
    }

    if (this.btnBackToList) {
      this.btnBackToList.addEventListener('click', () => {
        this._showScreen('list');
        const listContainer = document.getElementById('lesson-list-container');
        if (listContainer) LessonUI.renderList(listContainer);
      });
    }

    // 키보드 단축키
    document.addEventListener('keydown', (e) => this._handleKeyboard(e));

    // 엔진 콜백
    StepEngine.onStep((state) => {
      this._updateUI(state);
      SoundManager.step();
    });
    StepEngine.onComplete(() => {
      this._showOverlay();
      SoundManager.complete();
    });
    StepEngine.onReset(() => {
      this._updateUI(StepEngine.getState());
      this._hideOverlay();
    });
    StepEngine.onAutoPlayChange((isPlaying) => this._updateAutoPlayButton(isPlaying));

    // 예측 모드 콜백
    StepEngine.onBeforeStep((info) => this._showPrediction(info));
    PredictionPanel.onAnswer(({ proceed }) => {
      if (proceed) {
        PredictionPanel.hide();
        StepEngine.confirmStep();
      }
    });

    // 데이터 로드 (기본: 데모 모드)
    StepEngine.loadSteps(DEMO_DATA);
    this._updateUI(StepEngine.getState());
    this._updateSpeedButton();
    this._updateModeButtons();

    // 시작 화면 = 레슨 목록
    this._showScreen('list');
  },

  // ============================================
  // 화면 전환
  // ============================================

  _showScreen(screen) {
    const screens = {
      list: document.getElementById('lesson-list-screen'),
      lesson: document.getElementById('lesson-view-screen'),
      visualizer: document.getElementById('visualizer-screen'),
      codex: document.getElementById('codex-screen'),
    };

    const current = screens[this._screen];
    const next = screens[screen];
    this._screen = screen;

    // 같은 화면이면 무시
    if (current === next) return;

    // 현재 화면에 exit 애니메이션
    if (current && current.classList.contains('screen--active')) {
      current.classList.remove('screen--active');
      current.classList.add('screen--exiting');
      current.addEventListener('animationend', () => {
        current.classList.remove('screen--exiting');
      }, { once: true });
    }

    // 나머지 화면 정리
    Object.values(screens).forEach(el => {
      if (el && el !== current && el !== next) {
        el.classList.remove('screen--active', 'screen--exiting');
      }
    });

    // 다음 화면 fade-in (exit 후 약간의 딜레이)
    if (next) {
      SoundManager.transition();
      setTimeout(() => {
        next.classList.remove('screen--exiting');
        next.classList.add('screen--active');
      }, current ? 180 : 0);
    }
  },

  // ============================================
  // 레슨 프레임워크
  // ============================================

  async _startLesson(lessonId) {
    try {
      await LessonManager.loadLesson(lessonId);
      this._showScreen('lesson');
    } catch (err) {
      console.error('레슨 로드 실패:', err);
      // locked 레슨이거나 아직 없는 레슨
      // 기존 시각화 모드로 전환 (레슨 4 이후)
      this._showScreen('visualizer');
    }
  },

  // ============================================
  // 기존 실행 시각화 코드
  // ============================================

  _toggleAutoPlay() {
    const state = StepEngine.getState();
    if (state.isPlaying) {
      StepEngine.stopAutoPlay();
    } else {
      StepEngine.autoPlay(SPEED_PRESETS[this._speedIndex].interval);
    }
  },

  _cycleSpeed() {
    this._speedIndex = (this._speedIndex + 1) % SPEED_PRESETS.length;
    const preset = SPEED_PRESETS[this._speedIndex];
    StepEngine.setSpeed(preset.interval);
    this._updateSpeedButton();
  },

  _updateUI(state) {
    // 시각화 화면이 아니면 스킵
    if (this._screen !== 'visualizer') return;

    // 버튼 상태 (예측 패널이 보이면 다음 버튼 비활성화)
    this.btnPrev.disabled = !state.isStarted;
    this.btnNext.disabled = state.isComplete || PredictionPanel.isVisible();

    // 에디터 모드에서는 실행 컨트롤/자동 재생 숨기기
    const isEditor = this._mode === 'editor';
    const executionControls = document.querySelector('.execution-controls');
    const keyboardHints = document.querySelector('.keyboard-hints');

    if (executionControls) {
      executionControls.style.display = isEditor && !this._editorSolved ? 'none' : '';
    }
    if (keyboardHints) {
      keyboardHints.style.display = isEditor && !this._editorSolved ? 'none' : '';
    }

    // 연습 모드에서 자동 재생/속도 버튼 숨기기
    if (this.btnAutoPlay) {
      this.btnAutoPlay.style.display = (this._mode === 'practice' || isEditor) ? 'none' : '';
    }
    if (this.btnSpeed) {
      this.btnSpeed.style.display = (this._mode === 'practice' || isEditor) ? 'none' : '';
    }

    // 인디케이터
    this.indicator.textContent = state.isStarted
      ? `법 집행: ${state.currentStep + 1} / ${state.totalSteps}`
      : '법 집행: -';
  },

  _updateAutoPlayButton(isPlaying) {
    if (!this.btnAutoPlay) return;
    this.btnAutoPlay.textContent = isPlaying ? '⏸ 집행 중지' : '▶ 자동 집행';
    this.btnAutoPlay.classList.toggle('exec-btn--playing', isPlaying);
  },

  _updateSpeedButton() {
    if (!this.btnSpeed) return;
    this.btnSpeed.textContent = SPEED_PRESETS[this._speedIndex].label;
  },

  _showOverlay() {
    if (this.overlay) {
      // 연습 모드면 스탯 표시
      const msgEl = this.overlay.querySelector('.complete-overlay__message');
      if (msgEl && this._mode === 'practice') {
        const stats = PredictionPanel.getStats();
        msgEl.innerHTML = `모든 법이 집행됐어.<br><br>` +
          `<span class="complete-overlay__stats">` +
          `예측 정답률: <strong>${stats.correct}/${stats.total}</strong> (${stats.rate}%)` +
          `</span><br>` +
          (stats.rate >= 80
            ? '컴퓨터의 눈으로 코드를 읽고 있어. 꽤 무서운 능력이야.'
            : stats.rate >= 50
              ? '절반 이상 맞았어. 컴퓨터는 "절반"에 만족하지 않지만, 나쁘지 않아.'
              : '아직 컴퓨터랑 의견 차이가 좀 있어. 한 번 더 해보면 달라질 거야.'
          );
      } else if (msgEl && this._mode === 'editor') {
        const isLast = this._editorExerciseIndex >= EDITOR_EXERCISES.length - 1;
        msgEl.innerHTML = `네가 쓴 법이 집행됐어. 컴퓨터는 한 줄도 빠뜨리지 않았어.` +
          (isLast
            ? '<br><br>모든 문제를 풀었어. 컴퓨터가 인정했어. (말은 안 하지만)'
            : '<br><br>다음 법도 써볼까?'
          );
      } else if (msgEl) {
        msgEl.textContent = '모든 법이 집행됐어. 컴퓨터는 시킨 일을 다 했어. 그 이상도 이하도 아니야.';
      }

      // 에디터 모드에서는 "다음 문제" 버튼으로 바꾸기
      if (this.overlayRestart && this._mode === 'editor') {
        const isLast = this._editorExerciseIndex >= EDITOR_EXERCISES.length - 1;
        this.overlayRestart.textContent = isLast ? '처음부터 다시' : '다음 문제 →';
      } else if (this.overlayRestart) {
        this.overlayRestart.textContent = '처음부터 다시 보기';
      }

      this.overlay.classList.add('complete-overlay--visible');

      // 완료 시 confetti burst
      const iconEl = this.overlay.querySelector('.complete-overlay__icon');
      setTimeout(() => {
        Confetti.burst({ target: iconEl, count: 35, duration: 1200, spread: true });
      }, 300);
    }
  },

  _hideOverlay() {
    if (this.overlay) {
      this.overlay.classList.remove('complete-overlay--visible');
    }
  },

  _toggleMode() {
    // 에디터 모드였으면 정리
    if (this._mode === 'editor') {
      this._hideEditorExercise();
    }

    if (this._mode === 'demo' || this._mode === 'editor') {
      this._mode = 'practice';
      StepEngine.setPredictionMode(true);
      PredictionPanel.resetStats();
      CodePanel.init('#code-panel-container', { filename: 'practice.py' });
      StepEngine.connect({ codePanel: CodePanel, eggCarton: EggCarton, loopStack: LoopStack });
      StepEngine.loadSteps(PRACTICE_DATA);
    } else {
      this._mode = 'demo';
      StepEngine.setPredictionMode(false);
      PredictionPanel.hide();
      CodePanel.init('#code-panel-container', { filename: 'loop_demo.py' });
      StepEngine.connect({ codePanel: CodePanel, eggCarton: EggCarton, loopStack: LoopStack });
      StepEngine.loadSteps(DEMO_DATA);
    }
    this._updateUI(StepEngine.getState());
    this._updateModeButtons();
  },

  // ============================================
  // 에디터 모드
  // ============================================

  _toggleEditorMode() {
    if (this._mode === 'editor') {
      // 에디터 모드 끄기 → 데모로
      this._hideEditorExercise();
      this._mode = 'demo';
      StepEngine.setPredictionMode(false);
      PredictionPanel.hide();
      CodePanel.init('#code-panel-container', { filename: 'loop_demo.py' });
      StepEngine.connect({ codePanel: CodePanel, eggCarton: EggCarton, loopStack: LoopStack });
      StepEngine.loadSteps(DEMO_DATA);
    } else {
      // 에디터 모드 켜기
      if (this._mode === 'practice') {
        StepEngine.setPredictionMode(false);
        PredictionPanel.hide();
      }
      this._mode = 'editor';
      this._editorExerciseIndex = 0;
      this._showEditorExercise();
    }
    this._updateUI(StepEngine.getState());
    this._updateModeButtons();
  },

  _showEditorExercise() {
    const exercise = EDITOR_EXERCISES[this._editorExerciseIndex];
    if (!exercise) return;

    this._editorAttempts = 0;
    this._editorSolved = false;

    // 프롬프트 설정
    this.editorPrompt.innerHTML = exercise.prompt;

    // 에디터 초기화
    CodeEditor.init('#code-editor-container', {
      placeholder: exercise.placeholder || '여기에 코드를 입력해봐!',
      initialCode: '',
      lineCount: 4,
    });

    // 코드 패널을 빈 상태로 초기화
    CodePanel.init('#code-panel-container', { filename: exercise.visualization?.filename || 'exercise.py' });
    StepEngine.connect({ codePanel: CodePanel, eggCarton: EggCarton, loopStack: LoopStack });

    // 빈 시각화 데이터 로드 (코드 패널만 보이게)
    StepEngine.loadSteps({
      filename: exercise.visualization?.filename || 'exercise.py',
      code: ['# 코드를 입력하고 실행 버튼을 눌러봐!'],
      steps: [],
    });

    // UI 보여주기
    this.editorExercise.classList.remove('editor-exercise--hidden');
    this._hideFeedback();
    this._updateSubmitButton(false);
    this._updateAttemptsDisplay();

    // 에디터에 포커스
    setTimeout(() => CodeEditor.focus(), 100);
  },

  _hideEditorExercise() {
    if (this.editorExercise) {
      this.editorExercise.classList.add('editor-exercise--hidden');
    }
    CodeEditor.hide();
  },

  _submitCode() {
    const exercise = EDITOR_EXERCISES[this._editorExerciseIndex];
    if (!exercise) return;

    // 이미 풀었으면 다음 문제로
    if (this._editorSolved) {
      this._goNextExercise();
      return;
    }

    const code = CodeEditor.getValue();
    this._editorAttempts++;
    this._updateAttemptsDisplay();

    const result = CodeValidator.validate(code, exercise.validation);

    if (result.success) {
      this._handleEditorSuccess(exercise, code);
    } else {
      this._handleEditorFailure(result);
    }
  },

  _handleEditorSuccess(exercise, code) {
    this._editorSolved = true;

    // 성공 피드백
    const result = CodeValidator.validate(code, exercise.validation);
    this._showFeedback(true, result);

    // 에디터에 성공 효과
    const editorEl = document.querySelector('.code-editor');
    if (editorEl) {
      editorEl.classList.add('code-editor--success');
      setTimeout(() => editorEl.classList.remove('code-editor--success'), 1000);
    }

    // confetti 파티클 + 성공 사운드!
    Confetti.burst({ target: editorEl, count: 25, duration: 1000 });
    SoundManager.success();

    // 에디터 비활성화
    CodeEditor.disable();

    // 제출 버튼 → "다음 문제" 또는 실행 시각화 모드로 변경
    this._updateSubmitButton(true);

    // 시각화 데이터가 있으면 로드 + 자동 실행
    if (exercise.visualization) {
      // 유저가 입력한 코드로 시각화 데이터의 코드를 교체
      const vizData = { ...exercise.visualization };

      // 실행 시각화를 코드 패널에 로드
      CodePanel.init('#code-panel-container', { filename: vizData.filename });
      StepEngine.connect({ codePanel: CodePanel, eggCarton: EggCarton, loopStack: LoopStack });
      StepEngine.loadSteps(vizData);

      // 실행 컨트롤 보이게
      this._updateUI(StepEngine.getState());

      // 잠시 후 자동 재생
      setTimeout(() => {
        StepEngine.autoPlay(800);
      }, 600);
    }
  },

  _handleEditorFailure(result) {
    this._showFeedback(false, result);
    SoundManager.error();

    // 에디터 흔들기 효과 (클래스 토글 방식 — reflow 없이 애니메이션 재시작)
    const editorEl = document.querySelector('.code-editor');
    if (editorEl) {
      editorEl.classList.remove('code-editor--shake');
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          editorEl.classList.add('code-editor--shake');
          editorEl.addEventListener('animationend', () => {
            editorEl.classList.remove('code-editor--shake');
          }, { once: true });
        });
      });
    }
  },

  _showFeedback(success, result) {
    if (!this.editorFeedbackEl) return;

    const icon = success ? '✓' : '✗';
    const progressDots = this._buildProgressDots(result);

    this.editorFeedbackEl.className = `editor-feedback editor-feedback--${success ? 'success' : 'error'}`;
    this.editorFeedbackEl.innerHTML = `
      <div class="editor-feedback__content">
        <span class="editor-feedback__icon">${icon}</span>
        <div class="editor-feedback__text">
          <div class="editor-feedback__message">${result.message}</div>
          ${result.hint ? `<div class="editor-feedback__hint">${result.hint}</div>` : ''}
        </div>
      </div>
      ${progressDots}
    `;
  },

  _buildProgressDots(result) {
    const exercise = EDITOR_EXERCISES[this._editorExerciseIndex];
    const totalParts = exercise?.validation?.patterns?.length || 0;
    if (totalParts <= 1) return '';

    const matched = result.matchedParts?.length || 0;
    const dots = [];
    for (let i = 0; i < totalParts; i++) {
      const cls = i < matched ? 'editor-feedback__progress-dot--matched' : '';
      dots.push(`<span class="editor-feedback__progress-dot ${cls}"></span>`);
    }
    return `<div class="editor-feedback__progress">${dots.join('')}</div>`;
  },

  _hideFeedback() {
    if (this.editorFeedbackEl) {
      this.editorFeedbackEl.className = 'editor-feedback editor-feedback--hidden';
      this.editorFeedbackEl.innerHTML = '';
    }
  },

  _updateSubmitButton(solved) {
    if (!this.btnSubmitCode) return;

    if (solved) {
      const isLast = this._editorExerciseIndex >= EDITOR_EXERCISES.length - 1;
      this.btnSubmitCode.textContent = isLast ? '🏆 완료!' : '다음 문제 →';
      this.btnSubmitCode.classList.add('editor-submit-btn--success');
    } else {
      this.btnSubmitCode.textContent = '▶ 실행';
      this.btnSubmitCode.classList.remove('editor-submit-btn--success');
    }
  },

  _updateAttemptsDisplay() {
    if (!this.editorAttemptsEl) return;
    if (this._editorAttempts > 0) {
      this.editorAttemptsEl.textContent = `시도: ${this._editorAttempts}회`;
    } else {
      this.editorAttemptsEl.textContent = '';
    }
  },

  _goNextExercise() {
    this._hideOverlay();

    if (this._editorExerciseIndex < EDITOR_EXERCISES.length - 1) {
      this._editorExerciseIndex++;
      this._showEditorExercise();
    } else {
      // 모든 문제 완료 → 처음으로
      this._editorExerciseIndex = 0;
      this._showEditorExercise();
    }
    this._updateUI(StepEngine.getState());
  },

  // ============================================
  // 기존 메서드들
  // ============================================

  _showPrediction(info) {
    PredictionPanel.show(info.prediction, {
      line: info.line,
      stepIndex: info.stepIndex,
      totalSteps: StepEngine.getState().totalSteps,
      code: info.code,
      loopInfo: info.loopInfo,
    });

    // 예측 중에는 다음 버튼 비활성화
    this.btnNext.disabled = true;
  },

  _updateModeButtons() {
    // 관찰/연습 토글
    if (this.btnModeToggle) {
      if (this._mode === 'practice') {
        this.btnModeToggle.textContent = '👁 관찰 모드';
        this.btnModeToggle.title = '자유 관찰 모드로 전환';
      } else {
        this.btnModeToggle.textContent = '🎯 연습 모드';
        this.btnModeToggle.title = '실행 따라가기 연습으로 전환';
      }
    }

    // 에디터 토글
    if (this.btnEditorToggle) {
      if (this._mode === 'editor') {
        this.btnEditorToggle.textContent = '👁 관찰 모드';
        this.btnEditorToggle.title = '자유 관찰 모드로 전환';
      } else {
        this.btnEditorToggle.textContent = '✏️ 코딩 모드';
        this.btnEditorToggle.title = '직접 코드를 써보는 모드로 전환';
      }
    }
  },

  _handleReset() {
    StepEngine.reset();
    if (this._mode === 'practice') {
      PredictionPanel.hide();
      PredictionPanel.resetStats();
    }
    if (this._mode === 'editor' && this._editorSolved) {
      // 에디터 모드에서 리셋 시 다음 문제로 진행
      this._goNextExercise();
    }
  },

  _handleKeyboard(e) {
    // 레슨 화면에서는 다른 단축키 사용
    if (this._screen === 'lesson') {
      // 입력 필드에서는 단축키 무시
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        LessonManager.nextStep();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        LessonManager.prevStep();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this._showScreen('list');
        const listContainer = document.getElementById('lesson-list-container');
        if (listContainer) LessonUI.renderList(listContainer);
      }
      return;
    }

    // 도감 화면에서 Escape → 목록으로
    if (this._screen === 'codex') {
      if (e.key === 'Escape') {
        e.preventDefault();
        this._showScreen('list');
        const listContainer = document.getElementById('lesson-list-container');
        if (listContainer) LessonUI.renderList(listContainer);
      }
      return;
    }

    // 레슨 목록에서는 키보드 단축키 무시
    if (this._screen === 'list') return;

    // 입력 필드에서는 무시
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    // 예측 패널이 열려있을 때는 단축키 무시
    if (PredictionPanel.isVisible()) return;

    switch (e.key) {
      case 'ArrowRight':
      case ' ':
        e.preventDefault();
        StepEngine.nextStep();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        StepEngine.prevStep();
        break;
      case 'r':
      case 'R':
        this._handleReset();
        break;
      case 'p':
      case 'P':
        this._toggleAutoPlay();
        break;
    }
  },
};

document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
