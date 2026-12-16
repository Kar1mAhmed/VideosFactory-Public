## Style: Markdown style (version 1)

Style id: `<sty-id>` · scope: library

A style made by a test

### Style contract (binding on every video)

- Colours: use only the palette (Ground #F4F1EA, Surface #DDD8CC, Ink #16161A, Accent #E8453C, Support #2F5BEA). No other colours, tints included, unless the art direction guide says so.
- Fonts: Latin headline Bricolage Grotesque 800, Latin body DM Sans 500; Arabic headline Lemonada 700, Arabic body IBM Plex Sans Arabic 500. No other families.
- Drawing: flat-vector, depth layered, fill flat, corners soft, outline none, shadow none, texture none, glow never.
- Captions: lower position, sentence case, reveal per word, highlight accent-word, background none.
- Motion: fast pace, camera cuts, easing ease-out-strong, about 3s per shot.
- Characters: occasional.
- Real images (photographs and logos): welcome where the script calls for the real thing. Never place one untreated. This style has no photograph settings yet: propose a treatment that uses only its palette, texture and edge rules, show a still to a person, and save what is approved with update_style.
- Format: 9:16 at 30 fps.

### Tokens

```json
{
  "schema": 1,
  "identity": {
    "tagline": "",
    "bestFor": [],
    "avoidFor": [],
    "keywords": []
  },
  "palette": [
    {
      "id": "ground",
      "role": "ground",
      "name": "Ground",
      "hex": "#F4F1EA",
      "usage": "Background"
    },
    {
      "id": "surface",
      "role": "surface",
      "name": "Surface",
      "hex": "#DDD8CC",
      "usage": "Large shapes"
    },
    {
      "id": "ink",
      "role": "ink",
      "name": "Ink",
      "hex": "#16161A",
      "usage": "Text and outlines"
    },
    {
      "id": "accent",
      "role": "accent",
      "name": "Accent",
      "hex": "#E8453C",
      "usage": "Emphasis"
    },
    {
      "id": "support",
      "role": "support",
      "name": "Support",
      "hex": "#2F5BEA",
      "usage": "Scene colour"
    }
  ],
  "typography": {
    "latin": {
      "display": {
        "family": "Bricolage Grotesque",
        "weight": 800,
        "transform": "none"
      },
      "body": {
        "family": "DM Sans",
        "weight": 500,
        "transform": "none"
      }
    },
    "arabic": {
      "display": {
        "family": "Lemonada",
        "weight": 700,
        "transform": "none"
      },
      "body": {
        "family": "IBM Plex Sans Arabic",
        "weight": 500,
        "transform": "none"
      }
    },
    "notes": ""
  },
  "rendering": {
    "technique": "flat-vector",
    "method": "",
    "depth": "layered",
    "fill": "flat",
    "corners": "soft",
    "outline": {
      "mode": "none",
      "width": 0,
      "color": "ink"
    },
    "shadow": {
      "mode": "none",
      "opacity": 0.25,
      "offset": 12
    },
    "texture": {
      "mode": "none",
      "amount": 0.2
    },
    "glow": false
  },
  "captions": {
    "position": "lower",
    "case": "sentence",
    "reveal": "word",
    "highlight": "accent-word",
    "background": "none"
  },
  "motion": {
    "pace": "fast",
    "camera": "cuts",
    "easing": "ease-out-strong",
    "squashStretch": 0,
    "shotLengthSec": 3,
    "transitions": []
  },
  "characters": {
    "use": "occasional",
    "build": "",
    "proportions": "",
    "face": ""
  },
  "sound": {
    "musicMood": "",
    "instruments": [],
    "sfxKit": "",
    "musicUnderVoiceDb": null
  },
  "photo": {
    "use": "welcome",
    "treatment": "",
    "light": "",
    "frame": "",
    "logos": "",
    "textures": [],
    "credit": ""
  },
  "format": {
    "aspect": "9:16",
    "fps": 30
  },
  "disclosure": {
    "realistic": false
  }
}
```

### Theme module

Save this as the video's `theme.ts` and import colours and values from it. Never retype a hex value or a font name in scene code.

```ts
// Generated from the "Markdown style" style. Do not edit by hand: change the style in the dashboard.

export const colors = {
  "ground": "#F4F1EA", // ground: Background
  "surface": "#DDD8CC", // surface: Large shapes
  "ink": "#16161A", // ink: Text and outlines
  "accent": "#E8453C", // accent: Emphasis
  "support": "#2F5BEA", // support: Scene colour
} as const;

export const style = {
  "schema": 1,
  "identity": {
    "tagline": "",
    "bestFor": [],
    "avoidFor": [],
    "keywords": []
  },
  "typography": {
    "latin": {
      "display": {
        "family": "Bricolage Grotesque",
        "weight": 800,
        "transform": "none"
      },
      "body": {
        "family": "DM Sans",
        "weight": 500,
        "transform": "none"
      }
    },
    "arabic": {
      "display": {
        "family": "Lemonada",
        "weight": 700,
        "transform": "none"
      },
      "body": {
        "family": "IBM Plex Sans Arabic",
        "weight": 500,
        "transform": "none"
      }
    },
    "notes": ""
  },
  "rendering": {
    "technique": "flat-vector",
    "method": "",
    "depth": "layered",
    "fill": "flat",
    "corners": "soft",
    "outline": {
      "mode": "none",
      "width": 0,
      "color": "ink"
    },
    "shadow": {
      "mode": "none",
      "opacity": 0.25,
      "offset": 12
    },
    "texture": {
      "mode": "none",
      "amount": 0.2
    },
    "glow": false
  },
  "captions": {
    "position": "lower",
    "case": "sentence",
    "reveal": "word",
    "highlight": "accent-word",
    "background": "none"
  },
  "motion": {
    "pace": "fast",
    "camera": "cuts",
    "easing": "ease-out-strong",
    "squashStretch": 0,
    "shotLengthSec": 3,
    "transitions": []
  },
  "characters": {
    "use": "occasional",
    "build": "",
    "proportions": "",
    "face": ""
  },
  "sound": {
    "musicMood": "",
    "instruments": [],
    "sfxKit": "",
    "musicUnderVoiceDb": null
  },
  "photo": {
    "use": "welcome",
    "treatment": "",
    "light": "",
    "frame": "",
    "logos": "",
    "textures": [],
    "credit": ""
  },
  "format": {
    "aspect": "9:16",
    "fps": 30
  },
  "disclosure": {
    "realistic": false
  }
} as const;

```