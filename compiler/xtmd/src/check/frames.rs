//! A frame that would break on some page doesn't compile (page 5, "Frames").
//!
//! Every widget has a smallest usable width: an extern says its own (`least 8;`), and a frame's is added up from
//! its children's, with the room between and around them. Each frame's is held against the room it gets on the
//! narrowest page. tools/frames is where the sums were tried against a real browser.
//!
//! The pass reads the finished IR, from the document and from each widget down: a widget written in Extended Mark
//! is looked into where it is called, with what the call gives it, so a frame is checked with the children it has
//! there. What a widget's own code can't know of its slots and inputs asks for nothing until a call says.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::rc::Rc;

use crate::check::codes::{COLUMNS_ALONE, EACH, LIST_ON_ONE_LINE, ROOM_TO, SHARES, TOO_NARROW};
use crate::formats::ir::{self, Cond, Expr, Get, Node, Pattern};

/// The narrowest page a layout has to hold on, the room at its edges, and its text's size, in px.
const PAGE: f64 = 320.0;
const MARGIN: f64 = 16.0;
const EM: f64 = 16.0;
/// The narrowest a frame that scrolls is, and the widest it lets a child be that doesn't need more, in em.
const SCROLLS: f64 = 8.0;
const SCROLLED: f64 = 20.0;
/// A large text, and a heading's, at its largest: 22 on Android, 20 elsewhere.
const LARGE: f64 = 1.375;
/// What a switch draws beside its text.
const SWITCH: f64 = 4.3;
/// What an extern widget that says nothing is taken to need, and one whose size a line of text sets.
const UNSAID: f64 = 5.0;

/// An extern's `least`: the width, the input whose text it shows, and what it draws around that.
#[derive(Clone, Debug)]
pub(crate) struct Least {
    pub width: f64,
    pub of: Option<String>,
    pub beside: f64,
}

/// A frame that breaks: the call to mark, in its template, and what to say.
pub(crate) struct Wrong {
    pub template: String,
    pub site: String,
    pub code: &'static str,
    pub message: String,
}

/// The widest a text may be on one line, in em of its own size: each letter at its widest in the fonts pages are
/// read in. tools/frames/texts.json holds it to egui's and Android's.
pub(crate) fn widest(text: &str, bold: bool) -> f64 {
    let w: f64 = text
        .chars()
        .map(|c| match c {
            'i' | 'l' | '\'' | '|' | 'j' | 'I' | '.' | ',' | ':' | ';' | '!' => 0.41,
            ' ' | 'f' | 'r' | 't' | '(' | ')' | '[' | ']' | '-' | '"' => 0.46,
            '/' | '\\' => 0.5,
            'c' | 'k' | 's' | 'v' | 'x' | 'y' | 'z' | 'J' | 'L' => 0.65,
            'a' | 'b' | 'd' | 'e' | 'g' | 'h' | 'n' | 'o' | 'p' | 'q' | 'u' | 'E' | 'F' | 'T' | '?' | '*' | '_' => 0.7,
            '0'..='9' | '$' | 'A' | 'B' | 'C' | 'K' | 'P' | 'R' | 'S' | 'V' | 'X' | 'Y' | 'Z' | '€' => 0.78,
            'D' | 'G' | 'H' | 'N' | 'O' | 'Q' | 'U' | '+' | '=' | '<' | '>' | '~' | '^' | '#' => 0.86,
            'm' | 'M' | 'W' | 'w' | '%' | '@' | '&' | '…' | '–' | '—' => 1.1,
            // Latin with its marks, Greek and Cyrillic
            '\u{a1}'..='\u{52f}' | '\u{1e00}'..='\u{1fff}' => 0.95,
            _ => 1.4,
        })
        .sum();
    w * if bold { 1.12 } else { 1.0 }
}

/// A call of an extern widget, however it is written: a node, or a view held in a value.
#[derive(Clone, Copy)]
struct Call<'m> {
    name: &'m str,
    args: &'m BTreeMap<String, Expr>,
    slots: &'m BTreeMap<String, Vec<Node>>,
    /// Where an error about it stands.
    at: At<'m>,
}

type At<'m> = (&'m str, &'m str);

/// Where names are looked up: a template's view, called from `call`.
struct Env<'m> {
    template: &'m ir::Template,
    /// The call this template is looked into for, and where its arguments are worked out.
    call: Option<(&'m BTreeMap<String, Expr>, &'m BTreeMap<String, Vec<Node>>, Scope<'m>)>,
    /// The call in the template being checked that everything in here comes from.
    home: Option<At<'m>>,
    deep: usize,
}

#[derive(Clone)]
struct Scope<'m> {
    env: Rc<Env<'m>>,
    names: Option<Rc<Name<'m>>>,
}

struct Name<'m> {
    name: &'m str,
    is: Is<'m>,
    next: Option<Rc<Name<'m>>>,
}

#[derive(Clone)]
enum Is<'m> {
    Value(&'m Expr, Scope<'m>),
    Kid(Kid<'m>),
    Unknown,
}

#[derive(Clone)]
enum Kid<'m> {
    Call(Call<'m>, Scope<'m>),
    /// A view only the running page, or a call of this widget, knows.
    Unknown,
}

