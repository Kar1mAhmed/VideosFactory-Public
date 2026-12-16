import React, {useMemo} from 'react';
import {AbsoluteFill, Easing, interpolate, interpolateColors, useCurrentFrame} from 'remotion';
import {EASE_IO, EASE_OUT, f, measure, ramp} from './lib';

const BLUE = '#12355B';
const GRID = '#1E4A78';
const LINE = '#EAF2F8';
const YELLOW = '#FFD166';

const W = 1080;
const H = 1920;
const WORLD_W = 3000;
const WORLD_H = 3400;
const CAPTION_FONT = 'Barlow Condensed';
const LABEL_FONT = 'Space Mono';

// ------------------------------------------------------------ world geometry
const AX = 540; // left phone / descent
const BX = 2460; // right phone / ascent
const PHONE_Y = 700;
const PORT_Y = 840; // bottom edge of both phones, also the land line
const SEA_Y = 1300;
const FLOOR_Y = 2900;
const BED_Y = 2912; // drawn sea-floor line; the cable rests on it

// The signal path runs phone centre -> floor -> across -> phone centre.
const DOWN = FLOOR_Y - PHONE_Y; // 2200
const ACROSS = BX - AX; // 1920
const TOTAL = DOWN * 2 + ACROSS; // 6320
const CABLE_START = PORT_Y - PHONE_Y; // the visible cable starts at the phone's port
const CABLE_END = TOTAL - CABLE_START;

const pointAt = (s: number): [number, number] => {
	if (s <= DOWN) return [AX, PHONE_Y + s];
	if (s <= DOWN + ACROSS) return [AX + (s - DOWN), FLOOR_Y];
	return [BX, FLOOR_Y - (s - DOWN - ACROSS)];
};
/** Polyline along the signal path between two distances. */
const pathBetween = (a: number, b: number) => {
	const pts = [pointAt(a)];
	for (const corner of [DOWN, DOWN + ACROSS]) {
		if (corner > a && corner < b) pts.push(pointAt(corner));
	}
	pts.push(pointAt(b));
	return pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
};

const roundRect = (x: number, y: number, w: number, h: number, r: number) =>
	`M${x + r} ${y} H${x + w - r} A${r} ${r} 0 0 1 ${x + w} ${y + r} V${y + h - r} A${r} ${r} 0 0 1 ${x + w - r} ${y + h} H${x + r} A${r} ${r} 0 0 1 ${x} ${y + h - r} V${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z`;
const ring = (cx: number, cy: number, r: number) =>
	`M${cx - r} ${cy} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0`;

const phoneBody = (cx: number) => roundRect(cx - 75, PHONE_Y - 140, 150, 280, 22);
const phoneDetail = (cx: number) =>
	`${roundRect(cx - 61, PHONE_Y - 108, 122, 200, 6)} M${cx - 20} ${PHONE_Y - 124} H${cx + 20} ${ring(cx, PHONE_Y + 116, 8)}`;
const land = (x0: number, x1: number) => {
	let d = `M${x0} ${PORT_Y} H${x1}`;
	for (let x = x0 + 60; x <= x1; x += 60) d += ` M${x} ${PORT_Y} l-22 24`;
	return d;
};
const mast = (x: number) =>
	`M${x - 30} ${PORT_Y} L${x} 527 L${x + 30} ${PORT_Y} M${x - 20} 740 H${x + 20} M${x - 10} 640 H${x + 10} ` +
	`${ring(x, 520, 7)} ` +
	`M${x - 24} 496 A34 34 0 0 0 ${x - 24} 544 M${x + 24} 496 A34 34 0 0 1 ${x + 24} 544 ` +
	`M${x - 42} 478 A60 60 0 0 0 ${x - 42} 562 M${x + 42} 478 A60 60 0 0 1 ${x + 42} 562`;
const wave = (x0: number, x1: number) => {
	let d = `M${x0} ${SEA_Y} q15 -9 30 0`;
	for (let x = x0 + 30; x < x1; x += 30) d += ' t30 0';
	return d;
};
const fish = (cx: number, cy: number) =>
	`M${cx - 50} ${cy} Q${cx - 8} ${cy - 36} ${cx + 40} ${cy} Q${cx - 8} ${cy + 36} ${cx - 50} ${cy} Z ` +
	`M${cx + 40} ${cy} L${cx + 72} ${cy - 24} V${cy + 24} Z ${ring(cx - 28, cy - 5, 3)}`;

// Low cargo ship: kept under y = 1244 so the caption plate never covers it.
const SHIP =
	'M760 1264 H960 L940 1294 H784 Z M786 1264 V1244 H826 V1264 M850 1264 V1250 H934 V1264 M892 1250 V1264';
const RIDGE = `M1240 ${BED_Y} L1330 2790 L1400 2836 L1480 2740 L1570 2812 L1640 2766 L1760 ${BED_Y}`;
const ENVELOPE = 'M-30 -21 H30 V21 H-30 Z M-30 -21 L0 4 L30 -21';

