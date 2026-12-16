import {Easing, interpolate} from 'remotion';

export const FPS = 30;
export const DURATION = 300;

/** Seconds to the nearest frame. */
export const f = (seconds: number) => Math.round(seconds * FPS);

/** Arrival ease from the brief: cubic-bezier(0.16, 1, 0.3, 1). */
export const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
/** Line-draw and camera ease from the brief: cubic-bezier(0.65, 0, 0.35, 1). */
export const EASE_IO = Easing.bezier(0.65, 0, 0.35, 1);

const linear = (x: number) => x;

/** 0 to 1 between two times in seconds, clamped on both sides. */
export const ramp = (
	frame: number,
	t0: number,
	t1: number,
	easing: (x: number) => number = linear,
) =>
	interpolate(frame, [f(t0), Math.max(f(t1), f(t0) + 1)], [0, 1], {
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
		easing,
	});

let ctx: CanvasRenderingContext2D | null = null;

/**
 * Measure text with a canvas. Results are per 1px of font size, so they scale
 * to any size. Only call after the fonts are loaded (inside FontGate).
 */
export const measure = (
	text: string,
	family: string,
	weight: number,
	style: 'normal' | 'italic' = 'normal',
) => {
	if (!ctx) {
		ctx = document.createElement('canvas').getContext('2d');
	}
	const c = ctx as CanvasRenderingContext2D;
	c.font = `${style} ${weight} 200px "${family}"`;
	const m = c.measureText(text);
	return {
		w: m.width / 200,
		asc: m.actualBoundingBoxAscent / 200,
		desc: m.actualBoundingBoxDescent / 200,
	};
};
