import React from 'react';
import {Composition} from 'remotion';
import {DirectionA} from './A';
import {DirectionB} from './B';
import {DirectionC} from './C';
import {FontGate} from './fonts';
import {DURATION, FPS} from './lib';

// Videos are local to the machine that builds them and are not in git. Register
// yours in Root.local.tsx (copy Root.local.tsx.example); never add a video here.
// require.context finds that file when it exists and matches nothing when it does not.
type LocalRoots = {keys(): string[]; (id: string): {LocalCompositions?: React.FC}};
declare const require: {context(dir: string, deep: boolean, filter: RegExp): LocalRoots};
const localRoots = require.context('.', false, /^\.\/Root\.local\.tsx$/);
const LocalCompositions = localRoots
	.keys()
	.map((key) => localRoots(key).LocalCompositions)
	.find((found) => found !== undefined);

const gated = (Scene: React.FC): React.FC => {
	const Gated: React.FC = () => (
		<FontGate>
			<Scene />
		</FontGate>
	);
	return Gated;
};

const A = gated(DirectionA);
const B = gated(DirectionB);
const C = gated(DirectionC);

export const Root: React.FC = () => (
	<>
		<Composition id="A" component={A} width={1080} height={1920} fps={FPS} durationInFrames={DURATION} />
		<Composition id="B" component={B} width={1920} height={1080} fps={FPS} durationInFrames={DURATION} />
		<Composition id="C" component={C} width={1080} height={1920} fps={FPS} durationInFrames={DURATION} />
		{LocalCompositions ? <LocalCompositions /> : null}
	</>
);
