//! How wide what is drawn has to be, and how wide it likes to be, for a frame to share its room out (page 5,
//! "Frames"). The first is each extern's own `least`, added up as the compiler adds it, here from the page's real
//! values and the font's real letters. The second is what egui takes where nothing presses it.

use egui::Ui;
use xtmd_runtime::{Drawn, Value};

use crate::frame::{Child, SCROLLED};
use crate::look::Font;
use crate::values::{case, field, flag, inner, list, num, text};
use crate::widgets::kit;
use crate::Ctx;

/// A text's size on a page, which `least` counts in.
const EM: f32 = 16.0;
/// What an extern that says nothing needs, and how narrow a frame that scrolls gets.
const UNSAID: f32 = 5.0;
const SCROLLS: f32 = 8.0;
/// What a switch draws beside its text: more than any other press.
const SWITCH: f32 = 4.3;

/// Core's own `least` lines: the width, the input whose text is shown, what is drawn around it. A test holds them to
/// core's.
pub const LEAST: &[(&str, f32, Option<&str>, f32)] = &[
    ("core/label", 5.0, Some("value"), 0.0),
    ("core/image", 3.0, None, 0.0),
    ("core/icon", 1.25, None, 0.0),
    ("core/press", 5.0, Some("label"), 2.1),
    ("core/field", 8.0, None, 0.0),
    ("core/meter", 3.0, None, 0.0),
    ("core/slider", 8.0, None, 0.0),
    ("core/overlay", 5.0, None, 0.0),
    ("core/paragraph", 5.0, Some("value"), 0.0),
    ("core/heading", 10.0, None, 0.0),
    ("core/bullets", 5.0, None, 1.5),
    ("core/item", 5.0, None, 0.0),
    ("core/quote", 5.0, None, 1.2),
    ("core/code", 8.0, None, 0.0),
    ("core/math", 8.0, None, 0.0),
    ("core/table", 8.0, None, 0.0),
    ("core/footnote", 5.0, None, 1.5),
    ("core/plane", 8.0, None, 0.0),
    ("core/canvas", 8.0, None, 0.0),
];

fn get<'a>(d: &'a Drawn, name: &str) -> Option<&'a Value> {
    d.props.get(name)
}

fn slot<'a>(d: &'a Drawn, name: &str) -> &'a [Drawn] {
    d.slots.get(name).map_or(&[], Vec::as_slice)
}

fn grouped(kids: &[Drawn]) -> bool {
    kids.iter().any(|k| matches!(k.widget.as_str(), "core/frame" | "core/card" | "core/flex" | "core/grid"))
}

/// The room between a frame's children: what it says, or a step of core's, more where one is a group of its own.
pub fn gap(ctx: &Ctx<'_>, d: &Drawn) -> f32 {
    ctx.length(inner(get(d, "gap"))).unwrap_or_else(|| ctx.space_step(if grouped(slot(d, "children")) { "L" } else { "M" }))
}

/// A text on one line, in a font.
fn line(ui: &Ui, value: &str, font: &Font) -> f32 {
    ui.ctx().fonts_mut(|f| f.layout_no_wrap(value.to_string(), kit::font_id(font), egui::Color32::BLACK)).size().x.ceil() + if font.bold { 0.4 * value.chars().count() as f32 } else { 0.0 }
}

/// What a child needs and what it likes.
pub fn child(ui: &Ui, ctx: &Ctx<'_>, d: &Drawn) -> Child {
    let least = least(ui, ctx, d);
    Child { least, likes: likes(ui, ctx, d).max(least) }
}

fn most(kids: &[Drawn], of: impl Fn(&Drawn) -> f32) -> f32 {
    kids.iter().map(of).fold(0.0, f32::max)
}

fn sum(kids: &[Drawn], gap: f32, of: impl Fn(&Drawn) -> f32) -> f32 {
    kids.iter().map(of).sum::<f32>() + gap * kids.len().saturating_sub(1) as f32
}

