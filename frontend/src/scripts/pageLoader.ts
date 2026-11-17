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

  const onScreen = (el: Element) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
  };
  // Wait only for artwork on the first screen. Everything further down keeps
  // loading after the loader is gone, so visitors can read the event details and
  // reach "Apply now" without waiting for the whole page (the old version also
  // waited for the window `load` event, i.e. every eager image and script).
  // Checking position also covers refreshes partway down the page.
  const images = Array.from(document.images).filter(onScreen);
  // Some first-screen art is a CSS background set inline (the hero's ocean, the
  // Apply button's wood grain). Load those too so they don't pop in late.
  const backgrounds = Array.from(document.querySelectorAll<HTMLElement>('[style*="url("]'))
    .filter(onScreen)
    .flatMap((el) => Array.from(el.getAttribute('style')!.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g), (m) => m[1]))
    .filter((src, index, all) => all.indexOf(src) === index)
    .map((src) => {
      const img = new Image();
      img.src = src;
      return img;
    });
  const tasks = [...images.map(imageReady), ...backgrounds.map(imageReady), document.fonts.ready];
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
    // A short floor so a fast (cached) visit doesn't flash the loader for one frame.
    await wait(Math.max(0, 300 - (performance.now() - started)));
    setProgress(100);
    await wait(reducedMotion ? 0 : 150);
    loader.classList.add('is-ready');
    await wait(reducedMotion ? 0 : 200);
    root.removeAttribute('data-page-loading');
    if (content) content.inert = false;
    loader.remove();
  });
}
