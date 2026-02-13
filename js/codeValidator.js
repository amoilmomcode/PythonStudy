/**
 * Code Validator — 패턴 매칭 기반 코드 검증 엔진
 *
 * 사용자가 입력한 코드를 정규식 패턴 매칭으로 검증한다.
 * 실제 파이썬을 실행하는 게 아니라, "형태가 맞는지" 확인하는 방식!
 *
 * ## 검증 데이터 포맷
 * ```json
 * {
 *   "patterns": [
 *     {
 *       "regex": "^\\s*name\\s*=\\s*[\"'].*[\"']\\s*$",
 *       "flags": "m",
 *       "description": "name 변수에 문자열 할당"
 *     }
 *   ],
 *   "alternates": [
 *     ["^name = \"Kim\"$", "^name = 'Kim'$"]
 *   ],
 *   "hints": [
 *     { "check": "name", "message": "name이라는 변수를 만들어봐!" },
 *     { "check": "=", "message": "= 기호로 값을 넣어줘야 해!" },
 *     { "check": "\"|\\'", "message": "글자(문자열)는 따옴표로 감싸야 해!" }
 *   ],
 *   "errorMessages": [
 *     "거의 다 왔는데... 뭔가 살짝 빠진 것 같아.",
 *     "흠, 컴퓨터가 갸우뚱하고 있어. 다시 한번 봐봐!",
 *     "방향은 맞아! 근데 디테일이 좀 아쉬워."
 *   ]
 * }
 * ```
 */

// Portal 스타일 유머 피드백 풀
const HUMOR_MESSAGES = {
  wrong: [
    '거의 다 왔는데... 마침표 하나가 삐졌어.',
    '컴퓨터가 고개를 갸우뚱하고 있어. 뭔가 살짝 다른 것 같아.',
    '좋은 시도야! 근데 컴퓨터는 융통성이 없어서...',
    '방향은 완전 맞아! 디테일만 살짝 다듬어볼까?',
    '이 코드를 받은 컴퓨터의 표정: 🤔',
    '너무 아까워! 진짜 한 끗 차이야.',
    '컴퓨터: "무슨 말인지 거의 알겠는데... 거의."',
    '99%는 맞아. 나머지 1%가 문제긴 하지만.',
  ],
  empty: [
    '아직 아무것도 안 썼어! 일단 뭐라도 써봐.',
    '용감하게 첫 글자를 써봐! 컴퓨터가 기다리고 있어.',
    '빈 칸을 제출하다니... 미니멀리즘을 좋아하는구나.',
    '혹시 투명 잉크로 쓴 거야?',
  ],
  success: [
    '맞아. 컴퓨터가 네 코드를 받아들였어. 감동은 아니고 수용이야.',
    '정답이야. 컴퓨터는 표정이 없지만, 아마 만족했을 거야.',
    '통과. 컴퓨터가 이해했어. 그게 컴퓨터가 할 수 있는 최대한의 칭찬이야.',
    '한 번에 맞췄네. 컴퓨터가 할 말을 잃었어. (원래 말이 없지만)',
    '정확해. 이 세계의 법을 제대로 쓸 줄 아는구나.',
    '맞았어. 파이썬이 고개를 끄덕였어. 비유적으로.',
  ],
};

/**
 * 랜덤 메시지 뽑기
 */
function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * 사용자 코드 전처리
 * - 양쪽 공백 제거
 * - 연속 빈 줄 정리
 * - 마지막 빈 줄 제거
 */
function normalizeCode(code) {
  return code
    .split('\n')
    .map(line => line.trimEnd())    // 각 줄 끝 공백만 제거 (앞 공백은 들여쓰기니까 유지!)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')    // 3줄 이상 빈 줄 → 2줄로
    .trim();
}

/**
 * Python 들여쓰기 구조 검증
 * 블록 구문(if, for, while, def, class, elif, else, try, except, finally, with)
 * 다음 줄에 들여쓰기가 있는지 체크한다.
 *
 * @param {string} code - normalizeCode()를 거친 코드
 * @returns {{ valid: boolean, message?: string }}
 */
