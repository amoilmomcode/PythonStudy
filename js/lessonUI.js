/**
 * LessonUI — 레슨 화면 렌더링
 *
 * 두 가지 화면을 담당:
 *   1. 레슨 목록 (Lesson List) — 카드 그리드
 *   2. 레슨 학습 (Lesson View) — 6단계 학습 패턴 렌더링
 */

import LessonManager from './lessonManager.js';
import Codex from './codex.js';
import CodePuzzle from './codePuzzle.js';
import BugHunter from './bugHunter.js';
import CodeApplying from './codeApplying.js';
import Confetti from './confetti.js';
import SoundManager from './sound.js';
import StepEngine from './engine/stepEngine.js';
import CodePanel from './codePanel.js';
import EggCarton from './eggCarton.js';
import LoopStack from './loopStack.js';

/** 허용 HTML 태그 화이트리스트 (레슨 JSON에서 사용하는 태그만) */
const ALLOWED_TAGS = new Set([
  'strong', 'code', 'pre', 'br', 'div', 'hr',
  'table', 'tr', 'th', 'td', 'span',
  'h3', 'p', 'ul', 'li',
]);

/** 허용 HTML 속성 화이트리스트 */
const ALLOWED_ATTRS = new Set(['class']);

/**
 * HTML 문자열에서 허용되지 않은 태그와 속성을 제거한다.
 * - 화이트리스트에 없는 태그 → 태그 자체를 제거하고 내부 텍스트는 유지
 * - 화이트리스트에 없는 속성 → 해당 속성만 제거
 * - <script>, <iframe>, 이벤트 핸들러(onclick= 등), javascript: 프로토콜 차단
 */
