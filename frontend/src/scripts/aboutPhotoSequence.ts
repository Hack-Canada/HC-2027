import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const initialized = new WeakSet<HTMLElement>();
const desktopQuery =
  "(min-width: 700px) and (prefers-reduced-motion: no-preference)";
const fallbackQuery = "(max-width: 699px), (prefers-reduced-motion: reduce)";

export function initializeAboutPhotoSequence(root: HTMLElement) {
  if (initialized.has(root)) return null;
  initialized.add(root);

  const layers = Array.from(
    root.querySelectorAll<HTMLElement>("[data-about-photo-layer]"),
  );
  const stages = layers
    .map((layer) =>
      layer.querySelector<HTMLElement>("[data-about-photo-stage]"),
    )
    .filter((stage): stage is HTMLElement => stage !== null);

  if (layers.length === 0 || stages.length !== layers.length) return null;

  const media = gsap.matchMedia();

  media.add(desktopQuery, () => {
    const timelines: gsap.core.Timeline[] = [];
    const scrollTriggers: ScrollTrigger[] = [];

    stages.forEach((stage, index) => {
      gsap.set(stage, {
        autoAlpha: 0,
        x: index % 2 === 0 ? 28 : -28,
        y: 64,
        rotation: index % 2 === 0 ? 4 : -4,
        scale: 0.9,
        transformOrigin: "50% 50%",
        willChange: "transform, opacity",
      });

      const timeline = gsap.timeline({ paused: true }).to(stage, {
        autoAlpha: 1,
        x: 0,
        y: 0,
        rotation: 0,
        scale: 1,
        duration: 1,
        ease: "none",
      });
      const scrollTrigger = ScrollTrigger.create({
        trigger: layers[index],
        start: "top 70%",
        end: "top 30%",
        animation: timeline,
        scrub: 0.5,
        invalidateOnRefresh: true,
      });

      timelines.push(timeline);
      scrollTriggers.push(scrollTrigger);
    });

    return () => {
      scrollTriggers.forEach((scrollTrigger) => scrollTrigger.kill());
      timelines.forEach((timeline) => timeline.kill());
      gsap.set(stages, {
        clearProps:
          "opacity,visibility,x,y,rotation,scale,transformOrigin,willChange",
      });
    };
  });

  media.add(fallbackQuery, () => {
    gsap.set(stages, {
      autoAlpha: 1,
      x: 0,
      y: 0,
      rotation: 0,
      scale: 1,
    });
  });

  requestAnimationFrame(() => ScrollTrigger.refresh());
  return media;
}
