/**
 * LessonManager — 레슨 프레임워크 코어
 *
 * 레슨 JSON 로드, 학습 단계 전환, localStorage 진행 저장/복원을 담당.
 *
 * ## 학습 패턴 6단계
 *   1. why      — "왜 필요해?"
 *   2. think    — "어떻게 생각해?"
 *   3. english  — "영어로 쓰면?"
 *   4. python   — "파이썬으로 쓰면?"
 *   5. watch    — "눈으로 봐"
 *   6. practice — "직접 해봐"
 *
 * ## API
 *   init(containerSelector)     — DOM 컨테이너 설정
 *   loadLesson(lessonId)        — 레슨 JSON 로드 + 렌더링
 *   nextStep() / prevStep()     — 단계 이동
 *   getCurrentStep()            — 현재 단계 정보
 *   getProgress()               — localStorage 진행 상태
 *   completeLesson(lessonId)    — 레슨 완료 처리
 *   onStepChange(cb)            — 단계 변경 콜백
 *   onLessonComplete(cb)        — 레슨 완료 콜백
 */

import LESSON_INDEX from './lessons/lessonIndex.js';

const STORAGE_KEY = 'codeEscape_progress';

const STEP_LABELS = {
  why: '왜 필요해?',
  think: '어떻게 생각해?',
  english: '영어로 쓰면?',
  python: '파이썬으로 쓰면?',
  watch: '눈으로 봐',
  practice: '직접 해봐',
  bridge: '다음 여정',
  complete: '완성!',
  concept: '새로운 개념',
  applying: '고쳐봐',
  bugHunter: '버그 사냥',
  predict: '예측해봐',
};

const STEP_ICONS = {
  why: '❓',
  think: '💭',
  english: '🔤',
  python: '🐍',
  watch: '👁',
  practice: '✍️',
  bridge: '🌉',
  complete: '🎉',
  concept: '💡',
  applying: '🔧',
  bugHunter: '🐛',
  predict: '🔮',
};