function sanitizeHTML(html) {
  if (typeof html !== 'string') return '';

  // 1) 위험 태그는 내용 포함 통째로 제거
  let safe = html.replace(/<(script|iframe|object|embed|form)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  // self-closing 위험 태그도 제거
  safe = safe.replace(/<(script|iframe|object|embed|form)\b[^>]*\/?>/gi, '');

  // 2) 모든 HTML 태그를 순회하며 화이트리스트 필터링
  safe = safe.replace(/<\/?([a-z][a-z0-9]*)\b([^>]*)?\/?>/gi, (match, tagName, attrs) => {
    const tag = tagName.toLowerCase();

    // 화이트리스트에 없는 태그 → 제거 (내용은 유지)
    if (!ALLOWED_TAGS.has(tag)) return '';

    // 닫는 태그는 그대로 통과
    if (match.startsWith('</')) return `</${tag}>`;

    // self-closing 태그 (br, hr)
    if (!attrs || !attrs.trim()) {
      return match;
    }

    // 허용된 속성만 남기기
    const cleanAttrs = [];
    const attrRegex = /([a-z][a-z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/gi;
    let attrMatch;
    while ((attrMatch = attrRegex.exec(attrs)) !== null) {
      const attrName = attrMatch[1].toLowerCase();
      const attrValue = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';

      // 이벤트 핸들러(on*) 차단
      if (attrName.startsWith('on')) continue;
      // javascript: 프로토콜 차단
      if (/^\s*javascript:/i.test(attrValue)) continue;
      // 화이트리스트에 없는 속성 차단
      if (!ALLOWED_ATTRS.has(attrName)) continue;

      cleanAttrs.push(`${attrName}="${attrValue}"`);
    }

    const isSelfClosing = match.endsWith('/>');
    const attrStr = cleanAttrs.length ? ' ' + cleanAttrs.join(' ') : '';
    return `<${tag}${attrStr}${isSelfClosing ? ' /' : ''}>`;
  });

  return safe;
}

const LessonUI = {
  _listContainer: null,
  _viewContainer: null,
  _onStartLesson: null,   // 레슨 시작 콜백
  _onBackToList: null,     // 목록으로 돌아가기 콜백
  _onOpenCodex: null,      // 도감 열기 콜백
  _watchCleanups: [],      // watch 시각화 콜백 해제 함수들

  /**
   * 레슨 목록 렌더링
   * @param {HTMLElement} container
   */
  renderList(container) {
    this._listContainer = container;
    const lessons = LessonManager.getLessonIndex();
    const progress = LessonManager.getProgress();

    container.innerHTML = '';

    // 헤더
    const header = document.createElement('div');
    header.className = 'lesson-list__header';
    const unlockedCount = Codex.getUnlockedCount();
    const totalCount = Codex.getTotalCount();

    const journeyMessage = progress.completed === 0
      ? '아직 아무것도 없는 빈 세계. 첫 법을 써볼까?'
      : progress.completed < 5
        ? `작은 세계가 조금씩 만들어지고 있어`
        : progress.completed < 11
          ? `세계가 꽤 그럴듯해지고 있는걸?`
          : `네가 만든 세계가 완성됐어!`;

    header.innerHTML = `
      <div class="lesson-list__hero">
        <span class="lesson-list__hero-icon">🏠</span>
        <h2 class="lesson-list__title">Code Escape</h2>
        <p class="lesson-list__subtitle">나만의 작은 세계를 만드는 여정</p>
      </div>
      <div class="lesson-list__journey">
        <div class="lesson-list__progress">
          <div class="lesson-list__progress-bar">
            <div class="lesson-list__progress-fill" style="width: ${progress.percentage}%"></div>
          </div>
          <span class="lesson-list__progress-text">${progress.completed} / ${progress.total}</span>
        </div>
        <p class="lesson-list__journey-msg">${journeyMessage}</p>
      </div>
      <div class="lesson-list__actions">
        <button class="lesson-list__codex-btn" id="btn-open-codex">
          📜 세계의 법 사전 <span class="lesson-list__codex-count">${unlockedCount}/${totalCount}</span>
        </button>
        <button class="lesson-list__sound-btn" id="btn-toggle-sound">
          ${SoundManager.isEnabled() ? '🔊 효과음 ON' : '🔇 효과음 OFF'}
        </button>
      </div>
    `;
    container.appendChild(header);

    // 도감 버튼 이벤트
    const codexBtn = header.querySelector('#btn-open-codex');
    if (codexBtn) {
      codexBtn.addEventListener('click', () => {
        if (this._onOpenCodex) this._onOpenCodex();
      });
    }

    // 사운드 토글
    const soundBtn = header.querySelector('#btn-toggle-sound');
    if (soundBtn) {
      soundBtn.addEventListener('click', () => {
        const enabled = SoundManager.toggle();
        soundBtn.textContent = enabled ? '🔊 효과음 ON' : '🔇 효과음 OFF';
        if (enabled) SoundManager.click();
      });
    }

    // 카드 그리드
    const grid = document.createElement('div');
    grid.className = 'lesson-list__grid';

    lessons.forEach(lesson => {
      const card = this._createLessonCard(lesson);
      grid.appendChild(card);
    });

    container.appendChild(grid);

    // 뷰포트 밖 무한 애니메이션 pause (성능 최적화)
    this._observeAnimations(grid);
  },

  /**
   * IntersectionObserver로 뷰포트 밖 애니메이션 pause
   */
  _observeAnimations(container) {
    if (this._animObserver) this._animObserver.disconnect();

    this._animObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        const check = entry.target.querySelector('.lesson-card__check');
        if (check) {
          check.classList.toggle('is-visible', entry.isIntersecting);
        }
      });
    }, { threshold: 0 });

    container.querySelectorAll('.lesson-card--completed').forEach(card => {
      this._animObserver.observe(card);
    });
  },

  /**
   * 레슨 카드 생성
   */
  _createLessonCard(lesson) {
    const card = document.createElement('button');
    card.className = 'lesson-card';

    if (lesson.completed) card.classList.add('lesson-card--completed');
    if (lesson.locked) card.classList.add('lesson-card--locked');

    // 여정 단계별 한 줄 설명
    const journeyHints = {
      1: '세계를 관찰하는 법을 배운다',
      2: '세계의 재료를 알아본다',
      3: '세계의 언어를 익힌다',
      4: '세계에 무언가를 만든다',
      5: '세계에 행동을 부여한다',
      6: '상자 안의 세계를 이해한다',
      7: '세계에 판단력을 준다',
      8: '세계에 여러 개를 채운다',
      9: '세계에 반복을 가르친다',
      10: '세계의 설계도를 만든다',
      11: '네 세계를 완성한다',
    };

    const statusIcon = lesson.completed
      ? '<span class="lesson-card__check">✓</span>'
      : lesson.locked
        ? '<span class="lesson-card__lock">🔒</span>'
        : '<span class="lesson-card__arrow">→</span>';

    card.innerHTML = `
      <div class="lesson-card__number">${lesson.id}</div>
      <div class="lesson-card__icon">${lesson.icon}</div>
      <div class="lesson-card__info">
        <h3 class="lesson-card__title">${lesson.title}</h3>
        <p class="lesson-card__subtitle">${lesson.subtitle}</p>
        <p class="lesson-card__journey-hint">${journeyHints[lesson.id] || ''}</p>
      </div>
      <div class="lesson-card__status">${statusIcon}</div>
    `;

    if (!lesson.locked) {
      card.addEventListener('click', () => {
        if (this._onStartLesson) this._onStartLesson(lesson.id);
      });
    }

    return card;
  },

  /**
   * 레슨 학습 화면 렌더링
   * @param {HTMLElement} container
   * @param {object} stepData - LessonManager.getCurrentStep() 결과
   */
  renderStep(container, stepData) {
    this._viewContainer = container;
    if (!stepData) return;

    // 이전 인터랙티브 컴포넌트 정리 (메모리 누수 방지)
    this._destroyInteractiveComponents();

    container.innerHTML = '';

    // 상단 네비게이션
    const nav = document.createElement('div');
    nav.className = 'lesson-view__nav';
    nav.innerHTML = `
      <button class="lesson-view__back" id="lesson-back-btn">← 목록으로</button>
      <span class="lesson-view__lesson-title">${stepData.lessonTitle}</span>
    `;
    container.appendChild(nav);

    // 단계 인디케이터
    const indicator = this._createStepIndicator(stepData);
    container.appendChild(indicator);

    // 단계 콘텐츠
    const content = document.createElement('div');
    content.className = 'lesson-step';
    content.classList.add(`lesson-step--${stepData.type}`);

    // 단계 헤더
    const stepHeader = document.createElement('div');
    stepHeader.className = 'lesson-step__header';
    stepHeader.innerHTML = `
      <span class="lesson-step__icon">${stepData.icon}</span>
      <span class="lesson-step__label">${stepData.label}</span>
      <span class="lesson-step__counter">${stepData.index + 1} / ${stepData.total}</span>
    `;
    content.appendChild(stepHeader);

    // 단계별 바디 렌더링
    const body = this._renderStepBody(stepData);
    content.appendChild(body);

    container.appendChild(content);

    // 하단 네비게이션 버튼
    const bottomNav = document.createElement('div');
    bottomNav.className = 'lesson-view__controls';
    bottomNav.innerHTML = `
      <button class="lesson-view__btn lesson-view__btn--prev" id="lesson-prev-btn"
        ${stepData.isFirst ? 'disabled' : ''}>← 이전</button>
      <button class="lesson-view__btn lesson-view__btn--next" id="lesson-next-btn">
        ${stepData.isLast ? '레슨 완료! ✓' : '다음 →'}
      </button>
    `;
    container.appendChild(bottomNav);

    // 이벤트 바인딩
    const backBtn = container.querySelector('#lesson-back-btn');
    const prevBtn = container.querySelector('#lesson-prev-btn');
    const nextBtn = container.querySelector('#lesson-next-btn');

    if (backBtn) {
      backBtn.addEventListener('click', () => {
        if (this._onBackToList) this._onBackToList();
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => LessonManager.prevStep());
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        // 연습 문제가 있고 아직 안 풀었으면 넘어갈 수 없음
        const practiceEl = container.querySelector('.lesson-practice');
        if (stepData.type === 'practice' && practiceEl && !practiceEl.dataset.solved) {
          nextBtn.classList.add('lesson-view__btn--shake');
          setTimeout(() => nextBtn.classList.remove('lesson-view__btn--shake'), 500);
          return;
        }
        if (stepData.isLast) {
          LessonManager.completeLesson(stepData.lessonId);
        } else {
          LessonManager.nextStep();
        }
      });
    }

    // 입장 애니메이션
    requestAnimationFrame(() => {
      content.classList.add('lesson-step--enter');
    });
  },

  /**
   * 단계 인디케이터 (점 + 라벨)
   */
  _createStepIndicator(stepData) {
    const el = document.createElement('div');
    el.className = 'step-indicator';

    // 실제 레슨 데이터에서 스텝 타입을 동적으로 가져옴
    const lesson = LessonManager.getCurrentLesson();
    const steps = lesson ? lesson.steps : [];
    const total = steps.length || stepData.total;

    for (let i = 0; i < total; i++) {
      const type = steps[i] ? steps[i].type : '';
      const dot = document.createElement('button');
      dot.className = 'step-indicator__dot';
      if (type) dot.classList.add(`step-indicator__dot--${type}`);
      if (i === stepData.index) dot.classList.add('step-indicator__dot--active');
      if (i < stepData.index) dot.classList.add('step-indicator__dot--done');
      dot.title = `${i + 1}. ${type}`;

      dot.addEventListener('click', () => LessonManager.goToStep(i));

      el.appendChild(dot);

      // 연결선 (마지막 아이템 빼고)
      if (i < total - 1) {
        const line = document.createElement('div');
        line.className = 'step-indicator__line';
        if (i < stepData.index) line.classList.add('step-indicator__line--done');
        el.appendChild(line);
      }
    }

    return el;
  },

  /**
   * 단계별 바디 콘텐츠 렌더링
   */
  _renderStepBody(stepData) {
    const body = document.createElement('div');
    body.className = 'lesson-step__body';

    switch (stepData.type) {
      case 'why':
      case 'think':
      case 'concept':
        body.innerHTML = `
          <div class="lesson-step__content">${sanitizeHTML(stepData.content)}</div>
          ${stepData.details ? `<div class="lesson-step__details">${sanitizeHTML(stepData.details)}</div>` : ''}
          ${stepData.callout ? `<div class="lesson-step__callout">${sanitizeHTML(stepData.callout)}</div>` : ''}
        `;
        break;

      case 'english':
        body.innerHTML = `
          <div class="lesson-step__content">${sanitizeHTML(stepData.content)}</div>
          ${stepData.details ? `<div class="lesson-step__vocab">${sanitizeHTML(stepData.details)}</div>` : ''}
          ${stepData.callout ? `<div class="lesson-step__callout">${sanitizeHTML(stepData.callout)}</div>` : ''}
        `;
        break;

      case 'python':
        body.innerHTML = `
          <div class="lesson-step__content">${sanitizeHTML(stepData.content)}</div>
          ${stepData.details ? `<div class="lesson-step__code-block">${sanitizeHTML(stepData.details)}</div>` : ''}
          ${stepData.callout ? `<div class="lesson-step__callout">${sanitizeHTML(stepData.callout)}</div>` : ''}
        `;
        break;

      case 'watch':
        body.innerHTML = `<div class="lesson-step__content">${sanitizeHTML(stepData.content)}</div>`;
        if (stepData.visualization) {
          const vizEl = this._renderWatchVisualization(stepData.visualization);
          body.appendChild(vizEl);
        } else if (stepData.fullCode) {
          const codeEl = this._renderFullCode(stepData.fullCode, stepData.visualizeComplete);
          body.appendChild(codeEl);
        } else if (stepData.examples) {
          const examplesEl = this._renderWatchExamples(stepData.examples);
          body.appendChild(examplesEl);
        }
        if (stepData.callout && stepData.fullCode) {
          const calloutEl = document.createElement('div');
          calloutEl.className = 'lesson-step__callout';
          calloutEl.innerHTML = sanitizeHTML(stepData.callout);
          body.appendChild(calloutEl);
        }
        break;

      case 'practice':
      case 'bugHunter':
      case 'predict':
      case 'applying':
        body.innerHTML = `<div class="lesson-step__content">${sanitizeHTML(stepData.content)}</div>`;
        if (stepData.exercise) {
          const exerciseEl = this._renderExercise(stepData.exercise);
          body.appendChild(exerciseEl);
        }
        break;

      case 'bridge':
        body.innerHTML = `
          <div class="lesson-step__bridge">
            <div class="lesson-step__content">${sanitizeHTML(stepData.content)}</div>
            ${stepData.details ? `<div class="lesson-step__details">${sanitizeHTML(stepData.details)}</div>` : ''}
            ${stepData.callout ? `<div class="lesson-step__callout lesson-step__callout--bridge">${sanitizeHTML(stepData.callout)}</div>` : ''}
            ${stepData.nextLessonTitle ? `<div class="lesson-step__next-hint">다음: ${sanitizeHTML(stepData.nextLessonTitle)}</div>` : ''}
          </div>
        `;
        break;

      case 'complete':
        body.innerHTML = `
          <div class="lesson-step__content">${sanitizeHTML(stepData.content)}</div>
          ${stepData.details ? `<div class="lesson-step__details">${sanitizeHTML(stepData.details)}</div>` : ''}
          ${stepData.callout ? `<div class="lesson-step__callout">${sanitizeHTML(stepData.callout)}</div>` : ''}
        `;
        if (stepData.celebration) {
          body.classList.add('lesson-step--celebration');
        }
        break;

      default:
        body.innerHTML = `<div class="lesson-step__content">${sanitizeHTML(stepData.content || '')}</div>`;
    }

    return body;
  },

  /**
   * "눈으로 봐" 예시 카드 렌더링
   */
  _renderWatchExamples(examples) {
    const wrapper = document.createElement('div');
    wrapper.className = 'watch-examples';

    examples.forEach(ex => {
      const card = document.createElement('div');
      card.className = 'watch-card';

      // 예시 유형에 따라 다르게 렌더링
      if (ex.object && ex.attributes && ex.methods) {
        // Object 분석 형태 (lesson 1)
        card.innerHTML = `
          <div class="watch-card__title">${ex.object}</div>
          <div class="watch-card__section">
            <span class="watch-card__label">attribute</span>
            <ul class="watch-card__list">${ex.attributes.map(a => `<li>${a}</li>`).join('')}</ul>
          </div>
          <div class="watch-card__section">
            <span class="watch-card__label">method</span>
            <ul class="watch-card__list">${ex.methods.map(m => `<li>${m}</li>`).join('')}</ul>
          </div>
        `;
      } else if (ex.object && ex.attributes) {
        // 데이터 타입 형태 (lesson 2)
        card.innerHTML = `
          <div class="watch-card__title">${ex.object}</div>
          <ul class="watch-card__list">${ex.attributes.map(a => `<li>${a}</li>`).join('')}</ul>
        `;
      } else if (ex.code && ex.english) {
        // 코드 → 영어 번역 형태 (lesson 3)
        card.innerHTML = `
          <div class="watch-card__code"><code>${ex.code}</code></div>
          <div class="watch-card__arrow">↓</div>
          <div class="watch-card__english">${ex.english}</div>
          <div class="watch-card__korean">${ex.korean}</div>
        `;
      }

      wrapper.appendChild(card);
    });

    return wrapper;
  },

  /**
   * watch 단계 인라인 시각화 렌더링
   * stepEngine + codePanel + eggCarton을 레슨 내부에 인라인으로 보여준다.
   */
  _renderWatchVisualization(vizData) {
    const wrapper = document.createElement('div');
    wrapper.className = 'watch-visualization';

    // 코드 패널 + 달걀판 + Loop Stack 레이아웃
    const hasLoops = vizData.steps && vizData.steps.some(s =>
      s.effects && s.effects.some(e => e.action === 'loop_push')
    );
    wrapper.innerHTML = `
      <div class="watch-viz__layout">
        <div class="watch-viz__code" id="watch-viz-code"></div>
        <div class="watch-viz__right">
          <div class="watch-viz__egg" id="watch-viz-egg"></div>
          ${hasLoops ? '<div class="watch-viz__loop" id="watch-viz-loop"></div>' : ''}
        </div>
      </div>
      <div class="watch-viz__narration" id="watch-viz-narration"></div>
      <div class="watch-viz__controls">
        <button class="watch-viz__btn watch-viz__btn--prev" id="watch-viz-prev" disabled>← 되감기</button>
        <span class="watch-viz__step-info" id="watch-viz-info">집행 전</span>
        <button class="watch-viz__btn watch-viz__btn--next" id="watch-viz-next">⚖️ 다음 법 집행</button>
      </div>
    `;

    // DOM에 붙은 후에 초기화해야 하므로 requestAnimationFrame 사용
    requestAnimationFrame(() => {
      const codeContainer = document.getElementById('watch-viz-code');
      const eggContainer = document.getElementById('watch-viz-egg');
      const prevBtn = document.getElementById('watch-viz-prev');
      const nextBtn = document.getElementById('watch-viz-next');
      const infoEl = document.getElementById('watch-viz-info');
      const narrationEl = document.getElementById('watch-viz-narration');

      if (!codeContainer || !eggContainer) return;

      // 인라인 전용 CodePanel & EggCarton 초기화
      CodePanel.init(codeContainer, { filename: vizData.filename || 'main.py' });
      EggCarton.init(eggContainer);

      // LoopStack 초기화 (반복문이 있는 경우에만)
      const loopContainer = document.getElementById('watch-viz-loop');
      if (loopContainer) {
        LoopStack.init(loopContainer);
      }

      // StepEngine 연결 & 데이터 로드
      StepEngine.connect({
        codePanel: CodePanel,
        eggCarton: EggCarton,
        loopStack: loopContainer ? LoopStack : null,
      });
      StepEngine.loadSteps(vizData);

      const updateControls = () => {
        const state = StepEngine.getState();
        prevBtn.disabled = state.currentStep < 0;
        nextBtn.disabled = state.currentStep >= state.totalSteps - 1;
        if (state.currentStep < 0) {
          infoEl.textContent = '집행 전';
        } else {
          infoEl.textContent = `법 ${state.currentStep + 1} / ${state.totalSteps}`;
        }
        if (nextBtn.disabled) {
          infoEl.textContent = '집행 완료! ⚖️';
        }

        // narration 표시
        if (narrationEl) {
          if (state.narration) {
            narrationEl.textContent = state.narration;
            narrationEl.classList.add('watch-viz__narration--visible');
          } else {
            narrationEl.textContent = '';
            narrationEl.classList.remove('watch-viz__narration--visible');
          }
        }
      };

      const offStep = StepEngine.onStep(() => {
        updateControls();
        SoundManager.step();
      });
      const offReset = StepEngine.onReset(() => updateControls());
      this._watchCleanups.push(offStep, offReset);

      nextBtn.addEventListener('click', () => StepEngine.nextStep());
      prevBtn.addEventListener('click', () => StepEngine.prevStep());

      updateControls();
    });

    return wrapper;
  },

  /**
   * fullCode 전체 코드 뷰 렌더링
   * 완성된 코드 전문을 읽기 전용으로 보여준다.
   */
  _renderFullCode(code, isComplete) {
    const wrapper = document.createElement('div');
    wrapper.className = 'watch-fullcode' + (isComplete ? ' watch-fullcode--complete' : '');

    // 줄 번호 + 코드 라인 생성
    const lines = code.split('\n');
    const lineNumbersHTML = lines.map((_, i) => `<span class="watch-fullcode__ln">${i + 1}</span>`).join('\n');
    const codeHTML = lines.map(line => {
      // 토큰 기반 구문 하이라이팅 — 주석/문자열을 먼저 보호
      const escaped = line
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      // 토큰: 주석, 문자열, 나머지 텍스트 순서로 분리
      const tokens = [];
      let rest = escaped;
      const tokenRe = /(#.*$)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
      let match;
      let lastIndex = 0;
      while ((match = tokenRe.exec(rest)) !== null) {
        if (match.index > lastIndex) {
          tokens.push({ type: 'code', text: rest.slice(lastIndex, match.index) });
        }
        if (match[1]) {
          tokens.push({ type: 'comment', text: match[1] });
        } else {
          tokens.push({ type: 'string', text: match[0] });
        }
        lastIndex = tokenRe.lastIndex;
      }
      if (lastIndex < rest.length) {
        tokens.push({ type: 'code', text: rest.slice(lastIndex) });
      }
      // 각 토큰 타입에 맞게 하이라이팅
      const KW_RE = /\b(class|def|if|elif|else|for|while|in|not|return|print|self|True|False|None)\b/g;
      const NUM_RE = /\b(\d+)\b/g;
      return tokens.map(t => {
        if (t.type === 'comment') return `<span class="watch-fullcode__comment">${t.text}</span>`;
        if (t.type === 'string') return `<span class="watch-fullcode__str">${t.text}</span>`;
        return t.text
          .replace(KW_RE, '<span class="watch-fullcode__kw">$1</span>')
          .replace(NUM_RE, '<span class="watch-fullcode__num">$1</span>');
      }).join('');
    }).join('\n');

    wrapper.innerHTML = `
      ${isComplete ? '<div class="watch-fullcode__badge">Complete World</div>' : ''}
      <div class="watch-fullcode__header">
        <span class="watch-fullcode__filename">rpg_world.py</span>
        <span class="watch-fullcode__lines">${lines.length} lines</span>
      </div>
      <div class="watch-fullcode__body">
        <pre class="watch-fullcode__numbers">${lineNumbersHTML}</pre>
        <pre class="watch-fullcode__code">${codeHTML}</pre>
      </div>
    `;

    return wrapper;
  },

  /**
   * 인터랙티브 연습 렌더링
   */
  _renderExercise(exercise) {
    const wrapper = document.createElement('div');
    wrapper.className = 'lesson-practice';

    if (exercise.prompt) {
      const prompt = document.createElement('div');
      prompt.className = 'lesson-practice__prompt';
      prompt.textContent = exercise.prompt;
      wrapper.appendChild(prompt);
    }

    if (exercise.exerciseType === 'classify') {
      this._renderClassifyExercise(wrapper, exercise);
    } else if (exercise.exerciseType === 'match') {
      this._renderMatchExercise(wrapper, exercise);
    } else if (exercise.exerciseType === 'matching') {
      this._renderMatchingQuizExercise(wrapper, exercise);
    } else if (exercise.exerciseType === 'puzzle') {
      this._renderPuzzleExercise(wrapper, exercise);
    } else if (exercise.exerciseType === 'bugHunter') {
      this._renderBugHunterExercise(wrapper, exercise);
    } else if (exercise.exerciseType === 'applying') {
      this._renderApplyingExercise(wrapper, exercise);
    } else if (exercise.exerciseType === 'predict') {
      this._renderPredictExercise(wrapper, exercise);
    } else if (exercise.exerciseType === 'trace') {
      this._renderTraceExercise(wrapper, exercise);
    } else if (exercise.exerciseType === 'debug') {
      this._renderDebugExercise(wrapper, exercise);
    }

    return wrapper;
  },

  /**
   * 분류 연습 (드래그 대신 클릭으로 분류)
   */
  _renderClassifyExercise(wrapper, exercise) {
    const categories = exercise.categories;
    const items = [...exercise.items];
    let answered = 0;
    let selectedItem = null; // 현재 선택된 아이템

    // 카테고리 버튼 그룹
    const catBar = document.createElement('div');
    catBar.className = 'classify-categories';
    categories.forEach(cat => {
      const btn = document.createElement('div');
      btn.className = 'classify-category';
      btn.dataset.category = cat;
      btn.innerHTML = `<span class="classify-category__label">${cat}</span><div class="classify-category__items"></div>`;
      catBar.appendChild(btn);
    });
    wrapper.appendChild(catBar);

    // 카테고리 이벤트 위임 — catBar에 단일 리스너
    catBar.addEventListener('click', (e) => {
      const catEl = e.target.closest('.classify-category');
      if (!catEl || !selectedItem) return;

      const chosen = catEl.dataset.category;
      const item = selectedItem;
      const el = item.el;
      const correct = item.answer === chosen;

      el.classList.remove('classify-item--selected');

      if (correct) {
        el.classList.add('classify-item--correct');
        el.dataset.solved = 'true';
        answered++;

        // 카테고리에 추가
        const bucket = catEl.querySelector('.classify-category__items');
        const badge = document.createElement('span');
        badge.className = 'classify-category__badge';
        badge.textContent = item.text;
        bucket.appendChild(badge);

        // 전부 맞췄는지 확인
        if (answered === items.length) {
          this._showExerciseSuccess(wrapper, exercise.successMessage);
        }
      } else {
        el.classList.add('classify-item--wrong');
        setTimeout(() => el.classList.remove('classify-item--wrong'), 600);
      }

      selectedItem = null;
    });

    // 아이템 목록
    const itemList = document.createElement('div');
    itemList.className = 'classify-items';

    items.forEach((item, idx) => {
      const el = document.createElement('button');
      el.className = 'classify-item';
      el.textContent = item.text;
      el.dataset.index = idx;
      el.dataset.answer = item.answer;

      el.addEventListener('click', () => {
        if (el.dataset.solved) return;

        // 다른 선택 해제
        itemList.querySelectorAll('.classify-item--selected').forEach(s => {
          s.classList.remove('classify-item--selected');
        });
        el.classList.add('classify-item--selected');

        // 선택된 아이템 정보 저장
        selectedItem = { el, text: item.text, answer: item.answer };
      });

      itemList.appendChild(el);
    });

    wrapper.appendChild(itemList);

    // 힌트
    if (exercise.hintMessage) {
      const hint = document.createElement('div');
      hint.className = 'lesson-practice__hint';
      hint.innerHTML = `💡 ${exercise.hintMessage}`;
      wrapper.appendChild(hint);
    }
  },

  /**
   * 인터랙티브 컴포넌트 정리 (레슨 단계 전환 시 호출)
   */
  _destroyInteractiveComponents() {
    CodePuzzle.destroy();
    BugHunter.destroy();
    CodeApplying.destroy();
    // watch 시각화 콜백 해제
    for (const off of this._watchCleanups) off();
    this._watchCleanups = [];
    StepEngine.reset();
  },


  /**
   * 매칭 연습
   */
  _renderMatchExercise(wrapper, exercise) {
    const pairs = [...exercise.pairs];
    let matched = 0;
    let selectedLeft = null;

    // 왼쪽/오른쪽 섞기
    const lefts = pairs.map(p => p.left);
    const rights = [...pairs.map(p => p.right)].sort(() => Math.random() - 0.5);

    const matchGrid = document.createElement('div');
    matchGrid.className = 'match-grid';

    // 왼쪽 열
    const leftCol = document.createElement('div');
    leftCol.className = 'match-column';
    lefts.forEach(text => {
      const btn = document.createElement('button');
      btn.className = 'match-item match-item--left';
      btn.textContent = text;
      btn.dataset.value = text;

      btn.addEventListener('click', () => {
        if (btn.dataset.matched) return;
        leftCol.querySelectorAll('.match-item--selected').forEach(s =>
          s.classList.remove('match-item--selected')
        );
        btn.classList.add('match-item--selected');
        selectedLeft = text;
      });

      leftCol.appendChild(btn);
    });

    // 오른쪽 열
    const rightCol = document.createElement('div');
    rightCol.className = 'match-column';
    rights.forEach(text => {
      const btn = document.createElement('button');
      btn.className = 'match-item match-item--right';
      btn.textContent = text;
      btn.dataset.value = text;

      btn.addEventListener('click', () => {
        if (!selectedLeft || btn.dataset.matched) return;

        const pair = pairs.find(p => p.left === selectedLeft);
        const correct = pair && pair.right === text;

        if (correct) {
          // 매칭 성공
          const leftBtn = leftCol.querySelector(`.match-item[data-value="${selectedLeft}"]`);
          leftBtn.classList.add('match-item--matched');
          leftBtn.classList.remove('match-item--selected');
          leftBtn.dataset.matched = 'true';
          btn.classList.add('match-item--matched');
          btn.dataset.matched = 'true';
          matched++;
          selectedLeft = null;

          if (matched === pairs.length) {
            this._showExerciseSuccess(wrapper, exercise.successMessage);
          }
        } else {
          // 매칭 실패
          btn.classList.add('match-item--wrong');
          setTimeout(() => btn.classList.remove('match-item--wrong'), 600);
        }
      });

      rightCol.appendChild(btn);
    });

    matchGrid.appendChild(leftCol);
    matchGrid.appendChild(rightCol);
    wrapper.appendChild(matchGrid);

    // 힌트
    if (exercise.hintMessage) {
      const hint = document.createElement('div');
      hint.className = 'lesson-practice__hint';
      hint.innerHTML = `💡 ${exercise.hintMessage}`;
      wrapper.appendChild(hint);
    }
  },

  /**
   * 매칭 퀴즈 연습 (코드↔뜻 객관식)
   */
  _renderMatchingQuizExercise(wrapper, exercise) {
    const questions = [...exercise.questions];
    let currentIdx = 0;
    let correctCount = 0;

    // 진행률 바
    const progressBar = document.createElement('div');
    progressBar.className = 'matching-quiz__progress';
    progressBar.innerHTML = `<span class="matching-quiz__progress-text">${currentIdx + 1} / ${questions.length}</span><div class="matching-quiz__progress-bar"><div class="matching-quiz__progress-fill"></div></div>`;
    wrapper.appendChild(progressBar);

    // 퀴즈 카드 영역
    const card = document.createElement('div');
    card.className = 'matching-quiz__card';
    wrapper.appendChild(card);

    // 피드백 영역
    const feedback = document.createElement('div');
    feedback.className = 'matching-quiz__feedback';
    wrapper.appendChild(feedback);

    const renderQuestion = (idx) => {
      const q = questions[idx];
      card.innerHTML = '';
      feedback.textContent = '';
      feedback.className = 'matching-quiz__feedback';

      // 유형 태그
      const typeTag = document.createElement('span');
      typeTag.className = 'matching-quiz__type-tag';
      typeTag.textContent = q.direction === 'code-to-meaning' ? '코드 → 뜻' : '뜻 → 코드';
      card.appendChild(typeTag);

      // 문제 텍스트
      const questionEl = document.createElement('div');
      questionEl.className = 'matching-quiz__question';
      if (q.direction === 'code-to-meaning') {
        const escaped = q.question.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        if (q.question.includes('\n')) {
          questionEl.innerHTML = `<pre class="matching-quiz__code matching-quiz__code--multi">${escaped}</pre>`;
        } else {
          questionEl.innerHTML = `<code class="matching-quiz__code">${escaped}</code>`;
        }
      } else {
        questionEl.innerHTML = `<span class="matching-quiz__meaning">"${q.question}"</span>`;
      }
      card.appendChild(questionEl);

      // 선택지 목록
      const choicesEl = document.createElement('div');
      choicesEl.className = 'matching-quiz__choices';

      // 선택지 섞기
      const shuffled = [...q.choices].sort(() => Math.random() - 0.5);

      shuffled.forEach(choice => {
        const btn = document.createElement('button');
        btn.className = 'matching-quiz__choice';
        if (q.direction === 'code-to-meaning') {
          btn.textContent = choice.text;
        } else {
          btn.innerHTML = `<code>${choice.text}</code>`;
        }

        btn.addEventListener('click', () => {
          if (btn.dataset.disabled) return;

          // 전체 버튼 비활성화
          choicesEl.querySelectorAll('.matching-quiz__choice').forEach(b => {
            b.dataset.disabled = 'true';
          });

          if (choice.correct) {
            btn.classList.add('matching-quiz__choice--correct');
            correctCount++;
            feedback.className = 'matching-quiz__feedback matching-quiz__feedback--correct';
            feedback.textContent = choice.feedback || '정답!';

            // 진행률 업데이트
            const fill = progressBar.querySelector('.matching-quiz__progress-fill');
            fill.style.width = `${((idx + 1) / questions.length) * 100}%`;
            progressBar.querySelector('.matching-quiz__progress-text').textContent = `${idx + 1} / ${questions.length}`;

            // 다음 문제 또는 완료
            setTimeout(() => {
              if (idx + 1 < questions.length) {
                currentIdx = idx + 1;
                renderQuestion(currentIdx);
              } else {
                card.innerHTML = '';
                this._showExerciseSuccess(wrapper, exercise.successMessage);
              }
            }, 1200);
          } else {
            btn.classList.add('matching-quiz__choice--wrong');
            feedback.className = 'matching-quiz__feedback matching-quiz__feedback--wrong';
            feedback.textContent = choice.feedback || '다시 생각해봐!';

            // 다시 시도 가능하게
            setTimeout(() => {
              btn.classList.remove('matching-quiz__choice--wrong');
              feedback.textContent = '';
              feedback.className = 'matching-quiz__feedback';
              choicesEl.querySelectorAll('.matching-quiz__choice').forEach(b => {
                delete b.dataset.disabled;
              });
            }, 1000);
          }
        });

        choicesEl.appendChild(btn);
      });

      card.appendChild(choicesEl);
    };

    renderQuestion(0);

    // 힌트
    if (exercise.hintMessage) {
      const hint = document.createElement('div');
      hint.className = 'lesson-practice__hint';
      hint.innerHTML = `💡 ${exercise.hintMessage}`;
      wrapper.appendChild(hint);
    }
  },

  /**
   * 퍼즐 연습 (코드 블록 드래그 앤 드롭)
   */
  _renderPuzzleExercise(wrapper, exercise) {
    CodePuzzle.render(wrapper, exercise, () => {
      this._showExerciseSuccess(wrapper, exercise.successMessage);
    });
  },

  /**
   * 버그 헌터 연습 (코드에서 버그 찾아 수정)
   */
  _renderBugHunterExercise(wrapper, exercise) {
    BugHunter.render(wrapper, exercise, () => {
      this._showExerciseSuccess(wrapper, exercise.successMessage || '모든 버그를 잡았어!');
    });
  },

  /**
   * 예측 연습 — 두 가지 형태 지원
   *  1) predictions 배열: 변수별 타입 선택 (레슨 2)
   *  2) questions 배열: 코드 실행 결과 객관식 (레슨 4)
   */
  _renderPredictExercise(wrapper, exercise) {
    if (exercise.questions) {
      this._renderPredictQuizExercise(wrapper, exercise);
    } else if (exercise.predictions) {
      this._renderPredictTypeExercise(wrapper, exercise);
    }
  },

  /**
   * predict — 타입 선택 형태 (predictions 배열)
   */
  _renderPredictTypeExercise(wrapper, exercise) {
    const predictions = exercise.predictions;
    let answered = 0;
    const typeOptions = ['str', 'int', 'float', 'bool'];

    // 코드 스니펫 표시 (bugHunter 스타일 재사용)
    const codeBlock = this._buildCodeBlock(exercise.code.split('\n'), 'main.py');
    wrapper.appendChild(codeBlock);

    // 진행률
    const progressBar = document.createElement('div');
    progressBar.className = 'predict-progress';
    progressBar.innerHTML = `
      <div class="predict-progress__bar">
        <div class="predict-progress__fill" style="width: 0%"></div>
      </div>
      <span class="predict-progress__text">0 / ${predictions.length} 정답</span>
    `;
    wrapper.appendChild(progressBar);

    // 변수별 타입 선택 카드
    const cardList = document.createElement('div');
    cardList.className = 'predict-cards';

    predictions.forEach((pred, idx) => {
      const card = document.createElement('div');
      card.className = 'predict-card';
      card.dataset.index = idx;

      const varName = document.createElement('div');
      varName.className = 'predict-card__variable';
      varName.innerHTML = `<code>${pred.variable}</code> 의 타입은?`;
      card.appendChild(varName);

      const btnGroup = document.createElement('div');
      btnGroup.className = 'predict-card__options';

      typeOptions.forEach(type => {
        const btn = document.createElement('button');
        btn.className = 'predict-card__btn';
        btn.textContent = type;
        btn.addEventListener('click', () => {
          if (card.dataset.solved) return;

          if (type === pred.type) {
            btn.classList.add('predict-card__btn--correct');
            card.classList.add('predict-card--solved');
            card.dataset.solved = 'true';
            answered++;

            const pct = Math.round((answered / predictions.length) * 100);
            const fill = progressBar.querySelector('.predict-progress__fill');
            const text = progressBar.querySelector('.predict-progress__text');
            if (fill) fill.style.width = `${pct}%`;
            if (text) text.textContent = `${answered} / ${predictions.length} 정답`;

            if (answered === predictions.length) {
              this._showExerciseSuccess(wrapper, exercise.successMessage);
            }
          } else {
            btn.classList.add('predict-card__btn--wrong');
            setTimeout(() => btn.classList.remove('predict-card__btn--wrong'), 600);
          }
        });
        btnGroup.appendChild(btn);
      });

      card.appendChild(btnGroup);
      cardList.appendChild(card);
    });

    wrapper.appendChild(cardList);

    if (exercise.hintMessage) {
      const hint = document.createElement('div');
      hint.className = 'lesson-practice__hint';
      hint.innerHTML = `💡 ${exercise.hintMessage}`;
      wrapper.appendChild(hint);
    }
  },

  /**
   * predict — 코드 실행 결과 객관식 (questions 배열)
   */
  _renderPredictQuizExercise(wrapper, exercise) {
    // predictions 중첩 구조 평면화: { code, predictions: [{ question, choices }] } → { code, question, choices }
    const questions = exercise.questions.flatMap(q => {
      if (q.predictions && Array.isArray(q.predictions)) {
        return q.predictions.map(p => ({
          code: q.code,
          question: p.question,
          choices: p.choices,
        }));
      }
      return q;
    });
    let currentIdx = 0;

    // 진행률
    const progressBar = document.createElement('div');
    progressBar.className = 'predict-progress';
    progressBar.innerHTML = `
      <span class="predict-progress__text">1 / ${questions.length}</span>
      <div class="predict-progress__bar">
        <div class="predict-progress__fill" style="width: 0%"></div>
      </div>
    `;
    wrapper.appendChild(progressBar);

    // 퀴즈 카드 영역
    const card = document.createElement('div');
    card.className = 'predict-quiz';
    wrapper.appendChild(card);

    // 피드백 영역
    const feedback = document.createElement('div');
    feedback.className = 'predict-quiz__feedback';
    wrapper.appendChild(feedback);

    const renderQuestion = (idx) => {
      const q = questions[idx];
      card.innerHTML = '';
      feedback.textContent = '';
      feedback.className = 'predict-quiz__feedback';

      // 코드 블록
      const codeBlock = this._buildCodeBlock(q.code, 'predict.py');
      card.appendChild(codeBlock);

      // 질문
      const questionEl = document.createElement('div');
      questionEl.className = 'predict-quiz__question';
      questionEl.textContent = q.question;
      card.appendChild(questionEl);

      // 선택지
      const choicesEl = document.createElement('div');
      choicesEl.className = 'predict-quiz__choices';

      const shuffled = [...q.choices].sort(() => Math.random() - 0.5);

      shuffled.forEach(choice => {
        const btn = document.createElement('button');
        btn.className = 'predict-card__btn';
        btn.textContent = choice.text;

        btn.addEventListener('click', () => {
          if (btn.dataset.disabled) return;

          choicesEl.querySelectorAll('.predict-card__btn').forEach(b => {
            b.dataset.disabled = 'true';
          });

          if (choice.correct) {
            btn.classList.add('predict-card__btn--correct');
            feedback.className = 'predict-quiz__feedback predict-quiz__feedback--correct';
            feedback.textContent = choice.feedback || '정답!';

            const fill = progressBar.querySelector('.predict-progress__fill');
            const text = progressBar.querySelector('.predict-progress__text');
            fill.style.width = `${((idx + 1) / questions.length) * 100}%`;
            text.textContent = `${idx + 1} / ${questions.length}`;

            setTimeout(() => {
              if (idx + 1 < questions.length) {
                currentIdx = idx + 1;
                renderQuestion(currentIdx);
              } else {
                card.innerHTML = '';
                this._showExerciseSuccess(wrapper, exercise.successMessage || '전부 맞췄어!');
              }
            }, 1500);
          } else {
            btn.classList.add('predict-card__btn--wrong');
            feedback.className = 'predict-quiz__feedback predict-quiz__feedback--wrong';
            feedback.textContent = choice.feedback || '다시 생각해봐!';

            setTimeout(() => {
              btn.classList.remove('predict-card__btn--wrong');
              feedback.textContent = '';
              feedback.className = 'predict-quiz__feedback';
              choicesEl.querySelectorAll('.predict-card__btn').forEach(b => {
                delete b.dataset.disabled;
              });
            }, 1200);
          }
        });

        choicesEl.appendChild(btn);
      });

      card.appendChild(choicesEl);
    };

    renderQuestion(0);

    if (exercise.hintMessage) {
      const hint = document.createElement('div');
      hint.className = 'lesson-practice__hint';
      hint.innerHTML = `💡 ${exercise.hintMessage}`;
      wrapper.appendChild(hint);
    }
  },

  /**
   * 공통: bugHunter 스타일 코드 블록 생성
   */
  _buildCodeBlock(lines, filename) {
    if (typeof lines === 'string') lines = lines.split('\n');
    const codeBlock = document.createElement('div');
    codeBlock.className = 'bughunter-code';

    const header = document.createElement('div');
    header.className = 'bughunter-code__header';
    header.innerHTML = `
      <span class="bughunter-code__dot bughunter-code__dot--red"></span>
      <span class="bughunter-code__dot bughunter-code__dot--yellow"></span>
      <span class="bughunter-code__dot bughunter-code__dot--green"></span>
      <span class="bughunter-code__dot-label">${filename || 'main.py'}</span>
    `;
    codeBlock.appendChild(header);

    const body = document.createElement('div');
    body.className = 'bughunter-code__body';
    lines.forEach((line, i) => {
      const lineEl = document.createElement('div');
      lineEl.className = 'bughunter-code__line';
      const num = document.createElement('span');
      num.className = 'bughunter-code__line-number';
      num.textContent = i + 1;
      const content = document.createElement('span');
      content.className = 'bughunter-code__line-content';
      content.textContent = line;
      lineEl.appendChild(num);
      lineEl.appendChild(content);
      body.appendChild(lineEl);
    });
    codeBlock.appendChild(body);

    return codeBlock;
  },

  /**
   * trace — 코드 실행 과정을 단계별로 추적하는 퀴즈
   * 형태 A (lesson8/9): questions[].code + steps[].label/question/choices
   * 형태 B (lesson11):  exercise.code + questions[].question/options/correct
   */
  _renderTraceExercise(wrapper, exercise) {
    const questions = exercise.questions || [];
    // 형태 판별: 첫 question에 steps가 있으면 A, options가 있으면 B
    const isStepType = questions[0] && questions[0].steps;

    if (isStepType) {
      this._renderTraceStepExercise(wrapper, exercise);
    } else {
      this._renderTraceMCExercise(wrapper, exercise);
    }
  },

  /**
   * trace 형태 A — 순차 스텝형 (lesson8/9)
   */
  _renderTraceStepExercise(wrapper, exercise) {
    const questions = exercise.questions;
    let questionIdx = 0;

    // 전체 진행률
    const progressBar = document.createElement('div');
    progressBar.className = 'predict-progress';
    progressBar.innerHTML = `
      <span class="predict-progress__text">문제 1 / ${questions.length}</span>
      <div class="predict-progress__bar">
        <div class="predict-progress__fill" style="width: 0%"></div>
      </div>
    `;
    wrapper.appendChild(progressBar);

    // 카드 영역
    const card = document.createElement('div');
    card.className = 'trace-card';
    wrapper.appendChild(card);

    // 피드백
    const feedback = document.createElement('div');
    feedback.className = 'predict-quiz__feedback';
    wrapper.appendChild(feedback);

    const renderTraceQuestion = (qIdx) => {
      const q = questions[qIdx];
      card.innerHTML = '';
      feedback.textContent = '';
      feedback.className = 'predict-quiz__feedback';

      // 코드 블록
      const codeBlock = this._buildCodeBlock(q.code, 'trace.py');
      card.appendChild(codeBlock);

      // 설명
      if (q.description) {
        const desc = document.createElement('div');
        desc.className = 'trace-card__description';
        desc.textContent = q.description;
        card.appendChild(desc);
      }

      // 스텝 순차 퀴즈
      let stepIdx = 0;
      const stepArea = document.createElement('div');
      stepArea.className = 'trace-steps';
      card.appendChild(stepArea);

      const renderStep = (sIdx) => {
        const step = q.steps[sIdx];
        stepArea.innerHTML = '';

        const label = document.createElement('div');
        label.className = 'trace-step__label';
        label.textContent = step.label;
        stepArea.appendChild(label);

        const question = document.createElement('div');
        question.className = 'predict-quiz__question';
        question.textContent = step.question;
        stepArea.appendChild(question);

        const choicesEl = document.createElement('div');
        choicesEl.className = 'predict-quiz__choices';

        const shuffled = [...step.choices].sort(() => Math.random() - 0.5);
        shuffled.forEach(choice => {
          const btn = document.createElement('button');
          btn.className = 'predict-card__btn';
          btn.textContent = choice.text;

          btn.addEventListener('click', () => {
            if (btn.dataset.disabled) return;
            choicesEl.querySelectorAll('.predict-card__btn').forEach(b => { b.dataset.disabled = 'true'; });

            if (choice.correct) {
              btn.classList.add('predict-card__btn--correct');
              feedback.className = 'predict-quiz__feedback predict-quiz__feedback--correct';
              feedback.textContent = choice.feedback || '정답!';

              setTimeout(() => {
                if (sIdx + 1 < q.steps.length) {
                  stepIdx = sIdx + 1;
                  feedback.textContent = '';
                  feedback.className = 'predict-quiz__feedback';
                  renderStep(stepIdx);
                } else if (qIdx + 1 < questions.length) {
                  questionIdx = qIdx + 1;
                  const fill = progressBar.querySelector('.predict-progress__fill');
                  const text = progressBar.querySelector('.predict-progress__text');
                  fill.style.width = `${((questionIdx) / questions.length) * 100}%`;
                  text.textContent = `문제 ${questionIdx + 1} / ${questions.length}`;
                  renderTraceQuestion(questionIdx);
                } else {
                  const fill = progressBar.querySelector('.predict-progress__fill');
                  fill.style.width = '100%';
                  card.innerHTML = '';
                  this._showExerciseSuccess(wrapper, exercise.successMessage || q.successMessage || '완벽한 추적!');
                }
              }, 1200);
            } else {
              btn.classList.add('predict-card__btn--wrong');
              feedback.className = 'predict-quiz__feedback predict-quiz__feedback--wrong';
              feedback.textContent = choice.feedback || '다시 생각해봐!';

              setTimeout(() => {
                btn.classList.remove('predict-card__btn--wrong');
                feedback.textContent = '';
                feedback.className = 'predict-quiz__feedback';
                choicesEl.querySelectorAll('.predict-card__btn').forEach(b => { delete b.dataset.disabled; });
              }, 1000);
            }
          });
          choicesEl.appendChild(btn);
        });
        stepArea.appendChild(choicesEl);
      };

      renderStep(0);
    };

    renderTraceQuestion(0);

    if (exercise.hintMessage) {
      const hint = document.createElement('div');
      hint.className = 'lesson-practice__hint';
      hint.innerHTML = `💡 ${exercise.hintMessage}`;
      wrapper.appendChild(hint);
    }
  },

  /**
   * trace 형태 B — multipleChoice형 (lesson11)
   * exercise.code + questions[].question/options/correct(index)
   */
  _renderTraceMCExercise(wrapper, exercise) {
    const questions = exercise.questions;
    let currentIdx = 0;

    // 코드 블록 (exercise 레벨)
    if (exercise.code) {
      const codeBlock = this._buildCodeBlock(exercise.code, 'trace.py');
      wrapper.appendChild(codeBlock);
    }

    // 퀴즈 카드
    const card = document.createElement('div');
    card.className = 'predict-quiz';
    wrapper.appendChild(card);

    // 피드백
    const feedback = document.createElement('div');
    feedback.className = 'predict-quiz__feedback';
    wrapper.appendChild(feedback);

    const renderQuestion = (idx) => {
      const q = questions[idx];
      card.innerHTML = '';
      feedback.textContent = '';
      feedback.className = 'predict-quiz__feedback';

      const questionEl = document.createElement('div');
      questionEl.className = 'predict-quiz__question';
      questionEl.textContent = q.question;
      card.appendChild(questionEl);

      const choicesEl = document.createElement('div');
      choicesEl.className = 'predict-quiz__choices';

      q.options.forEach((option, optIdx) => {
        const btn = document.createElement('button');
        btn.className = 'predict-card__btn';
        btn.textContent = option;

        btn.addEventListener('click', () => {
          if (btn.dataset.disabled) return;
          choicesEl.querySelectorAll('.predict-card__btn').forEach(b => { b.dataset.disabled = 'true'; });

          if (optIdx === q.correct) {
            btn.classList.add('predict-card__btn--correct');
            feedback.className = 'predict-quiz__feedback predict-quiz__feedback--correct';
            feedback.textContent = q.explanation || '정답!';

            setTimeout(() => {
              if (idx + 1 < questions.length) {
                currentIdx = idx + 1;
                renderQuestion(currentIdx);
              } else {
                card.innerHTML = '';
                this._showExerciseSuccess(wrapper, exercise.successMessage || exercise.callout || '완벽한 추적!');
              }
            }, 1500);
          } else {
            btn.classList.add('predict-card__btn--wrong');
            feedback.className = 'predict-quiz__feedback predict-quiz__feedback--wrong';
            feedback.textContent = '다시 생각해봐!';

            setTimeout(() => {
              btn.classList.remove('predict-card__btn--wrong');
              feedback.textContent = '';
              feedback.className = 'predict-quiz__feedback';
              choicesEl.querySelectorAll('.predict-card__btn').forEach(b => { delete b.dataset.disabled; });
            }, 1000);
          }
        });
        choicesEl.appendChild(btn);
      });

      card.appendChild(choicesEl);
    };

    renderQuestion(0);
  },

  /**
   * debug — 코드에서 논리 버그를 찾는 객관식 퀴즈
   * 데이터: code, questions[].question/options/correct/explanation
   */
  _renderDebugExercise(wrapper, exercise) {
    const questions = exercise.questions || [];
    let currentIdx = 0;

    // 코드 블록
    const codeBlock = this._buildCodeBlock(exercise.brokenCode || exercise.code, 'buggy.py');
    wrapper.appendChild(codeBlock);

    // 퀴즈 카드
    const card = document.createElement('div');
    card.className = 'predict-quiz';
    wrapper.appendChild(card);

    // 피드백
    const feedback = document.createElement('div');
    feedback.className = 'predict-quiz__feedback';
    wrapper.appendChild(feedback);

    const renderQuestion = (idx) => {
      const q = questions[idx];
      card.innerHTML = '';
      feedback.textContent = '';
      feedback.className = 'predict-quiz__feedback';

      // 질문
      const questionEl = document.createElement('div');
      questionEl.className = 'predict-quiz__question';
      questionEl.textContent = q.question;
      card.appendChild(questionEl);

      // 선택지
      const choicesEl = document.createElement('div');
      choicesEl.className = 'predict-quiz__choices';

      q.options.forEach((option, optIdx) => {
        const btn = document.createElement('button');
        btn.className = 'predict-card__btn';
        btn.textContent = option;

        btn.addEventListener('click', () => {
          if (btn.dataset.disabled) return;
          choicesEl.querySelectorAll('.predict-card__btn').forEach(b => { b.dataset.disabled = 'true'; });

          if (optIdx === q.correct) {
            btn.classList.add('predict-card__btn--correct');
            feedback.className = 'predict-quiz__feedback predict-quiz__feedback--correct';
            feedback.textContent = q.explanation || '정답!';

            setTimeout(() => {
              if (idx + 1 < questions.length) {
                currentIdx = idx + 1;
                renderQuestion(currentIdx);
              } else {
                card.innerHTML = '';
                this._showExerciseSuccess(wrapper, exercise.successMessage || '버그를 찾아냈어!');
              }
            }, 1500);
          } else {
            btn.classList.add('predict-card__btn--wrong');
            feedback.className = 'predict-quiz__feedback predict-quiz__feedback--wrong';
            feedback.textContent = '다시 생각해봐!';

            setTimeout(() => {
              btn.classList.remove('predict-card__btn--wrong');
              feedback.textContent = '';
              feedback.className = 'predict-quiz__feedback';
              choicesEl.querySelectorAll('.predict-card__btn').forEach(b => { delete b.dataset.disabled; });
            }, 1000);
          }
        });
        choicesEl.appendChild(btn);
      });

      card.appendChild(choicesEl);
    };

    renderQuestion(0);
  },

  /**
   * 코드 수정형 연습 (특정 줄만 수정 가능)
   */
  _renderApplyingExercise(wrapper, exercise) {
    CodeApplying.render(wrapper, exercise, () => {
      this._showExerciseSuccess(wrapper, exercise.successMessage || '코드를 제대로 수정했어!');
    });
  },

  /**
   * 연습 성공 표시
   */
  _showExerciseSuccess(wrapper, message) {
    wrapper.dataset.solved = 'true';

    const successEl = document.createElement('div');
    successEl.className = 'lesson-practice__success';
    successEl.innerHTML = `<span class="lesson-practice__success-icon">✓</span> ${message}`;
    wrapper.appendChild(successEl);

    // confetti + 성공 사운드!
    Confetti.burst({ target: wrapper, count: 25, duration: 1000 });
    SoundManager.success();

    // 완료 버튼 활성화 효과
    const nextBtn = document.getElementById('lesson-next-btn');
    if (nextBtn) {
      nextBtn.classList.add('lesson-view__btn--glow');
    }
  },

  /**
   * 인터랙티브 컴포넌트 정리 (외부에서 화면 전환 시 호출 가능)
   */
  destroyInteractiveComponents() {
    this._destroyInteractiveComponents();
  },

  // --- 콜백 등록 ---
  onStartLesson(cb) { this._onStartLesson = cb; },
  onBackToList(cb) { this._onBackToList = cb; },
  onOpenCodex(cb) { this._onOpenCodex = cb; },
};

export default LessonUI;
