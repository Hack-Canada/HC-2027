// src/scripts/snapBackDrag.ts
import gsap from "gsap";
import { Draggable } from "gsap/Draggable";

gsap.registerPlugin(Draggable);

const initialized = new WeakSet<HTMLElement>();
let activeDragZIndex = 30;

function addAlphaHitGuard(element: HTMLElement) {
  if (!element.hasAttribute("data-alpha-drag")) return;

  const image =
    element instanceof HTMLImageElement && element.hasAttribute("data-alpha-mask")
      ? element
      : element.querySelector<HTMLImageElement>("[data-alpha-mask]");
  if (!image) return;

  let alphaPixels: Uint8ClampedArray | null = null;
  let sourceWidth = 0;
  let sourceHeight = 0;

  const loadAlphaPixels = () => {
    if (alphaPixels || !image.complete || !image.naturalWidth || !image.naturalHeight) {
      return;
    }

    const canvas = document.createElement("canvas");
    sourceWidth = image.naturalWidth;
    sourceHeight = image.naturalHeight;
    canvas.width = sourceWidth;
    canvas.height = sourceHeight;

    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;

    try {
      context.drawImage(image, 0, 0);
      alphaPixels = context.getImageData(0, 0, sourceWidth, sourceHeight).data;
    } catch {
      // If the image cannot be sampled, retain the normal rectangular hit area.
      alphaPixels = null;
    }
  };

  loadAlphaPixels();
  image.addEventListener("load", loadAlphaPixels, { once: true });

  element.addEventListener(
    "pointerdown",
    (event) => {
      loadAlphaPixels();
      if (!alphaPixels) return;

      const elementRect = element.getBoundingClientRect();
      const renderedWidth = image.offsetWidth;
      const renderedHeight = image.offsetHeight;
      if (!renderedWidth || !renderedHeight || !elementRect.width || !elementRect.height) return;

      let localX = (event.clientX - elementRect.left) * (element.offsetWidth / elementRect.width);
      let localY = (event.clientY - elementRect.top) * (element.offsetHeight / elementRect.height);

      const imageStyles = getComputedStyle(image);
      if (imageStyles.transform !== "none") {
        const [originX = renderedWidth / 2, originY = renderedHeight / 2] = imageStyles.transformOrigin
          .split(" ")
          .map(Number.parseFloat);
        const inverseTransform = new DOMMatrixReadOnly(imageStyles.transform).inverse();
        const unrotatedPoint = new DOMPoint(
          localX - originX,
          localY - originY,
        ).matrixTransform(inverseTransform);

        localX = unrotatedPoint.x + originX;
        localY = unrotatedPoint.y + originY;
      }

      const pixelX = Math.floor((localX / renderedWidth) * sourceWidth);
      const pixelY = Math.floor((localY / renderedHeight) * sourceHeight);
      let touchesArtwork = false;

      // Include neighbouring anti-aliased pixels so the illustrated edge is easy to grab.
      for (let y = pixelY - 1; y <= pixelY + 1 && !touchesArtwork; y += 1) {
        for (let x = pixelX - 1; x <= pixelX + 1; x += 1) {
          if (x < 0 || y < 0 || x >= sourceWidth || y >= sourceHeight) continue;
          if (alphaPixels[(y * sourceWidth + x) * 4 + 3] > 16) {
            touchesArtwork = true;
            break;
          }
        }
      }

      if (!touchesArtwork) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    { capture: true },
  );
}

export function initializeSnapBackDragging(root: ParentNode = document) {
  const elements = root.querySelectorAll<HTMLElement>("[data-gsap-drag]");
  const canDrag = window.matchMedia(
    "(min-width: 768px) and (hover: hover) and (pointer: fine)",
  ).matches;

  for (const element of elements) {
    // Preserve native vertical scrolling on phones and touch-first devices.
    // These decorative objects remain draggable with a mouse or trackpad.
    if (!canDrag) {
      element.style.touchAction = "pan-y";
      element.style.cursor = "default";
      continue;
    }

    if (initialized.has(element)) continue;
    initialized.add(element);

    const dragLayer = element.closest<HTMLElement>("[data-drag-layer]");
    addAlphaHitGuard(element);

    Draggable.create(element, {
      type: "x,y",
      cursor: "grab",
      activeCursor: "grabbing",

      onPress: () => {
        gsap.killTweensOf(element);

        // Keep only the item being moved above the surrounding collage layers.
        activeDragZIndex += 1;
        if (dragLayer) dragLayer.style.zIndex = String(activeDragZIndex);
      },

      onDragEnd: () => {
        gsap.to(element, {
          x: 0,
          y: 0,
          duration: 0.55,
          ease: "back.out(1.5)",
          overwrite: true,
        });
      },
    });
  }
}