function checkIndentation(code) {
  const lines = code.split('\n');
  const blockPattern = /^(\s*)(if\s|elif\s|else\s*:|for\s|while\s|def\s|class\s|try\s*:|except|finally\s*:|with\s).*:\s*$/;

  for (let i = 0; i < lines.length - 1; i++) {
    const match = lines[i].match(blockPattern);
    if (!match) continue;

    const blockIndent = match[1].length;
    // 다음 비어있지 않은 줄을 찾는다
    let nextIdx = i + 1;
    while (nextIdx < lines.length && lines[nextIdx].trim() === '') {
      nextIdx++;
    }
    if (nextIdx >= lines.length) continue;

    const nextIndent = lines[nextIdx].match(/^(\s*)/)[1].length;
    if (nextIndent <= blockIndent) {
      const keyword = match[2].trim().replace(':', '');
      return {
        valid: false,
        message: `"${keyword}" 다음 줄에 들여쓰기가 필요해! (스페이스 4칸)`,
      };
    }
  }

  return { valid: true };
}

const CodeValidator = {
  /**
   * 코드를 검증한다
   *
   * @param {string} userCode - 사용자가 입력한 코드
   * @param {object} validation - 검증 데이터
   * @returns {{ success: boolean, message: string, hint?: string, matchedParts?: string[] }}
   */
  validate(userCode, validation) {
    const code = normalizeCode(userCode);

    // 빈 코드 체크
    if (!code) {
      return {
        success: false,
        message: pickRandom(HUMOR_MESSAGES.empty),
        hint: validation.hints?.[0]?.message || '코드를 입력해봐!',
        matchedParts: [],
      };
    }

    // 들여쓰기 구조 검증 (블록 구문이 있을 때만)
    const indentCheck = checkIndentation(code);

    // 1) alternates(복수 정답) 먼저 체크 — 하나라도 전체 매칭이면 정답!
    if (validation.alternates) {
      for (const altGroup of validation.alternates) {
        for (const altPattern of altGroup) {
          const regex = new RegExp(altPattern, 'm');
          if (regex.test(code)) {
            // 패턴은 맞지만 들여쓰기가 틀리면 실패
            if (!indentCheck.valid) {
              return {
                success: false,
                message: indentCheck.message,
                hint: '들여쓰기(indentation)는 Python에서 문법이야!',
                matchedParts: ['전체 매칭 (들여쓰기 오류)'],
              };
            }
            return {
              success: true,
              message: pickRandom(HUMOR_MESSAGES.success),
              matchedParts: ['전체 매칭'],
            };
          }
        }
      }
    }

    // 2) patterns 전체 매칭 체크
    if (validation.patterns && validation.patterns.length > 0) {
      const allMatched = validation.patterns.every(p => {
        const regex = new RegExp(p.regex, p.flags || 'm');
        return regex.test(code);
      });

      if (allMatched) {
        // 패턴은 맞지만 들여쓰기가 틀리면 실패
        if (!indentCheck.valid) {
          return {
            success: false,
            message: indentCheck.message,
            hint: '들여쓰기(indentation)는 Python에서 문법이야!',
            matchedParts: validation.patterns.map(p => p.description).concat(['들여쓰기 오류']),
          };
        }
        return {
          success: true,
          message: pickRandom(HUMOR_MESSAGES.success),
          matchedParts: validation.patterns.map(p => p.description),
        };
      }
    }

    // 3) 부분 매칭 분석 — 어디까지 맞았는지 힌트 제공
    const matchedParts = [];
    const unmatchedParts = [];

    if (validation.patterns) {
      for (const p of validation.patterns) {
        const regex = new RegExp(p.regex, p.flags || 'm');
        if (regex.test(code)) {
          matchedParts.push(p.description);
        } else {
          unmatchedParts.push(p.description);
        }
      }
    }

    // 4) hints에서 매칭 안 되는 부분의 힌트 찾기
    let hint = '';
    if (validation.hints) {
      for (const h of validation.hints) {
        const checkRegex = new RegExp(h.check, 'i');
        if (!checkRegex.test(code)) {
          hint = h.message;
          break;  // 첫 번째 안 맞는 힌트만 보여줘
        }
      }
    }

    // 힌트가 없으면 unmatched parts에서 생성
    if (!hint && unmatchedParts.length > 0) {
      hint = `아직 안 된 부분: ${unmatchedParts[0]}`;
    }

    // 커스텀 에러 메시지가 있으면 우선
    const errorMsg = validation.errorMessages
      ? pickRandom(validation.errorMessages)
      : pickRandom(HUMOR_MESSAGES.wrong);

    // 부분 매칭 비율에 따라 메시지 조정
    const totalParts = (validation.patterns || []).length;
    const matchRatio = totalParts > 0 ? matchedParts.length / totalParts : 0;

    let message = errorMsg;
    if (matchRatio >= 0.5) {
      message = '거의 다 됐어! ' + message;
    }

    return {
      success: false,
      message,
      hint,
      matchedParts,
    };
  },

};

export default CodeValidator;
