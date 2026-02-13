/**
 * 실행 따라가기 연습 데이터
 *
 * 기존 step 포맷에 prediction 필드를 추가.
 * prediction이 있는 스텝에서는 예측 질문이 먼저 뜨고,
 * 없는 스텝은 그냥 넘어간다.
 */

const PRACTICE_DATA = {
  filename: 'practice.py',
  code: [
    '# 변수와 반복문 연습',                // 1
    '',                                     // 2
    'name = "Kim"',                         // 3
    'age = 25',                             // 4
    'is_student = True',                    // 5
    '',                                     // 6
    'fruits = ["사과", "바나나", "딸기"]',    // 7
    'count = 0',                            // 8
    '',                                     // 9
    'for fruit in fruits:',                 // 10
    '    count = count + 1',               // 11
    '',                                     // 12
    'print(count)  # 3',                    // 13
  ],
  steps: [
    // 주석 줄 — 예측 없음
    { line: 1, effects: [] },

    // name = "Kim"
    {
      line: 3,
      effects: [
        { action: 'assign', variable: 'name', value: 'Kim', type: 'str' },
      ],
      prediction: {
        question: '이 줄이 실행되면 무슨 일이 일어날까?',
        choices: [
          { text: 'name이라는 변수에 "Kim"이 저장된다', correct: true },
          { text: 'Kim이라는 이름의 함수가 실행된다', correct: false },
          { text: '화면에 Kim이 출력된다', correct: false },
        ],
        explanation: 'name = "Kim"은 name이라는 달걀판 칸에 "Kim"을 넣는 거야. = 는 "~이다"라는 뜻!',
      },
    },

    // age = 25
    {
      line: 4,
      effects: [
        { action: 'assign', variable: 'age', value: 25, type: 'int' },
      ],
      prediction: {
        question: 'age = 25가 실행되면?',
        choices: [
          { text: 'age라는 변수에 25가 저장된다', correct: true },
          { text: 'name의 값이 25로 바뀐다', correct: false },
          { text: '25살인지 확인한다', correct: false },
        ],
        explanation: '새 변수 age가 달걀판에 추가되고, 25라는 숫자(int)가 들어가!',
      },
    },

    // is_student = True
    {
      line: 5,
      effects: [
        { action: 'assign', variable: 'is_student', value: true, type: 'bool' },
      ],
      prediction: {
        question: 'is_student = True가 실행되면?',
        choices: [
          { text: '학생인지 물어보는 질문이 뜬다', correct: false },
          { text: 'is_student라는 변수에 True(참)가 저장된다', correct: true },
          { text: 'name이 "student"로 바뀐다', correct: false },
        ],
        explanation: 'True는 "맞다/참"이라는 뜻이야. is_student = True는 "학생이다 = 맞다"!',
      },
    },

    // fruits = [...]
    {
      line: 7,
      effects: [
        { action: 'assign', variable: 'fruits', value: '["사과", "바나나", "딸기"]', type: 'list' },
      ],
      prediction: {
        question: '이 줄에서 fruits에 뭐가 들어갈까?',
        choices: [
          { text: '사과, 바나나, 딸기가 담긴 리스트', correct: true },
          { text: '"사과"만 들어간다', correct: false },
          { text: '과일 개수 3이 들어간다', correct: false },
        ],
        explanation: '대괄호 [...]는 리스트야! 여러 개를 한 변수에 담을 수 있어.',
      },
    },

    // count = 0
    {
      line: 8,
      effects: [
        { action: 'assign', variable: 'count', value: 0, type: 'int' },
      ],
      prediction: {
        question: 'count = 0이 실행되면?',
        choices: [
          { text: 'count라는 변수에 0이 저장된다', correct: true },
          { text: '모든 변수가 0으로 초기화된다', correct: false },
          { text: '카운트다운이 시작된다', correct: false },
        ],
        explanation: 'count를 0에서 시작시키는 거야. 반복문에서 세는 데 쓸 거거든!',
      },
    },

    // === for문 진입: 1바퀴 ===
    {
      line: 10,
      effects: [
        { action: 'loop_push', loopVar: 'fruit', iterable: ['사과', '바나나', '딸기'], loopType: 'for' },
        { action: 'assign', variable: 'fruit', value: '사과', type: 'str' },
      ],
      prediction: {
        question: 'for fruit in fruits: 가 시작되면, fruit에 뭐가 들어갈까?',
        choices: [
          { text: '리스트의 첫 번째 항목 "사과"', correct: true },
          { text: '리스트 전체 ["사과", "바나나", "딸기"]', correct: false },
          { text: '아무것도 안 들어간다', correct: false },
        ],
        explanation: 'for는 리스트를 하나씩 꺼내! 첫 바퀴니까 첫 번째인 "사과"가 fruit에 들어가.',
      },
    },

    // count = count + 1 (1바퀴)
    {
      line: 11,
      effects: [
        { action: 'assign', variable: 'count', value: 1, type: 'int' },
      ],
      prediction: {
        question: 'count = count + 1이 실행되면 count는?',
        choices: [
          { text: '1이 된다 (0 + 1)', correct: true },
          { text: '그대로 0이다', correct: false },
          { text: '"사과"가 된다', correct: false },
        ],
        explanation: 'count가 0이었으니까 0 + 1 = 1! 반복할 때마다 1씩 늘어나.',
      },
    },

    // === 2바퀴 ===
    {
      line: 10,
      effects: [
        { action: 'loop_next' },
        { action: 'assign', variable: 'fruit', value: '바나나', type: 'str' },
      ],
      prediction: {
        question: '반복문 2바퀴째! fruit에는 뭐가 들어갈까?',
        choices: [
          { text: '두 번째 항목 "바나나"', correct: true },
          { text: '여전히 "사과"', correct: false },
          { text: '세 번째 항목 "딸기"', correct: false },
        ],
        explanation: '2바퀴째니까 두 번째 항목 "바나나"가 fruit에 들어가!',
      },
    },

    // count = count + 1 (2바퀴)
    {
      line: 11,
      effects: [
        { action: 'assign', variable: 'count', value: 2, type: 'int' },
      ],
      prediction: {
        question: '지금 count는 1이야. count = count + 1 하면?',
        choices: [
          { text: '2가 된다 (1 + 1)', correct: true },
          { text: '1 그대로다', correct: false },
          { text: '3이 된다', correct: false },
        ],
        explanation: '1 + 1 = 2! 매 바퀴마다 count가 1씩 늘어나고 있어.',
      },
    },

    // === 3바퀴 ===
    {
      line: 10,
      effects: [
        { action: 'loop_next' },
        { action: 'assign', variable: 'fruit', value: '딸기', type: 'str' },
      ],
      prediction: {
        question: '마지막 바퀴! 지금까지 반복은 몇 번째?',
        choices: [
          { text: '3번째 (마지막!)', correct: true },
          { text: '2번째', correct: false },
          { text: '아직 끝이 아니다, 4번째까지 간다', correct: false },
        ],
        explanation: 'fruits에 항목이 3개니까 총 3바퀴! 이번이 마지막이야.',
      },
    },

    // count = count + 1 (3바퀴)
    {
      line: 11,
      effects: [
        { action: 'assign', variable: 'count', value: 3, type: 'int' },
      ],
      prediction: {
        question: 'count는 2였어. 이번에 count = count + 1 하면?',
        choices: [
          { text: '3이 된다 (2 + 1)', correct: true },
          { text: '0으로 돌아간다', correct: false },
          { text: '2 그대로다', correct: false },
        ],
        explanation: '2 + 1 = 3! 과일이 3개니까 count도 딱 3이 됐어.',
      },
    },

    // 루프 종료 (실제 Python에서는 fruit이 마지막 값으로 남지만, 시각화에서는 정리)
    {
      line: 10,
      effects: [
        { action: 'loop_pop' },
        { action: 'remove', variable: 'fruit' },
      ],
      prediction: {
        question: '반복문이 끝나면 fruit 변수는 어떻게 될까?',
        choices: [
          { text: '달걀판에서 정리된다', correct: true },
          { text: '"딸기"로 남아있다', correct: false },
          { text: '빈 값("")이 된다', correct: false },
        ],
        explanation: 'for문이 끝나면 반복 변수를 달걀판에서 정리해! (참고: 실제 Python에서는 마지막 값 "딸기"가 남아있지만, 여기서는 세계 상태를 깔끔하게 보여주기 위해 정리하는 거야.)',
      },
    },

    // print(count)
    {
      line: 13,
      effects: [],
      prediction: {
        question: 'print(count)를 실행하면 뭐가 출력될까?',
        choices: [
          { text: '3 (과일을 세 번 세었으니까)', correct: true },
          { text: '0 (처음 값 그대로)', correct: false },
          { text: '"딸기" (마지막 과일)', correct: false },
        ],
        explanation: 'count는 반복문에서 3이 됐으니까, print(count)는 3을 출력해!',
      },
    },
  ],
};

export default PRACTICE_DATA;
