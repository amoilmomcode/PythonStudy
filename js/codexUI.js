/**
 * CodexUI — 코드 도감 화면 렌더링
 *
 * 배운 키워드를 카드 형태로 보여주고,
 * 미학습 항목은 잠금 상태로 표시한다.
 *
 * 카테고리 필터 탭 + 카드 그리드 구조.
 */

import Codex from './codex.js';
import LessonManager from './lessonManager.js';

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const CodexUI = {
  _container: null,
  _activeFilter: 'all', // 'all' | 카테고리 key
  _onBack: null,

  /**
   * 도감 화면 렌더링
   */
  render(container) {
    this._container = container;
    container.innerHTML = '';

    // 헤더
    const header = document.createElement('div');
    header.className = 'codex__header';

    const progress = LessonManager.getProgress();
    const unlockedCount = Codex.getUnlockedCount();
    const totalCount = Codex.getTotalCount();
    const pct = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

    header.innerHTML = `
      <div class="codex__top-bar">
        <button class="codex__back-btn" id="codex-back-btn" aria-label="레슨 목록으로 돌아가기">← 돌아가기</button>
        <span class="codex__counter" aria-label="수집 진행률">${unlockedCount} / ${totalCount}</span>
      </div>
      <h2 class="codex__title">📜 세계의 법 사전</h2>
      <p class="codex__subtitle">세계를 만드는 법(키워드)이 하나씩 등록돼. 네가 배운 법의 기록이야.</p>
      <div class="codex__progress">
        <div class="codex__progress-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="법 사전 수집률 ${pct}%">
          <div class="codex__progress-fill" style="width: ${pct}%"></div>
        </div>
        <span class="codex__progress-text">수집률 ${pct}%</span>
      </div>
    `;
    container.appendChild(header);

    // 뒤로가기 버튼
    const backBtn = header.querySelector('#codex-back-btn');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        if (this._onBack) this._onBack();
      });
    }

    // 전체 진행률 요약
    const progressSummary = this._renderProgressSummary(progress);
    container.appendChild(progressSummary);

    // 카테고리 필터 탭
    const filterBar = this._renderFilterBar();
    container.appendChild(filterBar);

    // 카드 그리드
    const grid = document.createElement('div');
    grid.className = 'codex__grid';
    grid.id = 'codex-grid';
    grid.setAttribute('role', 'list');
    grid.setAttribute('aria-label', '키워드 카드 목록');
    container.appendChild(grid);

    this._renderCards(grid);
  },

  /**
   * 진행률 요약 (레슨별 상태)
   */
  _renderProgressSummary(progress) {
    const wrapper = document.createElement('div');
    wrapper.className = 'codex__lesson-map';

    const lessons = LessonManager.getLessonIndex();

    lessons.forEach(lesson => {
      const dot = document.createElement('div');
      dot.className = 'codex__lesson-dot';

      if (lesson.completed) {
        dot.classList.add('codex__lesson-dot--completed');
      } else if (progress.lessons[lesson.id]?.currentStep > 0) {
        dot.classList.add('codex__lesson-dot--in-progress');
      } else if (lesson.locked) {
        dot.classList.add('codex__lesson-dot--locked');
      }

      dot.innerHTML = `
        <span class="codex__lesson-dot-num">${lesson.id}</span>
        <span class="codex__lesson-dot-icon">${
          lesson.completed ? '✓' : lesson.locked ? '🔒' : lesson.icon
        }</span>
      `;
      dot.title = `${lesson.id}. ${lesson.title}`;

      wrapper.appendChild(dot);
    });

    return wrapper;
  },

  /**
   * 카테고리 필터 바
   */
  _renderFilterBar() {
    const bar = document.createElement('div');
    bar.className = 'codex__filters';

    const categories = [
      { key: 'all', label: '전체', icon: '📚' },
      ...Codex.getCategories(),
    ];

    categories.forEach(cat => {
      const btn = document.createElement('button');
      btn.className = 'codex__filter-btn';
      if (cat.key === this._activeFilter) {
        btn.classList.add('codex__filter-btn--active');
      }
      btn.textContent = `${cat.icon} ${cat.label}`;
      btn.addEventListener('click', () => {
        this._activeFilter = cat.key;
        // 필터 버튼 상태 갱신
        bar.querySelectorAll('.codex__filter-btn').forEach(b =>
          b.classList.remove('codex__filter-btn--active')
        );
        btn.classList.add('codex__filter-btn--active');
        // 카드 갱신
        const grid = document.getElementById('codex-grid');
        if (grid) this._renderCards(grid);
      });
      bar.appendChild(btn);
    });

    return bar;
  },

  /**
   * 카드 그리드 렌더링
   */
  _renderCards(grid) {
    grid.innerHTML = '';

    let entries = this._activeFilter === 'all'
      ? Codex.getAll()
      : Codex.getByCategory(this._activeFilter);

    if (entries.length === 0) {
      grid.innerHTML = '<div class="codex__empty">이 카테고리는 아직 비어있어!</div>';
      return;
    }

    entries.forEach((entry, idx) => {
      const card = this._createCard(entry, idx);
      grid.appendChild(card);
    });
  },

  /**
   * 도감 카드 한 장 생성
   */
  _createCard(entry, index) {
    const card = document.createElement('div');
    card.className = 'codex-card';
    card.style.animationDelay = `${index * 0.04}s`;

    if (entry.unlocked) {
      card.classList.add('codex-card--unlocked');
      card.innerHTML = `
        <div class="codex-card__header">
          <span class="codex-card__category">${escapeHtml(entry.categoryIcon)} ${escapeHtml(entry.categoryLabel)}</span>
          <span class="codex-card__lesson">L${escapeHtml(entry.lessonId)}</span>
        </div>
        <div class="codex-card__keyword">${escapeHtml(entry.keyword)}</div>
        <div class="codex-card__english">${escapeHtml(entry.english)}</div>
        <div class="codex-card__meaning">${escapeHtml(entry.meaning)}</div>
        <div class="codex-card__example">
          <code>${escapeHtml(entry.example)}</code>
        </div>
      `;
    } else {
      card.classList.add('codex-card--locked');
      card.innerHTML = `
        <div class="codex-card__header">
          <span class="codex-card__category">${escapeHtml(entry.categoryIcon)} ${escapeHtml(entry.categoryLabel)}</span>
          <span class="codex-card__lesson">L${escapeHtml(entry.lessonId)}</span>
        </div>
        <div class="codex-card__locked-icon">🔒</div>
        <div class="codex-card__locked-text">레슨 ${escapeHtml(entry.lessonId)} 여정 완료 시 해금</div>
      `;
    }

    return card;
  },

  /**
   * 새 키워드 해금 알림 오버레이
   */
  showUnlockNotification(container, lessonId) {
    const newEntries = Codex.getNewUnlocks(lessonId);
    if (newEntries.length === 0) return;

    const overlay = document.createElement('div');
    overlay.className = 'codex-unlock-overlay';
    overlay.innerHTML = `
      <div class="codex-unlock-overlay__content">
        <div class="codex-unlock-overlay__icon">📜</div>
        <h3 class="codex-unlock-overlay__title">새로운 법 발견!</h3>
        <p class="codex-unlock-overlay__subtitle">${newEntries.length}개의 새로운 법이 사전에 기록됐어</p>
        <div class="codex-unlock-overlay__items">
          ${newEntries.map(e => `
            <div class="codex-unlock-overlay__item">
              <span class="codex-unlock-overlay__item-icon">${escapeHtml(e.categoryIcon)}</span>
              <span class="codex-unlock-overlay__item-keyword">${escapeHtml(e.keyword)}</span>
            </div>
          `).join('')}
        </div>
        <button class="codex-unlock-overlay__btn exec-btn exec-btn--accent" id="codex-unlock-close">확인!</button>
      </div>
    `;

    container.appendChild(overlay);

    // 등장 애니메이션
    requestAnimationFrame(() => {
      overlay.classList.add('codex-unlock-overlay--visible');
    });

    // 닫기
    const closeBtn = overlay.querySelector('#codex-unlock-close');
    closeBtn.addEventListener('click', () => {
      overlay.classList.remove('codex-unlock-overlay--visible');
      setTimeout(() => overlay.remove(), 400);
    });
  },

  // --- 콜백 등록 ---
  onBack(cb) { this._onBack = cb; },
};

export default CodexUI;
