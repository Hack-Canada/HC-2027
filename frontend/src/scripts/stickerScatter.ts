import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

type StickerScatterOptions = {
	section: HTMLElement;
	itemSelector: string;
	sourceSelector: string;
	minWidth?: number;
};

export function initializeStickerScatter({
	section,
	itemSelector,
	sourceSelector,
	minWidth = 700,
}: StickerScatterOptions) {
	const media = gsap.matchMedia();
	const stickers = gsap.utils.toArray<HTMLElement>(itemSelector, section);
	const source = section.querySelector<HTMLElement>(sourceSelector);

	if (!source || stickers.length === 0) {
		gsap.set(stickers, { autoAlpha: 1 });
		return () => media.revert();
	}

	media.add(
		`(max-width: ${minWidth - 0.02}px), (prefers-reduced-motion: reduce)`,
		() => {
			gsap.set(stickers, {
				autoAlpha: 1,
				x: 0,
				y: 0,
				rotation: 0,
				scale: 1,
			});
		},
	);

	media.add(
		`(min-width: ${minWidth}px) and (prefers-reduced-motion: no-preference)`,
		() => {
			let timeline: gsap.core.Timeline | null = null;
			let scrollTrigger: ScrollTrigger | null = null;
			let resizeFrame = 0;

			const clearAnimation = () => {
				scrollTrigger?.kill();
				timeline?.kill();
				scrollTrigger = null;
				timeline = null;

				gsap.set(stickers, {
					clearProps: 'x,y,scale,rotation,visibility,transformOrigin,willChange',
				});
			};

			const build = () => {
				clearAnimation();

				const sourceRect = source.getBoundingClientRect();
				const sourceX = sourceRect.left + sourceRect.width * 0.52;
				const sourceY = sourceRect.top + sourceRect.height * 0.62;

				const starts = stickers.map((sticker, index) => {
					const rect = sticker.getBoundingClientRect();
					const spread = index - (stickers.length - 1) / 2;

					return {
						sticker,
						x: sourceX - (rect.left + rect.width / 2) + spread * 3,
						y: sourceY - (rect.top + rect.height / 2) + Math.abs(spread) * 2,
						rotation: spread * 4,
					};
				});

				starts.forEach(({ sticker, x, y, rotation }) => {
					gsap.set(sticker, {
						x,
						y,
						rotation,
						scale: 0.22,
						autoAlpha: 0,
						transformOrigin: '50% 50%',
						willChange: 'transform, opacity',
					});
				});

				timeline = gsap.timeline({ paused: true });
				const revealGap = 0.42;

				starts.forEach(({ sticker }, index) => {
					const startAt = index * revealGap;

					timeline?.to(
						sticker,
						{
							autoAlpha: 1,
							duration: 0.1,
							ease: 'power1.out',
						},
						startAt,
					);

					timeline?.to(
						sticker,
						{
							x: 0,
							y: 0,
							rotation: 0,
							scale: 1,
							duration: 0.52,
							ease: 'power2.out',
						},
						startAt,
					);
				});

				scrollTrigger = ScrollTrigger.create({
					trigger: source,
					start: 'top 120%',
					end: 'top 55%',
					animation: timeline,
					scrub: 0.5,
					invalidateOnRefresh: false,
				});
			};

			const scheduleBuild = () => {
				window.cancelAnimationFrame(resizeFrame);
				resizeFrame = window.requestAnimationFrame(build);
			};

			window.addEventListener('resize', scheduleBuild);
			document.fonts?.ready.then(scheduleBuild);

			if (document.readyState === 'complete') {
				scheduleBuild();
			} else {
				window.addEventListener('load', scheduleBuild, { once: true });
			}

			return () => {
				window.cancelAnimationFrame(resizeFrame);
				window.removeEventListener('load', scheduleBuild);
				window.removeEventListener('resize', scheduleBuild);
				clearAnimation();
			};
		},
	);

	return () => media.revert();
}