const LessonManager = {
  // --- 내부 상태 ---
  _container: null,
  _currentLesson: null,     // 로드된 레슨 JSON 데이터
  _currentStepIndex: 0,     // 현재 단계 인덱스
  _progress: {},             // { lessonId: { completed, currentStep, stepsCompleted[] } }

  // --- 콜백 ---
  _onStepChange: null,
  _onLessonComplete: null,
  _onBack: null,             // 레슨 목록으로 돌아가기

  /**
   * 초기화 — localStorage에서 진행 상태 복원
   */
  init() {
    this._loadProgress();
  },

  /**
   * 레슨 인덱스 목록 반환
   */
  getLessonIndex() {
    return LESSON_INDEX.map(lesson => {
      const progress = this._progress[lesson.id] || {};
      return {
        ...lesson,
        completed: !!progress.completed,
        currentStep: progress.currentStep || 0,
        locked: lesson.locked && !this._isUnlocked(lesson.id),
      };
    });
  },

  /**
   * 레슨 JSON 파일을 fetch해서 로드
   * @param {number} lessonId
   */
  async loadLesson(lessonId) {
    const meta = LESSON_INDEX.find(l => l.id === lessonId);
    if (!meta) throw new Error(`Lesson ${lessonId} not found`);

    const response = await fetch(`js/lessons/${meta.file}`);
    if (!response.ok) throw new Error(`Failed to load ${meta.file}`);

    this._currentLesson = await response.json();

    // 진행 상태 복원 — 마지막으로 보던 단계 (범위 벗어나면 0으로)
    const saved = this._progress[lessonId];
    const savedStep = saved?.currentStep || 0;
    const maxStep = this._currentLesson.steps.length - 1;
    this._currentStepIndex = savedStep <= maxStep ? savedStep : 0;

    this._fireStepChange();
    return this._currentLesson;
  },

  /**
   * 다음 단계로 이동
   * @returns {boolean}
   */
  nextStep() {
    if (!this._currentLesson) return false;
    const steps = this._currentLesson.steps;
    if (this._currentStepIndex >= steps.length - 1) return false;

    this._currentStepIndex++;
    this._saveStepProgress();
    this._fireStepChange();
    return true;
  },

  /**
   * 이전 단계로 이동
   * @returns {boolean}
   */
  prevStep() {
    if (!this._currentLesson) return false;
    if (this._currentStepIndex <= 0) return false;

    this._currentStepIndex--;
    this._saveStepProgress();
    this._fireStepChange();
    return true;
  },

  /**
   * 특정 단계로 이동
   * @param {number} index
   */
  goToStep(index) {
    if (!this._currentLesson) return;
    const steps = this._currentLesson.steps;
    if (index < 0 || index >= steps.length) return;

    this._currentStepIndex = index;
    this._saveStepProgress();
    this._fireStepChange();
  },

  /**
   * 현재 단계 정보 반환
   */
  getCurrentStep() {
    if (!this._currentLesson) return null;
    const step = this._currentLesson.steps[this._currentStepIndex];
    return {
      ...step,
      index: this._currentStepIndex,
      total: this._currentLesson.steps.length,
      label: STEP_LABELS[step.type] || step.type,
      icon: STEP_ICONS[step.type] || '📝',
      isFirst: this._currentStepIndex === 0,
      isLast: this._currentStepIndex === this._currentLesson.steps.length - 1,
      lessonTitle: this._currentLesson.title,
      lessonId: this._currentLesson.id,
    };
  },

  /**
   * 현재 레슨 데이터 반환
   */
  getCurrentLesson() {
    return this._currentLesson;
  },

  /**
   * 레슨 완료 처리
   * @param {number} lessonId
   */
  completeLesson(lessonId) {
    if (!this._progress[lessonId]) {
      this._progress[lessonId] = {};
    }
    this._progress[lessonId].completed = true;
    this._progress[lessonId].completedAt = Date.now();
    this._saveProgress();

    if (this._onLessonComplete) {
      this._onLessonComplete(lessonId);
    }
  },

  /**
   * 전체 진행 상태 반환
   */
  getProgress() {
    const total = LESSON_INDEX.length;
    const completed = LESSON_INDEX.filter(l => this._progress[l.id]?.completed).length;
    return {
      total,
      completed,
      percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
      lessons: this._progress,
    };
  },

  // --- 콜백 등록 ---
  onStepChange(cb) { this._onStepChange = cb; },
  onLessonComplete(cb) { this._onLessonComplete = cb; },
  onBack(cb) { this._onBack = cb; },

  // ============================================================
  // Private
  // ============================================================

  /**
   * 레슨이 잠금해제 되었는지 (이전 레슨 완료 or locked 아님)
   */
  _isUnlocked(lessonId) {
    const meta = LESSON_INDEX.find(l => l.id === lessonId);
    if (!meta || !meta.locked) return true;

    // 이전 레슨이 완료됐으면 열림
    const prevLesson = LESSON_INDEX.find(l => l.id === lessonId - 1);
    if (prevLesson && this._progress[prevLesson.id]?.completed) return true;

    return false;
  },

  /**
   * 현재 단계 진행 저장
   */
  _saveStepProgress() {
    if (!this._currentLesson) return;
    const id = this._currentLesson.id;
    if (!this._progress[id]) {
      this._progress[id] = {};
    }
    this._progress[id].currentStep = this._currentStepIndex;
    this._saveProgress();
  },

  /**
   * localStorage에 진행 상태 저장
   */
  _saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this._progress));
    } catch (e) {
      console.warn('진행 상태 저장 실패:', e);
    }
  },

  /**
   * localStorage에서 진행 상태 복원
   */
  _loadProgress() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        this._progress = JSON.parse(saved);
      }
    } catch (e) {
      console.warn('진행 상태 복원 실패:', e);
      this._progress = {};
    }
  },

  /**
   * 단계 변경 콜백 발사
   */
  _fireStepChange() {
    if (this._onStepChange) {
      this._onStepChange(this.getCurrentStep());
    }
  },
};

export default LessonManager;
