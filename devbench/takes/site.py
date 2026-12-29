"""The site in Material UI: one document whose component library is changed under it, then the same library in the
playground, live, built ahead and in an app.

Recorded with: devbench video record site
"""

TITLE = "One document, any component library"

DINNER = "[data-testid='dinner']"


def take(t):
    t.goto("/")
    t.page.locator(f"{DINNER} [data-xtmd-root]").wait_for()
    t.mark_ready()
    t.say("The new site, in Material UI. This dinner is an Extended Mark document, and Material UI draws it.", 4.2)
    dinner = t.page.locator(DINNER)
    t.hold_caption("Pick the roof, say who you are, and book it.")
    dinner.get_by_role("option", name="Roof").click()
    t.wait(0.7)
    dinner.get_by_label("Your name").click()
    t.page.keyboard.type("Mina", delay=110)
    t.wait(0.5)
    dinner.get_by_role("button", name="Book the Roof").click()
    t.wait(1.6)
    t.release_caption()
    t.hold_caption("Now the library is changed: the same text, drawn by xtmd's own components. Nothing you filled in is lost.")
    t.click("#by-own", after=3.6)
    t.release_caption()
    t.click("#by-material", after=1.4)

    t.hold_caption("Where things go is xtmd's work, whichever library draws them. The same page, narrower and wider.")
    width = t.page.get_by_role("slider", name="How wide the page is")
    width.scroll_into_view_if_needed()
    t.wait(1.2)
    width.focus()
    for key, times in (("ArrowLeft", 32), ("ArrowRight", 90)):
        for _ in range(times):
            t.page.keyboard.press(key)
            t.wait(0.03)
        t.wait(0.8)
    t.release_caption()

    t.goto("/playground?example=frames")
    t.page.locator("[data-testid=status][data-state=ok]").wait_for()
    t.wait(0.8)
    t.say("The playground: your text on one side, and the page, its Markdown, problems and state on the other.", 4.2)
    t.click("[data-testid='tab-markdown']", after=1.6)
    t.click("[data-testid='tab-state']", after=1.6)

    t.goto("/live")
    t.page.get_by_test_id("page").get_by_role("option", name="A3").wait_for()
    t.say("Live: compiled in your browser at every change, and drawn by the same components.", 3.6)

    t.goto("/built")
    t.wait(0.8)
    t.say("Built ahead: this page was HTML, with Material UI's look, before anybody came.", 3.8)

    t.goto("/embedded")
    t.page.get_by_text("18 €, 2 in the basket").wait_for()
    t.hold_caption("And in an app: the shop is React, its basket is a document, and nothing shows where one ends.")
    t.click("button[aria-label='More Forest honey']", after=2.8)
    t.release_caption()
    t.page.get_by_role("button", name="Dark colours").click()
    t.say("All of it in the dark as well.", 2.8)
    t.clear_caption()
    t.wait(0.8)