const GRID_PATH = (() => {
	let d = '';
	for (let x = 0; x <= WORLD_W; x += 60) d += `M${x} 0 V${WORLD_H} `;
	for (let y = 0; y <= WORLD_H; y += 60) d += `M0 ${y} H${WORLD_W} `;
	return d;
})();

// Depth ticks, evenly spaced from sea level to the floor.
const DEPTHS = ['SEA LEVEL', '-1,000 M', '-2,000 M', '-3,000 M'].map((label, i) => ({
	label,
	y: SEA_Y + ((FLOOR_Y - SEA_Y) * i) / 3,
	// Reveal window in seconds, shortly before the camera reaches each one.
	at: [0.9, 1.2, 3.3, 4.0][i],
	// The wave and the sea floor already mark the first and last level.
	rule: i === 1 || i === 2,
}));

/** Stroke reveal: draws the first `p` of the path (pathLength is normalised to 1). */
const Draw: React.FC<{d: string; p: number; w?: number; stroke?: string}> = ({d, p, w = 4, stroke = LINE}) =>
	p <= 0 ? null : (
		<path
			d={d}
			pathLength={1}
			strokeDasharray={`${p} 2`}
			fill="none"
			stroke={stroke}
			strokeWidth={w}
			strokeLinecap="round"
			strokeLinejoin="round"
		/>
	);

// ------------------------------------------------------------------ captions
const CAPTIONS = [
	{at: 0, text: 'SEND A MESSAGE OVERSEAS.'},
	{at: 1.9, text: 'IT LEAVES YOUR PHONE,'},
	{at: 3.4, text: 'DIVES TO THE OCEAN FLOOR,'},
	{at: 5.3, text: 'AND RACES THROUGH A GLASS CABLE AS PULSES OF LIGHT.'},
	{at: 8.3, text: 'THEN IT SURFACES ON THE OTHER SIDE.'},
];
const CAPTION_SIZE = 60;
const CAPTION_PITCH = 70;
const PLATE = {x: 124, y: 1040, w: 832, h: 184};
const CLAMP = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** One line if it fits the plate, otherwise the most balanced two-line split. */
const wrapCaption = (text: string) => {
	const width = (t: string) => measure(t, CAPTION_FONT, 600).w * CAPTION_SIZE;
	if (width(text) <= PLATE.w - 72) return [text];
	const words = text.split(' ');
	let best = [text];
	let bestW = Infinity;
	for (let i = 1; i < words.length; i++) {
		const a = words.slice(0, i).join(' ');
		const b = words.slice(i).join(' ');
		const widest = Math.max(width(a), width(b));
		if (widest < bestW) {
			bestW = widest;
			best = [a, b];
		}
	}
	return best;
};

const Captions: React.FC = () => {
	const frame = useCurrentFrame();
	const {lines, cap} = useMemo(
		() => ({
			lines: CAPTIONS.map((c) => wrapCaption(c.text)),
			cap: measure('H', CAPTION_FONT, 600).asc * CAPTION_SIZE,
		}),
		[],
	);
	let idx = 0;
	CAPTIONS.forEach((c, i) => {
		if (frame >= f(c.at)) idx = i;
	});
	const start = f(CAPTIONS[idx].at);
	const next = idx + 1 < CAPTIONS.length ? f(CAPTIONS[idx + 1].at) : null;
	// Arrive over 8 frames with the strong ease-out; leave in 4, just before the next cue.
	const enter = idx === 0 ? 1 : interpolate(frame, [start - 1, start + 7], [0, 1], {...CLAMP, easing: EASE_OUT});
	const exit =
		next === null ? 1 : interpolate(frame, [next - 5, next - 1], [1, 0], {...CLAMP, easing: Easing.in(Easing.quad)});
	const cy = PLATE.y + PLATE.h / 2;
	const n = lines[idx].length;

	return (
		<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', left: 0, top: 0}}>
			<rect x={PLATE.x} y={PLATE.y} width={PLATE.w} height={PLATE.h} fill={BLUE} stroke={LINE} strokeWidth={3} />
			<g opacity={enter * exit} transform={`translate(0 ${(1 - enter) * 18})`}>
				{lines[idx].map((line, i) => (
					<text
						key={line}
						x={W / 2}
						y={cy + (i - (n - 1) / 2) * CAPTION_PITCH + cap / 2}
						textAnchor="middle"
						fontFamily={CAPTION_FONT}
						fontWeight={600}
						fontSize={CAPTION_SIZE}
						fill={LINE}
					>
						{line}
					</text>
				))}
			</g>
		</svg>
	);
};

