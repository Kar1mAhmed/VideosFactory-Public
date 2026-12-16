// The pictures on the public home page. The frames are real: example frames of the starter styles
// (seed/styles/<slug>/examples), copied to public/home/ so the page loads them without signing in.
// Around them, small drawings of the dashboard's own screens (the Styles page, a week of posts),
// built from tokens so they follow the theme. Sample content is hidden from screen readers.
import type { Platform } from "../../../../../shared/domain/platforms";
import { Icon, PlatformLogo } from "../../../ui";

/** A starter style and its three example frames (public/home/<slug>-0N.jpg). */
export interface HomeStyle {
  slug: string;
  name: string;
  look: string;
  frames: [string, string, string];
}

export const HOME_STYLES: HomeStyle[] = [
  {
    slug: "paper-cutout",
    name: "Paper Cutout",
    look: "Craft-paper characters",
    frames: [
      "A man turning into a cat in bed, paper confetti flying",
      "A dad and kid bumping in the dark, phone beams waving",
      "A paper cat with an Arabic fact: 32 muscles in each ear",
    ],
  },
  {
    slug: "sports-desk",
    name: "Sports Desk",
    look: "Live sports-feed explainer",
    frames: ["Runners crouched on a start line under a big sun", "A 1904 car passing tired runners", "A winner with a rosette at the finish"],
  },
  {
    slug: "dark-dream",
    name: "Dark Dream",
    look: "Generated dark fantasy",
    frames: [
      "Two hooded figures in a boat entering a glowing cave",
      "A ruined spire glowing magenta under a huge moon",
      "A knight in armour on a mossy throne",
    ],
  },
  {
    slug: "abyss",
    name: "Abyss",
    look: "Cinematic deep ocean",
    frames: ["A phone above a glowing sea line sending a message", "An undersea cable cut open in layers", "A glowing globe with a statistic"],
  },
  {
    slug: "isometric-cutaway",
    name: "Isometric Cutaway",
    look: "Diorama world, cut open",
    frames: [
      "A small coast block with a phone and a landing station",
      "A cut-away ocean block with a cable on the sea floor",
      "A crossing counter over the ocean block",
    ],
  },
];

export const frameSrc = (slug: string, i: number) => `/home/${slug}-0${i + 1}.jpg`;

/** Every real frame of the starter styles, moving slowly sideways (paused on hover). */
export function StyleStrip() {
  const frames = HOME_STYLES.flatMap((s) => s.frames.map((alt, i) => ({ s, alt, i })));
  const row = (copy: boolean) =>
    frames.map(({ s, alt, i }) => (
      <figure key={`${copy ? "b" : "a"}-${s.slug}-${i}`} className="home-strip-frame">
        <img src={frameSrc(s.slug, i)} alt={copy ? "" : `${s.name} style: ${alt}`} width={540} height={960} loading="lazy" />
        <figcaption>{s.name}</figcaption>
      </figure>
    ));
  return (
    <div className="home-strip">
      <div className="home-strip-track">
        {row(false)}
        <div className="home-strip-copy" aria-hidden="true">
          {row(true)}
        </div>
      </div>
    </div>
  );
}

const NAV = ["Projects", "Ideas", "Scripts", "Styles", "Sounds", "Publishing", "Analytics"];

