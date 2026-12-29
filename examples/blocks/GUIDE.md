# Writing a page in Extended Mark, with blocks

This is all you need for most pages. Write the page, run `xtmd check page.xtmd`, and follow what it says.

## A page

Definitions stand above a line that holds only `@@@`. The page stands below it: Markdown, and `@calls` on lines of their own.

```xtmd
import blocks;

let cities: list<text> = ["Turin", "Ghent"];
@@@
# Trips

Two trips are planned, **both by train**.

@tiles {
    @tile(label = "Trips", value = "\{cities.len()}");
    @tile(label = "Spent", value = "310 €", change = "+40 €", tone = color.BAD);
}
```

- A call ends with `;`, or with ` {` when it holds something, closed by a `}` on its own line. Inputs are named.
- `\{…}` puts a value into prose or a `"text"`. Text has no `+`.
- Calls can't stand inside a Markdown list, quote or table. Markdown can stand inside a block.
- Colours, sizes and symbols are names: `color.OK WARN BAD INFO ACCENT MUTED`, `text_size.SMALL LARGE`, `weight.MEDIUM BOLD`,
  `glyph.CHECK CROSS ALERT INFO STAR CART MAIL CLOCK USER SEARCH TRASH PLUS`.

## Blocks

Say what a thing is, and the block works out the spacing and how it folds on a phone. **Don't set `gap`, `pad` or widths, and
don't use `row`, `column` or `grid`.**

| Block | For | Its parts |
|---|---|---|
| `parts` | Stands around everything after the first paragraph, on any page with two blocks or more | children |
| `section(title, note)` | A titled part | children |
| `section_with_buttons(title, note)` | The same with buttons beside the title | `buttons`, `body` |
| `split(side_first)` | A main part with a side part beside it. On a phone the main part is on top, or the side part with `side_first = true` | `main`, `side` |
| `card(tone)` | One group with an edge around it | children |
| `cards` | Cards to compare, side by side and equally wide | `card`s |
| `tiles` | Key numbers | `tile(label, value, change, note, tone)` |
| `items(plain)` | Rows of the same kind, with an edge around them; `plain = true` inside a card | `entry`s, or anything else |
| `entry(title, note)` | One row: what it is, and a small line under it | what stands at its end: a badge, an amount, a button |
| `bar(label, value, max, shown, tone)` | How much of something: its name, a bar, and the amount in words (`shown`) | what stands at the end of its line, if anything |
| `fold(title)` | A line that opens and closes what is under it, such as a question and its answer | children |
| `badge(value, icon, tone)` | A state in a word, with its symbol and colour: Paid, Late | |
| `form` | Fields, and the buttons that send them | `fields`, `buttons` |
| `actions` | Buttons that belong together, and tabs | children |
| `choices` | Buttons to choose from, equally wide: answers, sizes | `press`es |
| `empty(title, note, icon)` | What stands where there is nothing | `buttons` |
| `frame(direction, align, room, narrow, columns)` | Anything else: `direction.ACROSS` or `DOWN`, or a grid. `columns = 4` puts four on every line, lined up, as for seats or days: all of them go in one frame | children |

A block with one part takes it straight in its braces, and a block with nothing in it ends with `;`. One with several parts
takes `@slot name { … }` for each: only `split`, `form` and `section_with_buttons` do.

```xtmd
import blocks;
@@@
# Garden

@parts {
    @split {
        @slot main {
            @section(title = "This week", note = "Two jobs") {
                @items {
                    @entry(title = "Water the beans", note = "Every evening") {
                        @badge(value = "Late", icon = glyph.CLOCK, tone = color.WARN);
                    }
                    @entry(title = "Pick the peas");
                }
            }
        }
        @slot side {
            @card(tone = color.WARN) {
                **Frost tonight.** Cover the seedlings.
            }
        }
    }
}
```

What goes into them: `@label(value, size, weight, tone)`, `@icon(name, tone, label)`, `@press(label, click, tone, disabled)`,
 `@field(value, label, placeholder, lines)`, `@slider(value, label, range)`, `@code(src, lang)`, and Markdown.

- A symbol alone is a riddle: say a state with `@badge`, which has its word. An icon's own `label` is never drawn.
- Give `tone = color.ACCENT` to the one button a page is about. Answers to choose from, and buttons that come back in every
  row, such as "Remove Tea", have no `tone`.
- Buttons go under what they are about, in `@actions`, and inside its `card` when it has one. A card's only button stands in
  it without `@actions`, as wide as the card. `section_with_buttons` is for small extras such as "Refresh".
