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

  if (
    layers.length < 2 ||
    stages.length !== layers.length ||
    !window.matchMedia(`(min-width: ${minWidth}px)`).matches ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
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

  stages.forEach((stage, index) => {
    const rect = layerRects[index];
    const deltaX = stackX - (rect.left + rect.width / 2);
    const deltaY = stackY - (rect.top + rect.height / 2);
    const parentRotation = numberFromRotation(items[index].dataset.cardRotation);
    const radians = (parentRotation * Math.PI) / 180;

    // Convert the viewport-space offset into the rotated card layer's local axes.
    const localX = Math.cos(radians) * deltaX + Math.sin(radians) * deltaY;
    const localY = -Math.sin(radians) * deltaX + Math.cos(radians) * deltaY;

    gsap.set(stage, {
      x: localX + (index - 1) * 8,
      y: localY + index * 3,
      rotation: fanRotations[index] ?? 0,
      scale: 0.94,
      transformOrigin: "50% 50%",
    });
  });

  const trigger = layers.reduce((first, layer) =>
    layer.getBoundingClientRect().top < first.getBoundingClientRect().top
      ? layer
      : first,
  );
  let hasPlayed = false;

  const playAssembly = () => {
    if (hasPlayed) return;
    hasPlayed = true;

    gsap.timeline().to(stages, {
      x: 0,
      y: 0,
      rotation: 0,
      scale: 1,
      duration: 1.05,
      stagger: 0.14,
      ease: "back.out(1.25)",
      overwrite: "auto",
    });
  };

  const triggerRect = trigger.getBoundingClientRect();
  if (triggerRect.bottom < 0) {
    gsap.set(stages, { x: 0, y: 0, rotation: 0, scale: 1 });
    hasPlayed = true;
    return;
  }

  if (triggerRect.top <= window.innerHeight * 0.82) {
    playAssembly();
    return;
  }

  ScrollTrigger.create({
    trigger,
    start: "top 82%",
    once: true,
    onEnter: playAssembly,
  });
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
