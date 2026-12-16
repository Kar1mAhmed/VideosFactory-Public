"""Rule-based category, tags and 'use_for' line from a sound's name, folder and description.

Categories follow docs/rules/sound-design.md cue types so a cue planner can search by the job a sound does.
The first matching rule wins, so specific rules come before broad ones.
"""

from __future__ import annotations

import re

# (category, keywords, use_for template). Keywords match whole words or word prefixes in the lowercased text.
RULES: list[tuple[str, tuple[str, ...], str]] = [
    ("Riser", ("riser", "rise", "uplifter", "build up", "buildup", "swell", "tension build", "reverse cymbal"),
     "Build-up into a reveal or payoff; end it 2–6 frames before the paired hit."),
    ("Whoosh", ("whoosh", "swoosh", "swish", "swipe", "woosh", "pass by", "passby", "fly by", "flyby", "swing", "whip"),
     "Transition on a cut, swipe, camera move or fast object; peak on the cut or fastest point."),
    ("Glitch", ("glitch", "stutter", "data", "digital error", "bitcrush", "static", "interference", "corrupt"),
     "Digital/tech transition, error moment, HUD flicker."),
    ("Interface", ("ui", "interface", "click", "button", "menu", "notification", "beep", "blip", "toggle", "switch on",
                   "confirm", "select", "hover", "tick", "keyboard", "typing", "type", "mouse", "alert", "ping"),
     "On-screen UI: text or icon appearing, button press, notification, typing, list items stepping in."),
    ("Pop", ("pop", "bubble", "plop", "boop", "bloop", "cork"),
     "Something small appears: emoji, badge, caption emphasis, item landing."),
    ("Money", ("coin", "cash", "money", "register", "ka-ching", "kaching", "poker chip", "jackpot", "slot machine", "payment", "purchase", "cha-ching"),
     "Price, money, profit or cost lands on screen."),
    ("Cartoon", ("cartoon", "boing", "bonk", "slide whistle", "squeak", "toy", "comedy", "comic", "honk", "kazoo",
                 "spring", "wobble", "zany", "goofy", "funny", "silly", "clown"),
     "Comedy beat: fail, silly action, character bonk or bounce."),
    ("Stinger", ("stinger", "sting", "jingle", "fanfare", "success", "win", "victory", "fail", "lose", "game over",
                 "level up", "achievement", "reward", "trombone", "tada", "ta-da"),
     "Short musical punctuation: success, fail, reveal, punchline."),
    ("Impact", ("impact", "hit", "punch", "slam", "thud", "boom", "crash", "smash", "bang", "knock", "strike", "kick",
                "stomp", "collision", "drop", "fall", "body fall", "slap", "clang", "debris"),
     "Contact or heavy landing on screen; a big reveal or number landing (one or two per video)."),
    ("Explosion", ("explosion", "explode", "blast", "detonat", "grenade", "firework", "bomb"),
     "Explosion or blast; a dramatic reveal used sparingly."),
    ("Weapon", ("gun", "shot", "rifle", "pistol", "reload", "bullet", "sword", "blade", "arrow", "bow", "laser gun"),
     "Weapon foley for action scenes."),
    ("Magic", ("magic", "spell", "sparkle", "shimmer", "twinkle", "chime", "fairy", "enchant", "glitter", "shine"),
     "Highlight, glow, transformation or a 'wow' moment."),
    ("Sci-fi", ("sci-fi", "scifi", "laser", "spaceship", "robot", "teleport", "hologram", "energy", "power up",
                "power down", "force field", "alien", "drone", "futuristic", "servo", "mech"),
     "Technology, future, robots, space."),
    ("Horror", ("horror", "creepy", "scary", "ghost", "scream", "eerie", "haunted", "monster", "growl", "demon"),
     "Fear, suspense, a scary reveal."),
    ("Crowd", ("crowd", "applause", "cheer", "audience", "laugh track", "boo", "clapping", "stadium", "people talking",
               "walla", "chatter"),
     "Reaction from many people: applause, cheer, boo, gasp, laughter."),
    ("Human", ("laugh", "gasp", "breath", "sigh", "scream", "cough", "sneeze", "yawn", "snore", "voice", "vocal",
               "shout", "grunt", "kiss", "heartbeat", "gulp", "burp", "whistle"),
     "Human reaction or body sound for a character."),
    ("Animal", ("dog", "cat", "bird", "cow", "horse", "chicken", "rooster", "sheep", "goat", "pig", "duck", "frog",
                "insect", "cricket", "bee", "fly", "lion", "wolf", "owl", "crow", "seagull", "donkey", "camel",
                "meow", "bark", "purr"),
     "Animal sound for a character or a scene."),
    ("Footsteps", ("footstep", "steps", "walk", "run", "running", "jog"),
     "Character walking or running."),
    ("Door", ("door", "gate", "lock", "key", "latch", "drawer", "cabinet", "hinge"),
     "Door or lock action; entering or leaving a scene."),
    ("Vehicle", ("car", "engine", "truck", "bus", "train", "motorcycle", "bike", "tire", "horn", "brake", "traffic",
                 "plane", "airplane", "jet", "helicopter", "boat", "ship", "tuk"),
     "Vehicles: arrival, departure, horn, crash."),
    ("Water", ("water", "splash", "drip", "pour", "liquid", "underwater", "wave", "ocean", "sea", "river", "stream",
               "rain", "bubbles", "sink", "toilet", "shower"),
     "Water action or water ambience."),
    ("Fire", ("fire", "flame", "burn", "match", "torch", "lighter", "sizzle", "fry"),
     "Fire, cooking heat, ignition."),
    ("Weather", ("thunder", "storm", "wind", "rain", "hail", "lightning"),
     "Weather ambience or a dramatic thunder hit."),
    ("Mechanical", ("machine", "mechanic", "metal", "gear", "motor", "drill", "saw", "hammer", "tool", "factory",
                    "construction", "crane", "ratchet", "spray"),
     "Machines, tools, construction, things being built."),
    ("Kitchen", ("kitchen", "cook", "plate", "cutlery", "knife", "chop", "glass", "cup", "bottle", "eat", "chew",
                 "crunch", "bite", "drink", "slurp", "fridge", "microwave", "kettle"),
     "Food and kitchen actions."),
    ("Household", ("paper", "page", "book", "cloth", "fabric", "zipper", "bag", "box", "furniture", "chair", "table",
                   "phone", "clock", "alarm", "bell", "camera", "shutter", "pen", "pencil", "scissors", "tape"),
     "Everyday objects handled on screen."),
    ("Ambience", ("ambience", "ambient", "ambiance", "atmosphere", "atmos", "room tone", "roomtone", "background",
                  "forest", "city", "street", "market", "park", "night", "countryside", "office", "restaurant", "cafe",
                  "beach", "desert", "jungle", "cave", "interior", "exterior", "bed", "loop"),
     "Continuous bed under a scene, very low; crossfade at scene changes."),
    ("Music", ("music", "melody", "song", "jingle", "loop music", "beat", "drum loop", "theme"),
     "Short musical element or bed."),
]

