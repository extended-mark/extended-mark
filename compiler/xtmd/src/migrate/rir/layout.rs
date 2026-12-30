//! core@2's layout, moved to core@3's: `row`, `column`, `flex`, `grid`, `stack` and what stood in them (`grow`,
//! `min_size`, `cell`, ...) become frames, and a surface with an edge, a fill or a click a card around one. It is done
//! here and not in core's migration, since what a child was wrapped in is the frame's to say now, and a migration's
//! block sees one use at a time. The room between things stays what it was: a layout that gave none says `space.NONE`.
//! What a frame can't say is a TODO above it.
//!
//! What is made is named `new/…` until the walk is done: core@2 had a `frame` of its own, a titled box.

use serde_json::{json, Map, Value};

use crate::migrate::rir::{walk, Asked};

pub fn moved(v: &mut Value, asked: &mut Asked) {
    for f in v["files"].as_array_mut().into_iter().flatten() {
        let path = f["path"].as_str().unwrap_or("").to_string();
        let mut m = Moved { pending: Vec::new(), path, asked };
        m.go(f, "");
        named(f);
    }
}

struct Moved<'a> {
    /// What a person has to look at, for the statement being moved.
    pending: Vec<String>,
    path: String,
    asked: &'a mut Asked,
}

/// What a child was wrapped in, taken off it: how it grew, and its width's limits.
#[derive(Default)]
struct Worn {
    grow: Option<Value>,
    least: Option<Value>,
    most: Option<Value>,
    /// In a loop or a condition: how many there are isn't known.
    loose: bool,
}

const WRAPPERS: [&str; 8] = ["core/grow", "core/shrink", "core/basis", "core/min_size", "core/max_size", "core/aspect", "core/sizing", "core/cell"];

/// A node's call, in a view (`use`) or in prose (`call`).
fn key(n: &Value) -> Option<&'static str> {
    ["use", "call"].into_iter().find(|k| n.get(*k).is_some_and(|u| u.get("widget").is_some()))
}

fn widget(n: &Value) -> &str {
    key(n).and_then(|k| n[k]["widget"].as_str()).unwrap_or("")
}

/// What the call gives an input, unless it is `opt.NONE`.
fn given(n: &Value, name: &str) -> Option<Value> {
    let k = key(n)?;
    let a = n[k]["args"].as_array()?.iter().find(|a| a["name"] == name)?;
    let v = &a["value"];
    (v.get("none").is_none() && !(v["case"]["of"] == "core/opt" && v["case"]["case"] == "NONE")).then(|| v.clone())
}

/// The case a value is, when it is written out: `align.CENTER`.
fn case(v: &Value) -> Option<&str> {
    v["case"]["case"].as_str()
}

fn number(v: &Value) -> Option<f64> {
    v["num"].as_str()?.parse().ok()
}

fn slot<'a>(n: &'a Value, name: &str) -> Option<&'a Value> {
    let s = n[key(n)?]["slots"].as_array()?;
    s.iter().find(|s| s["slot"].as_str().is_some_and(|x| x.rsplit('.').next() == Some(name)))
}

/// What a slot holds, and whether it is prose.
fn held(s: Option<&Value>) -> Vec<Value> {
    s.and_then(|s| s.get("view").or_else(|| s.get("prose"))).and_then(Value::as_array).cloned().unwrap_or_default()
}

/// A case of one of core's types.
fn of(ty: &str, name: &str, args: Vec<Value>) -> Value {
    let mut c = json!({ "case": name, "case_span": [0, 0], "of": format!("core/{ty}") });
    if !args.is_empty() {
        c["args"] = Value::Array(args);
    }
    json!({ "case": c, "span": [0, 0], "type": { "name": format!("core/{ty}") } })
}

fn num(n: usize) -> Value {
    json!({ "num": n.to_string(), "span": [0, 0], "type": { "name": "core/number" } })
}

