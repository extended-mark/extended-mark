# Hosts, packs and implementers

Page 6 of 9. Packs and imports, versions and migrations, tokens, talking to the host, what implementing Extended Mark means, failures, warnings and limits.

### Packs and imports

A pack is a folder of `.xtmdpack` files that all start with the same `package` line. They share one scope, so they use each other's declarations without importing. One of the files holds the `pack` block.

```java
package kit;

//@about A set of components for documents.
pack kit@1 {
    uses core@3, charts@2;
    provides panel, stats, stat, checklist, task, tab, tabs, box, unit;
}

tokens brand {
    color.PRIMARY = color_value { light = "#2563eb", dark = "#7aa7ff" };
    space.HUGE = 64;
    font.DISPLAY = font_value { family = "Inter", size = 32, weight = 700 };
}
```

| Line | Meaning |
| --- | --- |
| `pack kit@1` | The pack's name and its version, a whole number. A new number means something that used the old one may break |
| `uses core@3, charts@2;` | The packs this one imports from, each at the version it needs. `core` is imported by every file anyway; listing it pins the version of the language and of `core` the pack is written for |
| `provides …;` | Every name other packs may import: widgets, records, enums, types, interfaces, fns, `let` constants such as `unit` (page 7), and extern blocks. Anything not listed can only be used inside the pack |

- `import kit;` makes every name `kit` provides usable in the file. `import kit.stats;` brings in that one name, and `import kit.stats as kit_stats;` brings it in under another name.
- **Fns added to a type, and the token cases a pack gives values to,** come with the pack: importing any of it brings them in. `as` renames a fn added to a type too: `import b.slug as b_slug;` brings `b`'s `text.slug` in as `text.b_slug`.
- **A clash** between two imported names, two fns with one name on one type, or an import and a declaration in the file, is a compile error on the import. Core's names are no clash: a name the file imports or declares hides core's. Import the single names you need, or rename one with `as`. Names are never written with their pack in front.
- **A pack has no state.** It holds no variables outside its widgets and no `expose` block: those belong to a document (below). Its widgets share values through `mut` inputs.
- **A document** has no `package` line and no `pack` block. It imports above its `@@@` line and writes no versions: `import kit;`. Whoever builds the page decides which version of each pack it gets, by the packs it builds it with.
- `@` **followed by a digit** names a version, and never starts a view, because a view's `@` is always followed by a name.

### Versions and migrations

A pack's version is a promise: a use that compiles against a release of `kit@1` compiles against every later release of `kit@1`. A change that could break a use makes a new version, `kit@2`, and the new version ships a **migration**: statements that say how each use of `kit@1` becomes a use of `kit@2`. The tools apply it to the documents and packs that use `kit`. A migration is Extended Mark that runs when migrating, never on a page, and the compiler checks it like any other code.

```java
package kit;

migration kit@1 to kit@2 {
    widget chart {
        rename(to = plot);
        rename(input = color, to = tone);
        set(input = values, value = values.map(fn(v) { return point { x = 0, y = v }; }));
    }

    widget badge {
        drop(input = shadow, why = "badges have no shadow in kit@2");
        set(input = size, value = size.S, when = !given(size));
        notify(input = label, why = "a label over 20 characters is cut short now", when = label.length() > 20);
    }

    widget button {
        event click {
            rename(to = press);
            add(arg = at);
        }
    }

    enum state {
        rename(from = state.LATE, to = state.OVERDUE);
    }
}
```

- **A migration** belongs to the pack of the version it moves to, as one of its files, by convention `migrations/kit@2.xtmdpack`. `kit@3` holds `migration kit@1 to kit@2` and `migration kit@2 to kit@3`, so a use written for `kit@1` moves through each in turn. A pack may drop its oldest migrations, and a use older than them is then left for a person.
- **A block** says what happens to the uses of one declaration. It is headed by the declaration's kind and its `kit@1` name: `widget chart`, `record stat`, `enum state`, `token color`, `fn text.slug`. A widget's event has a block of its own inside the widget's, `event click { … }`.
- **Statements apply in order**, each to what the one before it left: after `rename(to = plot)`, the block is working on `plot`.
- **A statement is a call with named arguments.** Where a parameter takes a name, the argument is written bare and checked: `input = color` is an input `chart` had in `kit@1`, and `to = tone` one `plot` has in `kit@2`. Anywhere else a name is the value the use gave, so in `set(input = values, value = values.map(…))` the first `values` is the input and the second its value. A case is written in full, `state.LATE`.
- `why` is a text any statement takes. It is shown to whoever migrates, beside each change. Leaving it out of a statement that changes a use is a warning, `rename` aside, whose new name says what changed; `notify` says nothing without it, so there it is a compile error.
- `when` is a condition some statements take, over the use: its inputs by name, `given(name)`, constants, and `&&`, `||` and `!`. The statement applies to the uses where it holds.
- **The words** `migration` and `execute` are keywords. `to` means something only where a migration is written, so it stays free as a name.

