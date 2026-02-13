/**
 * CodePuzzle — 코드 블록 드래그 앤 드롭 퍼즐
 *
 * 코드 블록을 섞어서 보여주고, 드래그(마우스 + 터치)로 올바른 순서에 배치.
 * 함정 블록(trap) 지원, 정답 판별, 성공 캐스케이드 애니메이션.
 *
 * ## 퍼즐 데이터 포맷
 * {
 *   prompt: "이 코드를 올바른 순서로 배치해봐!",
 *   blocks: [
 *     { code: 'name = "Kim"', indent: 0 },
 *     { code: 'print(name)',  indent: 0 },
 *   ],
 *   traps: [
 *     { code: 'echo name', indent: 0 },
 *   ],
 *   successMessage: "완벽해! ...",
 *   hintMessage: "print는 출력이야!",
 *   trapMessage: "이건 파이썬 코드가 아니야!",
 * }
 *
 * blocks는 정답 순서대로 정의. 내부에서 shuffle해서 표시.
 * traps는 선택 사항. 포함되면 정답 블록과 섞여서 나옴.
 */

const CodePuzzle = {
  _container: null,
  _dropZone: null,
  _feedbackEl: null,
  _puzzleData: null,
  _onSolve: null,

  // 드래그 상태
  _dragState: null,  // { el, startY, startX, ghostEl, sourceIndex }

  // 이벤트 정리용 AbortController
  _abortController: null,

  /**
   * 퍼즐을 wrapper 안에 렌더링
   * @param {HTMLElement} wrapper - 부모 요소
   * @param {object} puzzleData - 퍼즐 데이터
   * @param {function} onSolve - 풀었을 때 콜백
   */
  render(wrapper, puzzleData, onSolve) {
    // 이전 인스턴스 정리
    this.destroy();

    this._puzzleData = puzzleData;
    this._onSolve = onSolve;
    this._abortController = new AbortController();

    const container = document.createElement('div');
    container.className = 'puzzle-container';
    this._container = container;

    // 안내 텍스트
    const instruction = document.createElement('div');
    instruction.className = 'puzzle-instruction';
    instruction.textContent = '코드 블록을 드래그해서 올바른 순서로 배치해봐!';
    container.appendChild(instruction);

    // 드롭 존
    const dropZone = document.createElement('div');
    dropZone.className = 'puzzle-drop-zone';
    this._dropZone = dropZone;
    container.appendChild(dropZone);

    // 블록들 생성 (정답 + 함정 섞기)
    const allBlocks = this._buildShuffledBlocks(puzzleData);
    allBlocks.forEach(blockData => {
      const el = this._createBlockElement(blockData);
      dropZone.appendChild(el);
    });

    // 제출 버튼 영역
    const submitArea = document.createElement('div');
    submitArea.className = 'puzzle-submit-area';

    const submitBtn = document.createElement('button');
    submitBtn.className = 'puzzle-submit-btn';
    submitBtn.textContent = '정답 확인';
    const signal = this._abortController.signal;
    submitBtn.addEventListener('click', () => this._checkAnswer(), { signal });
    submitArea.appendChild(submitBtn);

    if (puzzleData.hintMessage) {
      const hintBtn = document.createElement('button');
      hintBtn.className = 'puzzle-hint-btn';
      hintBtn.textContent = '힌트';
      hintBtn.addEventListener('click', () => {
        this._showFeedback('hint', puzzleData.hintMessage);
      }, { signal });
      submitArea.appendChild(hintBtn);
    }

    container.appendChild(submitArea);

    // 피드백 영역
    const feedback = document.createElement('div');
    feedback.className = 'puzzle-feedback puzzle-feedback--hidden';
    this._feedbackEl = feedback;
    container.appendChild(feedback);

    wrapper.appendChild(container);
  },

  /**
   * 블록 데이터 섞기
   */
  _buildShuffledBlocks(puzzleData) {
    const correctBlocks = puzzleData.blocks.map((b, i) => ({
      ...b,
      _correctIndex: i,
      _isTrap: false,
    }));

    const trapBlocks = (puzzleData.traps || []).map(b => ({
      ...b,
      _correctIndex: -1,
      _isTrap: true,
    }));

    const all = [...correctBlocks, ...trapBlocks];

    // Fisher-Yates shuffle
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }

    return all;
  },

  /**
   * 블록 DOM 요소 생성
   */
  _createBlockElement(blockData) {
    const el = document.createElement('div');
    el.className = 'puzzle-block';
    if (blockData._isTrap) el.classList.add('puzzle-block--trap');

    el.dataset.correctIndex = blockData._correctIndex;
    el.dataset.isTrap = blockData._isTrap;

    // 인덴트 표시
    const indents = [];
    for (let i = 0; i < (blockData.indent || 0); i++) {
      indents.push('<span class="puzzle-block__indent"></span>');
    }

    el.innerHTML = `
      <span class="puzzle-block__handle">⠿</span>
      ${indents.join('')}
      <span class="puzzle-block__code">${this._escapeHtml(blockData.code)}</span>
    `;

    const signal = this._abortController?.signal;

    // 마우스 드래그
    el.addEventListener('mousedown', (e) => this._onDragStart(e, el), { signal });

    // 터치 드래그
    el.addEventListener('touchstart', (e) => this._onTouchStart(e, el), { passive: false, signal });

    return el;
  },

  // ============================================
  // 마우스 드래그
  // ============================================

  _onDragStart(e, el) {
    if (e.button !== 0) return;
    // 이미 드래그 중이면 무시 (빠른 클릭 중첩 방지)
    if (this._dragState) return;
    e.preventDefault();

    const rect = el.getBoundingClientRect();
    this._dragState = {
      el,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      sourceIndex: this._getBlockIndex(el),
      ghostEl: null,
    };

    el.classList.add('puzzle-block--dragging');

    // 고스트 생성
    this._createGhost(el, e.clientX, e.clientY);

    // 드래그 도중 document 리스너용 AbortController
    const dragAc = new AbortController();
    this._dragState._dragAc = dragAc;

    const onMove = (e) => this._onDragMove(e.clientX, e.clientY);
    const onUp = () => {
      dragAc.abort();
      this._onDragEnd();
    };

    document.addEventListener('mousemove', onMove, { signal: dragAc.signal });
    document.addEventListener('mouseup', onUp, { signal: dragAc.signal });
  },

  // ============================================
  // 터치 드래그
  // ============================================

  _onTouchStart(e, el) {
    if (e.touches.length !== 1) return;
    // 이미 드래그 중이면 무시
    if (this._dragState) return;
    e.preventDefault();

    const touch = e.touches[0];
    const rect = el.getBoundingClientRect();
    this._dragState = {
      el,
      offsetX: touch.clientX - rect.left,
      offsetY: touch.clientY - rect.top,
      sourceIndex: this._getBlockIndex(el),
      ghostEl: null,
    };

    el.classList.add('puzzle-block--dragging');
    this._createGhost(el, touch.clientX, touch.clientY);

    // 터치 드래그용 AbortController
    const dragAc = new AbortController();
    this._dragState._dragAc = dragAc;

    const onMove = (e) => {
      e.preventDefault();
      const t = e.touches[0];
      this._onDragMove(t.clientX, t.clientY);
    };

    const onEnd = () => {
      dragAc.abort();
      this._onDragEnd();
    };

    el.addEventListener('touchmove', onMove, { passive: false, signal: dragAc.signal });
    el.addEventListener('touchend', onEnd, { signal: dragAc.signal });
    el.addEventListener('touchcancel', onEnd, { signal: dragAc.signal });
  },

  // ============================================
  // 공통 드래그 로직
  // ============================================

  _createGhost(el, clientX, clientY) {
    const ghost = el.cloneNode(true);
    ghost.className = 'puzzle-block puzzle-block--ghost';
    ghost.style.width = el.offsetWidth + 'px';
    ghost.style.left = (clientX - this._dragState.offsetX) + 'px';
    ghost.style.top = (clientY - this._dragState.offsetY) + 'px';
    document.body.appendChild(ghost);
    this._dragState.ghostEl = ghost;
  },

  _onDragMove(clientX, clientY) {
    if (!this._dragState) return;

    // 고스트 위치 업데이트
    const ghost = this._dragState.ghostEl;
    if (ghost) {
      ghost.style.left = (clientX - this._dragState.offsetX) + 'px';
      ghost.style.top = (clientY - this._dragState.offsetY) + 'px';
    }

    // 드롭 위치 계산
    const dropZone = this._dropZone;
    const blocks = Array.from(dropZone.querySelectorAll('.puzzle-block:not(.puzzle-block--dragging)'));
    const targetIndex = this._findDropIndex(blocks, clientY);

    // 기존 placeholder 제거
    dropZone.querySelectorAll('.puzzle-placeholder--visible').forEach(p =>
      p.classList.remove('puzzle-placeholder--visible')
    );

    // 드롭 존 하이라이트
    const dzRect = dropZone.getBoundingClientRect();
    const isOver = clientX >= dzRect.left && clientX <= dzRect.right &&
                   clientY >= dzRect.top && clientY <= dzRect.bottom;
    dropZone.classList.toggle('puzzle-drop-zone--over', isOver);

    this._dragState.targetIndex = targetIndex;
  },

  _onDragEnd() {
    if (!this._dragState) return;

    // 드래그용 AbortController 정리
    if (this._dragState._dragAc) {
      this._dragState._dragAc.abort();
    }

    const { el, ghostEl, sourceIndex, targetIndex } = this._dragState;

    // 고스트 제거
    if (ghostEl) ghostEl.remove();

    // 블록 이동
    el.classList.remove('puzzle-block--dragging');
    this._dropZone.classList.remove('puzzle-drop-zone--over');

    if (targetIndex !== undefined && targetIndex !== sourceIndex) {
      this._moveBlock(el, targetIndex);
    }

    // placeholder 정리
    this._dropZone.querySelectorAll('.puzzle-placeholder--visible').forEach(p =>
      p.classList.remove('puzzle-placeholder--visible')
    );

    this._dragState = null;
  },

  /**
   * 블록을 특정 인덱스 위치로 이동
   */
  _moveBlock(el, targetIndex) {
    const blocks = Array.from(this._dropZone.querySelectorAll('.puzzle-block'));
    const currentIndex = blocks.indexOf(el);

    if (currentIndex === targetIndex) return;

    // DOM에서 제거 후 삽입
    el.remove();
    const allBlocks = Array.from(this._dropZone.querySelectorAll('.puzzle-block'));

    if (targetIndex >= allBlocks.length) {
      this._dropZone.appendChild(el);
    } else {
      this._dropZone.insertBefore(el, allBlocks[targetIndex]);
    }
  },

  /**
   * clientY 기준으로 드롭할 인덱스 계산
   */
  _findDropIndex(blocks, clientY) {
    for (let i = 0; i < blocks.length; i++) {
      const rect = blocks[i].getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (clientY < midY) return i;
    }
    return blocks.length;
  },

  /**
   * 블록의 현재 인덱스
   */
  _getBlockIndex(el) {
    const blocks = Array.from(this._dropZone.querySelectorAll('.puzzle-block'));
    return blocks.indexOf(el);
  },

  // ============================================
  // 정답 판별
  // ============================================

  _checkAnswer() {
    const blocks = Array.from(this._dropZone.querySelectorAll('.puzzle-block'));

    // 먼저 함정 블록 체크 — 함정 블록이 배열에 있고 + 정답 블록이 빠진 건 아닌지
    // 현재 배치에서 함정이 아닌 블록만 추출
    const nonTrapBlocks = blocks.filter(b => b.dataset.isTrap === 'false');
    const trapBlocks = blocks.filter(b => b.dataset.isTrap === 'true');
    const expectedCount = this._puzzleData.blocks.length;

    // 기존 상태 클래스 초기화
    blocks.forEach(b => {
      b.classList.remove('puzzle-block--correct', 'puzzle-block--wrong', 'puzzle-block--trap-selected');
    });

    // 현재 순서 = 함정 제외한 블록들의 correctIndex 순서
    const currentOrder = nonTrapBlocks.map(b => parseInt(b.dataset.correctIndex));
    const correctOrder = this._puzzleData.blocks.map((_, i) => i);

    // 순서 비교
    const isCorrect = currentOrder.length === correctOrder.length &&
      currentOrder.every((val, idx) => val === correctOrder[idx]);

    if (isCorrect) {
      // 성공! 캐스케이드 애니메이션
      this._showSuccess(nonTrapBlocks, trapBlocks);
    } else {
      // 오답 — 어디가 틀렸는지 표시
      this._showWrongBlocks(blocks, nonTrapBlocks, correctOrder);
    }
  },

  /**
   * 성공 처리
   */
  _showSuccess(nonTrapBlocks, trapBlocks) {
    // 함정 블록 페이드아웃
    trapBlocks.forEach(b => {
      b.style.transition = 'opacity 0.3s ease, max-height 0.3s ease';
      b.style.opacity = '0';
      b.style.maxHeight = '0';
      b.style.overflow = 'hidden';
      b.style.padding = '0';
      b.style.margin = '0';
      b.style.borderWidth = '0';
      setTimeout(() => b.remove(), 300);
    });

    // 정답 블록 캐스케이드 성공 애니메이션
    nonTrapBlocks.forEach((b, i) => {
      b.classList.add('puzzle-block--correct');
      b.style.animationDelay = `${i * 0.1}s`;
      b.classList.add('puzzle-block--success-anim');

      // 드래그 비활성화
      b.style.cursor = 'default';
      b.style.pointerEvents = 'none';
    });

    const msg = this._puzzleData.successMessage || '완벽해! 코드 순서를 정확히 맞췄어!';
    this._showFeedback('success', msg);

    // 제출 버튼 비활성화
    const btn = this._container.querySelector('.puzzle-submit-btn');
    if (btn) {
      btn.textContent = '정답!';
      btn.disabled = true;
    }

    // 콜백
    if (this._onSolve) {
      setTimeout(() => this._onSolve(), 600);
    }
  },

  /**
   * 오답 표시
   */
  _showWrongBlocks(allBlocks, nonTrapBlocks, correctOrder) {
    // 함정 블록이 끼어있는지 체크
    const trapsInOrder = allBlocks.filter(b => b.dataset.isTrap === 'true');

    if (trapsInOrder.length > 0 && this._puzzleData.trapMessage) {
      // 함정 블록이 있다는 피드백
      trapsInOrder.forEach(b => b.classList.add('puzzle-block--trap-selected'));
      this._showFeedback('trap', this._puzzleData.trapMessage);
      return;
    }

    // 순서가 틀린 블록 찾기
    nonTrapBlocks.forEach((b, idx) => {
      const correctIdx = parseInt(b.dataset.correctIndex);
      if (correctIdx === idx) {
        b.classList.add('puzzle-block--correct');
      } else {
        b.classList.add('puzzle-block--wrong');
      }
    });

    // 맞은 개수 표시
    const correctCount = nonTrapBlocks.filter((b, idx) =>
      parseInt(b.dataset.correctIndex) === idx
    ).length;

    this._showFeedback('error',
      `${correctCount}/${correctOrder.length}개 맞았어. 좀 더 순서를 생각해봐!`
    );
  },

  /**
   * 피드백 표시
   */
  _showFeedback(type, message) {
    if (!this._feedbackEl) return;

    const icons = {
      success: '✓',
      error: '✗',
      trap: '⚠',
      hint: '💡',
    };

    const classes = {
      success: 'puzzle-feedback--success',
      error: 'puzzle-feedback--error',
      trap: 'puzzle-feedback--trap',
      hint: 'puzzle-feedback--trap', // 힌트도 warning 색
    };

    this._feedbackEl.className = `puzzle-feedback ${classes[type] || ''}`;
    const iconEl = document.createElement('span');
    iconEl.className = 'puzzle-feedback__icon';
    iconEl.textContent = icons[type] || '';

    const msgEl = document.createElement('span');
    msgEl.textContent = message;

    this._feedbackEl.textContent = '';
    this._feedbackEl.appendChild(iconEl);
    this._feedbackEl.appendChild(msgEl);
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

    // 진행 중인 드래그 정리
    if (this._dragState) {
      if (this._dragState._dragAc) this._dragState._dragAc.abort();
      if (this._dragState.ghostEl) this._dragState.ghostEl.remove();
      this._dragState = null;
    }

    // DOM 정리
    if (this._container) {
      this._container.remove();
      this._container = null;
    }

    this._dropZone = null;
    this._feedbackEl = null;
    this._puzzleData = null;
    this._onSolve = null;
  },

  /**
   * HTML 이스케이프
   */
  _escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },
};

export default CodePuzzle;
