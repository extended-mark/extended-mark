# Moving a tree to a new release

A release of Extended Mark may change the language. A release moves what was written for the release
right before it, and nothing older (a release that changes nothing in the files goes on moving what the one
before it moved, as 0.4.2 does): a tree further back is moved by each release in between, in turn,
patch releases too. It moves it by what each release understands of it, never by searching its text,
and every file of the tree moves or none does. Spec page 6 ("A release moves what was written for the
release right before it") says what it means; this guide says how to run it, and how a release that
changes something makes its step.

A migration moves what is plain. It never promises the result: what it can't move it leaves for you,
with a TODO at its place, and says so.

## Running it

The tree's `xtmd.toml` says the release it is written for (`xtmd = "0.4.0"`). With the `xtmd` of the
release after that one:

```sh
xtmd migrate docs --dry-run   # what would change, file by file
xtmd migrate docs --diff      # the change as a diff
xtmd migrate docs --yes       # written: every file, or none
```

What happens:

1. The release before reads each file, documents and packs' files, with its own front end, which this
   `xtmd` carries: each file's resolved IR, and each document's Markdown.
2. This `xtmd` moves the resolved IR one step, to its own: what the language changed first, then core's
   migration (core is a pack with versions, like any other), then each of the tree's packs' migrations,
   applied to what each use resolves to.
3. Every file is written again in `xtmd fmt`'s layout, its comments kept, and compiled back to its
   resolved IR, which must be what the step made.
4. Each document's Markdown is compared with what the release before wrote. A difference is a warning:
   the Markdown misses what a page does, and a step may change it on purpose.

It says what it read (`read as written for 0.4.0 (rir 2), moved to 0.5.0 (rir 3)`), each file that
changes, each TODO, each warning, each question, and why anything is refused. A refusal, or a question
with no answer, writes nothing. `--format json` gives a line for each, then a summary with `ready`,
`todos` and `warnings`.

**A tree further back.** `python3 tools/migrate/chain.py docs --to 0.6.0` fetches the `xtmd` of each
release in between, patch releases too, from its GitHub release (checked against the release's
`SHA256SUMS`), and runs `xtmd migrate docs --yes` with each in turn. It stops at the first run that
leaves something for you (exit 3), so that you settle it in the release it belongs to; run it again
afterwards and it goes on from there. What follows `--` is given to each run, such as
`-- --answers answers.toml`. A tree whose `xtmd.toml` says no release is taken as written for the
release before by `xtmd migrate`; chain.py asks you to say which.

**Questions.** A step asks what only you know, by an id. Answer them in a file:

```toml
# answers.toml
[steps]
"docs/shop.xtmd: first" = "keep"
```

```sh
xtmd migrate docs --answers answers.toml --yes
```

**TODOs.** What no step can move is left as it was, with `// TODO(xtmd migrate): why` above it (`@//`
in prose). The file is written even when it doesn't compile yet, and what it doesn't compile with is
said beside its TODOs; the TODO is yours to finish. A run that writes one exits with 3, so a script
can't miss it.

**What doesn't compile afterwards.** A file with an error and no TODO stops the run, and nothing is written. Each
error is said once, with its line in the file as it would be written, which `--diff` shows. `--allow-todos` writes the
tree with a TODO above each place that doesn't compile, and `--allow-errors` writes it as it is; both exit with 3.

**Uncommitted changes.** A file with edits that git doesn't hold isn't written over, and then nothing is written:
commit them first, or give `--allow-dirty`.

**One page, or a report.** `xtmd migrate page.xtmd --stdout` prints the page and writes nothing. `--report run.md` (or
`run.json`) keeps what the run said.

## From 0.4.0 to 0.4.2

`xtmd = "0.4.0"` in the tree's `xtmd.toml`, then 0.4.2's `xtmd migrate`. (0.4.1's stopped on some trees, so go past
it. A tree already written for 0.4.1 means the same in 0.4.2: only its `xtmd.toml` changes.) A page is laid out with frames now
(page 5, "Frames"), so `row`, `column`, `flex`, `grid`, `cell`, `stack`, `pane`, the wrappers (`grow`, `min_size` and
the others) and the `frame` with a title are gone. A tree of 0.4.0:

```xtmd
widget bill(total: text) {
    view {
        @column(gap = space.S, pad = space.M, stroke = color.LINE, radius = radius.CARD) {
            @row(justify = justify.BETWEEN, gap = space.S) {
                @label(value = "Total");
                @label(value = total);
            }
            @row(gap = space.S) {
                @grow {
                    @press(label = "Pay");
                }
                @press(label = "Later");
            }
        }
    }
    markdown {
        Total: \{total}
    }
}
@@@
@bill(total = "36 €");
```

becomes:

```xtmd
widget bill(total: text) {
    view {
        @card(pad = space.M) {
            @frame(gap = space.S) {
                @frame(direction = direction.ACROSS, room = room.BETWEEN, gap = space.S) {
                    @label(value = "Total");
                    @label(value = total);
                }
                @frame(direction = direction.ACROSS, room = room.TO(1), gap = space.S) {
                    @press(label = "Pay");
                    @press(label = "Later");
                }
            }
        }
    }
    markdown {
        Total: \{total}
    }
}
@@@
@bill(total = "36 €");
```

What it moves:

- What lays out becomes a `frame` that goes the same way, and what had an edge around it a `card`. Room that was set
  stays set, as `gap` and `pad`, so a page keeps its look. Delete them, and the frame works its room out.
- `grow` around one child is `room.TO`, and around each of them `shares`. A `grid` of equal columns is `columns`.
- The `frame` with a title is a `section` in a `card`, with its actions beside the title where it had any.
- A pack's `uses core@2` is `uses core@3`.
- A name of core's that your files have for something else is imported under another: with a record `card` of yours,
  core's is `import core.card as core_card;` and `@core_card`.
- A row with `wrap = false` is `narrow = narrow.KEEP`, and a `label` with it stays as it was, where a phone has the
  room. Where it hasn't, that text or that row may wrap now, and the run says which file has one.

What it leaves for you, with a TODO saying why: a cell that stood over several columns or in a place it named,
children that stood on one another, columns of widths of their own, and a direction or a count that was worked out as
the page ran.

A page may not compile afterwards where it never fitted a phone: 0.4.2 refuses a frame that would break on a page 320
wide, and says which. It is written all the same when there is a TODO in it; otherwise nothing is, until the page is
changed.

A pack the tree only uses (given with `--pack`) that 0.4.2 doesn't take as it is stops the run: migrate the pack
first, then what uses it.

A widget of your own may now have the name of one of core's blocks (`section`, `items`, `form`): yours is the one the
file means.

## Making a release that changes something

Each release carries the front end of the release before it, and one step from it:

1. **The front end.** At the release, the release tool copies the release before's front end into
   `compiler/xtmd/previous/`, replacing the one there: the repository always holds exactly one older
   front end, built into the command line only.

2. **The schema.** A change to what the resolved IR holds raises its version (`rir` in
   `schemas/rir.schema.json`). Keep the old schema: `schemas/rir-history/<old version>/`, and a copy in
   `compiler/xtmd/src/migrate/rir/`.

3. **The step**, in `compiler/xtmd/src/migrate/rir/`: a function over the JSON, from the release
   before's resolved IR to this one's, by names and types. A release whose files need moving has one
   even when the version stays. It is given `Asked`:

   - `asked.ask(id, question, options)` gives the answer, or keeps the question open, and then
     nothing is written;
   - `asked.todo(node, file, why)` leaves a TODO above a node.

4. **Test it** the way `compiler/xtmd/tests/migrate_pipeline.rs` tests a made-up release: a tree read
   by the release before, the step, the files printed and compiled back to what the step made. And on
   every file the release before shipped: `checks/migrate-<x.y>/` holds them, and
   `compiler/xtmd/tests/migrate_040.rs` migrates each and holds the result to `expected.tsv`.

5. **core's version.** A release that changes what core provides raises core's version
   (`pack core@N` in `core/pack.xtmdpack`), keeps the older version's surface in `core/surfaces/`, and
   writes `core/migrations/core@N.xtmdpack`, which `xtmd check` holds to every difference, as any pack's.

6. **On.** `rir::READY` says the step is whole. The release check (`tools/release/preflight.mjs`, in the
   release dry run and the pre-commit checks) refuses a release without the release before's front
   end, its step on, and its corpus.

A release that changes nothing in the files keeps the front end and the step it finds, and names the release before it
in `readers::SAME` (`compiler/xtmd/src/migrate/readers/mod.rs`): a tree written for that one needs no step, and one the
release before couldn't move still can be. The next release that takes a step of its own empties the list.

A change to a command or a flag works the same way, one release at a time: the release that moves it
keeps the old name only to say where it went, and the next one removes it. The table in
`.github/pre-commit/Pre Commit checks.md` lists each one and when it goes, and its check fails once
`VERSION` reaches that release.

<!-- Made from migration.xtmd by tools/docs/md.mjs. Change that file, not this one. -->
