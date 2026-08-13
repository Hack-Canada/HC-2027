import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

type StickerScatterOptions = {
	section: HTMLElement;
	itemSelector: string;
	anchorIndex?: number;
	minWidth?: number;
};

/**
 * Stacks absolutely positioned stickers around one anchor sticker, then fans
 * them back out to their CSS-defined positions when the section enters view.
 * The outer wrappers are animated so draggable children keep their own x/y.
 */
export function initializeStickerScatter({
	section,
	itemSelector,
	anchorIndex = 0,
	minWidth = 700,
}: StickerScatterOptions) {
	const media = gsap.matchMedia();

	media.add(
		`(min-width: ${minWidth}px) and (prefers-reduced-motion: no-preference)`,
		() => {
			const stickers = gsap.utils.toArray<HTMLElement>(itemSelector, section);
			if (stickers.length < 2) return;

			const anchor = stickers[Math.min(anchorIndex, stickers.length - 1)];
			const middleIndex = (stickers.length - 1) / 2;

			const stackOffset = (index: number) => (index - middleIndex) * 3;
			const stackCenterX = () => section.clientWidth / 2;
			const stackCenterY = () => anchor.offsetTop + anchor.offsetHeight / 2;

			const setStackedState = () => {
				gsap.set(stickers, {
					x: (index, sticker) =>
						stackCenterX() -
						(sticker.offsetLeft + sticker.offsetWidth / 2) +
						stackOffset(index),
					y: (index, sticker) =>
						stackCenterY() -
						(sticker.offsetTop + sticker.offsetHeight / 2) +
						stackOffset(index) * 0.7,
					rotation: (index) => stackOffset(index) * 1.15,
					scale: 0.84,
				});
			};

			setStackedState();

			const timeline = gsap.timeline({ paused: true });

			timeline.to(stickers, {
					x: 0,
					y: 0,
					rotation: 0,
					scale: 1,
					duration: 1.05,
					ease: 'back.out(1.15)',
				stagger: {
					each: 0.14,
					from: 'center',
				},
					overwrite: 'auto',
				});

			const scrollTrigger = ScrollTrigger.create({
				trigger: section,
				start: 'top 60%',
				animation: timeline,
				toggleActions: 'play none none reverse',
				invalidateOnRefresh: true,
			});

			const refreshStack = () => {
				if (timeline.progress() === 0) setStackedState();
			};

			ScrollTrigger.addEventListener('refreshInit', refreshStack);

			return () => {
				ScrollTrigger.removeEventListener('refreshInit', refreshStack);
				scrollTrigger.kill();
				timeline.kill();
			};
		},
	);

	return () => media.revert();
}
