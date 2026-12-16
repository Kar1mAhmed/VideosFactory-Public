// What a visitor who is not signed in sees at "/": what Videos Factory is (AI-made short videos:
// ideas, scripts, styles, libraries, Claude through MCP, publishing), how it works, how posting
// works (with what it does with a connected TikTok account), how to get access (by invitation),
// and the way to sign in. Platform reviews (TikTok's app audit) need a real website here, not only
// a sign-in form. The words must stay true to how the dashboard works: change them with the product.
import { useDocumentTitle } from "../../../lib/hooks";
import { AppIcon, Icon, LinkButton, PlatformLogo, buttonClass, type IconName, type TileColor } from "../../../ui";
import { HOME_STYLES, HeroMock, PLATFORMS, StyleStrip, StylesMock, WeekMock } from "../components/HomeMocks";

/** Where access is requested; the same address as the privacy policy and terms (public/*.html). */
export const ACCESS_EMAIL = "bigosm654@gmail.com";
const ACCESS_MAIL = `mailto:${ACCESS_EMAIL}?subject=Videos%20Factory%20access`;

const FEATURES: { icon: IconName; color: TileColor; title: string; text: string }[] = [
  { icon: "idea", color: "sun", title: "Ideas", text: "Collect content ideas for each channel, add notes and pick the next one to make." },
  { icon: "script", color: "lilac", title: "Scripts", text: "Claude drafts the script; you comment, ask for changes and approve. Every version is kept." },
  {
    icon: "palette",
    color: "mint",
    title: "Styles",
    text: "Palette, type, drawing method, characters, motion and sound, written down so every video looks like one hand made it.",
  },
  { icon: "music", color: "coral", title: "Libraries", text: "Sounds, music, images, voices and reusable motion pieces that every video can draw from." },
  {
    icon: "plug",
    color: "sky",
    title: "Claude, through MCP",
    text: "Connect Claude with an access token. It reads each project's brief and works with your tools and libraries.",
  },
  {
    icon: "calendar",
    color: "sun",
    title: "Scheduling",
    text: "Check each video against the platforms' rules, then post it now or schedule it to every channel.",
  },
];

const STEPS: { icon: IconName; color: TileColor; title: string; text: string }[] = [
  { icon: "palette", color: "lilac", title: "Set up", text: "Create a project for your channel, choose its style, voice, length and audience." },
  { icon: "film", color: "mint", title: "Make", text: "Claude writes the script, records the voiceover and builds the video from your libraries." },
  { icon: "shieldCheck", color: "sun", title: "Review", text: "Watch it, check it against each platform's rules and write its captions." },
  { icon: "send", color: "coral", title: "Publish", text: "Post it now or schedule it, then follow its views and links." },
];

const POSTING = [
  "Post now or pick a time for each channel",
  "Rule checks before anything goes out: length, size, captions",
  "A failed post is explained in plain words, with Try again",
  "Links and views for every posted video",
];

export interface HomePageProps {
  /** A signed-in visitor gets "Open dashboard" (to /projects) in place of Sign in. */
  signedIn?: boolean;
}