/// The room a card keeps at its edges, its line with it.
pub fn card_edge(ctx: &Ctx<'_>, d: &Drawn) -> f32 {
    ctx.length(inner(get(d, "pad"))).unwrap_or_else(|| ctx.space_step("L")) + 1.0
}

/// The room a flex or a grid keeps at its edges.
fn edge(ctx: &Ctx<'_>, d: &Drawn) -> f32 {
    2.0 * ctx.length(inner(get(d, "pad"))).unwrap_or(0.0)
}

fn equal(d: &Drawn) -> f32 {
    let c = get(d, "cols");
    if case(c) == Some("EQUAL") { num(field(c, "count")).unwrap_or(1.0) as f32 } else { 1.0 }
}

fn shares(d: &Drawn) -> Vec<f32> {
    list(get(d, "shares")).into_iter().map(|s| num(Some(s)).unwrap_or(1.0) as f32).collect()
}

/// A frame, its children this wide each.
fn frame(ctx: &Ctx<'_>, d: &Drawn, of: impl Fn(&Drawn) -> f32, pressed: bool) -> f32 {
    let kids = slot(d, "children");
    let gap = gap(ctx, d);
    let around = 2.0 * ctx.length(inner(get(d, "pad"))).unwrap_or(0.0);
    let shares = shares(d);
    around
        + if let Some(n) = num(inner(get(d, "columns"))) {
            n as f32 * most(kids, of) + gap * (n as f32 - 1.0)
        } else if case(get(d, "direction")) != Some("ACROSS") {
            most(kids, of)
        } else if !shares.is_empty() && case(get(d, "narrow")) != Some("STACK") {
            let all: f32 = shares.iter().sum();
            kids.iter().zip(&shares).map(|(k, s)| of(k) * all / s).fold(0.0, f32::max) + gap * (shares.len() - 1) as f32
        } else {
            match case(get(d, "narrow")) {
                Some("KEEP") => sum(kids, gap, of),
                Some("SCROLL") if pressed => SCROLLS * EM,
                _ if pressed => most(kids, of),
                _ => sum(kids, gap, of),
            }
        }
}

/// The smallest usable width.
pub fn least(ui: &Ui, ctx: &Ctx<'_>, d: &Drawn) -> f32 {
    let of = |k: &Drawn| least(ui, ctx, k);
    if d.failed.is_some() {
        return UNSAID * EM;
    }
    match d.widget.as_str() {
        "core/frame" => return frame(ctx, d, of, true),
        "core/card" => return 2.0 * card_edge(ctx, d) + most(slot(d, "children"), of),
        "core/flex" => {
            let kids = slot(d, "children");
            let across = case(get(d, "axis")) == Some("X") && !flag(get(d, "wrap"), false);
            let gap = ctx.length(inner(get(d, "gap"))).unwrap_or(0.0);
            return edge(ctx, d) + if across { sum(kids, gap, of) } else { most(kids, of) };
        }
        "core/grid" => {
            let n = equal(d);
            return edge(ctx, d) + n * most(slot(d, "children"), of) + ctx.length(inner(get(d, "gap"))).unwrap_or(0.0) * (n - 1.0);
        }
        "core/sizing" | "core/cell" => return most(slot(d, "child"), of),
        "core/overlay" => return most(slot(d, "anchor"), of),
        "core/label" => {
            let own = likes(ui, ctx, d);
            let font = ctx.sized(case(get(d, "font")), case(get(d, "size")));
            return if flag(get(d, "wrap"), true) || flag(get(d, "clip"), false) { own.min(UNSAID * font.size) } else { own };
        }
        "core/icon" => return likes(ui, ctx, d),
        _ => {}
    }
    let (width, named, beside) = LEAST.iter().find(|l| l.0 == d.widget).map_or((UNSAID, None, 0.0), |l| (l.1, l.2, l.3));
    let held = if matches!(d.widget.as_str(), "core/plane" | "core/canvas") { 0.0 } else { d.slots.values().map(|s| most(s, of)).fold(0.0, f32::max) };
    let beside = if d.widget == "core/press" && case(get(d, "kind")) == Some("SWITCH") { SWITCH } else { beside };
    // what it holds stands in place of its own text
    if held > 0.0 {
        return held + beside * EM;
    }
    let own = match named.and_then(|n| inner(get(d, n))) {
        Some(Value::Text(t)) => line(ui, t, &ctx.font("BODY")),
        _ => f32::INFINITY,
    };
    own.min(width * EM) + beside * EM
}

