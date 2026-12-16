// Style DATA, not dashboard design: font suggestions and palette defaults of the videos. These
// values belong to the videos, so they live here as data and never in the dashboard's tokens.
import type { PaletteColor } from "../../../../shared/domain/style";

/** Fonts offered in the font fields; any Google font name works. */
export const FONT_SUGGESTIONS = [
  "Bricolage Grotesque",
  "DM Sans",
  "Sora",
  "Manrope",
  "Archivo",
  "Anton",
  "Bebas Neue",
  "Space Grotesk",
  "Inter Tight",
  "Barlow Condensed",
  "Fraunces",
  "Alfa Slab One",
  "Bagel Fat One",
  "Bangers",
  "Baloo 2",
  "Oxanium",
  "JetBrains Mono",
  "IBM Plex Mono",
  "DM Mono",
  "Space Mono",
  "Courier Prime",
  "Lemonada",
  "Changa",
  "Baloo Bhaijaan 2",
  "Lalezar",
  "Readex Pro",
  "IBM Plex Sans Arabic",
  "Cairo",
  "Rakkas",
  "Tajawal",
];

/** A palette holds 2 to 12 colours. */
export const PALETTE_MIN = 2;
export const PALETTE_MAX = 12;

/** The colour "Add a colour" starts from. */
export const newPaletteColor = (index: number): PaletteColor => ({ id: `color-${index}`, role: "support", name: "New colour", hex: "#888888", usage: "" });
