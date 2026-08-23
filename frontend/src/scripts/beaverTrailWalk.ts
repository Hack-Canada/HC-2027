import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const initialized = new WeakSet<HTMLElement>();
const desktopQuery = "(min-width: 701px) and (prefers-reduced-motion: no-preference)";
const fallbackQuery = "(max-width: 700px), (prefers-reduced-motion: reduce)";
const endpointHold = 0.08;

type Point = { x: number; y: number };

type SampledPath = {
	points: Point[];
	distances: number[];
	totalDistance: number;
};

function centerOf(element: HTMLElement) {
	const rect = element.getBoundingClientRect();

	return {
		x: rect.left + rect.width / 2,
		y: rect.top + rect.height / 2,
	};
}

function numberFromData(value: string | undefined, fallback = 0) {
	const parsed = Number.parseFloat(value ?? "");
	return Number.isFinite(parsed) ? parsed : fallback;
}

function interpolate(from: number, to: number, progress: number) {
	return from + (to - from) * progress;
}

function appendSplineSegment(
	samples: Point[],
	previous: Point,
	from: Point,
	to: Point,
	next: Point,
) {
	const distance = Math.hypot(to.x - from.x, to.y - from.y);
	const steps = Math.max(10, Math.ceil(distance / 10));
	const controlOne = {
		x: from.x + (to.x - previous.x) / 6,
		y: from.y + (to.y - previous.y) / 6,
	};
	const controlTwo = {
		x: to.x - (next.x - from.x) / 6,
		y: to.y - (next.y - from.y) / 6,
	};

	for (let step = 1; step <= steps; step += 1) {
		const progress = step / steps;
		const inverse = 1 - progress;
		samples.push({
			x:
				inverse * inverse * inverse * from.x +
				3 * inverse * inverse * progress * controlOne.x +
				3 * inverse * progress * progress * controlTwo.x +
				progress * progress * progress * to.x,
			y:
				inverse * inverse * inverse * from.y +
				3 * inverse * inverse * progress * controlOne.y +
				3 * inverse * progress * progress * controlTwo.y +
				progress * progress * progress * to.y,
		});
	}
}

function buildSmoothPath(anchors: Point[]): SampledPath {
	const softenedAnchors = anchors.map((anchor, index) => {
		if (index === 0 || index === anchors.length - 1) return anchor;

		const previous = anchors[index - 1];
		const next = anchors[index + 1];
		return {
			x: (previous.x + anchor.x * 2 + next.x) / 4,
			y: (previous.y + anchor.y * 2 + next.y) / 4,
		};
	});
	const samples = [softenedAnchors[0]];

	for (let index = 0; index < softenedAnchors.length - 1; index += 1) {
		appendSplineSegment(
			samples,
			softenedAnchors[Math.max(0, index - 1)],
			softenedAnchors[index],
			softenedAnchors[index + 1],
			softenedAnchors[Math.min(softenedAnchors.length - 1, index + 2)],
		);
	}

	const distances = [0];
	for (let index = 1; index < samples.length; index += 1) {
		const previous = samples[index - 1];
		const current = samples[index];
		distances.push(
			distances[index - 1] +
				Math.hypot(current.x - previous.x, current.y - previous.y),
		);
	}

	return {
		points: samples,
		distances,
		totalDistance: Math.max(distances[distances.length - 1], 1),
	};
}

function coordinatesAt(path: SampledPath, progress: number) {
	const clampedProgress = gsap.utils.clamp(0, 1, progress);
	const targetDistance = clampedProgress * path.totalDistance;
	let index = 1;

	while (
		index < path.distances.length - 1 &&
		path.distances[index] < targetDistance
	) {
		index += 1;
	}

	const from = path.points[index - 1];
	const to = path.points[index];
	const segmentStart = path.distances[index - 1];
	const segmentLength = Math.max(path.distances[index] - segmentStart, 0.001);
	const segmentProgress = (targetDistance - segmentStart) / segmentLength;

	return {
		x: interpolate(from.x, to.x, segmentProgress),
		y: interpolate(from.y, to.y, segmentProgress),
	};
}

