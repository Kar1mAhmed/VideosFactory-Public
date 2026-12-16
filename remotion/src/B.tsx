import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {EASE_IO, EASE_OUT, ramp} from './lib';

const PAPER = '#F4F4F0';
const INK = '#1B1B1B';
const MUTED = '#6B6B6B';
const HAIRLINE = '#D6D6CF';
const GREEN = '#1F7A4D';

const W = 1920;
const H = 1080;
const SERIF = 'Fraunces';
const MONO = 'IBM Plex Mono';

// Plot box: years 0 to 30 on x, $0 to $80k on y.
const X0 = 260;
const X1 = 1600;
const Y0 = 930;
const Y1 = 300;
const xOf = (year: number) => X0 + ((X1 - X0) * year) / 30;
const yOf = (value: number) => Y0 - ((Y0 - Y1) * value) / 80000;
const valueAt = (year: number) => 10000 * Math.pow(1.07, year);
const money = (value: number) => '$' + Math.round(value).toLocaleString('en-US');

const GRID = [0, 20000, 40000, 60000, 80000];
const YEARS = [0, 10, 20, 30];
// Curve segments: [draw start, draw end] in seconds for years 0-10, 10-20, 20-30.
const SEGMENTS: [number, number][] = [
	[2.9, 3.7],
	[4.5, 5.3],
	[6.1, 6.9],
];
const LABEL_SIZE = 38;

/** True exponential sampled every quarter year up to `head`, ending exactly on it. */
const curvePoints = (head: number) => {
	const pts: [number, number][] = [];
	for (let year = 0; year < head; year += 0.25) {
		pts.push([xOf(year), yOf(valueAt(year))]);
	}
	pts.push([xOf(head), yOf(valueAt(head))]);
	return pts;
};
const toPath = (pts: [number, number][]) =>
	pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');

// Milestone label placement, chosen so no label touches the curve, a gridline
// or another label: year 0 below-right of its dot, 10 and 20 above-left (the
// convex curve is always below that corner), 30 to the right of the plot.
const LABELS: {year: number; x: number; y: number; anchor: 'start' | 'end'}[] = [
	{year: 0, x: xOf(0) + 24, y: yOf(valueAt(0)) + 54, anchor: 'start'},
	{year: 10, x: xOf(10) - 22, y: yOf(valueAt(10)) - 26, anchor: 'end'},
	{year: 20, x: xOf(20) - 22, y: yOf(valueAt(20)) - 32, anchor: 'end'},
	{year: 30, x: xOf(30) + 26, y: yOf(valueAt(30)) + 13, anchor: 'start'},
];