/// The width it takes where nothing presses it. What is as wide as it is given likes a line's worth.
fn likes(ui: &Ui, ctx: &Ctx<'_>, d: &Drawn) -> f32 {
    let of = |k: &Drawn| likes(ui, ctx, k).max(least(ui, ctx, k));
    if d.failed.is_some() {
        return SCROLLED;
    }
    match d.widget.as_str() {
        "core/frame" => {
            let own = frame(ctx, d, of, false);
            // equally wide, each at least so much
            let each = ctx.length(inner(get(d, "each"))).map_or(0.0, |e| {
                let kids = slot(d, "children");
                kids.len() as f32 * most(kids, of).max(e) + gap(ctx, d) * kids.len().saturating_sub(1) as f32
            });
            own.max(each).min(ctx.length(inner(get(d, "width"))).unwrap_or(f32::INFINITY))
        }
        "core/card" => 2.0 * card_edge(ctx, d) + most(slot(d, "children"), of),
        "core/flex" => {
            let gap = ctx.length(inner(get(d, "gap"))).unwrap_or(0.0);
            let kids = slot(d, "children");
            edge(ctx, d) + if case(get(d, "axis")) == Some("X") { sum(kids, gap, of) } else { most(kids, of) }
        }
        "core/grid" => {
            let n = equal(d);
            edge(ctx, d) + n * most(slot(d, "children"), of) + ctx.length(inner(get(d, "gap"))).unwrap_or(0.0) * (n - 1.0)
        }
        "core/sizing" => {
            let len = |k: &str| ctx.length(inner(get(d, k)));
            let own = len("basis").unwrap_or_else(|| most(slot(d, "child"), of));
            own.min(len("max_width").unwrap_or(f32::INFINITY)).max(len("min_width").unwrap_or(0.0))
        }
        "core/cell" => most(slot(d, "child"), of),
        "core/overlay" => most(slot(d, "anchor"), of),
        "core/label" => {
            let mut font = ctx.sized(case(get(d, "font")), case(get(d, "size")));
            font.bold = matches!(case(get(d, "weight")), Some("BOLD") | Some("MEDIUM"));
            line(ui, &text(get(d, "value")), &font)
        }
        "core/icon" => (ctx.sized(None, case(get(d, "size"))).size * 1.2).ceil(),
        "core/image" => ctx.length(inner(get(d, "width"))).unwrap_or(240.0),
        "core/press" => {
            let kind = case(get(d, "kind")).unwrap_or("BUTTON");
            let gap = ui.spacing().item_spacing.x;
            let mark = match kind {
                "SWITCH" => 32.0 + gap,
                "CHECK" | "RADIO" => 18.0 + gap,
                _ => 0.0,
            };
            let content = slot(d, "content");
            let own = if content.is_empty() { line(ui, &text(get(d, "label")), &ctx.font("BODY")) } else { most(content, of) };
            own + mark + 2.0 * kit::press_pad(kind).x
        }
        "core/paragraph" | "core/heading" => match inner(get(d, "value")) {
            Some(Value::Text(t)) => line(ui, t, &ctx.font("BODY")),
            _ => 2.0 * SCROLLED,
        },
        _ => SCROLLED,
    }
}