// --------------------------------------------------------------------- scene
export const DirectionC: React.FC = () => {
	const frame = useCurrentFrame();
	const draw = (t0: number, t1: number) => ramp(frame, t0, t1, EASE_IO);

	// Camera: three eased moves with holds between.
	const down = ramp(frame, 1.9, 5.0, EASE_IO);
	const across = ramp(frame, 5.3, 8.0, EASE_IO);
	const up = ramp(frame, 8.3, 9.6, EASE_IO);
	const camX = AX + ACROSS * across;
	const camY = 960 + 1480 * down - 1480 * up;

	// Envelope distance along the path: it follows the camera, plus a lead that
	// keeps it a little ahead of the frame centre and moves it quickly through
	// the strip of the frame that the caption plate covers.
	const lead =
		290 * ramp(frame, 1.9, 3.4, Easing.out(Easing.quad)) +
		570 * ramp(frame, 5.0, 5.8, EASE_IO) +
		300 * ramp(frame, 8.0, 8.4, EASE_IO) +
		280 * ramp(frame, 8.4, 9.6, Easing.out(Easing.quad));
	const signal = 1480 * down + ACROSS * across + 1480 * up + lead;
	const [envX, envY] = pointAt(signal);

	// The cable draws on ahead of the signal.
	const intro = CABLE_START + 780 * draw(0.3, 1.6);
	const tip = Math.min(CABLE_END, Math.max(intro, signal + 320));
	const lit = Math.min(CABLE_END, signal);

	const arrive = f(9.6);
	const flash = interpolateColors(frame, [arrive, arrive + 2, arrive + 6, 299], [LINE, YELLOW, YELLOW, LINE]);

	return (
		<AbsoluteFill style={{backgroundColor: BLUE}}>
			<svg
				width={W}
				height={H}
				viewBox={`${camX - W / 2} ${camY - H / 2} ${W} ${H}`}
				style={{position: 'absolute', left: 0, top: 0}}
			>
				<path d={GRID_PATH} fill="none" stroke={GRID} strokeWidth={2} />

				{/* Left coast. Phone and land line are drawn from frame 0. */}
				<Draw d={land(60, 900)} p={1} w={3} />
				<Draw d={mast(760)} p={draw(0.2, 1.0)} w={3} />
				<Draw d={wave(0, 1140)} p={draw(0.5, 1.5)} w={3} />
				<Draw d={SHIP} p={draw(0.8, 1.6)} w={3} />

				{/* Depth ticks. */}
				{DEPTHS.map(({label, y, at, rule}) => (
					<g key={label}>
						{rule ? <Draw d={`M300 ${y} H516`} p={draw(at, at + 0.5)} w={2} /> : null}
						<text
							x={516}
							y={y - 16}
							opacity={ramp(frame, at + 0.1, at + 0.6, EASE_OUT)}
							textAnchor="end"
							fontFamily={LABEL_FONT}
							fontWeight={400}
							fontSize={38}
							fill={LINE}
						>
							{label}
						</text>
					</g>
				))}

				{/* Under water. */}
				<Draw d={fish(830, 2080)} p={draw(2.9, 3.6)} w={3} />
				<Draw d={`M0 ${BED_Y} H1240`} p={draw(3.9, 4.7)} w={3} />
				<Draw d={RIDGE} p={draw(5.9, 6.6)} w={3} />
				<Draw d={fish(1640, 2250)} p={draw(6.3, 6.8)} w={3} />
				<Draw d={`M1760 ${BED_Y} H${WORLD_W}`} p={draw(6.5, 7.4)} w={3} />

				{/* Right coast. */}
				<Draw d={wave(1860, WORLD_W)} p={draw(8.6, 9.2)} w={3} />
				<Draw d={land(2100, 2940)} p={draw(8.8, 9.3)} w={3} />
				<Draw d={mast(2240)} p={draw(9.0, 9.5)} w={3} />

				{/* Cable, then the pulses of light flowing along it up to the signal head. */}
				{tip > CABLE_START ? (
					<path d={pathBetween(CABLE_START, tip)} fill="none" stroke={LINE} strokeWidth={4} strokeLinejoin="round" />
				) : null}
				{lit > CABLE_START ? (
					<path
						d={pathBetween(CABLE_START, lit)}
						fill="none"
						stroke={YELLOW}
						strokeWidth={7}
						strokeLinejoin="round"
						strokeDasharray="30 34"
						strokeDashoffset={30 - (signal - CABLE_START)}
					/>
				) : null}

				{/* Phones. */}
				<Draw d={phoneBody(AX)} p={1} />
				<Draw d={phoneDetail(AX)} p={1} w={2} />
				<Draw d={phoneBody(BX)} p={draw(8.85, 9.45)} stroke={flash} />
				<Draw d={phoneDetail(BX)} p={draw(8.95, 9.5)} w={2} stroke={flash} />

				{/* Envelope: sits on the first phone's screen, leaves at 1.9 s. */}
				<path
					d={ENVELOPE}
					transform={`translate(${envX.toFixed(2)} ${envY.toFixed(2)})`}
					fill={BLUE}
					stroke={YELLOW}
					strokeWidth={4}
					strokeLinejoin="round"
				/>
			</svg>
			<Captions />
		</AbsoluteFill>
	);
};
