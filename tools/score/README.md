# How well an agent writes Extended Mark

`requests.json` has 30 requests for a page, as a person would write them. Each is given to an agent of its own that has
never seen the language, and what it wrote is compiled, read, used in a browser and measured. The numbers say whether a
change (a guide, an error's words, a new kind of layout) makes the language easier to write, and which errors to improve.

```sh
node tools/score/score.mjs prepare /tmp/run          # a folder for each request: the released docs, ./xtmd, request.md
# start one fresh agent for each folder of /tmp/run/asked, with only this:
#   Work only in the folder /tmp/run/asked/<id>. Read request.md there and do exactly what it says.
node tools/score/score.mjs report /tmp/run 0.4.0-haiku   # results/0.4.0-haiku.json, and pictures in /tmp/run/seen
```

`prepare` needs a release build of `xtmd`, or `XTMD`; `report` needs `renderers/dom` built, and Chromium.

| Number | A page counts when |
|---|---|
| `firstTime` | the first version the agent ran `./xtmd` on had no errors |
| `inTheEnd` | the version it left has none |
| `doesWhatWasAsked` | it also says what was asked, and does it when its buttons, fields and sliders are used |
| `tidy` | it also has nothing that overlaps, sticks out, is squeezed or is cut off, at seven widths from 320 to 1280 |
| `allRight` | all of these |

`firstErrors` and `errors` say in how many pages each error came up, at the first version and at any.

What it can't see: whether a page is good to look at, or works a number out where it was asked to and doesn't just say it.
Look at the pictures, and at the pages. One run of 30 is a small sample: a page or
two more or less is chance.
