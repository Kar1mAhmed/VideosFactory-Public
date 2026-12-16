from soundlib.clap import expand, windows, SR
from soundlib.cli import group_key, name_words

import numpy as np


def test_name_words_splits_camel_case_and_digits():
    assert name_words("threeTone2") == "three tone 2"
    assert name_words("SBsfi1 Select Click 014") == "sbsfi 1 select click 014"
    assert name_words("Impact_Heavy-03") == "impact heavy 03"


def test_group_key_folds_numbered_variants_within_one_library():
    a = {"name": "Boom 005", "library": "X"}
    b = {"name": "Boom 036", "library": "X"}
    c = {"name": "Boom 005", "library": "Y"}
    assert group_key(a) == group_key(b) != group_key(c)
    assert group_key({"name": "card-place-3", "library": "K"}) == group_key({"name": "card-place-1", "library": "K"})
    assert group_key({"name": "Whoosh v2 12", "library": "K"}) == group_key({"name": "Whoosh", "library": "K"})


def test_group_key_keeps_names_that_are_only_a_number():
    assert group_key({"name": "1707", "library": "K"}) == "K|1707"


def test_expand_adds_plain_description_for_slang():
    assert "deep bass boom" in expand("Vine Boom")
    assert expand("door slam") == "door slam"


def test_windows_short_and_long():
    assert len(windows(np.zeros(SR * 3, dtype=np.float32))) == 1
    w = windows(np.zeros(SR * 40, dtype=np.float32))
    assert len(w) == 3 and all(len(x) == SR * 10 for x in w)
    assert len(windows(np.zeros(10, dtype=np.float32))[0]) == SR // 10