function pointAt(path: SampledPath, progress: number) {
	const position = coordinatesAt(path, progress);
	const tangentRange = Math.min(0.02, 10 / path.totalDistance);
	const before = coordinatesAt(path, progress - tangentRange);
	const after = coordinatesAt(path, progress + tangentRange);

	return {
		...position,
		rotation:
			(Math.atan2(after.y - before.y, after.x - before.x) * 180) / Math.PI -
			90,
	};
}

function interpolateRotation(from: number, to: number, progress: number) {
	const difference = ((to - from + 540) % 360) - 180;
	return from + difference * progress;
}

function initializeWalker(root: HTMLElement, walker: HTMLElement) {
	const trailName = walker.dataset.beaverWalker;
	if (!trailName) return null;

	const start = root.querySelector<HTMLElement>(
		`[data-beaver-walk-start="${trailName}"]`,
	);
	const end = root.querySelector<HTMLElement>(
		`[data-beaver-walk-end="${trailName}"]`,
	);
	const footprints = Array.from(
		root.querySelectorAll<HTMLElement>(
			`[data-beaver-path-point="${trailName}"]`,
		),
	);
	const original = walker.querySelector<HTMLElement>("[data-beaver-original]");

	if (!start || !end || !original || footprints.length === 0) {
		return null;
	}

	const points = [start, ...footprints, end];
	const finalRotation = numberFromData(walker.dataset.beaverFinalRotation);
	const pathOffsetX = numberFromData(walker.dataset.beaverPathOffsetX);
	const endCenter = () => centerOf(end);
	const offsetFor = (point: HTMLElement, index: number) => {
		const pointCenter = centerOf(point);
		const destination = endCenter();
		const routeProgress = index / (points.length - 1);
		const lateralOffset =
			(root.getBoundingClientRect().width * pathOffsetX * (1 - routeProgress)) /
			100;

		return {
			x: pointCenter.x - destination.x + lateralOffset,
			y: pointCenter.y - destination.y,
		};
	};
	const buildPath = () =>
		buildSmoothPath(points.map((point, index) => offsetFor(point, index)));
	let path = buildPath();
	const state = { progress: 0 };
	const timeline = gsap.timeline({ paused: true, defaults: { ease: "none" } });
	const render = () => {
		const position = pointAt(path, state.progress);
		const settleProgress = gsap.utils.clamp(
			0,
			1,
			(state.progress - 0.86) / 0.14,
		);

		gsap.set(walker, {
			x: position.x,
			y: position.y,
			rotation: interpolateRotation(
				position.rotation,
				finalRotation,
				settleProgress,
			),
		});
	};

	timeline
		.to({}, { duration: endpointHold })
		.to(state, { progress: 1, duration: 1 })
		.to({}, { duration: endpointHold });
	timeline.eventCallback("onUpdate", render);
	render();

	const scrollTrigger = ScrollTrigger.create({
		trigger: start,
		start: "center 88%",
		endTrigger: end,
		end: "center 52%",
		animation: timeline,
		scrub: 0.55,
		invalidateOnRefresh: true,
		onRefreshInit: () => {
			path = buildPath();
		},
		onRefresh: render,
	});

	return () => {
		scrollTrigger.kill();
		timeline.kill();
		gsap.set(walker, { x: 0, y: 0, rotation: finalRotation });
	};
}

export function initializeBeaverTrailWalk(root: HTMLElement) {
	if (initialized.has(root)) return null;
	initialized.add(root);

	const walkers = Array.from(
		root.querySelectorAll<HTMLElement>("[data-beaver-walker]"),
	);
	if (walkers.length === 0) return null;

	const media = gsap.matchMedia();

	media.add(desktopQuery, () => {
		const cleanups = walkers
			.map((walker) => initializeWalker(root, walker))
			.filter((cleanup): cleanup is () => void => cleanup !== null);

		return () => cleanups.forEach((cleanup) => cleanup());
	});

	media.add(fallbackQuery, () => {
		walkers.forEach((walker) => {
			gsap.set(walker, {
				x: 0,
				y: 0,
				rotation: numberFromData(walker.dataset.beaverFinalRotation),
			});
		});
	});

	root.setAttribute("data-beaver-trail-ready", "");
	requestAnimationFrame(() => ScrollTrigger.refresh());

	return media;
}
