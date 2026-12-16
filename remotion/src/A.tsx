import React, {useMemo} from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from 'remotion';
import {EASE_IO, EASE_OUT, f, measure, ramp} from './lib';

const YELLOW = '#FFC400';
const BLACK = '#111111';
const WHITE = '#FFFFFF';
const ORANGE = '#FF5A1F';

const W = 1080;
const H = 1920;
// Safe box: 288 from the top, 672 from the bottom, 120 from each side.
const SAFE = {l: 120, t: 288, w: 840, h: 960, b: 1248};

type Word = {text: string; at: number; still?: boolean};

const CLAMP = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** One line of words. Each word hits on its timestamp and then stays still. */
const Line: React.FC<{
	words: Word[];
	x: number;
	y: number;
	fs: number;
	family: string;
	weight: number;
	fill: string;
}> = ({words, x, y, fs, family, weight, fill}) => {
	const frame = useCurrentFrame();
	const offsets = useMemo(
		() =>
			words.map((_, i) => {
				if (i === 0) return 0;
				const prefix = words.slice(0, i).map((w) => w.text).join(' ') + ' ';
				return measure(prefix, family, weight).w;
			}),
		[words, family, weight],
	);
	return (
		<>
			{words.map((word, i) => {
				const start = f(word.at);
				if (frame < start) return null;
				const p =
					word.still || word.at === 0
						? 1
						: interpolate(frame, [start, start + 5], [0, 1], {...CLAMP, easing: EASE_OUT});
				return (
					<text
						key={word.text + i}
						x={x + offsets[i] * fs}
						y={y + (1 - p) * fs * 0.22}
						fontFamily={family}
						fontWeight={weight}
						fontSize={fs}
						fill={fill}
					>
						{word.text}
					</text>
				);
			})}
		</>
	);
};

const lineText = (words: Word[]) => words.map((w) => w.text).join(' ');
const antonW = (text: string) => measure(text, 'Anton', 400).w;

// ---------------------------------------------------------------- shot 1
const S1_L1: Word[] = [{text: 'THE', at: 0}, {text: 'SUNLIGHT', at: 0.18}];
const S1_L2: Word[] = [{text: 'ON', at: 0.62}, {text: 'YOUR', at: 0.78}, {text: 'FACE', at: 0.98}];
const S1_L3: Word[] = [
	{text: 'LEFT', at: 1.6, still: true},
	{text: 'THE', at: 1.92},
	{text: 'SUN', at: 2.1},
];

const Shot1: React.FC = () => {
	const frame = useCurrentFrame();
	const L = useMemo(() => {
		const cap = measure('H', 'Anton', 400).asc;
		const fs1 = SAFE.w / antonW(lineText(S1_L1));
		const fs2 = SAFE.w / antonW(lineText(S1_L2));
		const fs3 = SAFE.w / antonW(lineText(S1_L3));
		const gap = 48;
		const pad = 64;
		const blockH = cap * fs3 + pad * 2;
		const total = cap * fs1 + gap + cap * fs2 + gap + blockH;
		const top = SAFE.t + (SAFE.h - total) / 2;
		const y1 = top + cap * fs1;
		const y2 = y1 + gap + cap * fs2;
		const blockTop = y2 + gap;
		return {fs1, fs2, fs3, y1, y2, blockTop, blockH, y3: blockTop + pad + cap * fs3};
	}, []);

	const slamStart = f(1.6);
	const slam = interpolate(frame, [slamStart, slamStart + 8], [0, 1], {...CLAMP, easing: EASE_OUT});

	return (
		<AbsoluteFill style={{backgroundColor: YELLOW}}>
			<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
				<Line words={S1_L1} x={SAFE.l} y={L.y1} fs={L.fs1} family="Anton" weight={400} fill={BLACK} />
				<Line words={S1_L2} x={SAFE.l} y={L.y2} fs={L.fs2} family="Anton" weight={400} fill={BLACK} />
				{frame >= slamStart ? (
					<g transform={`translate(${-(1 - slam) * W} 0)`}>
						<rect x={0} y={L.blockTop} width={W} height={L.blockH} fill={BLACK} />
						<Line words={S1_L3} x={SAFE.l} y={L.y3} fs={L.fs3} family="Anton" weight={400} fill={WHITE} />
					</g>
				) : null}
			</svg>
		</AbsoluteFill>
	);
};

// ---------------------------------------------------------------- shot 2
const S2_LINES: Word[][] = [
	[{text: 'EIGHT', at: 2.9}, {text: 'MINUTES', at: 3.25}],
	[{text: 'AND', at: 3.8}, {text: 'TWENTY', at: 4.0}],
	[{text: 'SECONDS', at: 4.45}, {text: 'AGO', at: 5.05}],
];
const TIMER_W = 680;
const WORDS_W = 700;
const ORBIT_X = 900;
const SUN = {y: 348, r: 60};
const EARTH = {y: 1200, r: 22, stroke: 6};