export function HomePage({ signedIn = false }: HomePageProps) {
  const enter = signedIn ? { to: "/projects", label: "Open dashboard" } : { to: "/login", label: "Sign in" };
  useDocumentTitle("AI-made short videos, posted everywhere");
  return (
    <div className="home">
      <header className="home-wrap home-nav">
        <a className="home-brand" href="/">
          <AppIcon />
          Videos Factory
        </a>
        <nav className="home-links" aria-label="On this page">
          <a href="#styles">Styles</a>
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#publishing">Publishing</a>
          <a href="#access">Access</a>
        </nav>
        <LinkButton to={enter.to} variant="ghost" size="sm">
          {enter.label}
        </LinkButton>
      </header>

      <main>
        <section className="home-wrap home-hero">
          <div className="home-hero-text">
            <h1 className="home-h1">Short videos made with AI, posted everywhere</h1>
            <p className="home-lead">
              Plan ideas, write scripts and keep one consistent style for every channel. Claude makes the videos from your libraries, and you schedule them to
              TikTok, YouTube, Instagram and Facebook.
            </p>
            <div className="home-actions">
              <a className={buttonClass({})} href={ACCESS_MAIL}>
                Request access
                <Icon name="arrowRight" strokeWidth={2} />
              </a>
              <LinkButton to={enter.to} variant="ghost">
                {enter.label}
              </LinkButton>
            </div>
            <ul className="home-plats" aria-label="Platforms you can post to">
              {PLATFORMS.map((p) => (
                <li key={p.name}>
                  <PlatformLogo platform={p.platform} size={18} />
                  {p.name}
                </li>
              ))}
            </ul>
          </div>
          <HeroMock />
        </section>

        <section id="styles" className="home-band home-styles" aria-labelledby="home-styles">
          <div className="home-wrap home-split">
            <div className="home-reveal">
              <h2 id="home-styles" className="home-h2">
                Every channel gets a look of its own
              </h2>
              <p className="home-sub">
                A style is more than colours: how things are drawn, the characters, captions, motion and sound, with example frames. Claude follows it on every
                video, so ten videos look like one hand made them.
              </p>
              <ul className="home-style-list">
                {HOME_STYLES.map((st) => (
                  <li key={st.slug}>
                    <b>{st.name}</b>
                    <span>{st.look}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="home-reveal">
              <StylesMock />
            </div>
          </div>
          <StyleStrip />
          <p className="home-wrap home-caption">Real frames from the starter styles that come with every workspace.</p>
        </section>

        <section id="features" className="home-band" aria-labelledby="home-features">
          <div className="home-wrap">
            <h2 id="home-features" className="home-h2">
              Everything a video needs, in one place
            </h2>
            <p className="home-sub">
              The dashboard keeps what Claude needs to make a video that looks like your channel, every time, so nobody copies prompts between chats.
            </p>
            <ul className="home-grid">
              {FEATURES.map((f) => (
                <li key={f.title} className="home-card home-reveal">
                  <span className={`home-icon bg-${f.color}`} aria-hidden="true">
                    <Icon name={f.icon} size={22} strokeWidth={2} />
                  </span>
                  <h3 className="home-h3">{f.title}</h3>
                  <p>{f.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="how" className="home-band" aria-labelledby="home-how">
          <div className="home-wrap">
            <h2 id="home-how" className="home-h2">
              From idea to posted in four steps
            </h2>
            <ol className="home-steps">
              {STEPS.map((s) => (
                <li key={s.title} className={`home-reveal bg-${s.color}`}>
                  <Icon name={s.icon} size={24} strokeWidth={2} />
                  <h3 className="home-h3">{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="publishing" className="home-band" aria-labelledby="home-publishing">
          <div className="home-wrap home-split">
            <div>
              <h2 id="home-publishing" className="home-h2">
                Post to every platform from one screen
              </h2>
              <p className="home-sub">
                Connect your own accounts once. Each video gets its own settings per channel, and nothing goes out until you press the button.
              </p>
              <ul className="home-ticks">
                {POSTING.map((t) => (
                  <li key={t}>
                    <Icon name="check" size={20} />
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <WeekMock />
          </div>

          <div className="home-wrap">
            <div className="home-note" aria-labelledby="home-tiktok">
              <h3 id="home-tiktok" className="home-h3">
                Posting to TikTok
              </h3>
              <ul>
                <li>You connect your own TikTok account by signing in with TikTok and approving the permissions it shows.</li>
                <li>We read your TikTok display name and profile picture so you always see which account a video goes to.</li>
                <li>
                  Before each post you choose who can see it, whether comments, Duet and Stitch are allowed, and whether it is commercial content. Nothing is
                  chosen for you, and nothing is posted until you press the button.
                </li>
                <li>We upload the video as it is: no watermark, logo or text is added.</li>
                <li>You can disconnect the account at any time; its stored sign-in is deleted.</li>
              </ul>
            </div>
          </div>
        </section>

        <section id="access" className="home-wrap" aria-labelledby="home-access">
          <div className="home-cta">
            <div>
              <h2 id="home-access" className="home-h2">
                Make your next video here
              </h2>
              <p>
                Videos Factory is open to creators and small teams by invitation. Email <a href={ACCESS_MAIL}>{ACCESS_EMAIL}</a> and we will send you an invite
                link.
              </p>
            </div>
            <a className={buttonClass({}, "home-cta-btn")} href={ACCESS_MAIL}>
              Request access
            </a>
          </div>
        </section>
      </main>

      <footer className="home-wrap home-foot">
        <span>© 2026 Videos Factory</span>
        <nav aria-label="Legal">
          <a href="/privacy.html">Privacy policy</a>
          <a href="/terms.html">Terms of service</a>
          <a href={`mailto:${ACCESS_EMAIL}`}>Contact</a>
        </nav>
      </footer>
    </div>
  );
}
