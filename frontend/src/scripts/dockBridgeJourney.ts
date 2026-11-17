import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createDockBridgeMotion } from '../lib/dockBridgeMotion';

gsap.registerPlugin(ScrollTrigger);

export function initializeDockBridgeJourney(section: HTMLElement) {
  const root = section.querySelector<HTMLElement>('[data-dock-journey]');
  const viewport = root?.querySelector<HTMLElement>('[data-dock-viewport]');
  const outgoing = root?.querySelector<HTMLElement>('[data-dock-outgoing]');
  const incoming = root?.querySelector<HTMLElement>('[data-dock-incoming]');
  const dockScene = root?.querySelector<HTMLElement>('[data-ending-dock-scene]');
  const dock = root?.querySelector<HTMLImageElement>('[data-ending-dock]');
  const bridge = root?.querySelector<HTMLElement>('[data-bridge-art]');
  const bridgeImage = bridge?.querySelector<HTMLImageElement>(':scope > img');
  const gap = root?.querySelector<HTMLElement>('[data-dock-sand-gap]');
  if (!root || !viewport || !outgoing || !incoming || !dockScene || !dock || !bridge || !gap) {
    return () => {};
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let trigger: ScrollTrigger | undefined;
  let tween: gsap.core.Tween | undefined;
  let pending = 0;
  let disposed = false;

  const reset = () => {
    trigger?.kill();
    tween?.kill();
    trigger = undefined;
    tween = undefined;
    root.classList.remove('is-enhanced');
    root.style.removeProperty('--dock-journey-height');
    delete root.dataset.journeyPhase;
    delete root.dataset.journeyProgress;
    gap.style.removeProperty('min-height');
    incoming.style.removeProperty('min-height');
    for (const layer of [outgoing, incoming]) {
      layer.style.removeProperty('transform');
      layer.style.removeProperty('opacity');
    }
    dock.style.removeProperty('filter');
    bridgeImage?.style.removeProperty('filter');
  };

  const build = () => {
    if (disposed) return;
    reset();
    if (reducedMotion.matches) {
      window.dispatchEvent(new Event('dock-bridge:layout'));
      ScrollTrigger.refresh();
      return;
    }

    root.classList.add('is-enhanced');
    const { width, height } = viewport.getBoundingClientRect();
    if (!width || !height) return;
    const dockFocus = {
      x: dockScene.offsetLeft + dock.offsetLeft + dock.offsetWidth * 0.52,
      y: dock.offsetTop + dock.offsetHeight * (width < 400 ? 0.82 : 0.85),
    };
    const focusY = Math.min(height * 0.52, dockFocus.y * 0.8);
    const approach = Math.max(0, dockFocus.y - focusY);
    // Keep the next scene below the viewport while the last plank locks in.
    // On a tall phone this needs more sand than a wide desktop does.
    gap.style.minHeight = `${Math.max(0, height * 1.12 + approach - dockScene.offsetHeight)}px`;
    // A portrait viewport needs enough water below the bridge for the camera
    // to keep descending as it pulls back, then rejoin normal scrolling.
    incoming.style.minHeight = `${Math.max(incoming.offsetHeight, height * 1.2 + bridge.offsetHeight * 0.52 - focusY)}px`;

    const motion = createDockBridgeMotion({
      width,
      height,
      dockFocus,
      dockHeight: dock.offsetHeight,
      // Start on the broad central planks so the close-up contains only wood.
      bridgeFocus: {
        x: bridge.offsetLeft + bridge.offsetWidth * 0.5,
        y: bridge.offsetTop + bridge.offsetHeight * 0.34,
      },
      // Keep fractional pixels: rounded offsetHeight values expose a hairline
      // beneath the water when the camera returns to normal document flow.
      outgoingHeight: outgoing.getBoundingClientRect().height,
      incomingHeight: incoming.getBoundingClientRect().height,
      bridgeHeight: bridge.getBoundingClientRect().height,
    });
    root.style.setProperty('--dock-journey-height', `${height + motion.travel}px`);
    const progress = { distance: 0 };

    const render = () => {
      const frame = motion.frameAt(progress.distance);
      root.dataset.journeyPhase = frame.phase;
      root.dataset.journeyProgress = (progress.distance / motion.travel).toFixed(4);
      for (const [element, camera, image] of [
        [outgoing, frame.outgoing, dock],
        [incoming, frame.incoming, bridgeImage],
      ] as const) {
        element.style.transform = `matrix(${camera.scale}, 0, 0, ${camera.scale}, ${camera.x}, ${camera.y})`;
        element.style.opacity = String(camera.opacity);
        if (image) {
          // The camera scales the image and its filter together. Keep blur in screen pixels.
          image.style.filter = frame.blurPx ? `blur(${frame.blurPx / camera.scale}px)` : '';
        }
      }
    };

    tween = gsap.to(progress, {
      distance: motion.travel,
      duration: 1,
      ease: 'none',
      paused: true,
      onUpdate: render,
    });
    trigger = ScrollTrigger.create({
      id: 'dock-bridge-journey',
      trigger: root,
      start: 'top top',
      end: `+=${motion.travel}`,
      animation: tween,
      scrub: 0.25,
      onRefresh: (self) => { tween?.progress(self.progress); render(); },
    });
    render();
    // The FAQ pin and bubble overlay cache document coordinates. Tell them
    // about this scene's added scroll distance without faking a window resize.
    window.dispatchEvent(new Event('dock-bridge:layout'));
    ScrollTrigger.refresh();
  };

  const scheduleBuild = () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(build);
  };
  const observer = new ResizeObserver(scheduleBuild);
  observer.observe(viewport);
  observer.observe(dockScene);
  observer.observe(incoming);
  reducedMotion.addEventListener('change', scheduleBuild);
  window.addEventListener('load', scheduleBuild, { once: true });
  document.fonts.ready.then(() => { if (!disposed) scheduleBuild(); });
  build();

  return () => {
    disposed = true;
    cancelAnimationFrame(pending);
    observer.disconnect();
    reducedMotion.removeEventListener('change', scheduleBuild);
    window.removeEventListener('load', scheduleBuild);
    reset();
  };
}
