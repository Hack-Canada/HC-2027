type Point = { x: number; y: number };
type Camera = { scale: number; x: number; y: number; opacity: number };

export type DockBridgeGeometry = {
  width: number;
  height: number;
  dockFocus: Point;
  dockHeight: number;
  bridgeFocus: Point;
  outgoingHeight: number;
  incomingHeight: number;
  bridgeHeight: number;
};

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const CLOSE_UP_BLUR_PX = 5;

export function createDockBridgeMotion(g: DockBridgeGeometry) {
  const center = { x: g.width / 2, y: Math.min(g.height * 0.52, g.dockFocus.y * 0.8) };
  const approach = Math.max(0, g.dockFocus.y - center.y);
  // Phones get a shorter journey: the full-length zoom and pull-back took over
  // four screens of scrolling there, most of it a blurry plank close-up.
  const phone = g.width < 640;
  const zoomEnd = approach + g.height * (phone ? 0.7 : 0.95);
  const dissolveEnd = zoomEnd + g.height * 0.24;
  const pullbackEnd = dissolveEnd + g.height * (phone ? 1.1 : 1.85);
  const naturalTravel = Math.max(0, g.outgoingHeight + g.incomingHeight - g.height);
  const exitTravel = clamp(
    g.outgoingHeight + g.bridgeHeight * 0.52 - center.y,
    approach,
    naturalTravel,
  );
  const travel = pullbackEnd + Math.max(0, naturalTravel - exitTravel);
  // Fit the close-up to screen height, so a narrow phone still sees the wood
  // instead of spending the zoom looking at the sand below a tiny plank. Phones
  // cap lower: the dock is already big on their screen, and past ~7x the plank
  // art visibly pixelates.
  const zoom = clamp(g.height * 6.4 / g.dockHeight, 4.6, phone ? 7 : 16);
  const zoomBetween = (from: number, to: number, p: number) =>
    Math.exp(mix(Math.log(from), Math.log(to), p));

  const outgoingCamera = (scale: number): Camera => ({
    scale,
    x: g.dockFocus.x * (1 - scale),
    y: center.y - scale * g.dockFocus.y,
    opacity: 1,
  });
  const incomingCamera = (scale: number, focus: Point): Camera => ({
    scale,
    x: center.x - scale * focus.x,
    // This layer already sits after the sand in normal document flow.
    y: center.y - g.outgoingHeight - scale * focus.y,
    opacity: 1,
  });

  function frameAt(distance: number) {
    const s = clamp(distance, 0, travel);
    if (s <= approach) {
      const camera = { scale: 1, x: 0, y: -s, opacity: 1 };
      return { phase: 'approach', blurPx: 0, outgoing: camera, incoming: { ...camera } };
    }
    if (s <= zoomEnd) {
      const p = smooth((s - approach) / (zoomEnd - approach));
      return {
        phase: 'zoom-in',
        blurPx: mix(0, CLOSE_UP_BLUR_PX, p),
        outgoing: outgoingCamera(zoomBetween(1, zoom, p)),
        incoming: { ...incomingCamera(zoom, g.bridgeFocus), opacity: 0 },
      };
    }
    if (s <= dissolveEnd) {
      const p = smooth((s - zoomEnd) / (dissolveEnd - zoomEnd));
      return {
        phase: 'handoff',
        blurPx: CLOSE_UP_BLUR_PX,
        outgoing: { ...outgoingCamera(zoom), opacity: 1 - p },
        incoming: incomingCamera(zoom, g.bridgeFocus),
      };
    }
    if (s <= pullbackEnd) {
      const p = smooth((s - dissolveEnd) / (pullbackEnd - dissolveEnd));
      return {
        phase: 'pullback',
        blurPx: mix(CLOSE_UP_BLUR_PX, 0, p),
        outgoing: { ...outgoingCamera(zoom), opacity: 0 },
        incoming: incomingCamera(zoomBetween(zoom, 1, p), {
          x: mix(g.bridgeFocus.x, center.x, p),
          y: mix(g.bridgeFocus.y, exitTravel + center.y - g.outgoingHeight, p),
        }),
      };
    }
    const y = -(exitTravel + s - pullbackEnd);
    return {
      phase: 'continue',
      blurPx: 0,
      outgoing: { scale: 1, x: 0, y, opacity: 0 },
      incoming: { scale: 1, x: 0, y, opacity: 1 },
    };
  }

  return { frameAt, travel, approach, zoomEnd, dissolveEnd, pullbackEnd, naturalTravel, center };
}