export const DirectionB: React.FC = () => {
	const frame = useCurrentFrame();

	// Year at the head of the curve: three eased 10-year steps with holds between.
	const head = SEGMENTS.reduce((sum, [t0, t1]) => sum + 10 * ramp(frame, t0, t1, EASE_IO), 0);
	const headValue = valueAt(head);

	const counterIn = ramp(frame, 1.0, 1.6, EASE_OUT);
	const fill = ramp(frame, 8.0, 9.0, EASE_IO);
	const tagline = ramp(frame, 8.0, 8.9, EASE_OUT);
	const full = curvePoints(30);

	return (
		<AbsoluteFill style={{backgroundColor: PAPER}}>
			<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
				{/* Title: on screen from frame 0. */}
				<text x={120} y={150} fontFamily={SERIF} fontWeight={600} fontSize={76} fill={INK}>
					$10,000 at 7% a year
				</text>
				<text
					x={120}
					y={226 + (1 - tagline) * 22}
					opacity={tagline}
					fontFamily={SERIF}
					fontStyle="italic"
					fontWeight={500}
					fontSize={48}
					fill={GREEN}
				>
					Time does the work.
				</text>

				{/* Large counter: value at the head of the curve. */}
				<text
					x={1800}
					y={152 + (1 - counterIn) * 18}
					opacity={counterIn}
					textAnchor="end"
					fontFamily={MONO}
					fontWeight={500}
					fontSize={96}
					fill={INK}
					style={{fontVariantNumeric: 'tabular-nums'}}
				>
					{money(headValue)}
				</text>

				{/* Gridlines and y labels, 0.0 to 1.0 s. */}
				{GRID.map((value, i) => {
					const draw = ramp(frame, i * 0.07, i * 0.07 + 0.6, EASE_IO);
					const label = ramp(frame, i * 0.07 + 0.15, i * 0.07 + 0.6, EASE_OUT);
					const y = yOf(value);
					return (
						<g key={value}>
							<line
								x1={X0}
								y1={y}
								x2={X0 + (X1 - X0) * draw}
								y2={y}
								stroke={value === 0 ? MUTED : HAIRLINE}
								strokeWidth={2}
							/>
							<text
								x={X0 - 24}
								y={y + 13}
								opacity={label}
								textAnchor="end"
								fontFamily={MONO}
								fontWeight={400}
								fontSize={LABEL_SIZE}
								fill={MUTED}
							>
								{value === 0 ? '$0' : `$${value / 1000}k`}
							</text>
						</g>
					);
				})}

				{/* X ticks and year labels, 0.0 to 1.0 s. */}
				{YEARS.map((year, i) => {
					const tick = ramp(frame, 0.25 + i * 0.1, 0.65 + i * 0.1, EASE_IO);
					const label = ramp(frame, 0.3 + i * 0.1, 0.8 + i * 0.1, EASE_OUT);
					return (
						<g key={year}>
							<line x1={xOf(year)} y1={Y0} x2={xOf(year)} y2={Y0 + 14 * tick} stroke={MUTED} strokeWidth={2} />
							<text
								x={xOf(year)}
								y={Y0 + 58}
								opacity={label}
								textAnchor="middle"
								fontFamily={MONO}
								fontWeight={400}
								fontSize={LABEL_SIZE}
								fill={MUTED}
							>
								{year}
							</text>
						</g>
					);
				})}
				<text
					x={1800}
					y={Y0 + 58}
					opacity={ramp(frame, 0.5, 1.0, EASE_OUT)}
					textAnchor="end"
					fontFamily={MONO}
					fontWeight={400}
					fontSize={LABEL_SIZE}
					fill={MUTED}
				>
					years
				</text>

				{/* Area under the curve, 8.0 to 9.0 s: wipes in left to right at 12%. */}
				<clipPath id="area-reveal">
					<rect x={X0} y={0} width={(X1 - X0) * fill} height={H} />
				</clipPath>
				<path
					d={`${toPath(full)} L${X1} ${Y0} L${X0} ${Y0} Z`}
					fill={GREEN}
					opacity={0.12}
					clipPath="url(#area-reveal)"
				/>

				{/* The curve itself, drawn up to the current head year. */}
				{head > 0 ? (
					<path
						d={toPath(curvePoints(head))}
						fill="none"
						stroke={GREEN}
						strokeWidth={5}
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
				) : null}

				{/* Milestone dots and labels. */}
				{LABELS.map(({year, x, y, anchor}, i) => {
					const seg = i === 0 ? null : SEGMENTS[i - 1];
					// Dot lands as the line arrives; year 0 appears at 1.0 s.
					const dot = seg ? ramp(frame, seg[1] - 0.1, seg[1] + 0.25, EASE_OUT) : ramp(frame, 1.0, 1.4, EASE_OUT);
					// Label fades in at the start of its segment and counts with the head.
					const show = seg ? ramp(frame, seg[0], seg[0] + 0.3, EASE_OUT) : ramp(frame, 1.15, 1.65, EASE_OUT);
					const shown = seg ? Math.min(headValue, valueAt(year)) : valueAt(0);
					return (
						<g key={year}>
							<circle
								cx={xOf(year)}
								cy={yOf(valueAt(year))}
								r={11 * dot}
								fill={GREEN}
								stroke={PAPER}
								strokeWidth={4 * dot}
							/>
							<text
								x={x}
								y={y}
								opacity={show}
								textAnchor={anchor}
								fontFamily={MONO}
								fontWeight={500}
								fontSize={LABEL_SIZE}
								fill={INK}
								style={{fontVariantNumeric: 'tabular-nums'}}
							>
								{money(shown)}
							</text>
						</g>
					);
				})}
			</svg>
		</AbsoluteFill>
	);
};