| Statement | What it does to each use |
| --- | --- |
| `rename(to = …)` | The declaration has a new name. Every reference changes: calls, imports, types, record literals and `match` cases. With `input =`, `slot =`, `field =` or `arg =`, a member has one, and with `from =`, a case. The new name may be one a pack `kit@2` uses provides; a file that then needs an import is given it |
| `move(from = …, to = …)` | What the use gives moves to another place: an input, a field of a record input (`style.color`), a slot, or, after a `wrap`, an input or slot of the widget around it (`frame.title`). The two places' types decide the conversion: a text moved into a slot becomes prose, a variable becomes a hole, and a slot moves into a text only where it holds plain text. A use that gives nothing moves nothing |
| `set(input = …, value = …, when = …)` | The value is written where `when` holds, or into every use without it. The value may read the use's inputs, so `set` also converts. `field =` and `arg =` name a record's field and a fn's argument |
| `drop(…)` | A member, or with no member the declaration, is gone. A value the use gives it is taken out. Code written into it, such as a slot's view or a whole use of a dropped widget, stays as a comment that names the migration and why |
| `wrap(parent = …)` | Each use is put inside a new widget |
| `notify(why = …, when = …)` | Nothing changes. Whoever migrates is told, beside each use where `when` holds |
| `execute { … }` | Any change. A fn body from the `kit@1` use to the `kit@2` one |

- `execute` sees the `kit@1` use's inputs, slots and events by name. An input the use left out reads as `kit@1`'s default, and `given(name)` says whether the use wrote it. It returns the `kit@2` use, or nothing to remove the use. Every other statement is shorthand for an `execute`, and `notify`, `ask` and `confirm` can be called in one.
- **On a fn and on an event**, `rename`, `add` and `drop` work from both sides of the call. A fn's use is a call: `add(arg = sep, value = "-")` writes the argument into every call. An event's use is a handler: `add(arg = at)` gives every handler the parameter, which the widget supplies. A handler written in place changes in place, and one given by name is wrapped in a fn that calls it.
- **A value is worked out when migrating** where the use gives a constant. Anything else passes through as the code it is, so `values.map(…)` is written as `sales.map(…)`. A decision about a value that isn't a constant can't be made then, so that use is put to the person, as `ask` does.
- `ask(why = …, options = […])` is a choice about one use, made by whoever migrates. `confirm(why = …)` is one yes or no for the whole migration. Each `confirm` is numbered in the order it comes up, so a yes can be given to some and not others. Whoever migrates sees every question before answering any. Where no one can be asked, the answers come from a file, and a question nothing answers stops the migration before anything is written. A use nobody answers, or that no statement can finish, stops its file from being written; whoever migrates can instead have the file written with that use left as it was and a TODO above it.
- **A migration fn**, `migration fn name(…) { … }`, is a migration to reuse. Its parameters are names, such as an `input` or a `list<input>`, or values; its body is statements, `for`, `if` and other migration fns. Called in a block, it works on that block's declaration, and it is checked there, against that declaration. Core declares the statements and four helpers written as migration fns: `add`, a `set` for a member `kit@1` didn't have; `nest` and `flatten`, `move`s into a record and out of one; and `split`, which puts each use of one case to the person, with the cases it may become.
- **A fn in a migration** works out values for its statements, and runs only when migrating. A use that gives a variable can't have it written in, so that use is asked, unless the fn calls one that `kit@2` provides.
- `example(before = …, after = …)` is a test. The compiler runs `before` through its block, and an `after` that doesn't match is a compile error.

**A surface** is what a released version provided, kept beside the later ones: a file in the pack's folder whose `package` line carries the version. It holds declarations only, each widget and fn as an `extern` signature, and records, enums, token types, `tokens` blocks, aliases, interfaces and `let` constants as they were, without `require` blocks. The tools write it from the pack when a version is released, and nobody edits it. Its names are never in the pack's scope and can't be imported; it is read only against the pack and its migrations.

```java
package kit@1;

extern widget chart(values: list<number>, color: color = color.ACCENT);
extern widget badge(label: text, shadow: bool = false);

record stat {
    label: text;
    value: text;
}

enum state { DONE, TODO, LATE }
```

What the compiler checks, when it compiles the pack:

- **The promise.** A pack is compared with the surface of its own version, when it has one. A change that could break a use is a compile error that says to make a new version: a name, input, slot, event, field, case or fn that is gone; a new input or field with no default; a new case in an enum, since a `match` that lists every case no longer does; a type that accepts less than it did; a changed default, since it changes every use that leaves the input out; a fn or an event whose arguments or result changed. A new declaration, a new input or field with a default, a new token case and a type that accepts more are not breaks. A new name can still clash with a name a document declares when the document imports the whole pack; importing single names avoids that.
- **Each migration against the version it starts from.** `migration kit@1 to kit@2` needs the surface `package kit@1;`. Each block type-checks as a fn from a `kit@1` use to a `kit@2` use, so a name that isn't there, a value of the wrong type and a required input left out are compile errors where they are written.
- **And complete.** Applied to `kit@1`'s surface, the blocks must give exactly what `kit@2` provides. A declaration or a member they leave unaccounted for is a compile error.