/// What stands in a slot: a child, a loop's children, or one branch or another.
enum Item<'m> {
    One(Kid<'m>),
    /// These, this many times over; none is any number of times.
    Times(Vec<Item<'m>>, Option<usize>),
    Either(Vec<Vec<Item<'m>>>),
}

/// Children added up.
#[derive(Clone, Copy, Default)]
struct Sum {
    /// Their widths and the room between them, on one line.
    line: f64,
    most: f64,
    count: usize,
    endless: bool,
}

struct Frame {
    across: bool,
    narrow: &'static str,
    columns: Option<usize>,
    shares: Vec<f64>,
    to: Option<usize>,
    /// How wide a child is worth being, in px: what shares a line is at least that.
    each: Option<f64>,
    gap: Option<f64>,
    around: f64,
}

pub(crate) struct Frames<'m> {
    module: &'m ir::Module,
    templates: HashMap<&'m str, &'m ir::Template>,
    lets: HashMap<&'m str, &'m Expr>,
    least: &'m HashMap<String, Least>,
    /// Whether what isn't known is only so until a call says it: a widget checked on its own.
    alone: bool,
    out: Vec<Wrong>,
}

/// Every frame of the module that breaks, the document's and each widget's.
pub(crate) fn check(m: &ir::Module, least: &HashMap<String, Least>) -> Vec<Wrong> {
    let mut f = Frames {
        module: m,
        templates: m.templates.iter().map(|t| (t.name.as_str(), t)).collect(),
        lets: m.declarations.iter().filter_map(|d| if let ir::Decl::Let(l) = &d.declare { Some((l.name.as_str(), &l.value)) } else { None }).collect(),
        least,
        alone: true,
        out: Vec::new(),
    };
    if !f.has_frames() {
        return Vec::new();
    }
    for t in m.templates.iter().filter(|t| !t.name.starts_with("core/")) {
        f.alone = t.name != "doc";
        let scope = Scope { env: Rc::new(Env { template: t, call: None, home: None, deep: 0 }), names: None };
        for i in f.items(&t.view, &scope) {
            f.visit(&i, PAGE - 2.0 * MARGIN);
        }
    }
    let mut seen = HashSet::new();
    f.out.retain(|w| seen.insert((w.template.clone(), w.site.clone(), w.code)));
    f.out
}

impl<'m> Frames<'m> {
    fn has_frames(&self) -> bool {
        fn any(ns: &[Node]) -> bool {
            ns.iter().any(|n| match n {
                Node::Extern(e) => e.name == "core/frame" || e.slots.values().any(|s| any(s)) || e.props.values().any(held),
                Node::Use(u) => u.slots.values().any(|s| any(s)) || u.args.values().any(held),
                Node::For(f) => any(&f.body),
                Node::If(i) => i.branches.iter().any(|b| any(&b.then)) || any(&i.else_),
                Node::Match(m) => m.cases.iter().any(|c| any(&c.then)) || any(&m.else_),
                Node::Declare(d) => held(&d.let_.value),
                Node::Place(p) => held(&p.view),
            })
        }
        fn held(x: &Expr) -> bool {
            matches!(x, Expr::View(v) if v.widget == "core/frame" || v.slots.values().any(|s| any(s)))
        }
        self.module.templates.iter().any(|t| any(&t.view)) || self.lets.values().any(|x| held(x))
    }

    // ---- what a name stands for

    /// The value an expression is, as far as the source says it, and where its own names are looked up.
    fn value(&self, x: &'m Expr, s: &Scope<'m>) -> Option<(&'m Expr, Scope<'m>)> {
        match x {
            Expr::Get(Get::Input(n)) => {
                if let Some((args, _, from)) = &s.env.call {
                    if let Some(a) = args.get(n) {
                        return self.value(a, from);
                    }
                    let d = s.env.template.inputs.iter().find(|i| &i.name == n)?.default.as_ref()?;
                    return self.value(d, &Scope { env: s.env.clone(), names: None });
                }
                None
            }
            Expr::Get(Get::Local(n)) => match name(s, n)? {
                Is::Value(v, from) => self.value(v, &from),
                _ => None,
            },
            Expr::Get(Get::Let(n)) => self.value(self.lets.get(n.as_str())?, s),
            Expr::Get(_) | Expr::Field(_) | Expr::Call(_) | Expr::Apply(_) | Expr::Op(_) | Expr::Show(_) | Expr::Try(_) | Expr::With(_) | Expr::Place(_) => None,
            _ => Some((x, s.clone())),
        }
    }

    /// An opt's value: `Some(None)` where it is left out, `None` where the source doesn't say.
    fn opt(&self, x: Option<&'m Expr>, s: &Scope<'m>) -> Option<Option<(&'m Expr, Scope<'m>)>> {
        let Some(x) = x else { return Some(None) };
        match self.value(x, s)? {
            (Expr::None(_), _) => Some(None),
            (Expr::Some(v), from) => Some(Some(self.value(v, &from)?)),
            v => Some(Some(v)),
        }
    }

    fn case(&self, x: Option<&'m Expr>, s: &Scope<'m>) -> Option<&'m ir::ExprCase> {
        match self.value(x?, s)? {
            (Expr::Case(c), _) => Some(c),
            _ => None,
        }
    }

    fn space(&self, x: Option<&'m Expr>, s: &Scope<'m>) -> Option<f64> {
        let px = |v: &Expr| match v {
            Expr::Token(t) => match t.as_str() {
                "core/space.NONE" => 0.0,
                "core/space.XS" => 2.0,
                "core/space.S" => 4.0,
                "core/space.M" => 8.0,
                "core/space.L" => 16.0,
                _ => 32.0,
            },
            Expr::Tokval(t) => number(&t.value).unwrap_or(16.0),
            _ => 16.0,
        };
        // one only the running page knows is taken for a wide one
        let unknown = if self.alone { 0.0 } else { 16.0 };
        self.opt(x, s).map_or(Some(unknown), |v| v.map(|(v, _)| px(v)))
    }

    /// A size, in px: as core has it, and one only the running page knows is taken for a middling one.
    fn size(&self, x: Option<&'m Expr>, s: &Scope<'m>) -> Option<f64> {
        let px = |v: &Expr| match v {
            Expr::Token(t) => match t.as_str() {
                "core/size.CHOICE" => 64.0,
                "core/size.TILE" => 128.0,
                "core/size.CARD" => 200.0,
                "core/size.L" => 480.0,
                "core/size.M" => 320.0,
                "core/size.S" => 160.0,
                _ => 8.0,
            },
            Expr::Tokval(t) => number(&t.value).unwrap_or(160.0),
            _ => 160.0,
        };
        self.opt(x, s).map_or(Some(160.0), |v| v.map(|(v, _)| px(v)))
    }

    // ---- what stands in a slot

    fn items(&self, nodes: &'m [Node], s: &Scope<'m>) -> Vec<Item<'m>> {
        let mut s = s.clone();
        let mut out = Vec::new();
        for n in nodes {
            match n {
                Node::Extern(e) => {
                    let at = s.env.home.unwrap_or((s.env.template.name.as_str(), e.site.as_str()));
                    out.push(Item::One(Kid::Call(Call { name: &e.name, args: &e.props, slots: &e.slots, at }, s.clone())));
                }
                Node::Use(u) => out.extend(self.used(&u.name, &u.args, &u.slots, &s, &u.site)),
                Node::Declare(d) => s = with(&s, &d.let_.name, Is::Value(&d.let_.value, s.clone())),
                Node::Place(p) => out.extend(self.placed(&p.view, &s, &p.site)),
                Node::If(i) => {
                    let mut branches: Vec<Vec<Item<'m>>> = Vec::new();
                    for b in &i.branches {
                        let s = match &b.when {
                            Cond::Open(o) => with(&s, &o.name, self.opened(&o.opt, &s)),
                            Cond::Cond(_) => s.clone(),
                        };
                        branches.push(self.items(&b.then, &s));
                    }
                    branches.push(self.items(&i.else_, &s));
                    out.push(Item::Either(branches));
                }
                Node::Match(m) => {
                    let mut branches: Vec<Vec<Item<'m>>> = m
                        .cases
                        .iter()
                        .map(|c| {
                            let mut s = s.clone();
                            for p in &c.when {
                                if let Pattern::Case(p) = p {
                                    for b in &p.binds {
                                        s = with(&s, b, Is::Unknown);
                                    }
                                }
                            }
                            self.items(&c.then, &s)
                        })
                        .collect();
                    branches.push(self.items(&m.else_, &s));
                    out.push(Item::Either(branches));
                }
                Node::For(f) => {
                    let s = match &f.position {
                        Some(p) => with(&s, p, Is::Unknown),
                        None => s.clone(),
                    };
                    if let Some(items) = self.slot(&f.over, &s) {
                        out.push(Item::Times(self.each(items, f, &s), Some(1)));
                        continue;
                    }
                    match self.value(&f.over, &s) {
                        Some((Expr::List(xs), from)) if xs.len() <= 50 => {
                            let rows = xs.iter().flat_map(|x| self.items(&f.body, &with(&s, &f.name, Is::Value(x, from.clone())))).collect();
                            out.push(Item::Times(rows, Some(1)));
                        }
                        Some((Expr::Range(r), _)) if span(r).is_some_and(|n| n <= 50) => out.push(Item::Times(self.items(&f.body, &with(&s, &f.name, Is::Unknown)), span(r))),
                        _ => out.push(Item::Times(self.items(&f.body, &with(&s, &f.name, Is::Unknown)), None)),
                    }
                }
            }
        }
        out
    }

    /// The children a loop over a slot makes of each of the slot's.
    fn each(&self, items: Vec<Item<'m>>, f: &'m ir::NodeFor, s: &Scope<'m>) -> Vec<Item<'m>> {
        items
            .into_iter()
            .map(|i| match i {
                Item::One(k) => Item::Times(self.items(&f.body, &with(s, &f.name, Is::Kid(k))), Some(1)),
                Item::Times(v, n) => Item::Times(self.each(v, f, s), n),
                Item::Either(bs) => Item::Either(bs.into_iter().map(|b| self.each(b, f, s)).collect()),
            })
            .collect()
    }

    /// What a slot holds, when the expression is one: what isn't known is a child nobody knows.
    fn slot(&self, x: &'m Expr, s: &Scope<'m>) -> Option<Vec<Item<'m>>> {
        let Expr::Get(Get::Slot(n)) = x else { return None };
        Some(match &s.env.call {
            Some((_, slots, from)) => slots.get(n).map(|ns| self.items(ns, from)).unwrap_or_default(),
            None => vec![Item::One(Kid::Unknown)],
        })
    }

    /// The name an `if (let …)` opens. A slot's is one of its children, for a slot holds them all.
    fn opened(&self, x: &'m Expr, s: &Scope<'m>) -> Is<'m> {
        if matches!(x, Expr::Get(Get::Slot(_))) {
            return Is::Value(x, s.clone());
        }
        match self.opt(Some(x), s) {
            Some(Some((v, from))) => Is::Value(v, from),
            _ => Is::Unknown,
        }
    }

    /// A widget written in Extended Mark, as what its view draws.
    fn used(&self, widget: &'m str, args: &'m BTreeMap<String, Expr>, slots: &'m BTreeMap<String, Vec<Node>>, s: &Scope<'m>, site: &'m str) -> Vec<Item<'m>> {
        let at = s.env.home.unwrap_or((s.env.template.name.as_str(), site));
        let Some(t) = self.templates.get(widget).copied() else {
            return vec![Item::One(Kid::Call(Call { name: widget, args, slots, at }, s.clone()))];
        };
        // one that draws itself, as a tree does, is looked into so far and no further
        if s.env.deep > 24 || self.inside(t, s) > 2 {
            return vec![Item::One(Kid::Unknown)];
        }
        let env = Env { template: t, call: Some((args, slots, s.clone())), home: Some(at), deep: s.env.deep + 1 };
        self.items(&t.view, &Scope { env: Rc::new(env), names: None })
    }

    fn inside(&self, t: &'m ir::Template, s: &Scope<'m>) -> usize {
        let mut n = 0;
        let mut at = Some(s.clone());
        while let Some(s) = at {
            n += usize::from(std::ptr::eq(s.env.template, t));
            at = s.env.call.as_ref().map(|c| c.2.clone());
        }
        n
    }

    fn placed(&self, x: &'m Expr, s: &Scope<'m>, site: &'m str) -> Vec<Item<'m>> {
        if let Some(items) = self.slot(x, s) {
            return items;
        }
        if let Expr::Get(Get::Local(n)) = x {
            match name(s, n) {
                Some(Is::Kid(k)) => return vec![Item::One(k)],
                Some(Is::Value(v, from)) => return self.placed(v, &from, site),
                _ => return vec![Item::One(Kid::Unknown)],
            }
        }
        if let Expr::Get(Get::Input(n)) = x {
            if let Some((a, from)) = s.env.call.as_ref().and_then(|(args, _, from)| Some((args.get(n)?, from.clone()))) {
                return self.placed(a, &from, site);
            }
        }
        match self.value(x, s) {
            Some((Expr::View(v), from)) => self.used(&v.widget, &v.args, &v.slots, &from, site),
            Some((Expr::Some(v), from)) => self.placed(v, &from, site),
            Some((Expr::None(_), _)) => Vec::new(),
            _ => vec![Item::One(Kid::Unknown)],
        }
    }

    // ---- how wide things have to be

    fn sum(&self, items: &[Item<'m>], gap: f64) -> Sum {
        let mut t = Sum::default();
        for i in items {
            let s = match i {
                Item::One(k) => {
                    let w = self.need(k);
                    Sum { line: w, most: w, count: 1, endless: false }
                }
                Item::Times(v, n) => {
                    let one = self.sum(v, gap);
                    match n {
                        Some(0) => Sum::default(),
                        Some(n) => Sum { line: one.line * *n as f64 + gap * (n - 1) as f64, count: one.count * n, ..one },
                        None => Sum { endless: one.endless || one.count > 0, ..one },
                    }
                }
                Item::Either(bs) => {
                    let sums: Vec<Sum> = bs.iter().map(|b| self.sum(b, gap)).collect();
                    let widest = sums.iter().copied().fold(Sum::default(), |a, b| if b.line > a.line { b } else { a });
                    Sum { most: sums.iter().map(|s| s.most).fold(0.0, f64::max), endless: sums.iter().any(|s| s.endless), ..widest }
                }
            };
            let between = if t.count > 0 && s.count > 0 { gap } else { 0.0 };
            t = Sum { line: t.line + between + s.line, most: t.most.max(s.most), count: t.count + s.count, endless: t.endless || s.endless };
        }
        t
    }

    /// How many children there are, when the source says.
    fn count(items: &[Item<'m>]) -> Option<usize> {
        items.iter().try_fold(0, |n, i| {
            Some(n + match i {
                Item::One(Kid::Unknown) => return None,
                Item::One(_) => 1,
                Item::Times(v, k) => Self::count(v)? * (*k)?,
                Item::Either(bs) => {
                    let mut ns = bs.iter().map(|b| Self::count(b));
                    let first = ns.next()??;
                    if !ns.all(|n| n == Some(first)) {
                        return None;
                    }
                    first
                }
            })
        })
    }

    /// Whether a child is a group of its own, so that more room stands beside it.
    fn grouped(items: &[Item<'m>]) -> bool {
        items.iter().any(|i| match i {
            Item::One(Kid::Call(c, _)) => matches!(c.name, "core/frame" | "core/card"),
            Item::One(Kid::Unknown) => false,
            Item::Times(v, _) => Self::grouped(v),
            Item::Either(bs) => bs.iter().any(|b| Self::grouped(b)),
        })
    }

    fn children(&self, c: &Call<'m>, s: &Scope<'m>, slot: &str) -> Vec<Item<'m>> {
        c.slots.get(slot).map(|ns| self.items(ns, s)).unwrap_or_default()
    }

    fn frame(&self, c: &Call<'m>, s: &Scope<'m>, kids: &[Item<'m>]) -> Frame {
        let across = match c.args.get("direction") {
            None => false,
            // one that only the running page knows may be across
            Some(x) => self.case(Some(x), s).map_or(true, |d| d.name == "ACROSS"),
        };
        let narrow = match c.args.get("narrow") {
            None => "WRAP",
            Some(x) => match self.case(Some(x), s).map(|n| n.name.as_str()) {
                Some("WRAP") => "WRAP",
                Some("STACK") => "STACK",
                Some("SCROLL") => "SCROLL",
                Some(_) => "KEEP",
                None if self.alone => "WRAP",
                None => "KEEP",
            },
        };
        let columns = self.opt(c.args.get("columns"), s).flatten().and_then(|(n, _)| number(n)).map(|n| n as usize);
        let shares = match c.args.get("shares").and_then(|x| self.value(x, s)) {
            Some((Expr::List(xs), _)) => xs.iter().filter_map(number).collect(),
            _ => Vec::new(),
        };
        let to = self.case(c.args.get("room"), s).filter(|r| r.name == "TO").and_then(|r| r.values.values().next()).and_then(number).map(|n| n as usize);
        let each = if c.args.contains_key("each") { self.size(c.args.get("each"), s) } else { None };
        let gap = self.space(c.args.get("gap"), s);
        let around = 2.0 * self.space(c.args.get("pad"), s).unwrap_or(0.0);
        let gap = gap.or(Some(if Self::grouped(kids) { 16.0 } else { 8.0 }));
        Frame { across, narrow, columns, shares, to, each, gap, around }
    }

    /// The smallest usable width of a child, in px. Infinite where there is none.
    fn need(&self, k: &Kid<'m>) -> f64 {
        let Kid::Call(c, s) = k else { return if self.alone { 0.0 } else { UNSAID * EM } };
        let slot = |n: &str| self.sum(&self.children(c, s, n), 0.0).most;
        match c.name {
            "core/frame" => {
                let kids = self.children(c, s, "children");
                self.frame_needs(&self.frame(c, s, &kids), &kids)
            }
            "core/card" => slot("children") + self.edge(c, s),
            "core/overlay" => slot("anchor"),
            "core/label" => self.label(c, s),
            "core/icon" => {
                let size = match self.case(c.args.get("size"), s).map(|x| x.name.as_str()) {
                    Some("LARGE") => 1.4,
                    Some("SMALL") => 0.8,
                    _ => 1.0,
                };
                self.least(c.name).width * size * EM
            }
            _ => {
                let l = self.least(c.name);
                let held: f64 = if drawn_apart(c.name) { 0.0 } else { c.slots.keys().map(|n| slot(n)).fold(0.0, f64::max) };
                // a switch is wider than the mark of any other press, on Android most
                let switch = c.name == "core/press" && self.case(c.args.get("kind"), s).is_some_and(|k| k.name == "SWITCH");
                let beside = if switch { SWITCH } else { l.beside };
                // what its slot holds stands in place of its own text
                if held > 0.0 {
                    return held + beside * EM;
                }
                let own = l.of.as_ref().map_or(f64::INFINITY, |of| self.text_width(c.args.get(of), s, false));
                (l.width.min(own) + beside) * EM
            }
        }
    }

    fn least(&self, name: &str) -> Least {
        self.least.get(name).cloned().unwrap_or(Least { width: UNSAID, of: None, beside: 0.0 })
    }

    /// The room a card keeps at its edges, its line with it.
    fn edge(&self, c: &Call<'m>, s: &Scope<'m>) -> f64 {
        let pad = if c.args.contains_key("pad") { self.opt(c.args.get("pad"), s).flatten().map(|_| self.space(c.args.get("pad"), s).unwrap_or(16.0)) } else { None };
        2.0 * pad.unwrap_or(16.0) + 2.0
    }

    /// The most a text takes on one line, in em: infinite for one that isn't known and has no longest length.
    fn text_width(&self, x: Option<&'m Expr>, s: &Scope<'m>, bold: bool) -> f64 {
        let Some(x) = x else { return f64::INFINITY };
        match self.value(x, s) {
            Some((Expr::Text(t), _)) => widest(t, bold),
            Some((Expr::Rich(r), _)) => rich(&r.nodes).map_or(f64::INFINITY, |t| widest(&t, true)),
            Some((Expr::Template(t), from)) => self.filled(t, &from, bold),
            Some(_) => f64::INFINITY,
            None => match x {
                Expr::Template(t) => self.filled(t, s, bold),
                _ => self.longest(x, s).map_or(f64::INFINITY, |n| n * widest("W", bold)),
            },
        }
    }

    /// A text with holes: its own words, and in each hole a text of a longest length or a whole number between two ends.
    fn filled(&self, t: &'m ir::ExprTemplate, s: &Scope<'m>, bold: bool) -> f64 {
        let own: f64 = t.pieces.iter().map(|p| widest(p, bold)).sum();
        let holes = t.holes.iter().map(|h| match h {
            Expr::Show(x) => self.whole(&x.value, s, bold).unwrap_or(f64::INFINITY),
            h => self.text_width(Some(h), s, bold),
        });
        own + holes.sum::<f64>()
    }

    /// The most a whole number takes, by its type: `int 0..9` is one digit. The longest is at one of the ends.
    fn whole(&self, x: &'m Expr, s: &Scope<'m>, bold: bool) -> Option<f64> {
        let ty = self.type_of(x, s)?;
        let range = ty.contract.as_ref()?.range.as_ref().filter(|_| ty.name == "core/int")?;
        let end = |x: &Option<Expr>| Some(widest(&number(x.as_ref()?)?.to_string(), bold));
        Some(end(&range.low)?.max(end(&range.high)?))
    }

    /// The longest a text may be by its type: `text[0..12]`.
    fn longest(&self, x: &'m Expr, s: &Scope<'m>) -> Option<f64> {
        if let Expr::Get(Get::Input(n)) = x {
            if let Some(a) = s.env.call.as_ref().and_then(|(args, _, from)| Some((args.get(n)?, from))) {
                if let Some(n) = self.longest(a.0, a.1) {
                    return Some(n);
                }
            }
        }
        number(self.type_of(x, s)?.contract.as_ref()?.length.as_ref()?.high.as_ref()?)
    }

    /// The type an input, a field of $state, or a field of a record in one was declared with.
    fn type_of(&self, x: &'m Expr, s: &Scope<'m>) -> Option<&'m ir::Type> {
        match x {
            Expr::Get(Get::Input(n)) => Some(&s.env.template.inputs.iter().find(|i| &i.name == n)?.ty),
            Expr::Get(Get::State(n)) => {
                let state = self.module.declarations.iter().find_map(|d| if let ir::Decl::State(s) = &d.declare { Some(s) } else { None })?;
                Some(&state.fields.iter().find(|f| &f.name == n)?.ty)
            }
            Expr::Field(f) => {
                let of = &self.type_of(&f.value, s)?.name;
                let record = self.module.declarations.iter().find_map(|d| if let ir::Decl::Record(r) = &d.declare { (&r.name == of).then_some(r) } else { None })?;
                Some(&record.fields.iter().find(|x| x.name == f.name)?.ty)
            }
            _ => None,
        }
    }

    /// core's label says more of its text than its width: whether it may wrap, or be cut.
    fn label(&self, c: &Call<'m>, s: &Scope<'m>) -> f64 {
        let l = self.least(c.name);
        let heading = self.case(c.args.get("font"), s).is_some_and(|f| f.name == "HEADING") || matches!(c.args.get("font").and_then(|f| self.opt(Some(f), s)).flatten(), Some((Expr::Token(t), _)) if t == "core/font.HEADING");
        let size = match self.case(c.args.get("size"), s).map(|x| x.name.as_str()) {
            Some("LARGE") => LARGE,
            _ if heading => LARGE,
            Some("SMALL") => 0.875,
            _ => 1.0,
        };
        let bold = self.case(c.args.get("weight"), s).is_some_and(|w| w.name != "REGULAR");
        let is = |n: &str, or: bool| c.args.get(n).map_or(or, |x| matches!(self.value(x, s), Some((Expr::Bool(true), _))));
        let own = self.text_width(c.args.get("value"), s, bold);
        // what a widget's own code doesn't know of its text, a call of it says
        let own = if own.is_infinite() && self.alone && self.value_unknown(c.args.get("value"), s) { 0.0 } else { own };
        (if is("wrap", true) || is("clip", false) { l.width.min(own) } else { own }) * size * EM
    }

    fn value_unknown(&self, x: Option<&'m Expr>, s: &Scope<'m>) -> bool {
        matches!(x, Some(Expr::Get(Get::Input(_)))) && s.env.call.is_none()
    }

    fn frame_needs(&self, f: &Frame, kids: &[Item<'m>]) -> f64 {
        let gap = f.gap.unwrap_or(0.0);
        let sum = self.sum(kids, gap);
        f.around
            + if let Some(n) = f.columns {
                n as f64 * sum.most + gap * (n.max(1) - 1) as f64
            } else if !f.across {
                sum.most
            } else if !f.shares.is_empty() && f.narrow != "STACK" {
                let all: f64 = f.shares.iter().sum();
                let wide = self.shared(kids).iter().zip(&f.shares).map(|(w, s)| w * all / s).fold(0.0, f64::max);
                wide + gap * (f.shares.len() - 1) as f64
            } else {
                match f.narrow {
                    "KEEP" if sum.endless => f64::INFINITY,
                    "KEEP" => sum.line,
                    "SCROLL" => SCROLLS * EM,
                    _ => sum.most,
                }
            }
    }

    /// Each child's width, one after another: for shares, which name them so.
    fn shared(&self, kids: &[Item<'m>]) -> Vec<f64> {
        kids.iter()
            .flat_map(|i| match i {
                Item::One(k) => vec![self.need(k)],
                Item::Times(v, n) => {
                    let one = self.shared(v);
                    (0..n.unwrap_or(1)).flat_map(|_| one.clone()).collect()
                }
                Item::Either(bs) => bs.iter().map(|b| self.shared(b)).fold(Vec::new(), |mut a, b| {
                    for (k, w) in b.into_iter().enumerate() {
                        if k < a.len() {
                            a[k] = w.max(a[k]);
                        } else {
                            a.push(w);
                        }
                    }
                    a
                }),
            })
            .collect()
    }

    // ---- looking for what breaks

    fn visit(&mut self, i: &Item<'m>, room: f64) {
        match i {
            Item::One(k) => self.visit_kid(k, room),
            Item::Times(v, _) => v.iter().for_each(|i| self.visit(i, room)),
            Item::Either(bs) => bs.iter().flatten().for_each(|i| self.visit(i, room)),
        }
    }

    fn visit_kid(&mut self, k: &Kid<'m>, room: f64) {
        let Kid::Call(c, s) = k else { return };
        if c.name == "core/frame" {
            return self.visit_frame(c, s, room);
        }
        if drawn_apart(c.name) {
            return;
        }
        for (slot, _) in c.slots {
            let kids = self.children(c, s, slot);
            let gets = match c.name {
                "core/overlay" if slot == "body" => PAGE - 2.0 * MARGIN - 2.0 * (16.0 + 1.0),
                "core/card" => room - self.edge(c, s),
                _ => room - self.least(c.name).beside * EM,
            };
            kids.iter().for_each(|i| self.visit(i, gets));
        }
    }

    fn visit_frame(&mut self, c: &Call<'m>, s: &Scope<'m>, room: f64) {
        let kids = self.children(c, s, "children");
        let f = self.frame(c, s, &kids);
        let gap = f.gap.unwrap_or(0.0);
        let sum = self.sum(&kids, gap);
        let count = Self::count(&kids);
        let before = self.out.len();
        if f.columns.is_some() && (!f.shares.is_empty() || f.to.is_some()) {
            return self.wrong(c, s, COLUMNS_ALONE, "`columns` divides the width itself, so `shares` and `room` have nothing left to say: leave them out, or leave out `columns`".into());
        }
        if f.each.is_some() && (!f.across || f.columns.is_some() || !matches!(f.narrow, "WRAP" | "STACK")) {
            return self.wrong(c, s, EACH, "`each` says how wide a child is worth being beside others, so it goes with `direction.ACROSS`, where they wrap or stack: leave out `columns`, `narrow.KEEP` and `narrow.SCROLL`".into());
        }
        if f.each.is_some() && !f.shares.is_empty() && f.narrow != "STACK" {
            return self.wrong(c, s, EACH, "with `shares` the children stand on one line or under one another, so `each` goes with `narrow = narrow.STACK`".into());
        }
        if !f.shares.is_empty() {
            if !f.across {
                return self.wrong(c, s, SHARES, "`shares` divides the width of a line, and these children go down: write `direction = direction.ACROSS`".into());
            }
            if sum.endless {
                return self.wrong(c, s, LIST_ON_ONE_LINE, "a list may be of any length, so its items can't share one line: leave out `shares`, so that they wrap".into());
            }
            if let Some(n) = count.filter(|n| *n != f.shares.len()) {
                return self.wrong(c, s, SHARES, format!("`shares` has {} and there {}: write one for each child", numbers(f.shares.len()), children(n)));
            }
        }
        if let (Some(to), Some(n)) = (f.to, count) {
            if to > n {
                return self.wrong(c, s, ROOM_TO, format!("`room` goes to child {}, and there {}", to, children(n)));
            }
        }
        if f.across && f.columns.is_none() && f.shares.is_empty() && f.narrow == "KEEP" && sum.endless {
            return self.wrong(c, s, LIST_ON_ONE_LINE, "a list may be of any length, so it can't be kept on one line: leave out `narrow`, so that it wraps, or write `narrow.SCROLL`".into());
        }
        let inside = room - f.around;
        let widths = self.shared(&kids);
        let all: f64 = f.shares.iter().sum();
        let mut at = 0;
        self.visit_children(&kids, &mut at, &|k, w| {
            let gets = if let Some(n) = f.columns {
                (inside - gap * (n.max(1) - 1) as f64) / n as f64
            } else if f.across && !f.shares.is_empty() && f.narrow != "STACK" {
                (inside - gap * (f.shares.len() - 1) as f64) * f.shares.get(k).copied().unwrap_or(1.0) / all
            } else if f.across && f.narrow == "SCROLL" {
                // what a scrolling frame holds is as wide as it needs, since it can be reached; only never without an end
                return if w.is_finite() { w.max(SCROLLED * EM) } else { SCROLLED * EM };
            } else {
                return inside;
            };
            // one that would fit if it weren't for its share or its column is this frame's fault, not its own
            if w <= inside {
                gets.max(w)
            } else {
                gets
            }
        }, &widths);
        if self.out.len() > before {
            return;
        }
        let mut needs = self.frame_needs(&f, &kids);
        // a frame that scrolls holds what is wider than it, only never without an end
        if widths.iter().any(|w| w.is_infinite()) {
            needs = f64::INFINITY;
        }
        if needs > room + 0.01 {
            let how = if f.columns.is_some() {
                "take fewer `columns`"
            } else if f.across && !f.shares.is_empty() && f.narrow != "STACK" {
                "write `narrow = narrow.STACK`, so that they stand under one another where they don't fit"
            } else if f.across && f.narrow == "KEEP" {
                "leave out `narrow`, so that they wrap"
            } else {
                "let the text in it wrap, or cut it with `clip`"
            };
            let needs = if needs.is_finite() { format!("needs {}", needs.ceil()) } else { "holds a text of any length on one line".to_string() };
            self.wrong(c, s, TOO_NARROW, format!("this frame {}, and on a page {} wide it gets {}: {}", needs, PAGE, room.floor(), how));
        }
    }

    /// Visits each child with the room `gets` gives it: its place, and how wide it has to be.
    fn visit_children(&mut self, items: &[Item<'m>], at: &mut usize, gets: &dyn Fn(usize, f64) -> f64, widths: &[f64]) {
        for i in items {
            match i {
                Item::One(k) => {
                    self.visit_kid(k, gets(*at, widths.get(*at).copied().unwrap_or(0.0)));
                    *at += 1;
                }
                Item::Times(v, n) => {
                    let from = *at;
                    self.visit_children(v, at, gets, widths);
                    *at = from + (*at - from) * n.unwrap_or(1);
                }
                Item::Either(bs) => {
                    let from = *at;
                    let mut end = from;
                    for b in bs {
                        *at = from;
                        self.visit_children(b, at, gets, widths);
                        end = end.max(*at);
                    }
                    *at = end;
                }
            }
        }
    }

    fn wrong(&mut self, c: &Call<'m>, s: &Scope<'m>, code: &'static str, message: String) {
        // a frame of a widget that this file calls: the call is marked, and the frame isn't here to change
        let message = match s.env.home {
            Some(_) => format!("in `{}`, with what this call gives it: {}", s.env.template.name.rsplit('/').next().unwrap_or(""), message),
            None => message,
        };
        self.out.push(Wrong { template: c.at.0.to_string(), site: c.at.1.to_string(), code, message });
    }
}

/// Widgets whose children aren't laid out in the page's width: a plane's and a canvas's stand in units of their own.
fn drawn_apart(name: &str) -> bool {
    matches!(name, "core/plane" | "core/canvas")
}

fn with<'m>(s: &Scope<'m>, name: &'m str, is: Is<'m>) -> Scope<'m> {
    Scope { env: s.env.clone(), names: Some(Rc::new(Name { name, is, next: s.names.clone() })) }
}

fn name<'m>(s: &Scope<'m>, n: &str) -> Option<Is<'m>> {
    let mut at = s.names.as_ref();
    while let Some(x) = at {
        if x.name == n {
            return Some(x.is.clone());
        }
        at = x.next.as_ref();
    }
    None
}

fn number(x: &Expr) -> Option<f64> {
    match x {
        Expr::Num(n) => n.parse().ok(),
        Expr::Some(x) => number(x),
        _ => None,
    }
}

/// How many numbers a range written out holds.
fn span(r: &ir::ExprRange) -> Option<usize> {
    let step = r.step.as_ref().map_or(Some(1.0), number)?;
    let n = (number(r.high.as_ref()?)? - number(r.low.as_ref()?)?) / step;
    (step > 0.0).then(|| if n < 0.0 { 0 } else { n as usize + 1 })
}

/// A sentence's words, when all of it is written out.
fn rich(nodes: &[Node]) -> Option<String> {
    nodes.iter().try_fold(String::new(), |t, n| {
        let Node::Extern(e) = n else { return None };
        Some(t + &match (e.name.as_str(), e.props.get("value").or_else(|| e.props.get("src"))) {
            ("core/words" | "core/code_span", Some(Expr::Text(x))) => x.clone(),
            ("core/bold" | "core/italic" | "core/strike" | "core/link", _) => rich(e.slots.get("body")?)?,
            _ => return None,
        })
    })
}

fn numbers(n: usize) -> String {
    if n == 1 { "1 number".into() } else { format!("{} numbers", n) }
}

fn children(n: usize) -> String {
    match n {
        0 => "are no children".into(),
        1 => "is 1 child".into(),
        n => format!("are {} children", n),
    }
}
