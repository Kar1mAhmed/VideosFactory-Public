// Cue, the start guide's character: a sun-yellow clapperboard with the play mark of the dashboard's
// icon on its belly. Its pose follows the step it explains (labels.ts, CueMood) and it holds up that
// step's icon. Drawn with tokens only, in the light theme in both themes (a sun-yellow surface,
// DESIGN.md); every movement stops under reduced motion (base.css).
import { useId } from "react";
import { Icon, type IconName } from "../../../ui";
import type { CueMood } from "../labels";

export interface GuideCharacterProps {
  mood: CueMood;
  /** The icon Cue holds up: the step it is talking about. */
  icon?: IconName;
  size?: "sm" | "lg";
}

/** The arms for each pose: [left arm path, left hand], [right arm path, right hand]. */
const ARMS: Record<CueMood, [[string, number, number], [string, number, number]]> = {
  wave: [
    ["M46 132 Q30 148 34 166", 34, 166],
    ["M154 124 Q176 108 178 84", 178, 84],
  ],
  point: [
    ["M46 132 Q30 148 34 166", 34, 166],
    ["M154 128 Q176 126 192 116", 192, 116],
  ],
  think: [
    ["M46 132 Q30 148 34 166", 34, 166],
    ["M156 146 Q164 166 120 152", 120, 152],
  ],
  action: [
    ["M46 126 Q26 114 28 94", 28, 94],
    ["M154 126 Q174 114 172 94", 172, 94],
  ],
  look: [
    ["M46 132 Q30 148 34 166", 34, 166],
    ["M154 124 Q172 100 142 94", 142, 94],
  ],
  cheer: [
    ["M46 122 Q30 100 24 76", 24, 76],
    ["M154 122 Q170 100 176 76", 176, 76],
  ],
  wait: [
    ["M46 134 Q36 154 44 170", 44, 170],
    ["M154 134 Q164 154 156 170", 156, 170],
  ],
};

/** Where the pupils look, from the middle of each eye. */
const GAZE: Record<CueMood, [number, number]> = {
  wave: [0, 2],
  point: [5, 1],
  think: [5, -6],
  action: [0, 1],
  look: [3, -2],
  cheer: [0, -1],
  wait: [0, 4],
};

function Mouth({ mood }: { mood: CueMood }) {
  if (mood === "cheer" || mood === "action")
    return (
      <g>
        <path className="cue-ink" d="M84 134 Q100 160 116 134 Z" />
        <ellipse className="cue-tongue" cx="100" cy="148" rx="7" ry="4" />
      </g>
    );
  if (mood === "look") return <ellipse className="cue-ink" cx="100" cy="142" rx="6" ry="7" />;
  if (mood === "think") return <path className="cue-line" d="M92 143 Q100 139 108 143" />;
  if (mood === "wait") return <path className="cue-line" d="M91 142 L109 142" />;
  return <path className="cue-line" d="M86 136 Q100 151 114 136" />;
}

const CONFETTI: { x: number; y: number; tone: string; r: number }[] = [
  { x: 14, y: 40, tone: "lilac", r: -20 },
  { x: 40, y: 18, tone: "mint", r: 15 },
  { x: 160, y: 16, tone: "coral", r: 30 },
  { x: 188, y: 44, tone: "sky", r: -35 },
  { x: 100, y: 8, tone: "lilac", r: 10 },
  { x: 192, y: 140, tone: "mint", r: 25 },
  { x: 6, y: 120, tone: "coral", r: -15 },
];

/** The poses with a free hand for the step's icon (thinking has its thought bubble, cheering its confetti). */
const HOLDS_SIGN: readonly CueMood[] = ["wave", "point", "action", "look"];

