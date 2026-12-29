"""Frames on the playground, in the three ways a page is drawn: compiled as it is typed, built ahead into HTML, and in
a React app.

Recorded with: devbench video record playground-frames
"""

TITLE = "Frames on the playground, three ways"

SOURCE = "[data-testid='source']"
STATUS = "[data-testid='status']"
PAGE = "[data-testid='page']"
FACTS = "[data-testid='facts']"


def take(t):
    t.goto("/?example=frames")
    t.page.locator("[data-testid=status][data-state=ok]").wait_for()
    t.mark_ready()
    t.say("The playground has frames now. The text on the left is compiled in the browser, and drawn on the right.", 4.4)

    t.click("a[href='/live']", after=1.4)
    t.say("One: live. The compiler runs in the browser, as WebAssembly.", 3.2)
    t.page.locator("#picker").select_option("frames")
    page = t.page.locator(PAGE)
    page.get_by_role("option", name="A3").wait_for()
    t.hold_caption("A layout that would break on a phone is refused as it is typed: nine seats on one line.")
    box = t.page.locator(SOURCE)
    box.fill(box.input_value().replace("@frame(columns = 4)", "@frame(columns = 9)"))
    t.page.locator(f"{STATUS}[data-state=errors]").wait_for()
    t.wait(3.4)
    t.release_caption()

    t.click("a[href='/built']", after=1.6)
    t.say("Two: built ahead. This page was HTML before anybody came, and frames space it too.", 4.0)
    t.beat(FACTS, "No compiler and no IR here, only a small script for what moves.", 3.4)

    t.click("a[href='/embedded']", after=1.6)
    t.say("Three: drawn by an app. The page is compiled ahead, and React draws it.", 3.8)
    t.click("button[aria-label='More Forest honey']", after=1.4)
    t.clear_caption()
    t.wait(1.0)
