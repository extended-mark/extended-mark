// Home in a real Chromium: its two libraries, the answer that is drawn while it is written, and each section below.

import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { app, skip, start } from "./site.mjs";

describe("Home in Chromium", { skip }, () => {
  let site;
  let server;
  let browser;
  let opened;

  before(async () => {
    site = await start();
    ({ server, browser, opened } = site);
  });

  after(() => site?.stop());

  test("Home: the library is changed under the page, and what was filled in stays", async () => {
    await opened("/", async (t) => {
      const dinner = t.getByTestId("dinner");
      const drawn = async () => [await dinner.locator("[data-xtmd-root] [class*=Mui]").count(), await dinner.locator("[data-xtmd-root] [data-slot]").count()];
      const [mui, none] = await drawn();
      assert.ok(mui > 5 && none === 0, "Material UI first");
      await dinner.getByRole("option", { name: "Roof" }).click();
      await dinner.getByLabel("Your name").fill("Mina");
      await dinner.getByRole("button", { name: "Book the Roof" }).click();
      // by the keyboard, as tabs are
      const tabs = t.getByRole("tablist", { name: "Drawn by" });
      await tabs.getByRole("tab", { name: "Material UI" }).focus();
      await t.keyboard.press("ArrowRight");
      await t.waitForSelector("[data-testid=dinner][data-library=shadcn]");
      // the new drawing fades in, briefly, and nothing else moves
      assert.deepEqual(await t.locator(".swap").first().evaluate((e) => [getComputedStyle(e).animationName, getComputedStyle(e).animationDuration]), ["swap", "0.22s"]);
      await dinner.getByText("The Roof is yours, Mina.").waitFor();
      const [left, shadcn] = await drawn();
      assert.ok(left === 0 && shadcn >= 8, `${left} of Material UI's, ${shadcn} of shadcn/ui's`);
      // every control of shadcn's writes what Material UI's do
      assert.equal(await dinner.getByLabel("Your name").inputValue(), "Mina");
      await dinner.getByRole("option", { name: "Hall" }).click();
      await t.keyboard.press("ArrowLeft");
      assert.equal(await dinner.getByRole("option", { name: "Barn" }).evaluate((o) => o === document.activeElement), true);
      await dinner.getByRole("switch", { name: "A cake at nine" }).click();
      await dinner.getByRole("slider", { name: "Guests" }).focus();
      await t.keyboard.press("ArrowRight");
      await dinner.getByText("€140 for 5").waitFor();
      await dinner.getByLabel("Your name").fill("Mina and Jo");
      await tabs.getByRole("tab", { name: "Material UI" }).click();
      await dinner.getByRole("button", { name: "Book the Hall" }).waitFor();
      assert.equal(await dinner.getByLabel("Your name").inputValue(), "Mina and Jo");
      await dinner.getByText("€140 for 5").waitFor();
      assert.ok((await drawn())[0] > 5);
    });
  });

  test("Home: an answer is drawn while it is written, works, and goes back to any moment", async () => {
    await opened("/", async (t) => {
      const agent = t.getByTestId("agent");
      await agent.scrollIntoViewIfNeeded();
      const page = t.getByTestId("agent-page");
      // the first of it is there while the rest is still to come, and works
      await page.getByRole("heading", { name: "Why your indoor photos are blurry" }).waitFor();
      assert.equal(await agent.getAttribute("data-state"), "writing");
      // its words come one by one, before their line has ended
      await page.getByText(/^A room is far/).waitFor();
      assert.doesNotMatch(await page.innerText(), /smeared across the picture/);
      const moment = agent.getByRole("slider", { name: "How much of the answer has come" });
      // a mouse that only rests where the page is scrolled to doesn't stop it
      const slid = await moment.inputValue();
      await t.waitForFunction((n) => Number(document.querySelector('[aria-label="How much of the answer has come"]').value) > n, Number(slid));
      // it stands still under the pointer, says so, and goes on when told to or left
      const panes = await t.getByTestId("agent-panes").boundingBox();
      await t.mouse.move(panes.x + 30, panes.y + 200);
      await t.mouse.move(panes.x + 60, panes.y + 220, { steps: 3 });
      const paused = agent.getByRole("button", { name: "Paused: go on" });
      await paused.waitFor();
      const stood = await moment.inputValue();
      await t.waitForTimeout(400);
      assert.equal(await moment.inputValue(), stood);
      await paused.click();
      await paused.waitFor({ state: "detached" });
      await t.waitForTimeout(400);
      assert.ok(Number(await moment.inputValue()) > Number(stood), "it went on");
      const last = await moment.getAttribute("max");
      await moment.fill(last);
      await t.waitForSelector("[data-testid=agent][data-state=done]");
      await page.getByRole("option", { name: "Pets" }).click();
      await page.getByText("An animal never quite stops").waitFor();
      await page.getByRole("checkbox", { name: "Lean your elbows on a table" }).click();
      assert.ok(await page.getByRole("checkbox", { name: "Lean your elbows on a table" }).isChecked());
      // about as much to read as to use
      assert.ok((await page.locator("[data-part=paragraph]").count()) >= 5 && (await page.locator("[data-part=press], [data-part=slider], [data-part=field]").count()) >= 5);
      await moment.fill(String(Math.round(last / 3)));
      assert.equal(await page.getByRole("checkbox").count(), 0, "its last widgets have not come yet");
      assert.ok(await page.getByRole("heading", { name: "Why your indoor photos are blurry" }).isVisible());
      await agent.getByRole("button", { name: "Play" }).click();
      await page.getByRole("checkbox").first().waitFor();
    });
  });

  test("Home: a dot opens its answer: what was written, and the page compiled again", async () => {
    const all = JSON.parse(readFileSync(join(app, "src/recorded/answers.json"), "utf8"));
    assert.equal(all.length, 60);
    // nothing of who was asked, where, or with what
    assert.doesNotMatch(JSON.stringify(all), /bearer|api[_-]?key|study-pad|chat\/completions|"role"/i);
    for (const a of all) assert.deepEqual(Object.keys(a), ["ask", "text"]);
    await opened("/", async (t) => {
      const dots = t.getByRole("group", { name: "The 60 answers" }).getByRole("button");
      assert.equal(await dots.count(), 60);
      // they grow into place once a reader comes to them
      await t.getByRole("group", { name: "The 60 answers" }).scrollIntoViewIfNeeded();
      // it is said and shown that they open, until one was
      const hint = t.getByRole("group", { name: "The 60 answers", includeHidden: true });
      await t.getByText("Click a dot to open its test").waitFor();
      // once the page has seen that they are in view
      const moving = t.locator('[aria-label="The 60 answers"][data-hint=moving]');
      await moving.waitFor();
      await dots.first().click();
      await moving.waitFor({ state: "detached" });
      const answer = t.getByTestId("answer");
      await answer.getByRole("heading", { name: "One shot" }).waitFor();
      assert.ok(await answer.getByText(all[0].ask).isVisible());
      await answer.getByTestId("answer-page").locator("[data-xtmd-root]").waitFor();
      // the compiler's word comes last, under everything
      const said = answer.getByRole("region", { name: "What the compiler says" });
      await said.getByText("page.xtmd: clean").waitFor();
      // the arrow keys go from answer to answer, but leave a field its own
      const place = (n) => answer.getByText(`${n} of 60`).waitFor();
      await t.keyboard.press("ArrowRight");
      await place(2);
      await t.keyboard.press("ArrowLeft");
      await place(1);
      await t.keyboard.press("ArrowLeft");
      await place(1);
      const field = all.findIndex((a) => /@field\(/.test(a.text));
      for (let k = 0; k < field; k++) await t.keyboard.press("ArrowRight");
      await place(field + 1);
      await answer.getByTestId("answer-page").getByRole("textbox").first().focus();
      await t.keyboard.press("ArrowRight");
      await place(field + 1);
      await answer.getByRole("button", { name: "Close" }).focus();
      for (let k = 0; k < field; k++) await t.keyboard.press("ArrowLeft");
      await place(1);
      // the popup takes 95% of the screen; what was written scrolls in it, and the terminal stays where it is
      const popup = await t.getByRole("dialog").boundingBox();
      assert.ok(Math.abs(popup.width - 1280 * 0.95) < 2 && Math.abs(popup.height - 900 * 0.95) < 2, JSON.stringify(popup));
      const long = all.findIndex((a) => a.text.split("\n").length > 60);
      for (let k = 0; k < long; k++) await answer.getByRole("button", { name: "The next answer" }).click();
      await said.getByText("page.xtmd: clean").waitFor();
      const before = await said.boundingBox();
      const written = answer.getByTestId("answer-written");
      assert.ok(await written.evaluate((e) => (e.scrollTop = 1e6, e.scrollTop)) > 100, "it scrolls");
      const after = await said.boundingBox();
      assert.deepEqual(after, before);
      assert.ok(after.y + after.height <= popup.y + popup.height, "the terminal is in sight");
      // by the keyboard
      await t.keyboard.press("Escape");
      await answer.waitFor({ state: "detached" });
      await dots.nth(0).focus();
      await dots.nth(0).click();
      await t.keyboard.press("Escape");
      await answer.waitFor({ state: "detached" });
      await t.keyboard.press("ArrowRight");
      assert.equal(await dots.nth(1).evaluate((e) => e === document.activeElement), true);
      // every one of them compiles, with this compiler too
      await dots.nth(0).click();
      for (let k = 1; k <= 60; k++) {
        await place(k);
        await said.getByText("page.xtmd: clean").waitFor();
        await answer.getByTestId("answer-page").locator("[data-xtmd-root]").waitFor();
        if (k < 60) await answer.getByRole("button", { name: "The next answer" }).click();
      }
    });
  });

  test("Home: the same page at another width is laid out by its frames, in the middle", async () => {
    await opened("/", async (t) => {
      const page = t.getByTestId("stretch");
      await page.scrollIntoViewIfNeeded();
      await t.getByText("Try dragging the page").waitFor();
      await t.waitForSelector("[data-hint=moving]");
      await t.getByRole("slider", { name: "How wide the page is" }).fill("320");
      await t.waitForFunction(() => document.querySelector("[data-testid=stretch]").getBoundingClientRect().width < 370);
      const at = await page.boundingBox();
      assert.ok(Math.abs(at.x + at.width / 2 - 640) < 10, JSON.stringify(at));
      // by its edge too: that far out on one side is as far on the other, and the arrows that say so rest
      const hint = t.locator("[data-hint]");
      assert.equal(await hint.getAttribute("data-hint"), "still");
      // the handles are at the page's edges in every frame the slider moves through
      const apart = await t.evaluate(async () => {
        const slider = document.querySelector('[aria-label="How wide the page is"]');
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        const at = (s) => document.querySelector(s).getBoundingClientRect();
        let most = 0;
        for (let v = 320; v <= 900; v += 20) {
          set.call(slider, v);
          slider.dispatchEvent(new Event("input", { bubbles: true }));
          await new Promise(requestAnimationFrame);
          const page = at("[data-testid=stretch]");
          most = Math.max(most, Math.abs(page.width - v - 48), Math.abs(at("[data-edge=left]").right - page.left), Math.abs(at("[data-edge=right]").left - page.right));
        }
        return most;
      });
      assert.ok(apart < 1, `${apart} apart`);
      await t.getByRole("slider", { name: "How wide the page is" }).fill("320");
      const edge = await t.locator("[data-edge=right]").boundingBox();
      await t.mouse.move(edge.x + 16, edge.y + 200);
      await t.mouse.down();
      await t.mouse.move(edge.x + 116, edge.y + 200, { steps: 4 });
      await t.mouse.up();
      assert.ok(Math.abs((await page.boundingBox()).width - at.width - 200) < 3, "200 wider");
      // the slider is there at the same moment: nothing of it eases
      const thumb = t.locator(".MuiSlider-thumb", { has: t.getByRole("slider", { name: "How wide the page is" }) });
      assert.equal(await thumb.evaluate((e) => getComputedStyle(e).transitionProperty === "none" || getComputedStyle(e).transitionDuration === "0s"), true);
      await t.getByRole("slider", { name: "How wide the page is" }).fill("320");
      const rooms = await page.getByRole("option").evaluateAll((o) => o.map((x) => { const b = x.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.width), x.scrollWidth <= x.clientWidth]; }));
      assert.equal(rooms.length, 3);
      for (const [top, width, fits] of rooms) assert.deepEqual([top, width, fits], [rooms[0][0], rooms[0][1], true]);
    });
  });

  test("Home: the UI is never broken: each error is of the layout, in the compiler's own words", async () => {
    await opened("/", async (t) => {
      const own = t.locator("section#unbroken");
      await own.getByRole("heading", { name: "The UI is never broken." }).waitFor();
      const says = (page) => own.getByRole("region", { name: `What the compiler says of ${page}` });
      const pages = [
        ["The button that matters is off the screen", "trip.xtmd", /error\[frames\.too-narrow\]\s+this frame needs \d+, and on a page 320 wide it gets 288/],
        ["A list that outgrows its line", "places.xtmd", /error\[frames\.list-on-one-line\]/],
        ["A long name pushes the button away", "hello.xtmd", /error\[frames\.too-narrow\]\s+this frame holds a text of any length/],
        ["Room kept for something that isn’t there", "stay.xtmd", /error\[frames\.shares\]/],
      ];
      for (const [k, [claim, page, error]] of pages.entries()) {
        if (k) await own.getByRole("button", { name: claim }).click();
        await says(page).waitFor();
        assert.match(await says(page).innerText(), error);
        assert.match(await own.locator("[data-marked]").nth(k).innerText(), /@frame\(/);
        // the phone does cut something off, but for the page that leaves room empty
        const cut = await own.getByTestId("would-be").nth(k).evaluate((e) => Math.max(...[...e.querySelectorAll("*")].map((x) => x.getBoundingClientRect().right)) - e.getBoundingClientRect().right);
        assert.ok(page === "stay.xtmd" || cut > 20, `${page}: ${cut}`);
      }
      await says("trip.xtmd").waitFor({ state: "hidden" });
    });
  });

  test("Home: every box of code is the same box, its sign as far from the side as from the top", async () => {
    await opened("/", async (t) => {
      const boxes = await t.locator("[data-box=code]:visible").evaluateAll((all) =>
        all.map((b) => {
          const [at, sign] = [b.getBoundingClientRect(), b.querySelector("[data-sign]").getBoundingClientRect()];
          return [sign.left - at.left, sign.top - at.top, sign.width, sign.height, getComputedStyle(b).borderRadius].map((x) => (typeof x === "number" ? Math.round(x) : x)).join(" ");
        }),
      );
      assert.ok(boxes.length >= 8, String(boxes.length));
      assert.deepEqual([...new Set(boxes)], ["12 12 20 20 14px"]);
      const corners = await t.locator("[data-box=sheet]").evaluateAll((all) => [...new Set(all.map((b) => getComputedStyle(b).borderRadius))]);
      assert.deepEqual(corners, ["14px"]);
    });
  });

  test("Home: the steps to bring a library end in the page their own files make", async () => {
    await opened("/", async (t) => {
      const steps = t.getByTestId("steps");
      const titles = ["Install Extended Mark", "List your components", "Write the page", "Compile it", "Pass the list to the page", "The result"];
      for (const [name, sign, from] of [["Material UI", "[class*=MuiButton-root]", "@mui/material"], ["shadcn/ui", "[data-slot=button]", "@/components/ui/button"]]) {
        await t.getByRole("tablist", { name: "The library to add" }).getByRole("tab", { name }).click();
        assert.deepEqual(await steps.locator("li h3").allInnerTexts(), titles);
        assert.ok((await steps.getByRole("region", { name: "components.tsx" }).innerText()).includes(`import { Button } from "${from}"`));
        // a part's lines are lit in the file while it is pointed at, or has the focus
        const file = steps.getByRole("region", { name: "party.xtmd" });
        const lit = () => file.locator("[data-lit]").evaluateAll((l) => l.map((e) => e.firstElementChild.textContent));
        await steps.getByRole("button", { name: /State/ }).hover();
        assert.deepEqual(await lit(), ["1", "2", "3"]);
        await steps.getByRole("button", { name: /A widget/ }).hover();
        assert.deepEqual(await lit(), ["9", "10", "11", "12"]);
        await t.mouse.move(0, 0);
        assert.deepEqual(await lit(), []);
        await steps.getByRole("button", { name: /The page starts here/ }).focus();
        assert.deepEqual(await lit(), ["4"]);
        const result = t.getByTestId("result");
        await result.locator(sign).filter({ hasText: "One more guest" }).click();
        await result.getByText("A table for 5.").waitFor();
      }
      // nothing that npm doesn't have
      assert.doesNotMatch(await steps.innerText(), /@extended-mark\/mui/);
    });
  });

  test("Home: the three ways say where the work is done, and the page ends in the playground and a footer", async () => {
    await opened("/", async (t) => {
      const ways = t.getByTestId("ways");
      const there = (name) => ways.getByRole("link", { name }).getByRole("list", { name: "In the browser" }).getByRole("listitem").allInnerTexts();
      // what moves there by itself stops under the pointer, and says so
      const pulse = () => ways.locator("li > :first-child").first().evaluate((e) => getComputedStyle(e).animationPlayState);
      assert.equal(await pulse(), "running");
      await ways.getByRole("link", { name: "Live editing" }).hover();
      assert.equal(await pulse(), "paused");
      await t.waitForFunction(() => [...document.querySelectorAll("[data-testid=ways] [data-paused]")].map((e) => getComputedStyle(e).opacity).join() === "0,0,1");
      assert.deepEqual((await there("Ready-made page")).map((x) => x.trim()), ["Used"]);
      assert.deepEqual((await there("Inside a React app")).map((x) => x.trim()), ["Drawn", "Used"]);
      assert.deepEqual((await there("Live editing")).map((x) => x.trim()), ["Text", "Compiled", "Drawn", "Used"]);
      assert.equal(await t.getByRole("link", { name: "Open the playground" }).getAttribute("href"), "/playground");
      const foot = t.getByRole("contentinfo");
      assert.deepEqual(await foot.getByRole("navigation", { name: "See it work" }).getByRole("link").evaluateAll((l) => l.map((a) => a.getAttribute("href"))), ["/playground", "/demos", "/live", "/built", "/embedded"]);
      assert.ok(await foot.getByRole("link", { name: "Source on GitHub" }).isVisible());
    });
  });

  test("Home: nothing is hidden from a reader without a script, or who asked for less movement", async () => {
    for (const options of [{ javaScriptEnabled: false }, { reducedMotion: "reduce" }]) {
      const context = await browser.newContext(options);
      const t = await context.newPage();
      await t.goto(server.url);
      for (const name of ["An agent writes it, and you watch the page appear", "Bring your own library", "Three ways to put it on the web", "Write your first page"]) {
        assert.equal(await t.getByRole("heading", { name }).evaluate((h) => { let o = 1; for (let e = h; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; }), 1, name);
      }
      await context.close();
    }
  });
});
