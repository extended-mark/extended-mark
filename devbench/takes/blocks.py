"""Pages written with the blocks pack: no spacing said, and each folds by itself from a desk to a phone.

Recorded with: devbench video record blocks

The host's own ids (examples/blocks/host/src) anchor the selectors.
"""

TITLE = "Blocks: pages with no spacing set"

STAGE = "#frame"
WRITTEN = "#source"


def width(t, px, seconds=1.6):
    """Moves the page's width to px in steps, as a hand on the slider would."""
    now = int(t.page.locator("#width").input_value())
    steps = 24
    for k in range(1, steps + 1):
        value = round((now + (px - now) * k / steps) / 10) * 10
        t.page.locator("#width").evaluate("(el, v) => { el.value = v; el.dispatchEvent(new Event('input')); }", str(value))
        t.wait(seconds / steps)


def take(t):
    t.goto("/")
    t.page.frame_locator(STAGE).get_by_text("Release week").wait_for()
    t.mark_ready()
    t.say("Five pages, built from ready-made blocks. None of them says anything about spacing.", 4.2)
    t.beat("#pages", "First, four key numbers.", 2.4)
    t.hold_caption("The same page made narrower. The tiles go from four on a line to two.")
    width(t, 360, 3.2)
    t.wait(1.6)
    t.release_caption()
    t.page.locator("#written").scroll_into_view_if_needed()
    t.beat("#written", "This is all that was written: what the numbers are. No gap, no columns.", 4.2)
    t.page.evaluate("window.scrollTo(0, 0)")

    t.click("#page-dense", after=1.2)
    t.hold_caption("A dense page, at phone width: tiles, rows, a card.")
    t.wait(3.0)
    t.release_caption()
    t.hold_caption("Wider, and the side part moves up beside the list.")
    width(t, 1280, 3.2)
    t.wait(2.0)
    t.release_caption()

    t.click("#page-airy", after=1.2)
    t.say("And an airy one, from the same blocks.", 3.0)

    t.click("#page-shop", after=1.2)
    t.hold_caption("The shop page is a working page: rows leave the basket...")
    shop = t.page.frame_locator(STAGE)
    for name in ("Tea", "Honey", "Bread"):
        shop.get_by_role("button", name=f"Remove {name}").click()
        t.wait(0.9)
    t.release_caption()
    t.say("...and when it is empty, the page says so, and there is nothing to check out.", 4.0)

    t.click("#page-checklist", after=1.0)
    t.hold_caption("The checklist, on a phone. Long items wrap beside their box.")
    width(t, 360, 2.0)
    t.page.frame_locator(STAGE).get_by_role("checkbox", name="Write the release notes").click()
    t.wait(2.4)
    t.release_caption()
    t.click("#dark", after=1.4)
    t.say("Dark works as well. What is left for you is to judge the look.", 3.6)
    t.clear_caption()
    t.wait(0.8)