/** The dashboard's Styles page, drawn small, with the real cover frames. */
export function StylesMock() {
  return (
    <div className="home-win" role="img" aria-label="The Styles library in the Videos Factory dashboard">
      <div className="home-win-bar" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="home-win-app" aria-hidden="true">
        <div className="home-win-side">
          {NAV.map((n) => (
            <span key={n} className={n === "Styles" ? "on" : undefined}>
              {n}
            </span>
          ))}
        </div>
        <div className="home-win-main">
          <strong className="home-win-title">Styles</strong>
          <div className="home-win-tiles">
            {HOME_STYLES.map((s) => (
              <div key={s.slug} className="home-win-tile">
                <img src={frameSrc(s.slug, 0)} alt="" width={540} height={960} loading="lazy" />
                <b>{s.name}</b>
                <span>{s.look}</span>
              </div>
            ))}
            <div className="home-win-tile new">
              <Icon name="palette" size={22} strokeWidth={2} />
              <b>+ New style</b>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The platforms, in the dashboard's order, with the time used in the week drawing. */
export const PLATFORMS: { platform: Platform; name: string; time: string }[] = [
  { platform: "tiktok", name: "TikTok", time: "18:00" },
  { platform: "youtube", name: "YouTube", time: "12:30" },
  { platform: "instagram", name: "Instagram", time: "19:00" },
  { platform: "facebook", name: "Facebook", time: "20:00" },
];

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const [TT, YT, IG, FB] = PLATFORMS;
/** Two rows of posts, Monday to Friday: sample content. */
const WEEK = [TT, YT, TT, IG, TT, IG, FB, YT, FB, YT];

/** A week of scheduled posts across the four platforms. */
export function WeekMock() {
  return (
    <div className="home-week" role="img" aria-label="A week of videos scheduled to TikTok, YouTube, Instagram and Facebook">
      {DAYS.map((d) => (
        <span key={d} className="home-week-day" aria-hidden="true">
          {d}
        </span>
      ))}
      {WEEK.map((p, i) => (
        <span key={i} className="home-week-post" aria-hidden="true">
          <PlatformLogo platform={p.platform} size={16} />
          <span>
            {p.name}
            <small>{p.time}</small>
          </span>
        </span>
      ))}
    </div>
  );
}

const CHANNELS: { platform: Platform; name: string; status: string; tone: "ok" | "warn" | "info" }[] = [
  { platform: "tiktok", name: "TikTok", status: "Scheduled · Fri 18:00", tone: "warn" },
  { platform: "youtube", name: "YouTube", status: "Posted", tone: "ok" },
  { platform: "instagram", name: "Instagram", status: "Uploading", tone: "info" },
  { platform: "facebook", name: "Facebook", status: "Posted", tone: "ok" },
];

/** The hero picture: the dashboard with a script under review, Claude's reply to the comment, and
 *  where the video goes, with two notes floating beside it. Sample content. */
export function HeroMock() {
  return (
    <div className="home-hero-pic">
      <div
        className="home-win"
        role="img"
        aria-label="The Videos Factory dashboard: a script reviewed with Claude, and its video posted and scheduled on four platforms"
      >
        <div className="home-win-bar" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="home-win-app" aria-hidden="true">
          <div className="home-win-side">
            {NAV.map((n) => (
              <span key={n} className={n === "Scripts" ? "on" : undefined}>
                {n}
              </span>
            ))}
          </div>
          <div className="home-win-main">
            <div className="home-win-head">
              <strong className="home-win-title">Why cats sleep 16 hours</strong>
              <span className="home-chip home-chip-ok">Approved</span>
            </div>
            <p className="home-script">
              A cat sleeps two thirds of its life. <mark>That is 10 years asleep</mark> for a cat that lives to 15. So what is it doing in there?
            </p>
            <div className="home-comment">
              <span className="home-claude">C</span>
              <p>
                <b>Claude</b> Version 3 opens on the surprise fact and ends with a question, as you asked.
              </p>
            </div>
            <ul className="home-chans">
              {CHANNELS.map((c) => (
                <li key={c.platform}>
                  <PlatformLogo platform={c.platform} size={16} />
                  <span>{c.name}</span>
                  <span className={`home-chip home-chip-${c.tone}`}>{c.status}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
      <span className="home-note-chip n1" aria-hidden="true">
        <span className="home-dot" />
        Script approved
      </span>
      <span className="home-note-chip n2" aria-hidden="true">
        <PlatformLogo platform="tiktok" size={16} />
        Scheduled · Fri 18:00
      </span>
    </div>
  );
}
