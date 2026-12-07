import { mountSplashWater } from './splash-water.js?v=9f2f6184e4ac';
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

    const water = document.createElement('div');
    water.className = 'splash-water';
    this.root.prepend(water);
    const texture = new Image();
    texture.src = '/images/splash-water-surface.webp';
    const [gsap] = await Promise.all([
      loadGsap(), logo.decode(), texture.decode().catch(() => null)
    ]);
    if (!this.root.isConnected || this.reducedMotion.matches || document.hidden) {
      this.root.remove();
      return;
    }

    const stage = document.createElement('div');
    stage.className = 'splash-stage';
    stage.innerHTML = `
      <svg class="splash-outline" viewBox="25 0 223 102" fill="none">
        ${logoPaths.map(path => `<path d="${path}"/>`).join('')}
      </svg>
      <div class="splash-fill"></div>
      <svg class="splash-trails" viewBox="25 0 223 102" fill="none">
        <path class="splash-trail-halo"/>
        <path class="splash-trail-front"/>
        <path class="splash-trail-front" opacity=".65"/>
      </svg>`;
    const fill = stage.querySelector('.splash-fill');
    fill.append(logo);
    this.root.append(stage);

    const surface = !this.lightweight && texture.naturalWidth ? mountSplashWater(water, texture) : null;
    const flow = { time: 0, front: 24 };
    const outline = stage.querySelector('.splash-outline');
    const trails = stage.querySelector('.splash-trails');
    const strands = Array.from(trails.children);

    // Three strands of a single flow curl around the emblem and cross both lines of type.
    function drawTrails() {
      for (const [index, path] of strands.entries()) {
        const points = [];
        for (let step = 0; step <= 20; step++) {
          const fraction = step / 20;
          const x = flow.front - (1 - fraction) * 62;
          const phase = x * 0.107 - flow.time * 2.15 + index * 0.24;
          const y = 52 + Math.sin(phase) * (31 - 7 * fraction)
            + Math.sin(phase * 2.1) * 3 + index * 1.15;
          points.push(`${step === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
        }
        path.setAttribute('d', points.join(' '));
      }
    }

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

      if (!this.lightweight) {
        timeline
          .to(flow, { time: 3, duration: 3, ease: 'none',
            onUpdate: () => surface?.draw(flow.time) }, 0)
          .to(flow, { front: 283, duration: 1.58, ease: 'sine.inOut', onUpdate: drawTrails }, 0.24)
          .to(trails, { opacity: 1, duration: 0.2 }, 0.28)
          .to(trails, { opacity: 0, duration: 0.28 }, 1.58);
      }

      timeline
        .to(outline, { '--front': '115%', duration: 1.47, ease: 'sine.inOut' }, 0.24)
        .to(fill, { '--front': '115%', duration: 1.51, ease: 'sine.inOut' }, 0.41)
        .to(outline, { opacity: 0, duration: 0.52, ease: 'sine.inOut' }, 1.47)
        .to(root, { opacity: 0, duration: 0.55, ease: 'sine.inOut' }, 2.45)
        .play();
    });
  }
}
