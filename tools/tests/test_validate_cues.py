from soundlib.validate_cues import check, prune


def sheet(*cues, fps=30):
    return {"fps": fps, "cues": list(cues)}


def cue(id, type, event, peak_at, gain=-10, asset="a.mp3", priority=2, peak_offset=10, dur=20, reason="r"):
    """A cue whose timeline peak lands on `peak_at`."""
    return {"id": id, "type": type, "event": {"frame": event}, "startFrame": peak_at - peak_offset, "peakOffsetFrames": peak_offset,
            "durationFrames": dur, "gainDb": gain, "asset": asset, "priority": priority, "reason": reason}


def rules(rep, level="ERROR"):
    return [(i.cue, i.rule) for i in rep.issues if i.level == level]


def test_sync_hit_on_event_or_one_after_passes():
    rep = check(sheet(cue("c1", "impact", 100, 100, gain=-6), cue("c2", "impact", 200, 201, gain=-6, asset="b.mp3")), [], None, "explainer")
    assert rules(rep) == []


def test_sync_hit_early_fails():
    rep = check(sheet(cue("c1", "impact", 100, 98, gain=-6)), [], None, "explainer")
    assert ("c1", "timing") in rules(rep)


def test_rate_is_applied_to_peak_offset():
    c = cue("c1", "swish", 383, 0)
    c.update(startFrame=357, peakOffsetFrames=33, rate=1.25)
    assert rules(check(sheet(c), [], None, "explainer")) == []


def test_reaction_needs_voice_gap():
    words = [("joke", 0, 90), ("next", 105, 120)]
    rep = check(sheet(cue("s1", "sting", 90, 100, gain=-4)), words, None, "comedy")
    assert ("s1", "gap") in rules(rep)
    rep = check(sheet(cue("s1", "sting", 90, 100, gain=-4)), [("joke", 0, 90), ("next", 130, 140)], None, "comedy")
    assert ("s1", "gap") not in rules(rep)


def test_loud_cue_over_word_warns():
    rep = check(sheet(cue("c1", "pop", 50, 50, gain=-6)), [("word", 40, 60)], None, "facts")
    assert ("c1", "mask") in rules(rep, "WARN")


def test_density_budget_and_prune():
    cues = [cue(f"c{i}", "pop", 20 + i * 16, 20 + i * 16, asset=f"{i % 2}.mp3", priority=1 if i < 3 else 3) for i in range(8)]
    rep = check(sheet(*cues), [], 1800, "explainer")
    assert ("-", "density") in rules(rep)
    pruned, dropped = prune(sheet(*cues), [], 1800, "explainer")
    assert len(dropped) == 4 and all("priority 3" in d for d in dropped)
    assert not [i for i in check(pruned, [], 1800, "explainer").errors if i.rule == "density"]


def test_same_asset_in_a_row_warns():
    rep = check(sheet(cue("w1", "whoosh", 100, 100), cue("w2", "whoosh", 300, 300)), [], None, "facts")
    assert ("w2", "variety") in rules(rep, "WARN")


def test_risky_library_asset_is_an_error():
    c = cue("c1", "pop", 50, 50)
    c["library"] = {"risk": "risky", "risk_note": "brand sound"}
    assert ("c1", "licence") in rules(check(sheet(c), [], None, "facts"))


def test_missing_event_is_an_error():
    c = cue("c1", "pop", 50, 50)
    c["event"] = {}
    assert ("c1", "anchor") in rules(check(sheet(c), [], None, "facts"))
