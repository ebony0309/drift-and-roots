/* 訪客畫面的啟動程式：讀取 content/site-data.js 的內容並顯示。 */
App.start({ mode: 'view', data: JSON.parse(JSON.stringify(window.SITE_DATA || {})) });

/* 圓形發光游標：只在有滑鼠的電腦上啟用，手機與平板維持原樣。 */
(function () {
  if (!window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const glow = document.createElement('div'), dot = document.createElement('div');
  glow.className = 'cur-glow'; dot.className = 'cur-dot';
  glow.setAttribute('aria-hidden', 'true'); dot.setAttribute('aria-hidden', 'true');
  document.body.append(glow, dot);
  document.documentElement.classList.add('has-glow');
  let mx = -100, my = -100, gx = -100, gy = -100, shown = false;
  const HOT = 'a, button, [data-act], .sfig, .slide-img, .cimg, .plain-img, .idx-card, .lbx img, label, input';
  addEventListener('pointermove', e => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    mx = e.clientX; my = e.clientY;
    if (!shown) { gx = mx; gy = my; shown = true; document.documentElement.classList.add('glow-on'); }
    const hot = e.target.closest && e.target.closest(HOT);
    document.documentElement.classList.toggle('glow-hot', !!hot);
  }, { passive: true });
  document.addEventListener('pointerleave', () => { shown = false; document.documentElement.classList.remove('glow-on'); });
  addEventListener('blur', () => { shown = false; document.documentElement.classList.remove('glow-on'); });
  addEventListener('pointerdown', () => document.documentElement.classList.add('glow-down'));
  addEventListener('pointerup', () => document.documentElement.classList.remove('glow-down'));
  (function loop() {
    const k = calm ? 1 : 0.18;
    gx += (mx - gx) * k; gy += (my - gy) * k;
    glow.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;
    dot.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
    requestAnimationFrame(loop);
  })();
})();
