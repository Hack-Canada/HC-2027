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
    const clipViewport = element.closest<HTMLElement>("[data-dock-viewport]");
    addAlphaHitGuard(element);

    Draggable.create(element, {
      type: "x,y",
      cursor: "grab",
      activeCursor: "grabbing",

      onPress() {
        gsap.killTweensOf(element);

        // The dock journey viewport clips its contents while enhanced. Stop
        // items at its top edge instead of letting them slide under the scene above.
        if (clipViewport?.closest(".dock-journey.is-enhanced")) {
          const overTop = element.getBoundingClientRect().top - clipViewport.getBoundingClientRect().top;
          const y = Number(gsap.getProperty(element, "y"));
          this.applyBounds({ minX: -1e6, maxX: 1e6, minY: y - Math.max(0, overTop), maxY: 1e6 });
        }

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
