(() => {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const control = document.querySelector('#motion-control');
  const menu = document.querySelector('.menu-toggle');
  const nav = document.querySelector('#main-nav');
  let paused = preference.matches;

  function setMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    nav.classList.toggle('is-open', open);
  }

  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') === 'false'));
  nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menu.focus();
    }
  });
  matchMedia('(min-width: 841px)').addEventListener('change', () => setMenu(false));

  function updateMotion() {
    document.documentElement.classList.toggle('motion-off', paused);
    control.textContent = paused ? 'Включить анимацию' : 'Пауза анимации';
    control.setAttribute('aria-pressed', String(paused));
  }

  const section = document.querySelector('.site-mode .hero');
  if (!section) return;

  control.hidden = false;
  control.addEventListener('click', () => {
    paused = !paused;
    updateMotion();
  });
  preference.addEventListener('change', event => {
    paused = event.matches;
    updateMotion();
  });
  updateMotion();

  let onScreen = true;
  new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; }).observe(section);

  document.querySelector('#hero-source').decode().then(() => {
    const scene = section.querySelector('.water-scene');
    const picture = scene.querySelector('img');
    const surface = scene.querySelector('#hero-water');
    const backup = scene.querySelector('#water-fallback');
    const compact = matchMedia('(max-width: 680px)');
    let paint;

    try {
      paint = window.createWaterSurface(surface, picture, compact);
      surface.hidden = false;
    } catch {
      if (!window.KasanieWater) return;
      backup.hidden = false;
      const fallback = window.KasanieWater.create(backup, picture, {
        duration: 8,
        strength: compact.matches ? 6 : 3.8,
        caustics: .12,
        positionX: () => compact.matches ? .88 : .5
      });
      paint = time => fallback.draw(time);
      fallback.ready.catch(() => { backup.hidden = true; });
    }

    const touch = { x: .72, y: .84, time: -10 };
    let time = 0;
    let previous = 0;
    let lastFrame = 0;
    let lastTouch = -1;
    const refresh = () => paint(time, touch);
    new ResizeObserver(refresh).observe(scene);
    refresh();

    function disturb(event) {
      if (paused || time - lastTouch < .42) return;
      const box = scene.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      if (x < .35 || x > 1 || y < 0 || y > 1) return;
      touch.x = x;
      touch.y = y;
      touch.time = time;
      lastTouch = time;
    }

    section.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse' && (event.movementX || event.movementY)) disturb(event);
    }, { passive: true });
    section.addEventListener('pointerdown', event => {
      if (!event.target.closest('a, button')) disturb(event);
    }, { passive: true });

    function animate(now) {
      requestAnimationFrame(animate);
      const delta = previous ? Math.min((now - previous) / 1000, .06) : 0;
      previous = now;
      if (paused || !onScreen || document.hidden) return;
      time += delta;
      if (now - lastFrame < 30) return;
      lastFrame = now;
      refresh();
    }

    requestAnimationFrame(animate);
  }).catch(() => {
    // The original photograph remains visible if it cannot be animated.
    document.querySelector('#hero-water').hidden = true;
    document.querySelector('#water-fallback').hidden = true;
  });
})();
