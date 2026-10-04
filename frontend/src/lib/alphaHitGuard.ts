export function addAlphaHitGuard(element: HTMLElement) {
  if (!element.hasAttribute("data-alpha-drag")) return;

  const image =
    element instanceof HTMLImageElement && element.hasAttribute("data-alpha-mask")
      ? element
      : element.querySelector<HTMLImageElement>("[data-alpha-mask]");
  if (!image) return;

  let alphaPixels: Uint8Array | null = null;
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
      const rgba = context.getImageData(0, 0, sourceWidth, sourceHeight).data;
      // Hit testing needs only alpha. Keep one byte per pixel instead of four.
      alphaPixels = new Uint8Array(sourceWidth * sourceHeight);
      for (let i = 0; i < alphaPixels.length; i += 1) {
        alphaPixels[i] = rgba[i * 4 + 3];
      }
    } catch {
      // If the image cannot be sampled, retain the normal rectangular hit area.
      alphaPixels = null;
    }
  };

  // Sample only when pressed, so untouched artwork does no canvas work.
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
          if (alphaPixels[y * sourceWidth + x] > 16) {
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