- What belongs to one thing stands in its row: a vote button in its `bar`, a remove button in its `entry`.
- Show each thing once: not in tiles and again in rows, and no section titled as the page is.
- Fields go in a `form`, with an example as their `placeholder`.
- Say how far along somebody is with a bar: `@bar(label = "Step 1 of 3", value = 1, max = 3);`.
- Only say what was asked for. `note` is optional: leave it out sooner than make something up.

## A page that does something

What changes is in `$state`. A button changes it, and the page follows. A field and a slider write to the value they are given.

```xtmd
import blocks;

record plant {
    name: text;
    mut watered: bool = false;
}

$state {
    plants: list<plant> = [plant { name = "Fern", watered = true }, plant { name = "Palm" }];
    light: int 0..10 = 4;
    note: text = "";
    open: bool = false;
}

fn watered(): number {
    return $state.plants.count(fn(p) { return p.watered; });
}
@@@
# Plants

\{watered()} of \{$state.plants.len()} are watered.

@items {
    @mut for (item in $state.plants) {
        @if (mut p: plant = item) {
            @frame(direction = direction.ACROSS, align = align_to.CENTER, room = room.FIRST) {
                @press(label = p.name, kind = press_kind.CHECK, selected = p.watered, click = fn() { p.watered = !p.watered; });
                @press(label = "Remove \{p.name}", click = fn() { $state.plants.remove(p); });
            }
        }
    }
}

@if ($state.plants.len() == 0) {
    @empty(title = "No plants", icon = glyph.INFO);
}

@slider(value = $state.light, label = "Light", range = 0..10);

@field(value = $state.note, label = "Note");

@actions {
    @press(label = "More light", tone = color.ACCENT, click = fn() { $state.light = ($state.light + 1).clamp(0, 10); });
    @press(label = $state.open ? "Hide" : "Show", click = fn() { $state.open = !$state.open; });
}

@if ($state.open && $state.note.trim() != "") {
    You wrote: \{$state.note}
} else if ($state.open) {
    Nothing written yet.
}
```

- `press_kind`: `BUTTON` (what you get). `CHECK` for a box to tick in a list, `SWITCH` for a setting, `TAB` for one of several
  views. `OPTION` for a button that stays chosen: an answer, a size, a seat. The last four take `selected`. `press` has no icon.
- A row that is a switch or a box to tick is the `press` alone, straight in `items`, not in an `entry` that says its name again.
- A press's `label` says what it is about, for those who only hear it: `label = "Sounds"`, never "On" or "Off".
- To tick or change a list's items, walk it with `@mut for` as above. To only show it: `@for (p in $state.plants) {`.
- `- [ ]` in Markdown can't be ticked by the reader. Use `CHECK`.
- `$state` can be read and changed in functions and buttons. Nothing changes while the page is drawn.

## A widget of your own

For something shown more than once. In a `view`, `for`, `if` and slots have no `@`, and calls still do.

```xtmd
import blocks;

record trip {
    to: text;
    days: int 0...;
}

widget trip_card(t: trip) {
    view {
        @card {
            @label(value = t.to, weight = weight.BOLD);
            @label(value = "\{t.days} days", tone = color.MUTED);
            if (t.days > 7) {
                @label(value = "Long", tone = color.WARN);
            }
        }
    }

    markdown {
        **\{t.to}**: \{t.days} days
    }
}

let trips: list<trip> = [trip { to = "Turin", days = 3 }, trip { to = "Ghent", days = 9 }];
@@@
# Trips

@cards {
    @for (t in trips) {
        @trip_card(t = t);
    }
}

In all \{trips.map(fn(t) { return t.days; }).sum().or(0)} days.
```

## What the checker asks for most

- **Write numbers as plain `number`**, with no range and not `int`: `mut n: number = 0;`, `fn total(): number {`. Then
  `n = n + 1` just works. A range, as in `int 0..10`, is a promise: everything put there has to end in `.clamp(0, 10)`.
  A slider's value is the one that wants a range.
- **A button that changes the list it stands in** (removes its own row, ticks it) needs `@mut for`, not `@for`.
- **Names are small letters with `_`**: `done_count`, never `doneCount`.
- **A list item may not be there**: `list.at(0)`, `.first()`, `.find(…)` and `.sum()` give an `opt`. Say what else: `.or(0)`.
- **"is a keyword"**: `step`, `type`, `record`, `token`, `slot`, `view`, `event`, `only` and `any` can't be names.
- A list has `len at first last add remove count some all find filter map sum sorted reversed join`. A number has
  `round() floor() abs() min max clamp fmt(places)`. A text has `len trim lower upper has starts ends like replace split`.
- `cond ? a : b` picks a value. There is no `+=`, no `null` and no `while`.
