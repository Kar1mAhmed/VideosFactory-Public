// The app icon, next to the product's name. One picture everywhere: the browser tab, the website and
// the app pages on TikTok, Meta and Google (app reviews refuse an icon that differs between them).

export interface AppIconProps {
  size?: "sm" | "md" | "lg";
}

/** Always written next to the name, so it is hidden from screen readers. */
export function AppIcon({ size = "md" }: AppIconProps) {
  return <img className={`app-icon${size === "md" ? "" : ` ${size}`}`} src="/favicon.svg?v=2" alt="" />;
}