const Shot2: React.FC = () => {
	const frame = useCurrentFrame();
	const L = useMemo(() => {
		const cap = measure('H', 'Anton', 400).asc;
		const digitW = Math.max(...'0123456789'.split('').map((d) => antonW(d)));
		const colonW = antonW(':');
		const fsT = TIMER_W / (digitW * 3 + colonW);
		const timerBase = 450 + cap * fsT;
		const fsW = Math.min(100, WORDS_W / Math.max(...S2_LINES.map((l) => antonW(lineText(l)))));
		const pitch = cap * fsW + 34;
		const firstBase = timerBase + 72 + cap * fsW;
		// Cell centres for "m:ss".
		const cells = [digitW / 2, digitW + colonW / 2, digitW + colonW + digitW / 2, digitW * 2 + colonW + digitW / 2].map(
			(c) => SAFE.l + c * fsT,
		);
		return {fsT, timerBase, fsW, pitch, firstBase, cells};
	}, []);

	// Ease-out on the count; the Sun-to-Earth line is driven by the displayed
	// value, so it touches Earth on the exact frame the timer shows 8:20.
	const secs = Math.round(500 * ramp(frame, 2.9, 5.0, Easing.out(Easing.quad)));
	const chars = [String(Math.floor(secs / 60)), ':', ...String(secs % 60).padStart(2, '0').split('')];
	const lineStart = SUN.y + SUN.r;
	const lineEnd = EARTH.y - EARTH.r - EARTH.stroke / 2;

	return (
		<AbsoluteFill style={{backgroundColor: BLACK}}>
			<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
				<line
					x1={ORBIT_X}
					y1={lineStart}
					x2={ORBIT_X}
					y2={lineStart + (lineEnd - lineStart) * (secs / 500)}
					stroke={YELLOW}
					strokeWidth={4}
				/>
				<circle cx={ORBIT_X} cy={SUN.y} r={SUN.r} fill={YELLOW} />
				<circle cx={ORBIT_X} cy={EARTH.y} r={EARTH.r} fill="none" stroke={WHITE} strokeWidth={EARTH.stroke} />
				{chars.map((ch, i) => (
					<text
						key={i}
						x={L.cells[i]}
						y={L.timerBase}
						textAnchor="middle"
						fontFamily="Anton"
						fontWeight={400}
						fontSize={L.fsT}
						fill={YELLOW}
					>
						{ch}
					</text>
				))}
				{S2_LINES.map((words, i) => (
					<Line
						key={i}
						words={words}
						x={SAFE.l}
						y={L.firstBase + i * L.pitch}
						fs={L.fsW}
						family="Anton"
						weight={400}
						fill={WHITE}
					/>
				))}
			</svg>
		</AbsoluteFill>
	);
};

// ---------------------------------------------------------------- shot 3
const S3_SMALL: Word[] = [
	{text: 'YOU', at: 6.4, still: true},
	{text: 'ARE', at: 6.6},
	{text: 'LOOKING', at: 6.8},
	{text: 'AT', at: 7.25},
];

const Shot3: React.FC = () => {
	const frame = useCurrentFrame();
	const L = useMemo(() => {
		const cap = measure('H', 'Anton', 400).asc;
		const capS = measure('H', 'Archivo', 600).asc;
		const fsS = Math.min(64, SAFE.w / measure(lineText(S3_SMALL), 'Archivo', 600).w);
		const gapS = 72;
		const gapB = 48;
		const fsB = Math.min(SAFE.w / antonW('PAST.'), (SAFE.h - capS * fsS - gapS - gapB) / (2 * cap));
		const total = capS * fsS + gapS + cap * fsB * 2 + gapB;
		const top = SAFE.t + (SAFE.h - total) / 2;
		const yS = top + capS * fsS;
		const yThe = yS + gapS + cap * fsB;
		const yPast = yThe + gapB + cap * fsB;
		return {fsS, fsB, yS, yThe, yPast, cy: (yS + gapS + yPast) / 2};
	}, []);

	const land = f(7.65);
	const punch = interpolate(frame, [land, land + 9], [1.25, 1], {...CLAMP, easing: EASE_OUT});
	// 9.6 s to the last frame: yellow panel wipes up so the loop lands on shot 1.
	const wipe = interpolate(frame, [f(9.6), 299], [0, 1], {...CLAMP, easing: EASE_IO});

	return (
		<AbsoluteFill style={{backgroundColor: ORANGE}}>
			<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
				<Line words={S3_SMALL} x={SAFE.l} y={L.yS} fs={L.fsS} family="Archivo" weight={600} fill={BLACK} />
				{frame >= land ? (
					<g transform={`translate(${W / 2} ${L.cy}) scale(${punch}) translate(${-W / 2} ${-L.cy})`}>
						<text x={SAFE.l} y={L.yThe} fontFamily="Anton" fontWeight={400} fontSize={L.fsB} fill={WHITE}>
							THE
						</text>
						<text x={SAFE.l} y={L.yPast} fontFamily="Anton" fontWeight={400} fontSize={L.fsB} fill={WHITE}>
							PAST.
						</text>
					</g>
				) : null}
				{wipe > 0 ? <rect x={0} y={H * (1 - wipe)} width={W} height={H * wipe + 1} fill={YELLOW} /> : null}
			</svg>
		</AbsoluteFill>
	);
};

export const DirectionA: React.FC = () => {
	const frame = useCurrentFrame();
	if (frame < f(2.9)) return <Shot1 />;
	if (frame < f(6.4)) return <Shot2 />;
	return <Shot3 />;
};
