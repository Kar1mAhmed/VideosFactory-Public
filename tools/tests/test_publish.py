"""Rows sent to the dashboard's sound import (soundlib publish)."""

from soundlib.publish import build_rows, name_words, to_row

REC = {"id": "ken-ae7d454ef863", "source": "kenney", "kind": "sfx", "name": "ChipsStack2", "description": "chips (Casino Audio)",
       "tags": ["chips", "stack"], "licence": "CC0 1.0", "risk": "safe", "duration_ms": 400}


def test_name_words_splits_camel_case_and_digits():
    assert name_words("DoorCreak_03") == "door creak 03"


def test_to_row_merges_auto_tags_into_tags_and_description():
    row = to_row(REC, ["coins dropping", "chips"], "drive/abcdefghijkl.mp3", "chips-ae7d45")
    assert row["id"] == "snd_ken-ae7d454ef863"
    assert row["tags"] == ["chips", "stack", "coins dropping"]
    assert "Sounds like: coins dropping, chips." in row["description"]
    assert "(chips stack 2)" in row["description"]
    assert row["fileKey"] == "drive/abcdefghijkl.mp3"
    assert row["license"] == "CC0 1.0"


def test_build_rows_only_sends_sounds_in_drive_and_keeps_slugs_unique():
    twin = {**REC, "id": "ken-ae7d45000000"}
    drive = {REC["id"]: {"drive_id": "1AbCdEfGhIjKlMnOp"}, twin["id"]: {"drive_id": "1ZyXwVuTsRqPoNmLk"}}
    rows = build_rows([REC, twin, {**REC, "id": "ken-notindrive1"}], drive, {}, placeholder=False)
    assert [r["fileKey"] for r in rows] == ["drive/1AbCdEfGhIjKlMnOp.mp3", "drive/1ZyXwVuTsRqPoNmLk.mp3"]
    assert len({r["slug"] for r in rows}) == 2
    assert len(build_rows([{**REC, "id": "ken-notindrive1"}], {}, {}, placeholder=True)) == 1


def test_long_names_keep_their_id_tail_within_48_characters():
    long = {**REC, "name": "Record Player, Needle, Vinyl, Scratch, Abrupt, Hasty, Take " * 2}
    rows = build_rows([long], {REC["id"]: {"drive_id": "1AbCdEfGhIjKlMnOp"}}, {}, placeholder=False)
    assert len(rows[0]["slug"]) <= 48 and rows[0]["slug"].endswith("-ae7d45")