export function GuideCharacter({ mood, icon, size = "lg" }: GuideCharacterProps) {
  // An id that is safe inside url(#…): React's ids carry colons.
  const clip = `cue-clip-${useId().replace(/[^\w-]/g, "")}`;
  const [[leftArm, lx, ly], [rightArm, rx, ry]] = ARMS[mood];
  const [gx, gy] = GAZE[mood];
  const sleepy = mood === "wait";
  const handOnChin = mood === "think";
  const rightArmGroup = (
    <g className={mood === "wave" ? "cue-arm-wave" : undefined}>
      <path className="cue-arm" d={rightArm} />
      <circle className="cue-hand" cx={rx} cy={ry} r="7" />
    </g>
  );
  return (
    <svg className={`cue cue-${size} cue-mood-${mood}`} data-theme="light" viewBox="0 0 200 220" role="img" aria-label="Cue, your guide" focusable="false">
      {/* Remounts on a new pose, so Cue hops into it. */}
      <g key={mood} className="cue-pop">
        <ellipse className="cue-shadow" cx="100" cy="210" rx="54" ry="7" />
        {mood === "cheer"
          ? CONFETTI.map((c) => (
              <rect
                key={`${c.x}-${c.y}`}
                className={`cue-confetti cue-tone-${c.tone}`}
                x={c.x}
                y={c.y}
                width="9"
                height="5"
                rx="1.5"
                transform={`rotate(${c.r} ${c.x + 4} ${c.y + 2})`}
              />
            ))
          : null}
        <g className="cue-bob">
          <rect className="cue-ink" x="70" y="182" width="20" height="22" rx="8" />
          <rect className="cue-ink" x="110" y="182" width="20" height="22" rx="8" />

          <path className="cue-arm" d={leftArm} />
          <circle className="cue-hand" cx={lx} cy={ly} r="7" />
          {handOnChin ? null : rightArmGroup}

          <rect className="cue-body" x="44" y="76" width="112" height="112" rx="20" />
          <polygon className="cue-ink" points="93,160 93,178 108,169" />

          <g className="cue-clapper">
            <clipPath id={clip}>
              <rect x="44" y="54" width="112" height="22" rx="5" />
            </clipPath>
            <rect className="cue-slate" x="44" y="54" width="112" height="22" rx="5" />
            <g clipPath={`url(#${clip})`}>
              {[44, 72, 100, 128, 156].map((x) => (
                <polygon key={x} className="cue-ink" points={`${x},54 ${x + 14},54 ${x + 2},76 ${x - 12},76`} />
              ))}
            </g>
            <rect className="cue-outline" x="44" y="54" width="112" height="22" rx="5" />
          </g>
          <circle className="cue-ink" cx="50" cy="78" r="5" />

          <g className={sleepy ? undefined : "cue-eyes"}>
            {[78, 122].map((x) => (
              <g key={x}>
                <ellipse className="cue-eye" cx={x} cy="112" rx="14" ry="16" />
                <circle className="cue-ink" cx={x + gx} cy={114 + gy} r="7" />
                <circle className="cue-shine" cx={x + gx - 2.5} cy={111 + gy} r="2.2" />
                {sleepy ? <path className="cue-lid" d={`M${x - 15} 111 Q${x} 96 ${x + 15} 111 Z`} /> : null}
              </g>
            ))}
          </g>
          <ellipse className="cue-cheek" cx="62" cy="136" rx="8" ry="5" />
          <ellipse className="cue-cheek" cx="138" cy="136" rx="8" ry="5" />
          <Mouth mood={mood} />
          {/* Thinking, the hand rests on the chin: in front of the body. */}
          {handOnChin ? rightArmGroup : null}
        </g>

        {mood === "think" ? (
          <g className="cue-thought">
            <circle className="cue-bubble" cx="166" cy="48" r="4" />
            <circle className="cue-bubble" cx="178" cy="34" r="6" />
            <circle className="cue-bubble" cx="190" cy="16" r="8" />
          </g>
        ) : null}
        {sleepy ? (
          <g className="cue-zz">
            <text className="cue-z" x="160" y="50">
              z
            </text>
            <text className="cue-z cue-z-big" x="174" y="32">
              z
            </text>
          </g>
        ) : null}
        {icon && HOLDS_SIGN.includes(mood) ? (
          <g className="cue-sign">
            <rect className="cue-sign-card" x="4" y="10" width="40" height="40" rx="9" />
            <Icon name={icon} x="12" y="18" size={24} strokeWidth={2.2} className="cue-sign-icon" />
          </g>
        ) : null}
      </g>
    </svg>
  );
}
