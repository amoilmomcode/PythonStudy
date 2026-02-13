/**
 * Codex — 코드 도감 데이터 + 관리
 *
 * 배운 키워드/문법이 카드 형태로 등록되는 코드 도감.
 * 레슨 완료 시 해당 레슨의 키워드가 자동 해금된다.
 *
 * ## API
 *   init()                       — localStorage에서 해금 상태 복원
 *   unlockByLesson(lessonId)     — 레슨 ID에 해당하는 키워드 전부 해금
 *   isUnlocked(keywordId)        — 특정 키워드가 해금되었는지
 *   getAll()                     — 전체 키워드 목록 (해금 여부 포함)
 *   getUnlockedCount()           — 해금된 키워드 수
 *   getTotalCount()              — 전체 키워드 수
 *   getByLesson(lessonId)        — 특정 레슨의 키워드만
 *   getByCategory(category)      — 카테고리별 필터
 */

const STORAGE_KEY = 'codeEscape_codex';

// ============================================
// 도감 엔트리 데이터 — 레슨별 키워드
// ============================================
const CODEX_ENTRIES = [
  // --- 레슨 1: Object ---
  {
    id: 'object',
    lessonId: 1,
    category: 'concept',
    keyword: 'Object',
    english: '사물, 물체',
    meaning: '세계의 모든 것은 object야. 특징(attribute)과 행동(method)을 가지고 있어.',
    example: '자전거, 커피, 문... 전부 object!',
  },
  {
    id: 'attribute',
    lessonId: 1,
    category: 'concept',
    keyword: 'Attribute',
    english: '속성, 특징',
    meaning: 'object가 가진 특징이야. "이건 어떻게 생겼어?"에 대한 대답.',
    example: '자전거.color = "빨간색"',
  },
  {
    id: 'method',
    lessonId: 1,
    category: 'concept',
    keyword: 'Method',
    english: '방법, 행동',
    meaning: 'object가 할 수 있는 행동이야. "이건 뭘 할 수 있어?"에 대한 대답.',
    example: '자전거.ride() → 달린다!',
  },

  // --- 레슨 2: Data Type ---
  {
    id: 'int',
    lessonId: 2,
    category: 'type',
    keyword: 'int',
    english: 'integer, 정수',
    meaning: '따옴표 없는 숫자. 나이, 개수 같은 것들.',
    example: 'age = 25',
  },
  {
    id: 'str',
    lessonId: 2,
    category: 'type',
    keyword: 'str',
    english: 'string, 문자열',
    meaning: '따옴표로 감싼 글자. 이름, 색깔 같은 것들.',
    example: 'name = "Kim"',
  },
  {
    id: 'bool',
    lessonId: 2,
    category: 'type',
    keyword: 'bool',
    english: 'boolean, 참/거짓',
    meaning: 'True 아니면 False. "맞아 / 아니야"만 있는 세계.',
    example: 'is_student = True',
  },
  {
    id: 'float',
    lessonId: 2,
    category: 'type',
    keyword: 'float',
    english: 'floating point, 소수',
    meaning: '소수점이 있는 숫자. 키, 온도 같은 것들.',
    example: 'height = 175.5',
  },

  // --- 레슨 3: Vocab ---
  {
    id: 'print',
    lessonId: 3,
    category: 'keyword',
    keyword: 'print',
    english: '출력하다',
    meaning: '세계가 나에게 말하는 통로. 세계의 상태를 보여줘!',
    example: 'print("Hello!")',
  },
  {
    id: 'input',
    lessonId: 3,
    category: 'function',
    keyword: 'input',
    english: '입력받다',
    meaning: '내가 세계에 말하는 통로. 세계에 값을 전달해!',
    example: 'name = input("이름이 뭐야?")',
  },
  {
    id: 'if',
    lessonId: 3,
    category: 'keyword',
    keyword: 'if',
    english: '만약 ~라면',
    meaning: '조건을 확인해. "만약 이거면 이렇게 해"라는 뜻이야.',
    example: 'if age >= 18:',
  },
  {
    id: 'else',
    lessonId: 3,
    category: 'keyword',
    keyword: 'else',
    english: '그렇지 않으면',
    meaning: 'if가 아닌 나머지 경우. "아니면 이렇게 해".',
    example: 'else: print("미성년자")',
  },
  {
    id: 'for',
    lessonId: 3,
    category: 'keyword',
    keyword: 'for',
    english: '~에 대해 각각',
    meaning: '목록의 각 항목에 대해 반복해. 같은 일을 여러 번 자동으로!',
    example: 'for item in menu:',
  },
  {
    id: 'while',
    lessonId: 3,
    category: 'keyword',
    keyword: 'while',
    english: '~하는 동안',
    meaning: '조건이 참인 동안 계속 반복해.',
    example: 'while count < 10:',
  },
  {
    id: 'def',
    lessonId: 3,
    category: 'keyword',
    keyword: 'def',
    english: 'define, 정의하다',
    meaning: '새로운 함수를 만들겠다는 선언. "이런 행동을 정의할게".',
    example: 'def greet(name):',
  },
  {
    id: 'return',
    lessonId: 3,
    category: 'keyword',
    keyword: 'return',
    english: '돌려주다',
    meaning: '함수가 결과를 돌려줄 때 사용해. "답은 이거야!"',
    example: 'return total',
  },
  {
    id: 'class_keyword',
    lessonId: 3,
    category: 'keyword',
    keyword: 'class',
    english: '분류, 설계도',
    meaning: 'object의 설계도를 만드는 키워드. "이런 종류의 사물이 있어".',
    example: 'class Dog:',
  },
  {
    id: 'self',
    lessonId: 3,
    category: 'keyword',
    keyword: 'self',
    english: '자기 자신',
    meaning: '만들어질 object 자기 자신을 가리켜. "나의 이름은~" 할 때 그 "나".',
    example: 'self.name = "멍멍이"',
  },
  {
    id: 'true_false',
    lessonId: 3,
    category: 'keyword',
    keyword: 'True / False',
    english: '참 / 거짓',
    meaning: '네 아니오. 맞다 틀리다. 컴퓨터가 판단하는 기본 단위.',
    example: 'is_open = True',
  },

  // --- 레슨 4: Attribute (변수) ---
  {
    id: 'variable',
    lessonId: 4,
    category: 'concept',
    keyword: '변수 (Variable)',
    english: 'variable, 변수',
    meaning: '값을 저장하는 이름표 붙은 상자. 달걀판의 한 칸이야.',
    example: 'name = "Kim"',
  },
  {
    id: 'assignment',
    lessonId: 4,
    category: 'syntax',
    keyword: '= (할당)',
    english: 'is, ~이다',
    meaning: '오른쪽 값을 왼쪽 이름에 넣어. "name은 Kim이다".',
    example: 'age = 25  # age는 25다',
  },

  // --- 레슨 5: Method (함수) ---
  {
    id: 'function_def',
    lessonId: 5,
    category: 'syntax',
    keyword: 'def 함수이름():',
    english: 'define function',
    meaning: '새 행동을 정의해. 뒤에 오는 코드 블록이 그 행동의 내용.',
    example: 'def make_coffee(sugar=2):',
  },
  {
    id: 'parameter',
    lessonId: 5,
    category: 'concept',
    keyword: 'Parameter',
    english: '매개변수',
    meaning: '함수에 전달하는 재료야. 커피를 만들 때 설탕 몇 스푼 넣을지 같은 거.',
    example: 'def greet(name):  # name이 파라미터',
  },
  {
    id: 'return_value',
    lessonId: 5,
    category: 'concept',
    keyword: 'Return Value',
    english: '반환값, 돌려주는 값',
    meaning: '함수가 일을 끝내고 돌려주는 결과야.',
    example: 'return total  # 결과를 돌려줌',
  },

  // --- 레슨 6: 블랙박스와 Scope ---
  {
    id: 'scope',
    lessonId: 6,
    category: 'concept',
    keyword: 'Scope',
    english: '범위, 영역',
    meaning: '변수가 살 수 있는 영역이야. 상자 안에서 만든 변수는 상자 밖에서 못 봐.',
    example: 'def greet(): name = "Kim"  # name은 함수 안에서만 존재',
  },
  {
    id: 'local_variable',
    lessonId: 6,
    category: 'concept',
    keyword: 'Local Variable',
    english: '지역 변수',
    meaning: '함수 안에서 만든 변수. 함수가 끝나면 사라져. 상자 안의 물건이야.',
    example: 'def add(a, b): result = a + b  # result는 local',
  },
  {
    id: 'global_variable',
    lessonId: 6,
    category: 'concept',
    keyword: 'Global Variable',
    english: '전역 변수',
    meaning: '함수 밖에서 만든 변수. 어디서든 볼 수 있어. 상자 밖의 물건이야.',
    example: 'greeting = "Hello"  # 함수 밖 → global',
  },
  {
    id: 'black_box',
    lessonId: 6,
    category: 'concept',
    keyword: 'Black Box',
    english: '블랙박스',
    meaning: '안이 어떻게 돌아가는지 몰라도 되는 상자. print()도, len()도 전부 블랙박스야.',
    example: 'print("Hello")  # 안에서 뭘 하는지 몰라도 결과만 알면 돼',
  },

  // --- 레슨 7: 조건문 ---
  {
    id: 'if_statement',
    lessonId: 7,
    category: 'syntax',
    keyword: 'if 조건:',
    english: 'if condition:',
    meaning: '"만약 이 조건이 참이면" 아래 코드를 실행해.',
    example: 'if self.locked:',
  },
  {
    id: 'elif_statement',
    lessonId: 7,
    category: 'syntax',
    keyword: 'elif 조건:',
    english: 'else if',
    meaning: '"위의 if가 아니고, 만약 이 조건이면" — 여러 조건을 순서대로 확인.',
    example: 'elif score >= 80:',
  },
  {
    id: 'else_statement',
    lessonId: 7,
    category: 'syntax',
    keyword: 'else:',
    english: 'otherwise',
    meaning: '위의 조건이 전부 아닐 때. "그 외 나머지 경우".',
    example: 'else: print("꽝!")',
  },

  // --- 레슨 8: 리스트 & 딕셔너리 ---
  {
    id: 'list',
    lessonId: 8,
    category: 'type',
    keyword: 'list []',
    english: '리스트, 목록',
    meaning: '순서가 있는 목록. "몇 번째?"로 찾아. 대괄호로 만들어.',
    example: 'menu = ["김치찌개", "된장찌개"]',
  },
  {
    id: 'dict',
    lessonId: 8,
    category: 'type',
    keyword: 'dict {}',
    english: 'dictionary, 사전',
    meaning: '이름표가 붙은 목록. "이름이 뭐?"로 찾아. 중괄호로 만들어.',
    example: 'price = {"김치찌개": 8000}',
  },
  {
    id: 'append',
    lessonId: 8,
    category: 'keyword',
    keyword: 'append()',
    english: '추가하다',
    meaning: '리스트 맨 뒤에 새 항목을 추가하는 method.',
    example: 'menu.append("비빔밥")',
  },
  {
    id: 'index_access',
    lessonId: 8,
    category: 'syntax',
    keyword: '[index]',
    english: 'index access',
    meaning: '리스트에서 몇 번째 항목을 꺼낼 때 사용. 0부터 시작해!',
    example: 'menu[0]  # → "김치찌개"',
  },

  // --- 레슨 9: 반복문 ---
  {
    id: 'for_loop',
    lessonId: 9,
    category: 'syntax',
    keyword: 'for x in 목록:',
    english: 'for each x in list',
    meaning: '목록의 각 항목을 하나씩 꺼내서 반복. 게으르기 위한 자동화!',
    example: 'for item in menu:',
  },
  {
    id: 'while_loop',
    lessonId: 9,
    category: 'syntax',
    keyword: 'while 조건:',
    english: 'while condition is true',
    meaning: '조건이 참인 동안 계속 반복. 언제 끝날지 모를 때 사용.',
    example: 'while hp > 0:',
  },
  {
    id: 'range_func',
    lessonId: 9,
    category: 'keyword',
    keyword: 'range()',
    english: '범위',
    meaning: '숫자 범위를 만들어주는 함수. range(5) = 0, 1, 2, 3, 4.',
    example: 'for i in range(10):',
  },

  // --- 레슨 10: Class ---
  {
    id: 'class_def',
    lessonId: 10,
    category: 'syntax',
    keyword: 'class 이름:',
    english: 'class definition',
    meaning: 'object의 설계도를 정의해. attribute + method를 하나로 묶는 틀.',
    example: 'class Door:',
  },
  {
    id: 'init_method',
    lessonId: 10,
    category: 'syntax',
    keyword: '__init__(self)',
    english: 'initialize, 초기화',
    meaning: 'object가 처음 만들어질 때 실행되는 함수. "태어날 때 이렇게 설정해".',
    example: 'def __init__(self):',
  },
  {
    id: 'self_keyword',
    lessonId: 10,
    category: 'keyword',
    keyword: 'self',
    english: '자기 자신',
    meaning: 'class 안에서 "나 자신"을 가리키는 키워드. self.name = 나의 이름.',
    example: 'self.color = "brown"',
  },
];