BRAND_WORDS = ("iphone", "apple", "samsung", "nokia", "windows", "microsoft", "sncf", "netflix", "skype", "whatsapp",
               "facebook", "messenger", "android", "playstation", "xbox", "nintendo", "mac startup", "taco bell",
               "intel", "coca", "pepsi", "mcdonald", "ringtone", "jingle sncf", "thx", "disney", "marvel", "star wars")

_WORD = re.compile(r"[a-z0-9][a-z0-9'-]*")


def _norm(text: str) -> str:
    """Lowercase words: split camelCase, letter-digit runs, hyphens and underscores (laserRetro2 -> laser retro 2)."""
    text = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", text)
    text = re.sub(r"(?<=[A-Za-z])(?=[0-9])|(?<=[0-9])(?=[A-Za-z])", " ", text)
    return re.sub(r"[_\-]+", " ", text.lower())


def _has(text: str, kw: str) -> bool:
    if " " in kw:
        return kw in text
    return any(w == kw or (len(kw) >= 4 and w.startswith(kw)) for w in _WORD.findall(text))


def classify(*texts: str) -> tuple[str, str]:
    """(category, use_for) from free text, most specific first: name, then description, folder, pack.

    The first text that matches any rule decides, so a footstep in a pack called "Impact Sounds" is
    filed under Footsteps, not Impact."""
    for x in texts:
        t = _norm(x or "")
        if not t.strip():
            continue
        for cat, kws, use in RULES:
            if any(_has(t, k) for k in kws):
                return cat, use
    return "Foley", "Sound of an object or action on screen; match it to the visible cause."


def brand_risk(*texts: str) -> bool:
    t = _norm(" ".join(x for x in texts if x))
    return any(_has(t, b) for b in BRAND_WORDS)


STOPWORDS = {"the", "a", "an", "and", "of", "with", "in", "on", "to", "for", "at", "by", "from", "sfx", "fx", "wav",
             "version", "var", "v", "take", "mono", "stereo", "ms", "xy", "ortf", "mid", "side", "hd", "lr", "st", "mix"}


def tags_from(*texts: str, limit: int = 16) -> list[str]:
    seen: list[str] = []
    for t in texts:
        for w in _WORD.findall(_norm(t or "")):
            w = w.strip("-'")
            if len(w) < 3 or w.isdigit() or w in STOPWORDS or w in seen:
                continue
            seen.append(w)
            if len(seen) >= limit:
                return seen
    return seen