/// A use of one of core@3's widgets, in the kind of place `like` stands in.
fn call(like: &str, name: &str, args: Vec<(&str, Value)>, slots: Vec<(&str, bool, Vec<Value>)>) -> Value {
    let body = if like == "use" { "view" } else { "prose" };
    let args: Vec<Value> = args.into_iter().map(|(n, v)| json!({ "name": n, "name_span": [0, 0], "span": [0, 0], "target": format!("new/{name}.{n}"), "value": v })).collect();
    let slots: Vec<Value> = slots
        .into_iter()
        .map(|(n, children, nodes)| {
            let mut s = Map::new();
            if children {
                s.insert("children".into(), true.into());
            }
            s.insert("span".into(), json!([0, 0]));
            s.insert("slot".into(), format!("new/{name}.{n}").into());
            s.insert(body.into(), Value::Array(nodes));
            Value::Object(s)
        })
        .collect();
    let mut u = json!({ "args": args, "name_span": [0, 0], "span": [0, 0], "widget": format!("new/{name}") });
    if !slots.is_empty() {
        u["slots"] = Value::Array(slots);
    }
    json!({ like: u, "span": [0, 0] })
}

/// `new` in the place of `old`: its span, its type and its comments.
fn instead(old: &Value, mut new: Value) -> Value {
    for k in ["span", "type", "comments"] {
        match old.get(k) {
            Some(x) => new[k] = x.clone(),
            None => {
                new.as_object_mut().map(|o| o.remove(k));
            }
        }
    }
    new
}

/// Whether a node draws something: a `let` and a comment don't.
fn draws(n: &Value) -> bool {
    ["use", "call", "markdown", "for", "if", "match", "place"].iter().any(|k| n.get(*k).is_some())
}

fn loose(n: &Value) -> bool {
    ["for", "if", "match"].iter().any(|k| n.get(*k).is_some())
}

/// Whether a node places a slot, or a view held in a value, which may hold any number of things: a widget's name is a
/// full one.
fn places(n: &Value) -> bool {
    n.get("place").is_some() || key(n).is_some() && !widget(n).contains('/')
}

/// A node that is one child of a frame whatever it places.
fn one(n: Value) -> Value {
    if !places(&n) {
        return n;
    }
    let k = key(&n).unwrap_or("use");
    call(k, "frame", vec![("gap", of("space", "NONE", vec![]))], vec![("children", true, vec![n])])
}

/// The lists of statements in a loop, a condition or a match.
fn bodies<'a>(v: &'a mut Value, out: &mut Vec<&'a mut Vec<Value>>) {
    match v {
        Value::Object(o) => {
            for (k, x) in o.iter_mut() {
                match k.as_str() {
                    "body" | "else" | "prose" | "view" | "then" => {
                        if let Value::Array(a) = x {
                            out.push(a);
                        }
                    }
                    "branches" | "cases" | "for" | "if" | "match" => bodies(x, out),
                    _ => {}
                }
            }
        }
        Value::Array(a) => a.iter_mut().for_each(|x| bodies(x, out)),
        _ => {}
    }
}

/// Every name made here, as core's.
fn named(v: &mut Value) {
    match v {
        Value::String(s) if s.starts_with("new/") => *s = format!("core/{}", &s[4..]),
        Value::Object(o) => {
            for (k, x) in o.iter_mut() {
                if matches!(k.as_str(), "widget" | "target" | "slot" | "slots" | "args") || !x.is_string() {
                    named(x);
                }
            }
        }
        Value::Array(a) => a.iter_mut().for_each(named),
        _ => {}
    }
}

