# egy_num: Egyptian Arabic number reading

The Egyptian voice (ElevenLabs `eleven_v4`, voice Mohsen) reads digits in Modern Standard Arabic: "32 عضلة" comes out as "اثنان وثلاثون". No ElevenLabs setting fixes this. `eleven_v4` takes only the language code `ar`, which has no Egyptian variant.

The fix is to send the voice text with numbers already written as Egyptian words, and turn off the engine's own normalisation:

```bash
cd tools
uv run egy-num "كل ودن فيها 32 عضلة، وبتلف لحد 180 درجة"
# كل ودن فيها اتنين وتلاتين عضلة، وبتلف لحد مية وتمانين درجة
uv run egy-num --file ../projects/<video>/script.txt --json   # voice text + spans for captions
```

Then call TTS with `apply_text_normalization: "off"`.

Captions keep the digits. Pass the TTS word timings and `spans(original_text)` to `restore_digits()`. The words of each spoken number become one caption word with its digits.

## What it covers

| Case | Example in | Example out |
|---|---|---|
| Cardinal | 1225 | ألف وميتين وخمسة وعشرين |
| Year | سنة 1904 | سنة ألف وتسعمية وأربعة |
| Counted noun, 3–10 | 3 مرات | تلات مرات |
| Counted noun, 11 and up (singular noun) | 32 عضلة | اتنين وتلاتين عضلة |
| One and two | 1 قطة, 2 سنة | قطة واحدة, سنتين |
| A hundred before a noun | 100 سنة | ميت سنة |
| Thousands | 3000 جنيه | تلات تلاف جنيه |
| Percent | 50% | خمسين في المية |
| Decimals | 2.5, 3.7 | اتنين ونص, تلاتة فاصلة سبعة |
| Fractions | 1/4 | ربع |
| Ranges | 12–16 سنة, من 12 لـ16 | من اتناشر لـ ستاشر سنة |
| Money | $50, 2.50 جنيه | خمسين دولار, اتنين جنيه ونص |
| Ordinals after المركز, الدور… | المركز 1, الدور 11 | المركز الأول, الدور الحداشر |
| Clock times | 4:15, 5:40 | أربعة وربع, ستة إلا تلت |
| Dates | 6 أكتوبر | ستة أكتوبر |
| Arabic-Indic digits, thousands separators | ١٨٠, 1,000,000 | مية وتمانين, مليون |
| Attached prefix | بـ6 مرات | بـ ست مرات |

Audio tags in square brackets are left alone.

## Forms a native speaker should confirm

These forms were chosen without a primary source (marked † in the research report). Change the tables at the top of `__init__.py` and the matching rows in `tests/test_egy_num.py`.

- **10,000:** `عشر تلاف` (alternative `عشرة آلاف`)
- **Years:** always `و` between parts, as in `ألف وتسعمية وتسعة وتسعين` (some speakers say `ألف تسعمية تسعة وتسعين`)
- **Hundreds plus rest:** always `و`, as in `تلتمية وخمسة وستين` (alternative `تلتمية خمسة وستين`)
- **A hundred before a noun:** `ميت سنة`. Other hundreds keep their normal form, so `تلتمية جنيه`, not `تلتميت جنيه`.
- **Millions:** `تلاتة مليون` (alternative `تلات ملايين`)
- **Teens:** spelled `تلاتاشر`, `أربعتاشر`, `تمنتاشر`
- **Decimals:** x.75 is read as `(x+1) إلا ربع`, and other decimals as `فاصلة` plus the digits
- **Clock times:** :20 is `وتلت` and :40 is `إلا تلت`. Other minutes are read as numbers, as in `سبعة وخمسة وعشرين`.
- **2 + noun:** only the nouns in `DUALS` get a dual form. Others become `اتنين` + noun.
