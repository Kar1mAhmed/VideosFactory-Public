// A video's poster frame in a list row: a small 9:16 box that keeps its shape while the picture
// loads, and stays an empty box when there is no poster. Decorative: the row names the video.
export interface ThumbProps {
  /** The poster URL; nothing for an empty box. */
  src?: string | null;
  /** "md" (default) fits a row beside other things; "lg" is the row's main picture (the Videos table). */
  size?: "md" | "lg";
}

export function Thumb({ src, size = "md" }: ThumbProps) {
  const className = size === "lg" ? "thumb lg" : "thumb";
  return src ? <img className={className} src={src} alt="" loading="lazy" /> : <span className={className} aria-hidden="true" />;
}
