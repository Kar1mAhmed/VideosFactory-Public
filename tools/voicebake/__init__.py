"""Voice bake-off: render one Egyptian Arabic script through many TTS engines, measure each take, and build a blind
listening page.

    uv run python -m voicebake.cloud --out D:/voice-bakeoff/run1      # ElevenLabs, Azure, Gemini
    (local engines write into the same out/audio folder via voicebake.local in the RAWI venvs)
    uv run --with librosa python -m voicebake.page --out D:/voice-bakeoff/run1

Keys are read from d:/projects/reels/.env and never printed.
"""
