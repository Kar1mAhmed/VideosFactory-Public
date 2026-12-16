// Lets a style object carry CSS custom properties without a cast: style={{ "--w": "40%" }}. Inline
// style is only for values computed at run time (code-architecture.md, "Styling and themes").
import "react";

declare module "react" {
  interface CSSProperties {
    [property: `--${string}`]: string | number | undefined;
  }
}
