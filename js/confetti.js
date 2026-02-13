/**
 * Confetti — 정답/성공 시 파티클 효과
 *
 * 가볍게 캔버스 없이 DOM 파티클로 구현.
 * 성능 위해 파티클 수 제한 + requestAnimationFrame 사용.
 */

const COLORS = ['#22d3ee', '#4ade80', '#fbbf24', '#c084fc', '#f87171', '#fb923c'];
const SHAPES = ['●', '■', '◆', '★', '▲'];

const Confetti = {
  /**
   * 지정 위치(또는 화면 중앙)에서 confetti를 터뜨린다
   * @param {object} options
   * @param {HTMLElement} [options.target] - 기준 엘리먼트 (없으면 화면 중앙)
   * @param {number} [options.count=30] - 파티클 수
   * @param {number} [options.duration=1200] - 지속 시간(ms)
   * @param {boolean} [options.spread=false] - 넓게 퍼지는 모드
   */
  burst({ target, count = 30, duration = 1200, spread = false } = {}) {
    const container = document.createElement('div');
    container.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden';
    document.body.appendChild(container);

    // 기준점 계산
    let cx, cy;
    if (target) {
      const rect = target.getBoundingClientRect();
      cx = rect.left + rect.width / 2;
      cy = rect.top + rect.height / 2;
    } else {
      cx = window.innerWidth / 2;
      cy = window.innerHeight / 2;
    }

    const particles = [];

    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      const color = COLORS[Math.floor(Math.random() * COLORS.length)];
      const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
      const size = 8 + Math.random() * 10;

      el.textContent = shape;
      el.style.cssText = `
        position:absolute;
        left:${cx}px;
        top:${cy}px;
        font-size:${size}px;
        color:${color};
        pointer-events:none;
        will-change:transform,opacity;
        text-shadow: 0 0 6px ${color};
      `;
      container.appendChild(el);

      // 물리 속성
      const angle = spread
        ? Math.random() * Math.PI * 2
        : -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.2;
      const velocity = spread ? 3 + Math.random() * 6 : 4 + Math.random() * 8;
      const spin = (Math.random() - 0.5) * 15;

      particles.push({
        el,
        x: 0,
        y: 0,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        spin,
        rotation: Math.random() * 360,
        opacity: 1,
        gravity: 0.12 + Math.random() * 0.08,
        friction: 0.98,
      });
    }

    const startTime = performance.now();

    const animate = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);

      particles.forEach(p => {
        p.vx *= p.friction;
        p.vy *= p.friction;
        p.vy += p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.spin;
        p.opacity = 1 - Math.pow(progress, 0.6);

        p.el.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${p.rotation}deg)`;
        p.el.style.opacity = p.opacity;
      });

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        container.remove();
      }
    };

    requestAnimationFrame(animate);
  },

  /**
   * 화면 상단에서 떨어지는 confetti rain (레슨 완료용)
   * @param {object} options
   * @param {number} [options.count=50] - 파티클 수
   * @param {number} [options.duration=2500] - 지속 시간
   */
  rain({ count = 50, duration = 2500 } = {}) {
    const container = document.createElement('div');
    container.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden';
    document.body.appendChild(container);

    const particles = [];

    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      const color = COLORS[Math.floor(Math.random() * COLORS.length)];
      const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
      const size = 8 + Math.random() * 12;
      const startX = Math.random() * window.innerWidth;
      const delay = Math.random() * 600;

      el.textContent = shape;
      el.style.cssText = `
        position:absolute;
        left:${startX}px;
        top:-20px;
        font-size:${size}px;
        color:${color};
        pointer-events:none;
        will-change:transform,opacity;
        opacity:0;
        text-shadow: 0 0 6px ${color};
      `;
      container.appendChild(el);

      particles.push({
        el,
        x: 0,
        y: 0,
        vx: (Math.random() - 0.5) * 2,
        vy: 1.5 + Math.random() * 3,
        spin: (Math.random() - 0.5) * 8,
        rotation: Math.random() * 360,
        delay,
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: 0.03 + Math.random() * 0.03,
      });
    }

    const startTime = performance.now();

    const animate = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);

      particles.forEach(p => {
        const t = elapsed - p.delay;
        if (t < 0) return;

        p.y += p.vy;
        p.x += Math.sin(p.wobble) * 1.5;
        p.wobble += p.wobbleSpeed;
        p.rotation += p.spin;

        const fadeOut = progress > 0.7 ? 1 - (progress - 0.7) / 0.3 : 1;
        p.el.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${p.rotation}deg)`;
        p.el.style.opacity = fadeOut;
      });

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        container.remove();
      }
    };

    requestAnimationFrame(animate);
  },
};

export default Confetti;
