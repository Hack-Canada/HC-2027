/** Cover initial asset loading and layout measurements on each full page load. */
export function setupPageLoader(): void {
  const root = document.documentElement;
  const loader = document.querySelector<HTMLElement>('[data-page-loader]');
  const progress = document.querySelector<HTMLProgressElement>('[data-page-progress]');
  const percent = document.querySelector<HTMLElement>('[data-page-percent]');
  const content = document.querySelector<HTMLElement>('[data-page-content]');
  if (!loader || !progress || !percent || !root.hasAttribute('data-page-loading')) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const started = performance.now();
  if (content) content.inert = true;

  const setProgress = (value: number) => {
    progress.value = value;
    percent.textContent = `${value}%`;
  };
  const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
  const imageReady = async (img: HTMLImageElement) => {
    if (!img.complete) {
      await new Promise<void>((resolve) => {
        const done = () => {
          img.removeEventListener('load', done);
          img.removeEventListener('error', done);
          resolve();
        };
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      });
    }
    if (img.naturalWidth) await img.decode().catch(() => {});
  };

  // Do not download all offscreen lazy artwork just to dismiss the loader.
  // Include visible lazy images for refreshes partway down the page.
  const images = Array.from(document.images).filter((img) => {
    if (img.loading !== 'lazy') return true;
    const rect = img.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
  });
  const pageLoaded = new Promise<void>((resolve) => {
    if (document.readyState === 'complete') resolve();
    else window.addEventListener('load', () => resolve(), { once: true });
  });
  const tasks = [...images.map(imageReady), document.fonts.ready, pageLoaded];
  let completed = 0;

  void Promise.allSettled(tasks.map(async (task) => {
    try { await task; } finally {
      completed += 1;
      // Reserve the last step for the page's layout to settle.
      setProgress(Math.round((completed / tasks.length) * 95));
    }
  })).then(async () => {
    if (!root.hasAttribute('data-page-loading')) return;
    window.dispatchEvent(new Event('resize'));
    await nextFrame();
    await nextFrame();
    await wait(Math.max(0, 600 - (performance.now() - started)));
    setProgress(100);
    await wait(reducedMotion ? 0 : 150);
    loader.classList.add('is-ready');
    await wait(reducedMotion ? 0 : 200);
    root.removeAttribute('data-page-loading');
    if (content) content.inert = false;
    loader.remove();
  });
}