A use moves exactly, never by searching the text. Each file is compiled against the surfaces of the versions it was written for, and the statements are applied to its resolved IR, where every reference to the pack is known, including through `import kit.chart as c` and in a record literal whose type comes from where it stands, and only those references change. A word in prose and a file's own declaration of the same name stay as they are. A value a statement writes is worked out where the use gives constants, and is otherwise the statement's code with the use's own values in it; a name in that code is the use's member, never the file's. The file is then printed back in `xtmd fmt`'s layout, its comments where they were, and compiled again: it must come to the resolved IR the statements made. A name the file now writes is imported as the migration's file imports it, and one that would mean another declaration in the file, its own or core's, stops it. Before anything is written, whoever migrates is shown every deletion a `drop` makes, each with its file and line. After the last migration, the file is compiled against the pack as it is now; a file that doesn't compile is left unchanged and reported with its errors, unless whoever migrates asks for it to be written all the same. A pack that uses `kit` moves the same way, and its `uses kit@1` becomes `kit@2`. A document writes no versions, so the version it was written for is kept by whatever builds it, beside it.

Migrations and surfaces never reach a page: the IR has neither, and building a document never reads them.

The compiler writes a build in two forms. The **IR** is what a page runs from: checked and lowered, with no Markdown left in it. The **resolved IR** is for tools: what the checker understood, with every name resolved to what it names and every value typed, nothing lowered, and each part's place in its source and every comment kept: a node's own (its doc comments, those just above it, the one that ends its line, those after a bracket that ends a line, and free ones inside an expression, before the expression after them) and those that belong to no node, which stand in their list as comment items; a document keeps its front matter's text. The resolved IR has a whole-number version of its own, and the schema of each one a release shipped is kept. `xtmd migrate` works from it, and so can an editor, a linter or a program that writes Extended Mark. Both are JSON with a versioned schema (`schemas/`): `xtmd compile` writes the IR and `xtmd compile --rir` the resolved IR, and nothing that runs, draws or builds a page reads the resolved IR. `--pretty` writes either over several lines.

`xtmd decompile` is the other way: it writes a resolved IR back as source, every name as its file knows it and every comment in its place, in `xtmd fmt`'s layout, and what it writes compiles to the same resolved IR. It reads an IR too, and then writes the page again from what it runs: what an IR doesn't keep, such as comments, the Markdown's spelling and the order of a call's arguments, is written anew, and each kind of it is said, as a warning.

| Resolved IR | Written by |
| --- | --- |
| 1 | xtmd 0.3.0 to 0.3.2 |
| 2 | xtmd 0.4 |

**A release moves what was written for the release right before it**, and nothing older: a tree written for an earlier release is moved by each release in between, in turn, patch releases too, each by its own `xtmd`. A release that changes nothing a file says takes the files of the one before it as they are, and moves what that one moved: 0.4.2 moves 0.4.0's. It moves it by what each release understands of it, never by its text:

1. **The release before reads it.** Each release's command line carries the front end of the release before it, and only that one: it gives each file's resolved IR, the snapshot of what is written, and each document's Markdown, as that release understood them. A tree the release before doesn't take as valid is not moved.
2. **One step.** The resolved IR is moved to this release's by its one step, from JSON to JSON, by names and types. core is a pack like any other, with a surface for each version a release shipped and a migration to the next: Extended Mark 0.4.1's core is `core@3`, and the step from 0.4.0 applies core's migration from `core@2` after what the language changed, before any of the tree's packs. A release whose files need moving has a step even when the resolved IR's shape stays. What the step is given is checked against the schema its version had, which is kept, and what it makes against this version's.
3. **What a person decides.** The step asks what only a person can decide, by a question with an id; whoever migrates answers it, or a file does. What no answer can move is left as it was, with a TODO above it.
4. **Printed and checked.** Every file is written again from the resolved IR, in `xtmd fmt`'s layout with its comments, and compiled back to its resolved IR, which must be what the step made: the files written mean what the step decided. Each document's Markdown is compared with the release before's, and a difference is a warning: the Markdown misses what a page does, and a step may change it on purpose.
5. **Said out loud.** A migration moves what is plain and never promises the result. Every TODO, question and warning is listed, and a run that writes a TODO, or waits on a question, ends with exit code 3.
6. **Every file, or none.** A question nothing answers, a file that doesn't compile (unless whoever migrates allows it, and then the run ends with 3), and a file that compiles to another resolved IR than the step made each stop the whole tree, and nothing is written. A file the step left a TODO in is written even when it doesn't compile yet, and what it doesn't compile with is listed beside its TODOs. Otherwise every file is, and the tree's `xtmd.toml` says the new release. A tree whose `xtmd.toml` says no release is taken as written for the release before, and told so.

`xtmd migrate <tree>` does this; `tools/migrate/chain.py` runs the `xtmd` of each release in between. A release that moves a command or a flag keeps it for that release only, to say where it went, and the next release removes it.

### The IR

A page's IR is whole, never changes as the page runs, and holds only what the page can run:

