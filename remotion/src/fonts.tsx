import React, {useEffect, useState} from 'react';
import {cancelRender, continueRender, delayRender} from 'remotion';

// Local @fontsource packages: the woff2 files are bundled by webpack, so
// rendering never touches the network.
import '@fontsource/anton/400.css';
import '@fontsource/archivo/600.css';
import '@fontsource/fraunces/600.css';
import '@fontsource/fraunces/500-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/space-mono/400.css';

const FACES = [
	'400 40px "Anton"',
	'600 40px "Archivo"',
	'600 40px "Fraunces"',
	'italic 500 40px "Fraunces"',
	'400 40px "IBM Plex Mono"',
	'500 40px "IBM Plex Mono"',
	'600 40px "Barlow Condensed"',
	'400 40px "Space Mono"',
];

/** Holds the render until every font face is loaded, then mounts children. */
export const FontGate: React.FC<{children: React.ReactNode}> = ({children}) => {
	const [ready, setReady] = useState(false);
	const [handle] = useState(() => delayRender('Loading local fonts'));

	useEffect(() => {
		Promise.all(FACES.map((face) => document.fonts.load(face, 'AZaz09$,.:-%')))
			.then((loaded) => {
				loaded.forEach((faces, i) => {
					if (faces.length === 0) {
						throw new Error(`Font face did not load: ${FACES[i]}`);
					}
				});
				setReady(true);
			})
			.catch((err) => cancelRender(err));
	}, []);

	useEffect(() => {
		if (ready) {
			continueRender(handle);
		}
	}, [ready, handle]);

	return ready ? <>{children}</> : null;
};
