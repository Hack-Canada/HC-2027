import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

type ScrollFrameSequenceOptions = {
  trigger: HTMLElement;
  sequence: HTMLElement;
  frameSelector?: string;
  start?: string;
  end?: string;
  fadeDuration?: number;
  fadeEdges?: boolean;
  fadeStart?: boolean;
  fadeEnd?: boolean;
};

type ViewportFrameSequenceOptions = {
  sequence: HTMLElement;
  frameSelector?: string;
  reentryFrame?: HTMLElement | null;
  fadeDuration?: number;
  transitionDelay?: number;
  keepLastVisibleOnScrollDown?: boolean;
};

export function initializeScrollFrameSequence({
  trigger,
  sequence,
  frameSelector = "[data-scroll-frame]",
  start = "top top",
  end = "bottom bottom",
  fadeDuration = 0.3,
  fadeEdges = false,
  fadeStart = fadeEdges,
  fadeEnd = fadeEdges,
}: ScrollFrameSequenceOptions) {
  const frames = gsap.utils.toArray<HTMLElement>(frameSelector, sequence);

  if (frames.length === 0) return null;

  let activeFrame = fadeStart ? -1 : 0;

  // Establish the initial state.
  gsap.set(frames, { autoAlpha: 0 });
  if (!fadeStart) gsap.set(frames[0], { autoAlpha: 1 });

  const frameFromProgress = (progress: number) =>
    Math.min(
      frames.length - 1,
      Math.floor(progress * frames.length),
    );

  const showFrame = (nextFrame: number) => {
    if (nextFrame === activeFrame) return;

    activeFrame = nextFrame;

    frames.forEach((frame, index) => {
      gsap.to(frame, {
        autoAlpha: index === activeFrame ? 1 : 0,
        duration: fadeDuration,
        overwrite: "auto",
      });
    });
  };

  const hideFrames = () => showFrame(-1);

  const scrollTrigger = ScrollTrigger.create({
    trigger,
    start,
    end,

    onEnter() {
      showFrame(0);
    },

    onEnterBack(self) {
      showFrame(frameFromProgress(self.progress));
    },

    onLeave() {
      if (fadeEnd) {
        hideFrames();
      } else {
        showFrame(frames.length - 1);
      }
    },

    onLeaveBack() {
      if (fadeStart) {
        hideFrames();
      } else {
        showFrame(0);
      }
    },

    onUpdate(self) {
      if (!self.isActive) {
        if (self.progress === 0 && fadeStart) return;
        if (self.progress === 1 && fadeEnd) return;
      }

      showFrame(frameFromProgress(self.progress));
    },
  });

  return scrollTrigger;
}

export function initializeViewportFrameSequence({
  sequence,
  frameSelector = "[data-scroll-frame]",
  reentryFrame = null,
  fadeDuration = 0.45,
  transitionDelay = 0.2,
  keepLastVisibleOnScrollDown = false,
}: ViewportFrameSequenceOptions) {
  const frames = gsap.utils.toArray<HTMLElement>(frameSelector, sequence);

  if (frames.length === 0) return [];

  gsap.set(frames, { autoAlpha: 0 });
  if (reentryFrame) gsap.set(reentryFrame, { autoAlpha: 0 });

  const fadeTo = (element: HTMLElement, visible: boolean) => {
    gsap.killTweensOf(element);

    gsap.to(element, {
      autoAlpha: visible ? 1 : 0,
      duration: fadeDuration,
      delay: transitionDelay,
      overwrite: "auto",
    });
  };

  const swapFrames = (leaving: HTMLElement, entering: HTMLElement) => {
    gsap.killTweensOf([leaving, entering]);

    gsap
      .timeline()
      .to(leaving, {
        autoAlpha: 0,
        duration: fadeDuration,
        delay: transitionDelay,
        overwrite: "auto",
      })
      .to(
        entering,
        {
          autoAlpha: 1,
          duration: fadeDuration,
          overwrite: "auto",
        },
        `+=${transitionDelay}`,
      );
  };

  return frames.map((frame, index) => {
    const isLastFrame = index === frames.length - 1;

    return ScrollTrigger.create({
      trigger: frame,
      start: "bottom bottom",
      end: "top top",
      invalidateOnRefresh: true,

      onEnter() {
        if (isLastFrame && reentryFrame) {
          gsap.set(reentryFrame, { autoAlpha: 0 });
        }

        fadeTo(frame, true);
      },

      onLeave() {
        if (isLastFrame && reentryFrame) {
          swapFrames(frame, reentryFrame);
        } else if (isLastFrame && keepLastVisibleOnScrollDown) {
          gsap.killTweensOf(frame);
          gsap.set(frame, { autoAlpha: 1 });
        } else {
          fadeTo(frame, false);
        }
      },

      onEnterBack() {
        if (isLastFrame && reentryFrame) {
          swapFrames(reentryFrame, frame);
        } else if (isLastFrame && keepLastVisibleOnScrollDown) {
          gsap.killTweensOf(frame);
          gsap.set(frame, { autoAlpha: 1 });
        } else {
          fadeTo(frame, true);
        }
      },

      onLeaveBack() {
        fadeTo(frame, false);

        if (isLastFrame && reentryFrame) {
          fadeTo(reentryFrame, false);
        }
      },

      onRefresh(self) {
        if (
          isLastFrame &&
          keepLastVisibleOnScrollDown &&
          !reentryFrame &&
          self.progress >= 1
        ) {
          gsap.set(frame, { autoAlpha: 1 });
          return;
        }

        if (!isLastFrame || !reentryFrame) {
          gsap.set(frame, { autoAlpha: self.isActive ? 1 : 0 });
          return;
        }

        if (self.progress >= 1) {
          gsap.set(frame, { autoAlpha: 0 });
          gsap.set(reentryFrame, { autoAlpha: 1 });
        } else if (self.isActive) {
          gsap.set(frame, { autoAlpha: 1 });
          gsap.set(reentryFrame, { autoAlpha: 0 });
        } else {
          gsap.set([frame, reentryFrame], { autoAlpha: 0 });
        }
      },
    });
  });
}
