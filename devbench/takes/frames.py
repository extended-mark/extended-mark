"""Core's own frames: a page that says nothing about spacing, folds by itself, and a layout that doesn't compile.

Recorded with: devbench video record frames
"""

TITLE = "Frames: layouts the compiler checks"

STAGE = "#frame"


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
    page = t.page.frame_locator(STAGE)
    page.get_by_text("What is on").wait_for()
    t.mark_ready()
    t.say("Frames are in the language now. This page arranges things, and never says how much room goes where.", 4.6)
    t.hold_caption("Narrower: titles wrap beside their buttons, and the seats stay four on a line.")
    width(t, 360, 3.2)
    t.wait(2.0)
    t.release_caption()
    t.hold_caption("It is a working page. Pick a seat...")
    page.get_by_role("option", name="A3").click()
    t.wait(1.4)
    t.release_caption()
    t.hold_caption("...fill in the name, which stacks above the others on a phone...")
    page.get_by_label("Name").fill("Ada")
    t.wait(1.6)
    t.release_caption()
    t.hold_caption("...and book it.")
    page.get_by_role("button", name="Book").click()
    page.get_by_text("Seat A3 is booked").scroll_into_view_if_needed()
    t.wait(2.4)
    t.release_caption()
    t.hold_caption("Wider again: the three fields stand side by side, all of them or none.")
    width(t, 1000, 2.6)
    t.wait(1.8)
    t.release_caption()
    page.get_by_text("What doesn't compile").scroll_into_view_if_needed()
    t.say("And this is new: a layout that would break on a phone is an error, at its line, with the way out.", 5.0)
