// src/scripts/snapBackDrag.ts
import gsap from "gsap";
import { addAlphaHitGuard } from "../lib/alphaHitGuard";
import { Draggable } from "gsap/Draggable";

gsap.registerPlugin(Draggable);

const initialized = new WeakSet<HTMLElement>();
let activeDragZIndex = 30;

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
    // The dock journey viewport clips its contents. Lift the top edge while an
    // item is held or snapping back so it can pass over the scene above.
    const clipViewport = element.closest<HTMLElement>("[data-dock-viewport]");
    const release = () => clipViewport?.classList.remove("is-dragging-over");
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
        clipViewport?.classList.add("is-dragging-over");
      },

      onClick: release,

      onDragEnd: () => {
        gsap.to(element, {
          x: 0,
          y: 0,
          duration: 0.55,
          ease: "back.out(1.5)",
          overwrite: true,
          onComplete: release,
        });
      },
    });
  }
}
