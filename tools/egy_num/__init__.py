"""Egyptian Arabic number reading for TTS.

ElevenLabs (and most TTS engines) expand digits in Arabic text as Modern Standard Arabic ("اثنان وثلاثون"), which
breaks an Egyptian-dialect voiceover. `normalize()` rewrites every number in the *voice* text as Egyptian spoken
words ("اتنين وتلاتين") with context rules for counted nouns, ranges, money, percent, ordinals, clock times and
dates. Captions keep the digits: `spans()` reports each replacement and `restore_digits()` folds the TTS word
timings of a spoken number back into one caption word with the original digits.

Spec and native-speaker review list: README.md next to this file.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

__all__ = ["Span", "normalize", "restore_digits", "spans", "to_words"]

UNITS = ["صفر", "واحد", "اتنين", "تلاتة", "أربعة", "خمسة", "ستة", "سبعة", "تمانية", "تسعة", "عشرة"]
TEENS = {11: "حداشر", 12: "اتناشر", 13: "تلاتاشر", 14: "أربعتاشر", 15: "خمستاشر",
         16: "ستاشر", 17: "سبعتاشر", 18: "تمنتاشر", 19: "تسعتاشر"}
TENS = {2: "عشرين", 3: "تلاتين", 4: "أربعين", 5: "خمسين", 6: "ستين", 7: "سبعين", 8: "تمانين", 9: "تسعين"}
HUNDREDS = {1: "مية", 2: "ميتين", 3: "تلتمية", 4: "ربعمية", 5: "خمسمية",
            6: "ستمية", 7: "سبعمية", 8: "تمنمية", 9: "تسعمية"}
# short forms used before a counted plural noun (تلات مرات) and before تلاف
SHORT = {3: "تلات", 4: "أربع", 5: "خمس", 6: "ست", 7: "سبع", 8: "تمن", 9: "تسع", 10: "عشر"}
ORDINALS = {1: "الأول", 2: "التاني", 3: "التالت", 4: "الرابع", 5: "الخامس",
            6: "السادس", 7: "السابع", 8: "التامن", 9: "التاسع", 10: "العاشر"}

# nouns after which a number is read as an ordinal (المركز 1 -> المركز الأول)
ORDINAL_NOUNS = {"المركز", "الدور", "الجزء", "الحلقة", "الفصل", "الصف", "الترتيب", "المرحلة", "الموسم", "الطابق", "الباب", "اللفة"}
# dual forms for the commonest counted nouns (2 سنة -> سنتين)
DUALS = {"سنة": "سنتين", "يوم": "يومين", "ساعة": "ساعتين", "دقيقة": "دقيقتين", "دقيقه": "دقيقتين",
         "مرة": "مرتين", "شهر": "شهرين", "أسبوع": "أسبوعين", "اسبوع": "أسبوعين", "جنيه": "جنيهين",
         "ثانية": "ثانيتين", "متر": "مترين", "كيلو": "اتنين كيلو", "دولار": "اتنين دولار", "قرش": "قرشين",
         "ليلة": "ليلتين", "رجل": "رجلين", "إيد": "إيدين", "عين": "عينين", "كوباية": "كوبايتين"}
CURRENCIES = {"جنيه", "دولار", "يورو", "ريال", "درهم", "دينار", "قرش", "ليرة", "استرليني", "جنيهات"}
# singular unit nouns: the number keeps its full form (خمسة جنيه, تلاتة كيلو, سبعة درجة)
UNIT_NOUNS = CURRENCIES | {"كيلو", "كم", "متر", "سم", "مم", "جرام", "جرام،", "لتر", "درجة", "فولت", "وات",
                           "مليون", "مليار", "ألف", "الف", "بالمية", "في", "%"}
MONTHS = {"يناير", "فبراير", "مارس", "أبريل", "ابريل", "مايو", "يونيو", "يوليو", "أغسطس", "اغسطس",
          "سبتمبر", "أكتوبر", "اكتوبر", "نوفمبر", "ديسمبر"}
STOP = {"و", "في", "من", "لـ", "على", "عن", "مع", "أو", "او", "لحد", "لغاية", "بس", "كمان", "يعني",
        "اللي", "ده", "دي", "دول", "هو", "هي", "إلا", "الا", "ونص", "وربع"} | MONTHS
PREFIX_SYMBOLS = {"$": "دولار", "€": "يورو", "£": "جنيه استرليني"}

ARABIC_INDIC = str.maketrans("٠١٢٣٤٥٦٧٨٩٫٬", "0123456789.,")
D = r"[0-9٠-٩]"
NUM = rf"(?:{D}{{1,3}}(?:[,٬]{D}{{3}})+|{D}+)(?:[.٫]{D}+)?"
TOKEN = re.compile(
    rf"(?P<time>(?<![0-9٠-٩]){D}{{1,2}}:{D}{{2}}(?![0-9٠-٩]))"
    rf"|(?P<range>{NUM}\s*[–—-]\s*{NUM})"
    rf"|(?P<cur>[$€£]\s?{NUM})"
    rf"|(?P<frac>(?<![0-9٠-٩]){D}+/{D}+(?![0-9٠-٩]))"
    rf"|(?P<num>{NUM})(?P<pct>\s?[%٪])?"
)
ARABIC_WORD = re.compile(r"^[؀-ۿ]+$")
PUNCT = "،,.!?؟…:;«»\"'()[]"


@dataclass(frozen=True)
class Span:
    start: int  # offsets in the input text
    end: int
    original: str  # what captions should show
    spoken: str  # what goes to TTS


# ---------------------------------------------------------------- cardinals

def _under_100(n: int) -> str:
    if n <= 10:
        return UNITS[n]
    if n < 20:
        return TEENS[n]
    t, u = divmod(n, 10)
    return f"{UNITS[u]} و{TENS[t]}" if u else TENS[t]


def _under_1000(n: int) -> str:
    h, r = divmod(n, 100)
    if not h:
        return _under_100(r)
    return f"{HUNDREDS[h]} و{_under_100(r)}" if r else HUNDREDS[h]


def _scale(n: int, one: str, two: str, many: str) -> str:
    if n == 1:
        return one
    if n == 2:
        return two
    return f"{_under_1000(n)} {many}"


def _thousands(n: int) -> str:
    if n == 1:
        return "ألف"
    if n == 2:
        return "ألفين"
    if 3 <= n <= 10:
        return f"{SHORT[n]} تلاف"
    return f"{_under_1000(n)} ألف"


def to_words(n: int) -> str:
    """Egyptian cardinal for a non-negative integer."""
    if n < 0:
        return f"سالب {to_words(-n)}"
    if n == 0:
        return UNITS[0]
    parts = []
    billions, n = divmod(n, 10**9)
    millions, n = divmod(n, 10**6)
    thousands, rest = divmod(n, 1000)
    if billions:
        parts.append(_scale(billions, "مليار", "مليارين", "مليار"))
    if millions:
        parts.append(_scale(millions, "مليون", "مليونين", "مليون"))
    if thousands:
        parts.append(_thousands(thousands))
    if rest:
        parts.append(_under_1000(rest))
    return " و".join(parts)


# ---------------------------------------------------------------- helpers

def _num_value(s: str) -> tuple[int, str]:
    """Integer part and fractional digits ('' if none)."""
    s = s.translate(ARABIC_INDIC).replace(",", "")
    if "." in s:
        a, b = s.split(".", 1)
        return int(a or 0), b
    return int(s), ""


def _with_fraction(i: int, frac: str) -> str:
    f = frac.rstrip("0")
    if not f:
        return to_words(i)
    if f == "5":
        return "نص" if i == 0 else f"{to_words(i)} ونص"
    if f == "25":
        return "ربع" if i == 0 else f"{to_words(i)} وربع"
    if f == "75":
        return "تلت ارباع" if i == 0 else f"{to_words(i + 1)} إلا ربع"
    return f"{to_words(i)} فاصلة {to_words(int(f)) if not f.startswith('0') else ' '.join(UNITS[int(c)] for c in f)}"


def _hour(h: int) -> str:
    h = h % 12 or 12
    return "واحدة" if h == 1 else to_words(h)


def _time(h: int, m: int) -> str:
    if m == 0:
        return _hour(h)
    if m == 15:
        return f"{_hour(h)} وربع"
    if m == 20:
        return f"{_hour(h)} وتلت"
    if m == 30:
        return f"{_hour(h)} ونص"
    if m == 40:
        return f"{_hour(h + 1)} إلا تلت"
    if m == 45:
        return f"{_hour(h + 1)} إلا ربع"
    return f"{_hour(h)} و{to_words(m)}"


FRACTIONS = {(1, 2): "نص", (1, 4): "ربع", (1, 3): "تلت", (3, 4): "تلت ارباع", (2, 3): "تلتين"}


def _neighbour_after(text: str, end: int) -> tuple[str, int, int]:
    """Next whitespace-delimited word after `end` (word, start, end of word without trailing punctuation)."""
    m = re.match(r"\s+(\S+)", text[end:])
    if not m:
        return "", end, end
    raw = m.group(1)
    word = raw.rstrip(PUNCT)
    start = end + m.start(1)
    return word, start, start + len(word)


def _word_before(text: str, start: int) -> str:
    m = re.search(r"(\S+)\s*$", text[:start])
    return m.group(1).strip(PUNCT) if m else ""


# singular of a counted noun, for "من 1 لـN <noun>" (the noun after the second number may be plural)
SINGULAR = {"سنين": "سنة", "سنوات": "سنة", "أيام": "يوم", "ايام": "يوم", "ساعات": "ساعة", "دقايق": "دقيقة",
            "شهور": "شهر", "أسابيع": "أسبوع", "مرات": "مرة", "ليالي": "ليلة"}


def _range_noun(text: str, end: int) -> str | None:
    """For "من 1 لـN <noun>", the singular noun that replaces the 1 (من سنة لـ سنتين), else None."""
    m = re.match(rf"\s*لـ\s*{NUM}\s+([؀-ۿ]+)", text[end:])
    if not m:
        return None
    noun = m.group(1)
    if noun in DUALS:
        return noun
    return SINGULAR.get(noun)


def _is_counted_noun(word: str) -> bool:
    return bool(word) and bool(ARABIC_WORD.match(word)) and word not in STOP and not word.startswith("ال")


# ---------------------------------------------------------------- main API

def spans(text: str) -> list[Span]:
    """Every number in `text` with its Egyptian spoken form. Bracketed audio tags are left alone."""
    out: list[Span] = []
    tag_ranges = [(m.start(), m.end()) for m in re.finditer(r"\[[^\]]*\]", text)]
    consumed_until = -1
    for m in TOKEN.finditer(text):
        if m.start() < consumed_until or any(a <= m.start() < b for a, b in tag_ranges):
            continue
        start, end = m.start(), m.end()
        g = m.lastgroup
        prev = _word_before(text, start)
        if g == "time":
            h, mi = m.group("time").translate(ARABIC_INDIC).split(":")
            spoken = _time(int(h), int(mi))
        elif g == "range":
            a, b = re.split(r"\s*[–—-]\s*", m.group("range"))
            ai, af = _num_value(a)
            bi, bf = _num_value(b)
            body = f"{_with_fraction(ai, af)} لـ {_with_fraction(bi, bf)}"
            spoken = body if prev == "من" else f"من {body}"
        elif g == "cur":
            sym = m.group("cur")[0]
            i, f = _num_value(m.group("cur")[1:].strip())
            spoken = f"{_with_fraction(i, f)} {PREFIX_SYMBOLS[sym]}"
        elif g == "frac":
            a, b = (int(x) for x in m.group("frac").translate(ARABIC_INDIC).split("/"))
            spoken = FRACTIONS.get((a, b), f"{to_words(a)} على {to_words(b)}")
        else:
            i, f = _num_value(m.group("num"))
            nxt, nstart, nend = _neighbour_after(text, end)
            if m.group("pct"):
                spoken = f"{_with_fraction(i, f)} في المية"
            elif f and nxt in CURRENCIES and f.rstrip("0") in ("5", "25"):
                spoken = f"{to_words(i)} {nxt} {'ونص' if f.rstrip('0') == '5' else 'وربع'}"
                end = nend
            elif f:
                spoken = _with_fraction(i, f)
            elif i == 1 and prev == "من" and (single := _range_noun(text, end)):
                spoken = single  # من 1 لـ2 سنة -> من سنة لـ سنتين
            elif prev in ORDINAL_NOUNS:
                spoken = ORDINALS[i] if i in ORDINALS else "ال" + to_words(i)
            elif i == 1 and _is_counted_noun(nxt) and nxt not in UNIT_NOUNS:
                spoken = f"{nxt} {'واحدة' if nxt.endswith('ة') else 'واحد'}"
                end = nend
            elif i == 2 and nxt in DUALS:
                spoken = DUALS[nxt]
                end = nend
            elif 3 <= i <= 10 and _is_counted_noun(nxt) and nxt not in UNIT_NOUNS:
                spoken = SHORT[i]
            elif i == 100 and _is_counted_noun(nxt) and nxt not in CURRENCIES:
                spoken = "ميت"
            else:
                spoken = to_words(i)
        out.append(Span(start, end, text[start:end], spoken))
        consumed_until = end
    return out


def normalize(text: str) -> str:
    """Voice text: every number rewritten as Egyptian spoken words."""
    pieces = []
    pos = 0
    for s in spans(text):
        before = text[pos:s.start]
        pieces.append(before)
        if before.endswith("الـ"):
            pieces[-1] = before[:-1]  # الـ8 -> التمانية: drop the tatweel, attach the article
        elif before.endswith("ـ"):
            pieces.append(" ")  # بـ6 -> بـ ست, لـ16 -> لـ ستاشر
        pieces.append(s.spoken)
        pos = s.end
    pieces.append(text[pos:])
    return "".join(pieces)


def _bare(w: str) -> str:
    return w.strip(PUNCT)


def restore_digits(words: list[list], text_spans: list[Span]) -> list[list]:
    """Caption words from TTS word timings: the words of each spoken number become one word with the digits.

    `words` is [[text, start, end], ...] from the voice text; `text_spans` comes from `spans(original_text)`.
    """
    out: list[list] = []
    i = 0
    queue = list(text_spans)
    while i < len(words):
        if queue:
            target = queue[0].spoken.split()
            seg = words[i:i + len(target)]
            first = _bare(seg[0][0]) if seg else ""
            article = first == "ال" + target[0]  # الـ8 is voiced as one word, التمانية
            if len(seg) == len(target) and (article or first == target[0])                     and all(_bare(w[0]) == t for w, t in zip(seg[1:], target[1:])):
                trail = seg[-1][0][len(_bare(seg[-1][0])):] if seg[-1][0].endswith(tuple(PUNCT)) else ""
                out.append([("الـ" if article else "") + queue[0].original + trail, seg[0][1], seg[-1][2]])
                queue.pop(0)
                i += len(target)
                continue
        out.append(list(words[i]))
        i += 1
    return out