impl Moved<'_> {
    fn look(&mut self, what: &str) {
        if !self.pending.iter().any(|p| p == what) {
            self.pending.push(what.to_string());
        }
    }

    /// Every use in here moved, the outermost first: a layout is moved with what its children are wrapped in.
    fn go(&mut self, v: &mut Value, at: &str) {
        match v {
            Value::Object(o) => {
                for (k, x) in o.iter_mut() {
                    if k == "comments" {
                        continue;
                    }
                    if key(x).is_some() {
                        // a use that is a value: one node stays one
                        let kind = key(x).unwrap();
                        let mut to = self.node(std::mem::take(x));
                        *x = if to.len() == 1 && key(&to[0]).is_some() { to.remove(0) } else { call(kind, "frame", vec![("gap", of("space", "NONE", vec![]))], vec![("children", true, to)]) };
                    }
                    self.go(x, k);
                }
            }
            Value::Array(a) => {
                let mut out = Vec::with_capacity(a.len());
                for x in std::mem::take(a) {
                    let outer = std::mem::take(&mut self.pending);
                    let holds = walk::holds(at, &x) || key(&x).is_some();
                    let from = out.len();
                    let to = if key(&x).is_some() { self.node(x) } else { vec![x] };
                    for mut n in to {
                        self.go(&mut n, at);
                        out.push(n);
                    }
                    if holds && from < out.len() {
                        for what in std::mem::take(&mut self.pending) {
                            self.todo(&mut out, from, &what);
                        }
                    }
                    self.pending.extend(outer);
                }
                *a = out;
            }
            _ => {}
        }
    }

    /// A TODO above a node of a list: in prose a comment is a line of its own.
    fn todo(&mut self, list: &mut Vec<Value>, at: usize, what: &str) {
        if list[at].get("call").is_some() {
            let span = list[at]["span"].clone();
            list.insert(at, json!({ "comment": format!("@// TODO(xtmd migrate): {what}"), "span": span }));
            self.asked.todos.push(format!("{}: {}", self.path, what));
        } else {
            let path = self.path.clone();
            self.asked.todo(&mut list[at], &path, what);
        }
    }

    /// What a node of core@2's becomes, what is in it still to be moved.
    fn node(&mut self, n: Value) -> Vec<Value> {
        match widget(&n) {
            "core/column" | "core/row" | "core/flex" => vec![self.line(&n)],
            "core/grid" => vec![self.grid(&n)],
            "core/stack" => {
                self.look("these stood on top of one another, which a frame's children never do: they stand one below another now");
                let kids = held(slot(&n, "children"));
                vec![self.frame(&n, false, vec![("align", of("align", "CENTER", vec![]))], kids)]
            }
            "core/frame" => vec![self.titled(&n)],
            "core/pane" => {
                let k = key(&n).unwrap();
                let mut kids = held(slot(&n, "body"));
                kids.extend(held(slot(&n, "footer")));
                let args = ["title", "note"].into_iter().filter_map(|a| given(&n, a).map(|v| (a, v))).collect::<Vec<_>>();
                let to = if args.iter().any(|a| a.0 == "title") { call(k, "section", args, vec![("children", true, kids)]) } else { call(k, "frame", vec![], vec![("children", true, kids)]) };
                vec![instead(&n, to)]
            }
            w if WRAPPERS.contains(&w) => {
                // one that stands in no row: only the widest it may be still says something
                let comments = n.get("comments").cloned();
                let (mut kids, worn) = self.unwrapped(n);
                if let Some(w) = worn.most {
                    let k = kids.iter().find_map(key).unwrap_or("use");
                    kids = vec![call(k, "frame", vec![("width", w)], vec![("children", true, kids)])];
                }
                if let (Some(c), Some(first)) = (comments, kids.first_mut()) {
                    if first.get("comments").is_none() {
                        first["comments"] = c;
                    }
                }
                kids
            }
            _ => vec![n],
        }
    }

    /// core@2's frame, a titled box with room for actions.
    fn titled(&mut self, n: &Value) -> Value {
        let k = key(n).unwrap();
        let body = held(slot(n, "body"));
        let actions = slot(n, "actions").map(|s| held(Some(s)));
        if given(n, "height").is_some() {
            self.look("this box had a height of its own: it is as high as what it holds now");
        }
        let title = given(n, "title");
        let inside = match (title, actions) {
            (None, None) => body,
            (title, Some(a)) => vec![call(k, "section_with_buttons", vec![("title", title.unwrap_or_else(|| json!({ "text": "", "span": [0, 0], "type": { "name": "core/text" } })))], vec![("buttons", false, a), ("body", false, body)])],
            (Some(t), None) => vec![call(k, "section", vec![("title", t)], vec![("children", true, body)])],
        };
        instead(n, call(k, "card", vec![], vec![("children", true, inside)]))
    }

    /// A child without what it was wrapped in, and what that said.
    fn unwrapped(&mut self, n: Value) -> (Vec<Value>, Worn) {
        let mut worn = Worn::default();
        let mut kids = vec![n];
        while kids.len() == 1 && WRAPPERS.contains(&widget(&kids[0])) {
            let n = kids.remove(0);
            let w = widget(&n).to_string();
            let say = |x: &str| given(&n, x);
            match w.as_str() {
                "core/grow" => worn.grow = Some(say("by").unwrap_or_else(|| num(1))),
                "core/sizing" => {
                    worn.grow = say("grow").or(worn.grow);
                    worn.least = say("min_width").or_else(|| say("basis")).or(worn.least);
                    worn.most = say("max_width").or(worn.most);
                }
                "core/basis" => worn.least = say("size").or(worn.least),
                "core/min_size" => worn.least = say("width").or(worn.least),
                "core/max_size" => worn.most = say("width").or(worn.most),
                _ => {}
            }
            if ["height", "min_height", "max_height"].iter().any(|h| say(h).is_some()) {
                self.look("this had a height of its own: it is as high as what it holds now");
            }
            if w == "core/aspect" || say("aspect").is_some() {
                self.look("this kept a shape of its own, its width over its height: it is as high as what it holds now");
            }
            if w == "core/cell" && ["span", "row", "col"].iter().any(|h| say(h).is_some()) {
                self.look("this stood over several columns, or in a place it named: a frame's columns are filled in order, one each");
            }
            kids = held(slot(&n, "child"));
            if let (Some(c), Some(first)) = (n.get("comments"), kids.first_mut()) {
                if first.get("comments").is_none() {
                    first["comments"] = c.clone();
                }
            }
        }
        (kids, worn)
    }

    /// The children of a layout without what they were wrapped in, and what each said, one after another.
    fn bare(&mut self, list: Vec<Value>, loosely: bool, all: &mut Vec<Worn>) -> Vec<Value> {
        let mut out = Vec::new();
        for mut n in list {
            if loose(&n) {
                let mut lists = Vec::new();
                bodies(&mut n, &mut lists);
                for l in lists {
                    let had = std::mem::take(l);
                    *l = self.bare(had, true, all);
                }
                out.push(n);
            } else if WRAPPERS.contains(&widget(&n)) {
                let kind = key(&n).unwrap();
                let (mut kids, mut worn) = self.unwrapped(n);
                worn.loose = loosely;
                // what was one child stays one
                let single = kids.iter().filter(|k| draws(k)).count() == 1 && !kids.iter().any(|k| loose(k) || places(k));
                if worn.most.is_some() || !single {
                    let args = match worn.most.take() {
                        Some(w) => vec![("width", w)],
                        None => vec![("gap", of("space", "NONE", vec![]))],
                    };
                    kids = vec![call(kind, "frame", args, vec![("children", true, kids)])];
                }
                all.push(worn);
                out.extend(kids);
            } else {
                if draws(&n) {
                    all.push(Worn { loose: loosely, ..Worn::default() });
                }
                out.push(n);
            }
        }
        out
    }

    /// The frame that stands for a layout: with the room it had between its children and around them, in a card where it
    /// was a surface.
    fn frame(&mut self, n: &Value, across: bool, mut args: Vec<(&'static str, Value)>, kids: Vec<Value>) -> Value {
        let k = key(n).unwrap();
        let (fill, stroke, click) = (given(n, "fill"), given(n, "stroke"), given(n, "click"));
        let surface = fill.is_some() || stroke.is_some() || click.is_some() || given(n, "shadow").is_some();
        if kids.iter().filter(|k| draws(k)).count() > 1 || kids.iter().any(loose) {
            args.push(("gap", given(n, "gap").unwrap_or_else(|| of("space", "NONE", vec![]))));
        }
        if !surface {
            if let Some(p) = given(n, "pad") {
                args.push(("pad", p));
            }
            return instead(n, call(k, "frame", args, vec![("children", true, kids)]));
        }
        let mut look = Vec::new();
        // a card has an edge: one that had none has it in the colour behind it
        look.push(("tone", stroke.clone().or_else(|| fill.clone()).unwrap_or_else(|| of("color", "SURFACE", vec![]))));
        if look[0].1["case"]["of"] == "core/color" && case(&look[0].1) == Some("LINE") {
            look.clear();
        }
        if let Some(f) = fill {
            look.push(("fill", f));
        }
        if let (Some(e), true) = (given(n, "edge"), stroke.is_some()) {
            look.push(("edge", e));
        }
        look.push(("pad", given(n, "pad").unwrap_or_else(|| of("space", "NONE", vec![]))));
        if let Some(c) = click {
            look.push(("click", c));
        }
        let plain = args.is_empty() && !across;
        let inside = if plain { kids } else { vec![call(k, "frame", args, vec![("children", true, kids)])] };
        instead(n, call(k, "card", look, vec![("children", true, inside)]))
    }

    /// Where the children stand across the line. core@2's were as high as the line, which shows only of a surface.
    fn aligned(&self, n: &Value, across: bool, kids: &[Value]) -> Option<(&'static str, Value)> {
        let a = given(n, "align");
        match a.as_ref().map(|a| (case(a), a)) {
            Some((Some("START"), _)) => None,
            Some((Some("BASELINE"), _)) if !across => None,
            None | Some((Some("STRETCH"), _)) => (across && kids.iter().any(surfaces)).then(|| ("align", of("align", "STRETCH", vec![]))),
            Some((_, a)) => Some(("align", a.clone())),
        }
    }

    /// `row`, `column` and `flex`.
    fn line(&mut self, n: &Value) -> Value {
        let across = match widget(n) {
            "core/row" => true,
            "core/column" => false,
            _ => match given(n, "axis") {
                None => false,
                Some(a) => match case(&a) {
                    Some(c) => c == "X",
                    None => {
                        self.look("which way this went was worked out: write `direction`, or a frame for each way");
                        true
                    }
                },
            },
        };
        if given(n, "label").is_some() {
            self.look("this had a label for a screen reader, which a frame has none of: a `section` has a title");
        }
        let mut worn = Vec::new();
        let kids = self.bare(held(slot(n, "children")), false, &mut worn);
        let mut args = Vec::new();
        let justify = given(n, "justify");
        if across {
            args.push(("direction", of("direction", "ACROSS", vec![])));
            let grown = self.shared(&worn, &mut args);
            // only a row says of itself that it doesn't wrap; a flex says that it does
            let wraps = given(n, "wrap").map_or(widget(n) == "core/row", |w| w["bool"] != false);
            let known = !kids.iter().any(loose);
            if !wraps && known && !args.iter().any(|a| matches!(a.0, "narrow" | "each")) {
                args.push(("narrow", of("narrow", "KEEP", vec![])));
            }
            if let (Some(j), false) = (&justify, grown) {
                match case(j) {
                    Some("BETWEEN" | "AROUND") => args.push(("room", of("room", "BETWEEN", vec![]))),
                    Some("CENTER" | "END") => {
                        // a frame around it puts it there
                        args.extend(self.aligned(n, true, &kids));
                        let at = case(j).unwrap().to_string();
                        let inner = self.frame(n, true, args, kids);
                        let k = key(n).unwrap();
                        let mut inner = inner;
                        let comments = inner.as_object_mut().and_then(|o| o.remove("comments"));
                        let mut to = instead(n, call(k, "frame", vec![("align", of("align", &at, vec![]))], vec![("children", true, vec![inner])]));
                        if let Some(c) = comments {
                            to["comments"] = c;
                        }
                        return to;
                    }
                    Some(_) => {}
                    None => self.look("where these stood on their line was worked out: say with `room` where the room left over goes"),
                }
            }
        }
        args.extend(self.aligned(n, across, &kids));
        self.frame(n, across, args, kids)
    }

    /// How the width of a line was shared out, as a frame says it; gives whether a child took what was left over.
    fn shared(&mut self, worn: &[Worn], args: &mut Vec<(&'static str, Value)>) -> bool {
        let grows = |w: &Worn| w.grow.as_ref().is_some_and(|g| number(g) != Some(0.0));
        let n = worn.iter().filter(|w| grows(w)).count();
        let widths: Vec<&Value> = worn.iter().filter_map(|w| w.least.as_ref()).collect();
        if worn.is_empty() {
            return false;
        }
        if widths.len() == worn.len() && (n == 0 || n == worn.len()) && worn.len() + usize::from(worn[0].loose) > 1 {
            args.push(("each", widths[0].clone()));
            return true;
        }
        if n == 0 {
            return false;
        }
        if n == worn.len() && worn.len() + usize::from(worn[0].loose) > 1 {
            if worn.iter().any(|w| w.loose) {
                args.push(("each", of("size", "TILE", vec![])));
                return true;
            }
            let by: Vec<f64> = worn.iter().filter_map(|w| w.grow.as_ref().and_then(number)).collect();
            let whole = by.len() == worn.len() && by.iter().all(|b| b.fract() == 0.0 && (1.0..=12.0).contains(b));
            if !whole {
                self.look("how these shared their line was worked out, or isn't in whole numbers from 1 to 12: they share it equally now, and `shares` says otherwise");
            }
            let shares: Vec<Value> = (0..worn.len()).map(|k| num(if whole { by[k] as usize } else { 1 })).collect();
            args.push(("shares", json!({ "list": shares, "span": [0, 0], "type": { "name": "core/list", "args": [{ "name": "core/int" }] } })));
            args.push(("narrow", of("narrow", "STACK", vec![])));
            return true;
        }
        let first = worn.iter().position(grows).unwrap();
        if n > 1 {
            self.look("several of these grew to fill the line: a frame gives the room left over to one of them, or shares the whole line out with `shares`");
        }
        if worn[..=first].iter().any(|w| w.loose) {
            self.look("one of these grew to fill the line, after others that may not be there: say which with `room.TO(…)`");
            return true;
        }
        args.push(("room", of("room", "TO", vec![num(first + 1)])));
        true
    }

    fn grid(&mut self, n: &Value) -> Value {
        let mut worn = Vec::new();
        let had = held(slot(n, "children"));
        // every child in the one cell: a stack written out
        let kids = self.bare(had, false, &mut worn);
        let align = self.aligned(n, true, &kids);
        let cols = given(n, "cols").unwrap_or(Value::Null);
        let inner = cols["case"]["args"][0].clone();
        match case(&cols) {
            Some("EQUAL") => {
                let mut args = vec![];
                if number(&inner) != Some(1.0) {
                    args.push(("columns", inner));
                    args.extend(align);
                }
                self.frame(n, true, args, kids)
            }
            Some("TRACKS") if inner["list"].is_array() => self.tracks(n, inner["list"].as_array().unwrap(), kids, align),
            _ => {
                self.look("how many columns this had was worked out: write `columns`, or how wide each is worth being with `each`");
                self.frame(n, true, vec![("direction", of("direction", "ACROSS", vec![])), ("each", of("size", "TILE", vec![]))], kids)
            }
        }
    }

    /// Columns of widths of their own: a line for each row, shared out as the columns were.
    fn tracks(&mut self, n: &Value, tracks: &[Value], kids: Vec<Value>, align: Option<(&'static str, Value)>) -> Value {
        let k = key(n).unwrap();
        let across = || ("direction", of("direction", "ACROSS", vec![]));
        let parts: Vec<Option<f64>> = tracks.iter().map(|t| if case(t) == Some("FR") { number(&t["case"]["args"][0]) } else { None }).collect();
        let mut args = vec![across()];
        if parts.iter().all(|p| p.is_some_and(|p| p.fract() == 0.0 && (1.0..=12.0).contains(&p))) {
            args.push(("shares", json!({ "list": parts.iter().map(|p| num(p.unwrap() as usize)).collect::<Vec<_>>(), "span": [0, 0], "type": { "name": "core/list", "args": [{ "name": "core/int" }] } })));
            args.push(("narrow", of("narrow", "STACK", vec![])));
        } else if let Some(k) = parts.iter().position(Option::is_some) {
            args.push(("room", of("room", "TO", vec![num(k + 1)])));
        }
        args.extend(align);
        if kids.iter().any(loose) || kids.iter().filter(|k| draws(k)).count() % tracks.len().max(1) != 0 {
            self.look("these stood in columns of widths of their own, and how many there are isn't written: they stand in equal columns now");
            return self.frame(n, true, vec![("columns", num(tracks.len()))], kids);
        }
        let kids: Vec<Value> = kids.into_iter().map(one).collect();
        if kids.iter().filter(|k| draws(k)).count() == tracks.len() {
            return self.frame(n, true, args, kids);
        }
        self.look("these stood in columns of widths of their own, in line from row to row: each row is a frame now, and only equal `columns` stand in line");
        let gap = given(n, "gap").unwrap_or_else(|| of("space", "NONE", vec![]));
        let (mut rows, mut row, mut count) = (Vec::new(), Vec::new(), 0);
        for kid in kids {
            count += usize::from(draws(&kid));
            row.push(kid);
            if count == tracks.len() {
                let mut a = args.clone();
                a.push(("gap", gap.clone()));
                rows.push(call(k, "frame", a, vec![("children", true, std::mem::take(&mut row))]));
                count = 0;
            }
        }
        rows.extend(row);
        self.frame(n, false, vec![], rows)
    }
}

/// Whether a child of core@2's is a surface, which shows how high it is.
fn surfaces(n: &Value) -> bool {
    match widget(n) {
        "core/column" | "core/row" | "core/flex" | "core/grid" => ["fill", "stroke", "shadow", "click"].iter().any(|k| given(n, k).is_some()),
        "core/frame" => true,
        w if WRAPPERS.contains(&w) => held(slot(n, "child")).iter().any(surfaces),
        _ => {
            if !loose(n) {
                return false;
            }
            let mut n = n.clone();
            let mut lists = Vec::new();
            bodies(&mut n, &mut lists);
            lists.iter().any(|l| l.iter().any(surfaces))
        }
    }
}
