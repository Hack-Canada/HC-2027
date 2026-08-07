// src/scripts/snapBackDrag.ts
import gsap from "gsap";
import { Draggable } from "gsap/Draggable";

gsap.registerPlugin(Draggable);

const initialized = new WeakSet<HTMLElement>();

export function initializeSnapBackDragging(root: ParentNode = document) {
  const elements = root.querySelectorAll<HTMLElement>("[data-gsap-drag]");

  for (const element of elements) {
    if (initialized.has(element)) continue;
    initialized.add(element);

    Draggable.create(element, {
      type: "x,y",
      cursor: "grab",
      activeCursor: "grabbing",

      onPress: () => {
        gsap.killTweensOf(element);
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