// ============================================
// 카테고리 라벨
// ============================================
const CATEGORY_LABELS = {
  concept: '개념',
  type: '데이터 타입',
  keyword: '키워드',
  syntax: '문법',
};

const CATEGORY_ICONS = {
  concept: '💡',
  type: '🏷️',
  keyword: '🔑',
  syntax: '📝',
};

// ============================================
// Codex 모듈
// ============================================
const Codex = {
  _unlocked: new Set(), // 해금된 keyword id 집합

  init() {
    this._loadState();
  },

  /**
   * 특정 레슨의 키워드 전부 해금
   */
  unlockByLesson(lessonId) {
    const entries = CODEX_ENTRIES.filter(e => e.lessonId === lessonId);
    let newUnlocks = 0;
    entries.forEach(e => {
      if (!this._unlocked.has(e.id)) {
        this._unlocked.add(e.id);
        newUnlocks++;
      }
    });
    this._saveState();
    return newUnlocks;
  },

  /**
   * 특정 키워드가 해금되었는지
   */
  isUnlocked(keywordId) {
    return this._unlocked.has(keywordId);
  },

  /**
   * 전체 키워드 목록 (해금 여부 포함)
   */
  getAll() {
    return CODEX_ENTRIES.map(entry => ({
      ...entry,
      unlocked: this._unlocked.has(entry.id),
      categoryLabel: CATEGORY_LABELS[entry.category] || entry.category,
      categoryIcon: CATEGORY_ICONS[entry.category] || '📌',
    }));
  },

  /**
   * 특정 레슨의 키워드만
   */
  getByLesson(lessonId) {
    return this.getAll().filter(e => e.lessonId === lessonId);
  },

  /**
   * 카테고리별 필터
   */
  getByCategory(category) {
    return this.getAll().filter(e => e.category === category);
  },

  /**
   * 해금된 키워드 수
   */
  getUnlockedCount() {
    return this._unlocked.size;
  },

  /**
   * 전체 키워드 수
   */
  getTotalCount() {
    return CODEX_ENTRIES.length;
  },

  /**
   * 새로 해금된 키워드 목록 반환 (알림용)
   */
  getNewUnlocks(lessonId) {
    return CODEX_ENTRIES
      .filter(e => e.lessonId === lessonId)
      .map(entry => ({
        ...entry,
        unlocked: this._unlocked.has(entry.id),
        categoryLabel: CATEGORY_LABELS[entry.category] || entry.category,
        categoryIcon: CATEGORY_ICONS[entry.category] || '📌',
      }));
  },

  /**
   * 카테고리 목록
   */
  getCategories() {
    return Object.entries(CATEGORY_LABELS).map(([key, label]) => ({
      key,
      label,
      icon: CATEGORY_ICONS[key],
    }));
  },

  // --- Private ---

  _saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...this._unlocked]));
    } catch (e) {
      console.warn('도감 저장 실패:', e);
    }
  },

  _loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const arr = JSON.parse(saved);
        this._unlocked = new Set(arr);
      }
    } catch (e) {
      console.warn('도감 복원 실패:', e);
      this._unlocked = new Set();
    }
  },
};

export default Codex;
export { CODEX_ENTRIES, CATEGORY_LABELS, CATEGORY_ICONS };
