import threading
import time

from soundlib.drive import Throttle


def test_no_limit_does_not_wait():
    t = Throttle(0)
    start = time.monotonic()
    for _ in range(100):
        t.wait(10_000_000)
    assert time.monotonic() - start < 0.05


def test_limit_holds_the_average_across_threads():
    t = Throttle(10)  # 10 MB/s
    start = time.monotonic()

    def send():
        for _ in range(5):
            t.wait(200_000)  # 5 x 0.2 MB per thread

    threads = [threading.Thread(target=send) for _ in range(3)]
    for th in threads:
        th.start()
    for th in threads:
        th.join()
    # 3 MB at 10 MB/s: the last chunk may start after 2.8 MB have been paced, so at least 0.28 s.
    assert time.monotonic() - start >= 0.27


def test_slugs_filter_in_publish_parser():
    import argparse

    from soundlib.publish import add_parser

    ap = argparse.ArgumentParser()
    add_parser(ap.add_subparsers())
    a = ap.parse_args(["publish", "--site", "http://x", "--email", "a@b.c", "--slugs", "one,two"])
    assert a.slugs == "one,two"
