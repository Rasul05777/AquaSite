import { mountSplashWater } from './splash-water.js?v=9f2f6184e4ac';
import { logoArtwork, lightTrails } from './splash-logo-paths.js?v=08e67963f340';

let gsapReady;

function loadGsap() {
  gsapReady ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/gsap.min.js?v=9d9e0d0b8a88', import.meta.url).href;
    script.onload = () => window.gsap ? resolve(window.gsap) : reject(new Error('GSAP unavailable'));
    script.onerror = reject;
    document.head.append(script);
  });
  return gsapReady;
}

export class SplashScreen {
  constructor(root, reducedMotion) {
    this.root = root;
    this.reducedMotion = reducedMotion;
    this.lightweight = (navigator.hardwareConcurrency || 8) <= 4
      || (navigator.deviceMemory || 8) <= 4
      || navigator.connection?.saveData === true;
  }

  async play() {
    const water = document.createElement('div');
    water.className = 'splash-water';
    this.root.prepend(water);
    const texture = new Image();
    texture.src = '/images/splash-water-surface.webp';
    const [gsap] = await Promise.all([
      loadGsap(), texture.decode().catch(() => null)
    ]);
    if (!this.root.isConnected || this.reducedMotion.matches || document.hidden) {
      this.root.remove();
      return;
    }

    const stage = document.createElement('div');
    stage.className = 'splash-stage';
    stage.innerHTML = `
      <svg class="splash-logo" viewBox="0 0 634 354" aria-hidden="true">
        ${logoArtwork}
      </svg>
      <svg class="splash-trails" viewBox="0 0 634 354" fill="none" aria-hidden="true">
        ${lightTrails.map((path, index) => `<path class="splash-trail splash-trail-${index}" d="${path}" pathLength="1"/>`).join('')}
      </svg>`;
    this.root.append(stage);

    const surface = !this.lightweight && texture.naturalWidth ? mountSplashWater(water, texture) : null;
    const clock = { time: 0 };
    const logo = stage.querySelector('.splash-logo');
    const trails = stage.querySelector('.splash-trails');
    const strands = trails.querySelectorAll('path');

    surface?.draw(0);
    return new Promise((resolve) => {
      const timeline = gsap.timeline({ paused: true, onComplete: finish });
      const stop = new AbortController();
      const options = { signal: stop.signal };
      const deadline = setTimeout(finish, 3400);
      const root = this.root;

      function finish() {
        clearTimeout(deadline);
        stop.abort();
        timeline.kill();
        surface?.destroy();
        root.remove();
        resolve();
      }

      this.reducedMotion.addEventListener('change', finish, options);
      document.addEventListener('visibilitychange', finish, options);
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Tab' || event.key === 'Escape') finish();
      }, options);

      if (surface) {
        timeline.to(clock, {
          time: 3, duration: 3, ease: 'none',
          onUpdate: () => surface.draw(clock.time)
        }, 0);
      }

      if (!this.lightweight) {
        timeline
          .to(trails, { opacity: 1, duration: 0.18 }, 0.15)
          .to(strands, { strokeDashoffset: -0.64, duration: 1.56, stagger: 0.035,
            ease: 'sine.inOut' }, 0.14)
          .to(trails, { opacity: 0, duration: 0.32 }, 1.4);
      }

      timeline
        .to(logo, { '--edge': '100%', duration: 1.25, ease: 'sine.inOut' }, 0.25)
        .to(logo, { '--fill': 1, duration: 0.7, ease: 'sine.inOut' }, 0.88)
        .to(logo, { opacity: 0, duration: 0.3, ease: 'sine.inOut' }, 2.19)
        .to(root, { opacity: 0, duration: 0.55, ease: 'sine.inOut' }, 2.45)
        .play();
    });
  }
}
