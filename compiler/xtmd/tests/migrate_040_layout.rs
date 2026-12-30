//! What 0.4.0 laid out with, and the frame `xtmd migrate` makes of it (src/migrate/rir/layout.rs), each a view of one
//! widget: exactly what is written, and exit 3 where a person has to look.

use std::process::Command;

/// What it is about, the view before, the view after, and the exit code.
const MOVES: &[(&str, &str, &str, i32)] = &[
    (
        "a column goes down, its room kept",
        r#"@column(gap = space.S, pad = space.M) {
    @label(value = "a");
    @label(value = "b");
}"#,
        r#"@frame(gap = space.S, pad = space.M) {
    @label(value = "a");
    @label(value = "b");
}"#,
        0,
    ),
    (
        "a column with an edge is a card",
        r#"@column(gap = space.M, stroke = color.LINE, radius = radius.CARD) {
    @label(value = "a");
    @label(value = "b");
}"#,
        r#"@card(pad = space.NONE) {
    @frame(gap = space.M) {
        @label(value = "a");
        @label(value = "b");
    }
}"#,
        0,
    ),
    (
        "a row goes across, and may wrap now",
        r#"@row(gap = space.S, align = align.CENTER) {
    @label(value = "a");
    @label(value = "b");
}"#,
        r#"@frame(direction = direction.ACROSS, align = align.CENTER, gap = space.S) {
    @label(value = "a");
    @label(value = "b");
}"#,
        0,
    ),
    (
        "a row that wraps",
        r#"@row(gap = space.S, wrap = true) {
    @label(value = "a");
    @label(value = "b");
}"#,
        r#"@frame(direction = direction.ACROSS, gap = space.S) {
    @label(value = "a");
    @label(value = "b");
}"#,
        0,
    ),
    (
        "a row with its room between",
        r#"@row(justify = justify.BETWEEN) {
    @label(value = "a");
    @label(value = "b");
}"#,
        r#"@frame(direction = direction.ACROSS, room = room.BETWEEN, gap = space.NONE) {
    @label(value = "a");
    @label(value = "b");
}"#,
        0,
    ),
    (
        "the one that grows is given the room",
        r#"@row(gap = space.S) {
    @label(value = "a");
    @grow {
        @label(value = "b");
    }
}"#,
        r#"@frame(direction = direction.ACROSS, room = room.TO(2), gap = space.S) {
    @label(value = "a");
    @label(value = "b");
}"#,
        0,
    ),
    (
        "all that grow share the line",
        r#"@row(gap = space.S) {
    @grow(by = 2) {
        @label(value = "a");
    }
    @grow {
        @label(value = "b");
    }
}"#,
        r#"@frame(direction = direction.ACROSS, shares = [2, 1], narrow = narrow.STACK, gap = space.S) {
    @label(value = "a");
    @label(value = "b");
}"#,
        0,
    ),
    (
        "equal columns",
        r#"@grid(cols = cols.EQUAL(count = 2), gap = space.S) {
    @label(value = "a");
    @label(value = "b");
}"#,
        r#"@frame(columns = 2, gap = space.S) {
    @label(value = "a");
    @label(value = "b");
}"#,
        0,
    ),
    (
        "a cell over two columns is for a person",
        r#"@grid(cols = cols.EQUAL(count = 2), gap = space.S) {
    @cell(span = 2) {
        @label(value = "a");
    }
    @label(value = "b");
}"#,
        r#"// TODO(xtmd migrate): this stood over several columns, or in a place it named: a frame's columns are filled in order, one each
@frame(columns = 2, gap = space.S) {
    @label(value = "a");
    @label(value = "b");
}"#,
        3,
    ),
    (
        "what stood on another is for a person",
        r#"@stack {
    @label(value = "a");
    @label(value = "b");
}"#,
        r#"// TODO(xtmd migrate): these stood on top of one another, which a frame's children never do: they stand one below another now
@frame(align = align.CENTER, gap = space.NONE) {
    @label(value = "a");
    @label(value = "b");
}"#,
        3,
    ),
    (
        "a size that a frame works out goes",
        r#"@min_size(width = size.XS) {
    @label(value = "a");
}"#,
        r#"@label(value = "a");"#,
        0,
    ),
    (
        "a pane is a section",
        r#"@pane(title = "Seats") {
    body {
        @label(value = "a");
    }
}"#,
        r#"@section(title = "Seats") {
    @label(value = "a");
}"#,
        0,
    ),
    (
        "a frame with a title is a section in a card",
        r#"@frame(title = "Seats") {
    body {
        @label(value = "a");
    }
}"#,
        r#"@card {
    @section(title = "Seats") {
        @label(value = "a");
    }
}"#,
        0,
    ),
    (
        "its actions stand beside the title",
        r#"@frame(title = "Seats") {
    body {
        @label(value = "a");
    }
    actions {
        @label(value = "b");
    }
}"#,
        r#"@card {
    @section_with_buttons(title = "Seats") {
        buttons {
            @label(value = "b");
        }
        body {
            @label(value = "a");
        }
    }
}"#,
        0,
    ),
    (
        "a direction worked out as the page runs",
        r#"@flex(axis = $state.on ? axis.X : axis.Y, gap = space.S) {
    @label(value = "a");
    @label(value = "b");
}"#,
        r#"// TODO(xtmd migrate): which way this went was worked out: write `direction`, or a frame for each way
@frame(direction = direction.ACROSS, narrow = narrow.KEEP, gap = space.S) {
    @label(value = "a");
    @label(value = "b");
}"#,
        3,
    ),
];

fn page(view: &str) -> String {
    let view: String = view.lines().map(|l| if l.is_empty() { "\n".to_string() } else { format!("        {l}\n") }).collect();
    format!("$state {{\n    on: bool = true;\n}}\n\nwidget w() {{\n    view {{\n{view}    }}\n    markdown {{\n        w\n    }}\n}}\n@@@\n@w;\n")
}

#[test]
fn each_old_layout_is_the_frame_that_says_the_same() {
    let mut wrong = Vec::new();
    for (k, (about, before, after, code)) in MOVES.iter().enumerate() {
        let dir = std::env::temp_dir().join(format!("xtmd-layout-{}-{}", std::process::id(), k));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("xtmd.toml"), "xtmd = \"0.4.0\"\n").unwrap();
        std::fs::write(dir.join("p.xtmd"), page(before)).unwrap();
        let out = Command::new(env!("CARGO_BIN_EXE_xtmd")).current_dir(&dir).args(["migrate", ".", "--yes"]).output().unwrap();
        let text = std::fs::read_to_string(dir.join("p.xtmd")).unwrap();
        let toml = std::fs::read_to_string(dir.join("xtmd.toml")).unwrap();
        let _ = std::fs::remove_dir_all(&dir);
        if out.status.code() != Some(*code) || text != page(after) || !toml.contains(env!("CARGO_PKG_VERSION")) {
            wrong.push(format!("{about}: exit {:?}\n{}{}\n{text}", out.status.code(), String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr)));
        }
    }
    assert!(wrong.is_empty(), "{}", wrong.join("\n\n"));
}
