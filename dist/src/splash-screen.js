import { mountSplashWater } from './splash-water.js?v=b0071f7b9df0';
import { logoPaths } from './splash-logo-paths.js?v=275ee62d63ca';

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

const artwork = '/images/aquaspektr-logo-transparent.svg';

export class SplashScreen {
  constructor(root, reducedMotion) {
    this.root = root;
    this.reducedMotion = reducedMotion;
    this.lightweight = (navigator.hardwareConcurrency || 8) <= 4
      || (navigator.deviceMemory || 8) <= 4
      || navigator.connection?.saveData === true;
  }

  async play() {
    const logo = new Image();
    logo.className = 'splash-logo-artwork';
    logo.alt = '';
    logo.src = artwork;
    const [gsap] = await Promise.all([loadGsap(), logo.decode()]);
    if (!this.root.isConnected || this.reducedMotion.matches || document.hidden) {
      this.root.remove();
      return;
    }

    const stage = document.createElement('div');
    stage.className = 'splash-stage';
    if (this.lightweight) stage.classList.add('splash-stage-light');
    stage.innerHTML = `
      <svg class="splash-outline" viewBox="25 0 223 102" fill="none" aria-hidden="true">
        ${logoPaths.map(path => `<path d="${path}" pathLength="1"/>`).join('')}
      </svg>`;
    stage.append(logo);
    this.root.append(stage);

    const water = document.createElement('div');
    water.className = 'splash-water';
    const gleam = document.createElement('div');
    gleam.className = 'splash-gleam';
    if (!this.lightweight) {
      this.root.prepend(water);
      const reflection = document.createElement('div');
      reflection.className = 'splash-reflection';
      reflection.append(gleam);
      stage.append(reflection);
    }

    return new Promise((resolve) => {
      const surface = this.lightweight ? null : mountSplashWater(water);
      const clock = { seconds: 0 };
      surface?.draw(0);
      const timeline = gsap.timeline({ paused: true, onComplete: finish });
      const stop = new AbortController();
      const options = { signal: stop.signal };
      const deadline = setTimeout(finish, 2350);

      function finish() {
        clearTimeout(deadline);
        stop.abort();
        timeline.kill();
        surface?.destroy();
        stage.closest('.splash-screen')?.remove();
        resolve();
      }

      this.reducedMotion.addEventListener('change', finish, options);
      document.addEventListener('visibilitychange', finish, options);
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Tab' || event.key === 'Escape') finish();
      }, options);

      const outline = stage.querySelector('svg');
      if (this.lightweight) {
        timeline.to(outline, { opacity: 1, duration: 0.45 }, 0.3);
      } else {
        timeline
          .to(water, { opacity: 0.86, duration: 0.3 }, 0)
          .to(clock, {
            seconds: 2.2, duration: 2.2, ease: 'none',
            onUpdate: () => surface?.draw(clock.seconds)
          }, 0)
          .set(outline, { opacity: 1 }, 0.3)
          .to(outline.querySelectorAll('path'), {
            strokeDashoffset: 0, duration: 0.48, stagger: { amount: 0.02 }, ease: 'power2.out'
          }, 0.3)
          .fromTo(gleam, { xPercent: -60, opacity: 0.95 }, {
            xPercent: 60, opacity: 0.7, duration: 0.4, ease: 'sine.inOut'
          }, 1.3);
      }

      timeline
        .to(logo, { opacity: 1, duration: 0.5, ease: 'sine.inOut' }, 0.8)
        .to(outline, { opacity: 0, duration: 0.42 }, 0.88)
        .to(this.root, { opacity: 0, duration: 0.5, ease: 'sine.inOut' }, 1.7)
        .play();
    });
  }
}