- **Reached.** The declarations, widgets and fns that its view, its `$state` and the fns the host may call reach, its own among them, with what an extern fn of core is said to build on (page 5). A fn is there when something calls it, `show`, `same` and `before` too: a value shown or compared brings its type's. Where a value's type is a type parameter, the fn of each type the page holds counts.
- **Cases.** An enum has the cases the page can make, and a `match` the arms those cases reach. A type a host or a renderer can send in (a `$state` field's, a widget's own variable's, a channel value's, an exposed fn's input's, an event's input's, a `mut` input's the renderer writes, or what an extern fn gives) has all of them.
- **Rules.** A record has its `require` and `warn` blocks when the page makes one as it runs, or a host can send one. A record made when the page was compiled was checked then.
- **Tokens.** The cases the page names, and the ones the widgets it calls and core's `page` say they are drawn with (`tokens`).
- **What is read and written.** Each place in a view says what it reads of what may change (`reads`): each input and argument, a loop's list, a condition, a `match`'s value, a view placed, a `let` and a rule, each by the name of the variable, input, slot or extern value, or `any` for what only the running page can tell. A place that says nothing reads nothing that changes, and is the same for as long as the page is open. A fn, a handler and an exposed fn say what they may read and write (`writes`), the fns they call included.
- **What is proved of a number.** An operator says `whole` when the compiler has proved that what it works on, and the number it gives, are whole and within 9007199254740991 of zero, so any platform's whole numbers hold them exactly.
- `needs` is every extern the page takes, by who gives it: core's widgets and fns from the platform (the runtime and the widget set), a pack's externs, by its version, from whoever supplies the pack, and from the host every value and fn it takes, a value of core's `page` among them (`core/page.width`).
- **Short.** What is empty is left out, and so is a widget's Markdown that is its view. A call lists the levels it needs beyond `core.draw`.

Its `version` is a whole number of its own, apart from xtmd's: 4 here. It moves only when what reads one version would read the next wrongly. A runtime and an engine are each written for one version and say which; each refuses a page of another, with both numbers and what to do: "this page is IR 3, this runtime reads IR 4: run xtmd migrate". A runtime checks `needs` when a page loads, and an engine when it builds one: a fn of core it doesn't have refuses the page, an extern widget nobody supplies shows its Markdown, and the host can ask for the fns and values nobody gives yet.

| IR | Written by | Read by the modules of |
| --- | --- | --- |
| 3 | xtmd 0.3.0 to 0.3.2 | Extended Mark 0.3.0 to 0.3.2 |
| 4 | xtmd 0.4 | Extended Mark 0.4 |

`xtmd migrate page.ir.json` brings an IR to the version this xtmd writes, one way, one version at a time. Each step is from JSON to JSON. What it is given is checked against the schema its version had, which is kept, and what it makes against the next version's. The migrated page keeps its Markdown. A page that uses what the next version has nothing for is left as it is, and what it uses is named: that page is built again from its source. An extern of a pack or of a host is its owner's: what it needs of a page is for its owner to move.

### Tokens

A token type is an enum whose cases each stand for a value of one type: `token space: number 0... { XS, S, M, L, XL }`. Core declares `color`, `space`, `size`, `radius`, `font`, `shadow` and `stroke` (page 5), and a pack may declare its own with `token`. A `tokens` block gives the cases their values. The block's own name is a label for people and tools. Lookup never uses it.

- **A value** is written `type.NAME = value;`, with a value of the token's type, and only inside a `tokens` block. Every named case a `token` declaration lists needs a value from the pack that declares it. A colour's value is a `color_value`, with both `light` and `dark`. Custom design is a named case in a pack's own `tokens` block, never a value written inline.
- **A new case.** A pack adds a case to a token type by giving it a value in its own `tokens` block, as `kit` adds `color.PRIMARY` above, and it is used as `color.PRIMARY` wherever its pack is imported. Two visible cases with one name on one type are a compile error. Since any pack can add cases, a `match` on a token always needs `case else`.
- **Restyling.** Only an implementer's pack, one with an `implements` line, may give a new value to a case that `core` declares, as `acme` does below. It can't remove one, and a case it adds is its own, as in any pack. In any other pack, giving a `core` case a value is a compile error.
- **Like an enum.** Tokens compare as cases: `color.OK == color.OK`, and `color.OK != color.ACCENT` even when a theme gives them one value, so restyling never changes a comparison. A case that carries a value equals another only with the same value (`stroke.PX(2) == stroke.PX(2)`), and never a named case (`stroke.PX(2) != stroke.BOLD`).
- **Its value, with no extra word.** A case is accepted where its value's type is wanted, as a plain value is where an `opt` is wanted, and only that way round: `let px: number = stroke.BOLD;`. A record value's fields pass straight through: `color.INK.light`, `font.BODY.size`. `==` stays strict: both sides have the same type, so two tokens compare as cases, and `stroke.BOLD == 2` is false, because `2` becomes `stroke.PX(2)`. To compare values, take them out first: for a `stroke` held in `w`, `let a: number = w;` and `let b: number = stroke.BOLD;`, then `a == b`.
- **A plain value where a token is wanted.** A token type may fit `literal<T>` through a case that carries one value and a `from`, as core's `stroke` does: `width = 2.5` is then accepted, and becomes `stroke.PX(2.5)`. A carrying case stands for its value and needs no line in a `tokens` block. Outside a `tokens` block, that is the only way a token gets a value: the page's colours, spacing and sizes take named cases only.

### Talking to the host

A document and its host talk through channels. An `extern` block declares what the host supplies, and its fns are how Extended Mark tells the host what happened. An `expose` block declares fns the host may call into Extended Mark. One name, here `scores`, ties the two halves of one channel together. The document's `$state` block holds what its widgets share, and the host can read and write it.

```markdown
//@about What the host and the quiz tell each other.
extern scores {
    unit: text = "K"; // used if the host gives none
    best: opt<list<number>> = opt.NONE; // not loaded yet
    fn saved(total: int); // Extended Mark calls it, the host receives it
}

//@about What this document's widgets share, and what the host can read and write.
$state {
    points: int 0... = 0;
}

// Extended Mark supplies these, and the host calls them
expose scores {
    fn clear() {
        $state.points = 0;
    }
}

//@about A count of points, and a button that adds one.
widget tally(mut points: int) {
    fn add() {
        points = points + 1;
        scores.saved(points);
    }

    view {
        @frame(direction = direction.ACROSS, align = align.CENTER) {
            @label(value = "\{points} \{scores.unit}");
            @press(label = "Add a point", click = add);
            if (let top: list<number> = scores.best) {
                @label(value = "Best so far: \{top.join(", ")}", tone = color.MUTED);
            } else {
                @label(value = "Loading the best scores", tone = color.MUTED);
            }
        }
    }

    markdown {
        \{points} \{scores.unit}
    }
}
@@@
# Quiz

@tally(points = $state.points);
```

- `$state` holds the only variables outside widgets: one block per document, above its `@@@` line. Every widget and fn in the document reads a field as `$state.name`, and only actions assign one. Contracts and `require` blocks link the fields, and every change checks the rules that read it (page 2).
- **A pack's widget** can't see `$state`. It takes what it shares as a `mut` input, as `tally` takes `points`, and the document passes it a field. So everything shared is in one place, where the document's own rules can link it. `tally`'s input is an `int` with no range, so whole-number arithmetic proves `points + 1`; each write back is checked against the field's own `int 0...` (page 2, sharing).
- **The host reads and writes** `$state`**.** It can get the whole of it and set any field. A write from the host is checked like any change: one that breaks a contract or a `require` is refused, and the host is told; one that fits redraws the page once. The host never watches `$state`. It hears what happened only when Extended Mark calls one of a channel's fns, as an event.
- **extern values** flow from the host to Extended Mark. Each has a type and a default, and is constant to Extended Mark code. When the host changes one, everything that reads it is worked out again. The runtime checks each value against its type as it arrives. One that doesn't fit is dropped, the default is used, and the host is told.
- **extern fns** are the same two kinds as every fn. Without a return type, one is an action sent to the host, and can only be called from event handlers, never while drawing: that is how the page tells the host what happened, as `saved` does. With a return type, it changes nothing: it is a value only its supplier can work out, such as `moment.local`, and may be called while drawing. The supplier has to give the same answer for the same arguments. A shader for `shade` (page 5) is one of these, and the renderer runs it for every pixel.
- **Waiting.** Extended Mark has no waiting and no callbacks. Something that isn't there yet is an `opt` extern value, and the view says what to show for both cases, as `best` does above.
- **expose** is written only at the top of a document, never in a pack or a widget: a pack has no `$state` for it to change, and the host has no way to say which widget on the page it means. `expose scores` declares no name of its own. It answers the `extern` channel of that name, or starts one if the document has none. Its fns are called only by the host, never by Extended Mark code. They return nothing, take constant parameters, and may assign `$state`.
- **Keeping things.** Variables last while the page is open. To keep `$state` between visits, the host saves it and hands it back when it next mounts the page. What it hands back goes through the same checks as a write from the host: a field that doesn't fit keeps its starting value, and the host is told. Anything else is kept through a channel: Extended Mark calls an `extern` fn, and the host hands the value back as an `extern` value next time.

**extern in front of a declaration** means it is supplied from outside Extended Mark: `extern type`, `extern fn` and `extern widget`. Who supplies it depends on where it is declared.

| Declared in | Supplied by |
| --- | --- |
| `core` | The widget set, for its widgets, each of which a host may replace; the runtime, for its fns; the renderer, for what only its platform knows (`page`, `moment.local`) |
| A pack | The pack, for each platform it supports. Any pack may declare extern widgets and fns of its own |
| A document's `extern` block | The host, when it mounts the page |

- **Its declaration is all of it.** What an extern widget takes in, what comes back, what it needs and what it looks like as Markdown are in its declaration, for core's externs and any pack's alike, and nothing may depend on anything else about it.
- `tokens color.LINE, radius.CARD;`, in an extern widget's body or an extern block's, lists the tokens its look comes from, a token on its own standing for every case that carries no value. A page holds the tokens it names itself and those its externs list, and no others. An extern block's are the page's own: core's `page` lists what the page's background and words are drawn with.
- `uses core.gfx;` says which level drawing it needs (below).
- `least` says the smallest width the widget is of use at, as a number of the text's size: `least 8;`. With `for` it names the input whose text the widget shows, a `text` or a `rich_text`, and a shorter text needs only its own width: `least 5 for label;`. After `+` stands what the widget draws around it: `least 5 for label + 2.1;`. A widget that holds children needs what they need, and what is after the `+`. One that says nothing is taken to need 5. A frame is held to these widths (page 5), and its implementer draws the widget whole at that width.
- `require` **and** `warn` say what it expects of its inputs and slots (page 2).
- **Its Markdown** is required. It is a block, as any widget's (page 3), or `markdown { }`, which writes nothing, or one of Markdown's own pieces: `markdown #quote;` (page 5).
- **Nobody supplies it.** An extern widget nobody supplies shows its Markdown instead, whether it is core's or a pack's. A shader nobody supplies draws nothing, and is reported when the page is mounted.
- **A default.** Only an `extern fn` may have a body, which is its default: it runs when its supplier gives none, and a supplier may replace it.

### Implementing Extended Mark

This spec doesn't depend on how Extended Mark is built, or in what language. Extended Mark is the spec, and the `core` pack written in Extended Mark itself. These roles meet here:

- **A host** shows a page: it holds the IR, reads and writes `$state`, gives extern values, and hears extern fns. A host uses a runtime with a renderer, or the files an engine built, and doesn't care who provides them.
- **A runtime** runs a page: it takes the IR, holds `$state` and the widgets' own variables, and gives the drawn tree. It supplies core's native fns, on numbers, text and lists.
- **A renderer** draws the tree on one platform, such as the web or Android, with a **widget set**, which supplies core's extern widgets. It gives the reader's events and writes back to the runtime, and supplies what only the platform knows: `page` and `moment.local`.
- **An engine** turns a page into its platform's own files ahead of time, from the IR and a widget set. What it builds does exactly what a runtime and a renderer do with the page, and holds only what the page uses: no IR, no runtime and no compiler. It is for platforms whose reader would otherwise fetch a runtime with the page, as the web's does; a native program has its runtime built in and needs no engine.
- **An implementer** provides a runtime, a renderer, a widget set or an engine, and checks it: that it does what this spec says is its implementer's responsibility.

Host and implementer are roles, so one team can be both. None of these is special, and the ones that come with Extended Mark are a convenience. A host makes one of its own only to change how pages behave, or for another platform: new widgets never need that, as a renderer draws any extern widget it is supplied. A type or a widget that `implements` an interface is another thing (page 4).

Extended Mark ends at the IR. The compiler is one, and everything a page means is in the IR it writes. How a page's IR reaches what runs it is the host's, and how the page is drawn is the renderer's.

A page that runs is shown in one of two ways, and a host picks one. A **static** document is given compiled IR, as `.json`, and never text, and carries no compiler. A **live** document is given its text and compiles it where it runs, with the one compiler built into it (WebAssembly in a browser, a native library in a program), for an editor or a live preview; it then does with the IR exactly what a static document does. While a draft has errors, it keeps the last page that compiled and says why. A page goes on when it is given an IR with the same content as its own: an IR is told apart by its content, whichever file or object holds it.

An engine is a program. `xtmd export docs --out dist --engine web` runs it: every document's IR goes to its standard input at once, so it can share between them what is the same, and the files it makes come back on its standard output (`build.schema.json`), each a path and a text or bytes. xtmd writes them into `dist`, all of them or, when one has no place there, none. The engine's errors are its standard error and its exit code. Its name is one of `[engines]` in `xtmd.toml`, each a command as a list (`web = ["node", "engine.mjs"]`), run in that file's folder; or it is a path. Everything after the name is the engine's own, and reaches it untouched. There is no engine by default.

```java
package acme;

pack acme@1 {
    uses core@3;
    implements core.draw@1, core.live@1;
    provides jump;
}

// an implementer can restyle core's tokens
tokens acme {
    color.ACCENT = color_value { light = "#7c3aed", dark = "#c4b5fd" };
}

// and, like any pack, declare extern widgets of its own, which it supplies
//@about A link that scrolls to another widget.
extern widget jump(to: opt<view>, label: text) {
    markdown {
        \{label}
    }
}
```

`core.draw`, `core.live` and `core.gfx` are levels, fixed by this spec. They are not interfaces and are not declared in any file. An extern widget says the levels it needs beside `core.draw` with `uses`.

| Level | What the platform can do | What needs it |
| --- | --- | --- |
| Markdown only | Compile, and write every widget's Markdown | Nothing more. Every widget has a markdown block, perhaps an empty one, or is a Markdown block, so this always works |
| `core.draw` | Draw the 34 extern widgets of `core.draw`, Markdown's own blocks and what its sentences are made of, `plane` and `spot` among them, glyphs, tokens and page values. The other base widgets are written in Extended Mark on top of them | Every widget |
| `core.live` | Hold variables and change `$state`, run events and redraw, and move a plane as the reader drags, pinches or scrolls | A call that has variables of its own, gives a variable to a `mut` input, or sets an event to a handler that can change something (one that assigns a variable, calls an extern action, or invokes an event its own caller set), or that places one that does. An event that is declared but never set needs nothing. Without `core.live`, `$state` keeps its starting values and never changes, and a plane is drawn where its centre puts it and doesn't move |
| `core.gfx` | Draw its 7 widgets: a `canvas`, and the `layer`s of `circle`s, `path`s, `place`d widgets, `handle`s and `shade`s that go on a canvas or on a plane's background | Those widgets, so a plane with a background too, and any pack's extern widget that `uses core.gfx` |
| `core.motion` | A reserved name for timed controls | Nothing in this spec. See page 8 |

The compiler works out the level each call needs from the table. A call in a document that needs a level the platform doesn't have shows its Markdown instead.

A runtime with its renderer has written obligations, and so have the files an engine builds: evaluation exactly as page 2 defines it, exact base-10 numbers, events run in order with one redraw, the limits below, failures contained as below, untrusted content kept sandboxed, extern values and the host's writes to `$state` checked, a widget in a sentence (`Press \{@press(…)} to start`) drawn among its words and taking its events like any other, and accessible controls.

A write to `$state`, a reader's through a widget or the host's, is checked against every contract and `require` block it touches (page 2), and is done whole or refused with the rule's message. The compiler has proved only the page's own values, so one that comes from outside is checked against its type first, its shape and every contract and `require` inside it: the host's writes to `$state`, its extern values and the arguments it gives an exposed fn, what a widget writes and its events' arguments, what an extern fn gives, and a page's data put back. One that isn't of its type is refused and reported, and changes nothing; a fn's answer is a failure where the fn is called. A `$state` the host gives a page as it starts is checked the same way: a field that doesn't fit is refused and reported, never set unchecked. The rest of input is the renderer's: whether a widget writes on every keystroke or only when the reader submits, how a refusal is shown, and what to do with state a host saved from an earlier version of the document. How it manages memory is its own choice: Extended Mark code can't make a reference cycle, so freeing a widget's values when it leaves the page, or plain reference counting, is enough.

### The host's side

A host and what shows its pages share these kinds of JSON, each with a schema (`schemas/`), and nothing else. Each is a format with a version of its own, a whole number that moves only when what reads one version would read the next wrongly:

- **The IR** (`ir.schema.json`): what the page is. It never changes while the page runs, and a change of `$state` never makes another.
- **The page's data** (`state.schema.json`): `state`, `$state`'s fields, and `own`, each widget's own variables, by the place it is drawn at. It is what a host keeps to put a page back as it was. All of it goes back into the IR it was taken from; into another, only `$state` does, checked as the host's write.
- **The drawn tree** (`tree.schema.json`, `tree`): what there is to draw now. It is made from the other two, and never stored.
- **What the page tells** (`told.schema.json`): the host's fns it called, what was refused or failed, and its warnings.
- **The page's Markdown as blocks** (`blocks.schema.json`), before it is text.
- **What is done to the page** (`actions.schema.json`): the reader's events, the widgets' writes and the host's own changes, each one change.

A host draws any page from the tree with no more than this page, page 5's extern widgets and the schemas.

**The tree.** It is the page's calls of extern widgets, in order, worked out. Extended Mark's own widgets aren't in it: the calls they make are. A node has:

| Part | What it is |
| --- | --- |
| `id` | Who it is: its own on the page, and the same for as long as it is there. A loop's widget follows its item, so a row that moves keeps its id, and with it its place on the screen, its focus and what is typed in it. The same IR and data give the same ids, on a server as in a browser |
| `widget` | The extern widget, by its full name |
| `inputs` | Every input by its name, worked out, with its default when the call gave none, in the IR's form: `{ "num": "3" }`. A token is its name, `{ "token": "core/color.OK" }`. A slot is an input like any other, and holds widgets: `{ "nodes": [ … ] }`. So does an input that is a `rich_text` or a `view`, wherever in a value it is. A fn is `{ "fn": { "version": 3 } }` |
| `events` | The events the page does something with, so only what does something is made to look so |
| `writes` | The `mut` inputs, which the host may write, each with what a write has to fit: a slider's ends and step are here |
| `failed` | It couldn't be drawn, and why (below). Its inputs are empty. The host shows a notice in its place |

A sentence is nodes too: `words`, the marks around them, and any other widget among them.

**What a host calls.**

| Call | What it does |
| --- | --- |
| `tree()` | The tree now |
| `event(id, name, arguments)` | The reader's event on a widget |
| `write(id, input, value)` | A widget writing a `mut` input: checked, then done or refused |
| `call(id, input, arguments)` | A fn input's answer, as a `shade` calls its shader for each pixel. A host that keeps answers asks again when the fn's `version` moves |
| `set(fields)` | The host's write to `$state`, as one change |
| `state()`, `data()` | `$state`, and the page's data. `restore(data)` puts it back as one change, `$state` whole or not at all; `restoreOwn(own)` only widgets' own variables. A page made with `data` starts from it, and is drawn once |
| `expose(channel, name, arguments)` | Calls a fn the document exposes |
| `setExtern(channel, values)`, `setPage(values)` | Gives a channel's values, and the page's width and theme |
| `markdown()` | The page's Markdown, with the values it has now |
| `lacking()` | What the page's `needs` lists that nobody gives |
| `takeCalls()`, `takeOutcome()`, `takeWarnings()` | The host's fns the page called, what was refused or failed, and the `warn`s found false, since they were last taken. `told()` is all of it, as `told.schema.json` writes it |
| `act(action)` | Any of the changes above, as `actions.schema.json` writes it, and the same as the call of its name |

Every value in either direction is JSON in the IR's form. A runtime gives these in its own language's way, with these names.

**What changed.** After each change a host is told what changed in the tree (`tree.schema.json`, `change`): for a node, the inputs whose values are others now, the inputs whose widgets are others or in another order, each a node kept, by its id, or a node drawn anew, and its events and writes when they changed. What isn't there is as it was. The page's own list of nodes is the input `nodes` of the id `""`. A widget that fails, or is drawn again after failing, is another node to the one it is in. A tree with its changes made in it is the next tree, so a host may keep its own, or read it again.

**Only what reads it.** A change works out again only what reads what changed, however much else is on the page: a view's expressions, loops, branches and rules are each worked out again when a variable, an input or an extern value they read is another, and not otherwise. A node nothing changed in stays as it was.

**Theme.** A colour's value has one for each theme, and the tree has the token, so a change of theme changes nothing in the tree that doesn't read `page.theme`.

### Failures

A failure is a bug that could not be caught at compile time. There are no exceptions to catch. Each failure is contained and reported, and the rest of the page carries on.

| Failure | When |
| --- | --- |
| A number that doesn't fit | A division by zero, or a result too large for decimal128 |
| A broken rule | A `require` or a slot's length contract, false for values that are not constants: a widget's, a record's when it is made without `try`, and every one that reads a value that has just changed, `$state`'s among them |
| A position outside a list | `xs[i] = value`, `remove_at` or `move` with one |
| A write that breaks a variable's contract | A value written back through a `mut` input that the caller's variable doesn't allow |
| An item used after it was removed | In the rest of the block that removed it, when the compiler could not see it |
| A layout that doesn't settle | A plane whose spots' boxes keep changing, stopped after a fixed number of layout passes: a failure of the plane |
| A limit passed | Steps, items or depth |

| Where it happens | What the reader sees | What is kept |
| --- | --- | --- |
| While drawing a widget, or a call, a branch, a loop or a `let` of the document's own | The widget's node, or the document's, says why (`failed`), and a short notice with the message is shown in its place. In Markdown it is a quote block. The page has no source to point into: an editor that has it shows where the failed call is written. It is tried again when an input or variable it reads changes | The rest of the page, and all variables |
| In an event handler | Nothing changes on the page | Everything the handler changed is undone, and the handler stops |
| In a write from the host or a widget, or a call of an exposed fn with an argument that isn't of its type | Nothing changes on the page | Everything: the write is refused, and the host is told |
| At compile time, when the compiler can see it | A compile error on the line |  |

Every failure is also reported to the host with its message and line. A broken rule inside `try` is not a failure: it gives `opt.NONE`.

A literal is never a failure. Its type's `from` runs only at compile time, with the holes as values it places but never reads. A literal whose `from` would have to read a hole is a compile error that names the hole and says to build the record instead, as in `date { year = 2026, month = month, day = 1 }` (page 4).

### Warnings

A warning never stops a page from compiling.

| Warning | When |
| --- | --- |
| An empty `markdown { }` | Where the widget is declared, so it shows whenever that file is compiled, a pack's included |
| A `warn` that is false | At compile time when what it reads is constant. When the page runs, it is told to the host, not as a failure: nothing is refused |
| An Extended Mark fn given to `shade` | At compile time: the runtime calls it for every pixel within the step limit, so only small areas fit |
| A bare `$state.name` in a sentence of prose | At compile time: it is shown as text; put it in a hole (page 1) |
| A document widget whose built Markdown depends on a variable | At compile time, on the branch that depends on it (page 1) |
| A use of a `//@deprecated` declaration | At compile time, on every use (page 3) |

### Limits

Every loop ends, but a fn can call itself and a list can keep growing, so the runtime also counts.

| Limit | Value | Applies to |
| --- | --- | --- |
| Items | 10,000 | Any list, text split, or range that is walked |
| Steps | 1,000,000 | One redraw or one event handler. A step is one statement, one call or one turn of a loop |
| Depth | 64 | Calls inside calls, and widgets inside widgets. The same as the renderer the docs use today |

The compiler uses the same limits when it runs `from`, `require` and contracts on constants, where passing one is a compile error.

<!-- Made from 06-hosts-packs-implementers.xtmd by tools/docs/md.mjs. Change that file, not this one. -->
