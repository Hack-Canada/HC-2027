import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

type DockPhotoExperienceOptions = {
  root: ParentNode;
  groupSelector?: string;
  minWidth?: number;
};

const initializedGroups = new WeakSet<HTMLElement>();

function numberFromRotation(value: string | undefined) {
  const rotation = Number.parseFloat(value ?? "0");
  return Number.isFinite(rotation) ? rotation : 0;
}

function addHoverMotion(item: HTMLElement) {
  const visual = item.querySelector<HTMLElement>("[data-dock-photo-visual]");
  if (!visual) return;

  const straightenBy = -numberFromRotation(item.dataset.cardRotation);
  const canHover = window.matchMedia("(hover: hover) and (pointer: fine)");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const lift = () => {
    if (!canHover.matches || reduceMotion.matches) return;

    gsap.to(visual, {
      y: -12,
      rotation: straightenBy,
      scale: 1.035,
      filter: "drop-shadow(0 14px 10px rgba(73, 40, 18, 0.3))",
      duration: 0.28,
      ease: "power3.out",
      overwrite: "auto",
    });
  };

  const settle = () => {
    gsap.to(visual, {
      y: 0,
      rotation: 0,
      scale: 1,
      filter: "drop-shadow(0 0 0 rgba(73, 40, 18, 0))",
      duration: 0.35,
      ease: "power2.out",
      overwrite: "auto",
    });
  };

  item.addEventListener("mouseenter", lift);
  item.addEventListener("mouseleave", settle);
  item.addEventListener("pointercancel", settle);
}

function initializeGroup(group: HTMLElement, minWidth: number) {
  if (initializedGroups.has(group)) return;
  initializedGroups.add(group);

  const layers = Array.from(
    group.querySelectorAll<HTMLElement>("[data-dock-photo-layer]"),
  );
  const stages = layers
    .map((layer) => layer.querySelector<HTMLElement>("[data-dock-photo-stage]"))
    .filter((stage): stage is HTMLElement => stage !== null);
  const items = layers
    .map((layer) => layer.querySelector<HTMLElement>("[data-dock-photo]"))
    .filter((item): item is HTMLElement => item !== null);

  items.forEach(addHoverMotion);

  if (layers.length < 2 || stages.length !== layers.length) {
    gsap.set(stages, { autoAlpha: 1 });
    return;
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let timeline: gsap.core.Timeline | null = null;
  let scrollTrigger: ScrollTrigger | null = null;
  let resizeFrame = 0;

  const clearAnimation = () => {
    scrollTrigger?.kill();
    timeline?.kill();
    scrollTrigger = null;
    timeline = null;

    gsap.set(stages, {
      clearProps: "x,y,scale,rotation,visibility,transformOrigin,willChange",
    });
  };

  const showStaticFallback = () => {
    gsap.set(stages, {
      autoAlpha: 1,
      x: 0,
      y: 0,
      rotation: 0,
      scale: 1,
    });
  };

  const build = () => {
    clearAnimation();

    if (
      !window.matchMedia(`(min-width: ${minWidth}px)`).matches ||
      reducedMotion.matches
    ) {
      showStaticFallback();
      return;
    }

    const layerRects = layers.map((layer) => layer.getBoundingClientRect());
    const stackX =
      layerRects.reduce((sum, rect) => sum + rect.left + rect.width / 2, 0) /
      layerRects.length;
    const stackY =
      layerRects.reduce((sum, rect) => sum + rect.top + rect.height / 2, 0) /
      layerRects.length;
    const fanRotations = [-5, 4, -2];
    const starts = stages.map((stage, index) => {
      const rect = layerRects[index];
      const deltaX = stackX - (rect.left + rect.width / 2);
      const deltaY = stackY - (rect.top + rect.height / 2);
      const parentRotation = numberFromRotation(items[index].dataset.cardRotation);
      const radians = (parentRotation * Math.PI) / 180;

      return {
        stage,
        x:
          Math.cos(radians) * deltaX +
          Math.sin(radians) * deltaY +
          (index - 1) * 8,
        y:
          -Math.sin(radians) * deltaX +
          Math.cos(radians) * deltaY +
          index * 3,
        rotation: fanRotations[index] ?? 0,
      };
    });

    starts.forEach(({ stage, x, y, rotation }) => {
      gsap.set(stage, {
        x,
        y,
        rotation,
        scale: 0.9,
        autoAlpha: 0,
        transformOrigin: "50% 50%",
        willChange: "transform, opacity",
      });
    });

    timeline = gsap.timeline({ paused: true });

    starts.forEach(({ stage }, index) => {
      const startAt = index * 0.16;

      timeline?.to(
        stage,
        {
          autoAlpha: 1,
          duration: 0.1,
          ease: "power1.out",
        },
        startAt,
      );

      timeline?.to(
        stage,
        {
          x: 0,
          y: 0,
          rotation: 0,
          scale: 1,
          duration: 0.52,
          ease: "power2.out",
        },
        startAt,
      );
    });

    const topmostIndex = layerRects.reduce(
      (best, rect, index) => (rect.top < layerRects[best].top ? index : best),
      0,
    );
    const bottommostIndex = layerRects.reduce(
      (best, rect, index) =>
        rect.bottom > layerRects[best].bottom ? index : best,
      0,
    );

    scrollTrigger = ScrollTrigger.create({
      trigger: layers[topmostIndex],
      start: "top 88%",
      endTrigger: layers[bottommostIndex],
      end: "bottom 58%",
      animation: timeline,
      scrub: true,
      invalidateOnRefresh: false,
    });
  };

  const scheduleBuild = () => {
    window.cancelAnimationFrame(resizeFrame);
    resizeFrame = window.requestAnimationFrame(build);
  };

  reducedMotion.addEventListener("change", scheduleBuild);
  window.addEventListener("resize", scheduleBuild);
  document.fonts?.ready.then(scheduleBuild);

  if (document.readyState === "complete") {
    scheduleBuild();
  } else {
    window.addEventListener("load", scheduleBuild, { once: true });
  }
}

export function initializeDockPhotoExperience({
  root,
  groupSelector = "[data-dock-photo-group]",
  minWidth = 700,
}: DockPhotoExperienceOptions) {
  const initialize = () => {
    root
      .querySelectorAll<HTMLElement>(groupSelector)
      .forEach((group) => initializeGroup(group, minWidth));
  };

  if (document.readyState === "complete") {
    initialize();
  } else {
    window.addEventListener("load", initialize, { once: true });
  }
}
