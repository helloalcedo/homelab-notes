import { ParticleExperience } from './particles.js';
import { createArticleReader } from './article-reader.js';

// Do not replace a static article after the visitor has started reading it.
const article = document.querySelector('.article-pagination')?.closest('article.article');
const motion = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
const reveal = () => document.documentElement.classList.remove('reader-pending');
const untouched = !scrollY && document.activeElement === document.body && getSelection()?.isCollapsed;
const available = article && !motion.matches &&
  (document.documentElement.classList.contains('reader-pending') || (untouched && performance.now() < 2500)) &&
  getComputedStyle(document.documentElement).getPropertyValue('--reader-ready');
if (!available) reveal();
else {
  const canvas = document.createElement('canvas');
  canvas.id = 'reader-particles';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  let engine;
  try {
    engine = new ParticleExperience(canvas, { scenes: false });
    engine.setTheme(document.documentElement.dataset.theme);
    if (engine.metrics.renderer === 'static') throw new Error('No particle renderer');
    const reader = createArticleReader({ engine, initialArticle: article });
    reveal();
    let timer;
    addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(() => { engine.resize(); reader.resize(); }, 100);
    });
    canvas.addEventListener('particlestatechange', () => reader.resize());
    document.addEventListener('themechange', event => engine.setTheme(event.detail));
    Object.defineProperty(window, '__particleReader', { value: { get state() { return engine.metrics; } }, configurable: true });
  } catch {
    engine?.destroy();
    canvas.remove();
    reveal();
  }
}
