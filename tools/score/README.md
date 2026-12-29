# How well an agent writes Extended Mark

`requests.json` has 30 requests for a page, as a person would write them. Each is given to an agent of its own that has
never seen the language, and what it wrote is compiled, read, used in a browser and measured. The numbers say whether a
change (a guide, an error's words, a new kind of layout) makes the language easier to write, and which errors to improve.

```sh
node tools/score/score.mjs prepare /tmp/run          # a folder for each request: the released docs, ./xtmd, request.md
#   --blocks: with the blocks pack and examples/blocks/GUIDE.md; --held: the ten requests of held.json
# start one fresh agent for each folder of /tmp/run/asked, with only this:
#   Work only in the folder /tmp/run/asked/<id>. Read request.md there and do exactly what it says.
node tools/score/score.mjs report /tmp/run 0.4.0-haiku   # results/0.4.0-haiku.json, and pictures in /tmp/run/seen
node tools/score/score.mjs pair /tmp/run /tmp/other /tmp/pairs   # both pages of a request in one picture, unnamed
```

`prepare` needs a release build of `xtmd`, or `XTMD`; `report` needs `renderers/dom` built, and Chromium.

| Number | A page counts when |
|---|---|
| `firstTime` | the first version the agent ran `./xtmd` on had no errors |
| `inTheEnd` | the version it left has none |
| `doesWhatWasAsked` | it also says what was asked, and does it when its buttons, fields and sliders are used |
| `tidy` | it also has nothing that overlaps, sticks out, is squeezed or is cut off, at seven widths from 320 to 1280 |
| `allRight` | all of these |

`spacedByHand` counts the gaps, padding and widths the pages set. `tokensEach` is what an agent read and wrote for a
page, beyond what it starts with, when `tokens.json` in the run's folder says so (`{"tiles": 21020, …}`).

`held.json` has ten more requests. Leave them out while you change things, and run them once at the end: they show whether
a change helps with more than the requests it was made with.

`firstErrors` and `errors` say in how many pages each error came up, at the first version and at any.

What it can't see: whether a page is good to look at, or works a number out where it was asked to and doesn't just say it.
Look at the pictures, and at the pages. One run of 30 is a small sample: a page or
two more or less is chance.

## A model that streams

`stream.mjs` asks a model straight, as a chat does: one streamed answer with the guide, no tools and no checker, and
its errors sent back twice at most. `study-pad-1` on low effort, on 29 December 2026, over the 30 requests twice and
the ten held ones once: 59 of 70 answers compiled at once, 68 after their errors were sent back once, 69 after twice.
The last had an error that its code fence hid from the checker, so it was never sent back.
Six came in a code fence, which is taken off first, as a chat has to: left on, a page is only a block of code, which
compiles and shows nothing. Of the unfinished pages closed as Home's answer is (`apps/playground/src/stream.ts`),
885 of 1,091 compiled, a page a median of 15 times before it was whole; one that doesn't leaves the page before it. Of
the 60 pages the requests ended in, 59 are all right: `results/0.4.0-study-pad-1-streamed*.json`.

## An agent with tools

`agent.mjs` gives each request to [pi](https://pi.dev), a coding agent, with its read, bash, edit and write,
`examples/blocks/PROMPT.md` as its system prompt, and `./xtmd` to check with. `score.mjs report` then reads the folder like any other run. `--prompt` prints
the system prompt as it reaches the model, and needs no key. The runner stands between the agents and the model and holds
the key: an agent has a shell, and its environment has nothing in it but a path and an empty home.

```sh
npm install --ignore-scripts @earendil-works/pi-coding-agent   # in a folder outside this repository
KEY=… PI=<that folder>/node_modules/.bin/pi node tools/score/agent.mjs https://host/v1 <model> /tmp/run
```

`study-pad-1` on low effort, on 29 December 2026, over the 30 requests twice and the ten held ones once: 62 of 70 pages had no
errors at the first check, all 70 in the end, and 69 are all right (`results/0.4.0-study-pad-1-pi*.json`). Three agents never
ran the checker. Two of the first errors were the prompt's own: it gave lists a `max`, which they don't have, and has been
corrected since. Home shows each page at every check, up to the first without errors (`apps/playground/src/recorded/answers.json`).
