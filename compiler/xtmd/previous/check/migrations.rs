//! Migrations (page 6): each `migration kit@1 to kit@2` is read against the surface it starts
//! from and the version it moves to. Every statement must name what is there, and the blocks,
//! applied to the older version, must account for every way it differs from the newer one.

use std::collections::{BTreeMap, BTreeSet};

use crate::previous::syntax::ast::{self, Expr, ExprKind, Item, MigrationItem, MigrationStmt, Stmt};
use crate::previous::syntax::span::Span;

use crate::previous::check::versions::{breaks, signature, Api, ApiItem, Break};
use crate::previous::check::body::{Cx, Local, LocalKind};
use crate::previous::check::ty::Ty;
use crate::previous::check::{codes, Checker, DefKind};

/// The statements core declares, with the parameters each takes.
const STATEMENTS: &[(&str, &[&str])] = &[
    ("rename", &["input", "slot", "field", "event", "arg", "from", "to", "why"]),
    ("move", &["from", "to", "why"]),
    ("set", &["input", "field", "arg", "value", "when", "why"]),
    ("drop", &["input", "slot", "field", "event", "arg", "from", "why"]),
    ("wrap", &["parent", "why"]),
    ("notify", &["input", "slot", "field", "event", "arg", "why", "when"]),
    ("add", &["input", "field", "arg", "value", "why"]),
    ("nest", &["inputs", "into", "why"]),
    ("flatten", &["input", "why"]),
    ("split", &["from", "to", "why"]),
    ("example", &["before", "after"]),
];

/// The member kinds a parameter names, and what the API calls them.
const MEMBERS: &[(&str, &str)] = &[("input", "input"), ("slot", "slot"), ("field", "field"), ("event", "event"), ("arg", "arg")];

/// What a block's statements did to one declaration of the older version.
#[derive(Default, Debug, Clone)]
struct Fate {
    /// Its name in the newer version; `None` once dropped.
    now: Option<String>,
    dropped: bool,
    executed: bool,
    /// Each older member, by its older name: its name now, or `None` once dropped or moved.
    members: BTreeMap<String, Option<String>>,
    /// Members a statement gives a value to, or says something about, by their newer name.
    given: BTreeSet<String>,
    /// A fn's arguments at this point, each with its type as shown.
    args: Vec<(String, String)>,
    /// The widget a `wrap` put the uses inside.
    parent: Option<String>,
    /// Whether it was renamed to a type the language has built in, which has no members to account
    /// for: `rename(to = rich_text)`.
    builtin: bool,
    /// What to type-check once every block is read: a value, a condition, an execute.
    pending: Vec<Pending>,
}

/// Code in a block, with the older members it sees by the names they have at that point.
#[derive(Debug, Clone)]
struct Pending {
    names: Vec<(String, String)>,
    /// The newer member a `set` gives a value to.
    member: Option<String>,
    expr: Option<Expr>,
    when: Option<Expr>,
    block: Option<ast::Block>,
    /// The block's declaration's name at that point, in the newer version.
    now: Option<String>,
}

struct Step<'a> {
    file: usize,
    old: &'a Api,
    new: &'a Api,
    item: String,
    fate: Fate,
}

impl Checker {
    /// Every migration in the pack: its versions, each block, and whether it is complete.
    pub(crate) fn check_migrations(&mut self, pack: &str, version: u32) {
        let files = self.packs.get(pack).map(|r| r.files.clone()).unwrap_or_default();
        let mut found: Vec<(usize, ast::MigrationDecl, Span)> = Vec::new();
        let mut fns: BTreeMap<String, ast::MigrationFn> = BTreeMap::new();
        for f in files {
            for n in &self.files[f].ast.items {
                match &n.item {
                    Item::Decl(ast::Decl { kind: ast::DeclKind::Migration(m), span }) => found.push((f, m.clone(), *span)),
                    Item::Decl(ast::Decl { kind: ast::DeclKind::MigrationFn(m), .. }) => {
                        fns.insert(m.sig.name.name.clone(), m.clone());
                    }
                    _ => {}
                }
            }
        }
        found.sort_by_key(|(_, m, _)| m.from.version.name.parse::<u32>().unwrap_or(0));
        let mut chain_to: Option<u32> = None;
        for (file, m, span) in &found {
            let head = m.from.name.span.to(m.to.version.span);
            let (from, to) = (m.from.version.name.parse::<u32>().unwrap_or(0), m.to.version.name.parse::<u32>().unwrap_or(0));
            if m.from.name.name != pack || m.to.name.name != pack {
                self.error(*file, codes::MIGRATION, head, format!("a migration moves the uses of its own pack, from one of its versions to a later one: write `migration {}@{} to {}@{}`", pack, from, pack, to));
                continue;
            }
            if from >= to || to > version {
                self.error(*file, codes::MIGRATION, head, format!("a migration moves uses to a later version, and {} is at {}@{}: found {}@{} to {}@{}", pack, pack, version, pack, from, pack, to));
                continue;
            }
            if let Some(prev) = chain_to {
                if prev != from {
                    self.error(*file, codes::MIGRATION, head, format!("the migrations form one chain, each starting where the one before ends: the one before ends at {}@{}, and this one starts at {}@{}", pack, prev, pack, from));
                }
            }
            chain_to = Some(to);
            let start = format!("{}@{}", pack, from);
            if !self.packs.contains_key(&start) {
                self.error(*file, codes::MIGRATION, head, format!("this migration needs {}'s surface, a file that starts `package {};`: `xtmd surface` writes it when that version is released", start, start));
                continue;
            }
            let end = if to == version { pack.to_string() } else { format!("{}@{}", pack, to) };
            if !self.packs.contains_key(&end) {
                self.error(*file, codes::MIGRATION, head, format!("this migration ends at {}@{}, whose surface isn't here: a migration that ends before the pack's own version needs that version's surface", pack, to));
                continue;
            }
            let old = self.api(&start, pack);
            let mut new = self.api(&end, pack);
            // and what the migration's file imports: a use can become one of another pack's
            for (name, full) in self.imported_by(*file, pack) {
                let Some((of, its)) = full.split_once('/') else { continue };
                if let Some(item) = self.api(of, of).items.remove(its) {
                    new.items.entry(name).or_insert(item);
                }
            }
            self.check_migration(*file, m, *span, &old, &new, &fns, (&start, &end));
        }
        if let (Some(last), false) = (chain_to, found.is_empty()) {
            if last != version {
                let (file, m, _) = found.last().unwrap();
                self.error(*file, codes::MIGRATION, m.to.name.span.to(m.to.version.span), format!("the last migration ends at {}@{}, and the pack is at {}@{}: add `migration {}@{} to {}@{}`", pack, last, pack, version, pack, last, pack, version));
            }
        }
    }

    /// The other packs' names a file sees through its imports, by their full names.
    fn imported_by(&self, file: usize, pack: &str) -> Vec<(String, String)> {
        let scope = &self.files[file].scope;
        let types = scope.types.iter().filter_map(|(n, t)| match t {
            crate::previous::check::TypeSym::Def(d) => Some((n.clone(), self.defs[*d].full.clone(), self.defs[*d].pack.clone())),
            _ => None,
        });
        types.filter(|(_, _, p)| p != pack && p != "core").map(|(n, f, _)| (n, f)).collect()
    }

    fn check_migration(&mut self, file: usize, m: &ast::MigrationDecl, span: Span, old: &Api, new: &Api, fns: &BTreeMap<String, ast::MigrationFn>, packs: (&str, &str)) {
        let label = format!("{}@{} to {}@{}", m.from.name.name, m.from.version.name, m.to.name.name, m.to.version.name);
        let mut fates: BTreeMap<String, Fate> = BTreeMap::new();
        for item in m.items.iter() {
            let MigrationItem::Block(b) = item else { continue };
            let key = b.path.iter().map(|i| i.name.as_str()).collect::<Vec<_>>().join(".");
            let head = b.kind.span.to(b.path.last().unwrap().span);
            let Some(o) = old.items.get(&key) else {
                let names: Vec<&String> = old.items.iter().filter(|(_, i)| i.kind == kind_of(&b.kind.name)).map(|(k, _)| k).collect();
                self.error(file, codes::MIGRATION, head, format!("{} had no {} `{}`; its {}s are {}", m.from.name.name.clone() + "@" + &m.from.version.name, b.kind.name, key, b.kind.name, list(&names)));
                continue;
            };
            if o.kind != kind_of(&b.kind.name) {
                self.error(file, codes::MIGRATION, head, format!("`{}` was a {}, so its block is `{} {} {{`", key, o.kind, word_of(o.kind), key));
                continue;
            }
            if fates.contains_key(&key) {
                self.error(file, codes::MIGRATION, head, format!("`{}` already has a block in this migration: one block per declaration", key));
                continue;
            }
            let fate = Fate { now: Some(key.clone()), members: o.members.keys().map(|k| (k.clone(), Some(k.clone()))).collect(), args: o.args.clone(), ..Fate::default() };
            let mut step = Step { file, old, new, item: key.clone(), fate };
            for st in b.body.iter() {
                self.migration_stmt(&mut step, st, fns, 0);
            }
            fates.insert(key, step.fate);
        }
        self.type_check_blocks(file, &fates, packs);
        // complete: what's left of the older version, renamed as the blocks say, against the newer
        let mut moved = Api::default();
        for (key, item) in &old.items {
            let Some(f) = fates.get(key) else {
                moved.items.insert(key.clone(), item.clone());
                continue;
            };
            if f.dropped || f.executed || f.builtin {
                continue;
            }
            let mut item = item.clone();
            item.members = item.members.into_iter().filter_map(|(k, v)| f.members.get(&k).cloned().flatten().map(|now| (now, v))).collect();
            if item.kind == "fn" {
                let newer = f.now.as_ref().and_then(|n| new.items.get(n));
                let args = newer.map_or_else(|| f.args.clone(), |n| in_order(&f.args, &n.args));
                item.whole = Some(signature(&args, &item.ret));
            }
            moved.items.insert(f.now.clone().unwrap_or_else(|| key.clone()), item);
        }
        let given: BTreeMap<String, &Fate> = fates.values().filter_map(|f| f.now.clone().map(|n| (n, f))).collect();
        let mut missing = Vec::new();
        for b in breaks(&moved, new) {
            if b.kind == "case" {
                continue;
            }
            if let (Some(f), Some(member)) = (given.get(&b.item), &b.member) {
                if f.given.contains(member) {
                    continue;
                }
            }
            missing.push(b);
        }
        // a block is headed by the older name
        let older: BTreeMap<String, String> = fates.iter().filter_map(|(k, f)| f.now.clone().filter(|n| n != k).map(|n| (n, k.clone()))).collect();
        for mut b in missing {
            if let Some(o) = older.get(&b.item) {
                b.what = format!("{} (`{}` before)", b.what, o);
                b.item = o.clone();
            }
            let hint = hint(&b);
            self.error(file, codes::MIGRATION_INCOMPLETE, m.from.name.span.to(m.to.version.span), format!("migration {} leaves this unsaid: {}. {}", label, b.what, hint));
        }
        let _ = span;
    }

    fn migration_stmt(&mut self, step: &mut Step, st: &MigrationStmt, fns: &BTreeMap<String, ast::MigrationFn>, depth: usize) {
        match st {
            MigrationStmt::Execute(b) => {
                step.fate.executed = true;
                let p = Pending { names: names_now(&step.fate), member: None, expr: None, when: None, block: Some(b.clone()), now: step.fate.now.clone() };
                step.fate.pending.push(p);
            }
            MigrationStmt::Event { name, body } => {
                let o = step.old.items.get(&step.item);
                if o.and_then(|o| o.members.get(&name.name)).map_or(true, |m| m.kind != "event") {
                    self.error(step.file, codes::MIGRATION, name.span, format!("`{}` had no event `{}`", step.item, name.name));
                    return;
                }
                // an event's own statements: its new name, and the arguments its handlers take
                for s in body.iter() {
                    let MigrationStmt::Stmt(Stmt::Expr(e)) = s else { continue };
                    let Some((op, args)) = call(e) else { continue };
                    if op == "rename" {
                        if let Some(to) = args.iter().find(|(n, _)| n == "to").and_then(|(_, v)| bare(v)) {
                            step.fate.members.insert(name.name.clone(), Some(to.name.clone()));
                            step.fate.given.insert(to.name.clone());
                        }
                    } else if op == "add" || op == "drop" {
                        let now = step.fate.members.get(&name.name).cloned().flatten().unwrap_or_else(|| name.name.clone());
                        step.fate.given.insert(now);
                    } else {
                        self.error(step.file, codes::MIGRATION, e.span, format!("an event's block holds rename, add and drop: its new name and its handlers' arguments; found `{}`", op));
                    }
                }
            }
            MigrationStmt::Stmt(Stmt::Expr(e)) => {
                let Some((op, args)) = call(e) else {
                    self.error(step.file, codes::MIGRATION, e.span, "a block holds statements, each a call such as `rename(to = plot);`, and `execute { … }`".to_string());
                    return;
                };
                if let Some(f) = fns.get(&op) {
                    self.migration_fn_call(step, e, f, &args, fns, depth);
                    return;
                }
                let Some((_, params)) = STATEMENTS.iter().find(|(n, _)| *n == op) else {
                    let mut known: Vec<&str> = STATEMENTS.iter().map(|(n, _)| *n).collect();
                    known.extend(fns.keys().map(String::as_str));
                    self.error(step.file, codes::MIGRATION, e.span, format!("`{}` isn't a migration statement or a migration fn; there are {}", op, known.join(", ")));
                    return;
                };
                for (n, v) in &args {
                    if n.is_empty() {
                        self.error(step.file, codes::MIGRATION, v.span, format!("`{}`'s arguments are named: {}", op, params.join(", ")));
                        return;
                    }
                    if !params.contains(&n.as_str()) {
                        self.error(step.file, codes::MIGRATION, v.span, format!("`{}` has no parameter `{}`; it takes {}", op, n, params.join(", ")));
                        return;
                    }
                }
                if !args.iter().any(|(n, _)| n == "why") && !matches!(op.as_str(), "rename" | "example") {
                    let msg = if op == "notify" { "notify says something only with `why`: what whoever migrates should know".to_string() } else { format!("say why, with `why = \"…\"`: whoever migrates reads it beside each change `{}` makes", op) };
                    if op == "notify" {
                        self.error(step.file, codes::MIGRATION, e.span, msg);
                    } else {
                        self.warning(step.file, codes::MIGRATION_WHY, e.span, msg);
                    }
                }
                self.statement(step, &op, &args, e.span);
            }
            MigrationStmt::Stmt(other) => {
                let span = stmt_span(other);
                self.error(step.file, codes::MIGRATION, span, "a block holds statements and `execute { … }`; `for` and `if` belong in a migration fn or in `execute`".to_string());
            }
        }
    }

    /// A migration fn's body, with its parameters bound to the call's arguments.
    fn migration_fn_call(&mut self, step: &mut Step, e: &Expr, f: &ast::MigrationFn, args: &[(String, Expr)], fns: &BTreeMap<String, ast::MigrationFn>, depth: usize) {
        if depth > 16 {
            self.error(step.file, codes::MIGRATION, e.span, "migration fns call each other too deep to follow".to_string());
            return;
        }
        let mut bound: BTreeMap<String, Expr> = BTreeMap::new();
        for p in f.sig.params.iter() {
            match args.iter().find(|(n, _)| *n == p.name.name) {
                Some((_, v)) => {
                    bound.insert(p.name.name.clone(), v.clone());
                }
                None => {
                    self.error(step.file, codes::MIGRATION, e.span, format!("`{}` needs `{}`", f.sig.name.name, p.name.name));
                    return;
                }
            }
        }
        for (n, v) in args {
            if !f.sig.params.iter().any(|p| p.name.name == *n) {
                self.error(step.file, codes::MIGRATION, v.span, format!("`{}` has no parameter `{}`", f.sig.name.name, n));
                return;
            }
        }
        for st in f.body.iter() {
            self.bound_stmt(step, st, &bound, fns, depth);
        }
    }

    fn bound_stmt(&mut self, step: &mut Step, st: &MigrationStmt, bound: &BTreeMap<String, Expr>, fns: &BTreeMap<String, ast::MigrationFn>, depth: usize) {
        match st {
            MigrationStmt::Stmt(Stmt::For(f)) => {
                let over = subst(&f.over, bound);
                let ExprKind::List(items) = &over.kind else {
                    self.error(step.file, codes::MIGRATION, f.over.span, "a migration fn's `for` goes through a list written out where it is called: `into_style(inputs = [color, width])`".to_string());
                    return;
                };
                for x in items.iter() {
                    let mut inner = bound.clone();
                    inner.insert(f.name.name.clone(), x.clone());
                    for s in f.body.stmts.iter() {
                        self.bound_stmt(step, &MigrationStmt::Stmt(s.item.clone()), &inner, fns, depth);
                    }
                }
            }
            MigrationStmt::Stmt(Stmt::Expr(e)) => {
                let e = subst(e, bound);
                self.migration_stmt(step, &MigrationStmt::Stmt(Stmt::Expr(e)), fns, depth + 1);
            }
            // what it does is each use's: its conditions and statements are read, and the block is
            // taken to account for what they change
            MigrationStmt::Stmt(Stmt::If(i)) => {
                let before = step.fate.clone();
                let mut pending = before.pending.clone();
                for (c, b) in &i.branches {
                    let ast::Cond::Expr(c) = c else {
                        self.error(step.file, codes::MIGRATION, i.branches[0].1.span, "a migration fn's `if` asks a condition over the use; an `opt` is opened in `execute`".to_string());
                        return;
                    };
                    step.fate = before.clone();
                    pending.push(Pending { names: names_now(&step.fate), member: None, expr: None, when: Some(subst(c, bound)), block: None, now: step.fate.now.clone() });
                    for s in &b.stmts {
                        self.bound_stmt(step, &MigrationStmt::Stmt(s.item.clone()), bound, fns, depth);
                    }
                    pending.extend(step.fate.pending.drain(before.pending.len()..));
                }
                if let Some(b) = &i.otherwise {
                    step.fate = before.clone();
                    for s in &b.stmts {
                        self.bound_stmt(step, &MigrationStmt::Stmt(s.item.clone()), bound, fns, depth);
                    }
                    pending.extend(step.fate.pending.drain(before.pending.len()..));
                }
                step.fate = before;
                step.fate.pending = pending;
                step.fate.executed = true;
            }
            MigrationStmt::Execute(b) => {
                let mut b = b.clone();
                crate::previous::syntax::names::replace_names_in(&mut b, &mut |n, tight| bound.get(n).map(|v| bracketed(v, tight)));
                self.migration_stmt(step, &MigrationStmt::Execute(b), fns, depth + 1);
            }
            MigrationStmt::Stmt(other) => {
                let span = stmt_span(other);
                self.error(step.file, codes::MIGRATION, span, "a migration fn holds statements, `for`, `if`, `execute` and other migration fns".to_string());
            }
            MigrationStmt::Event { .. } => self.migration_stmt(step, st, fns, depth + 1),
        }
    }

    /// One statement, applied to what the block's declaration is at this point.
    fn statement(&mut self, step: &mut Step, op: &str, args: &[(String, Expr)], span: Span) {
        if let Some((_, a)) = args.iter().find(|(k, _)| k == "arg") {
            self.arg_statement(step, op, args, a, span);
            return;
        }
        let arg = |n: &str| args.iter().find(|(k, _)| k == n).map(|(_, v)| v);
        let member_arg = args.iter().find(|(k, _)| MEMBERS.iter().any(|(m, _)| m == k)).map(|(k, v)| (k.clone(), v.clone()));
        let file = step.file;
        let old_item = step.old.items.get(&step.item).cloned();
        let new_item = |step: &Step| step.fate.now.as_ref().and_then(|n| step.new.items.get(n)).cloned();
        match op {
            "rename" => {
                let Some(to) = arg("to") else {
                    self.error(file, codes::MIGRATION, span, "rename needs `to`: the new name".to_string());
                    return;
                };
                if let Some((kind, m)) = &member_arg {
                    let Some(m) = self.member_named(step, kind, m, span) else { return };
                    let Some(to) = bare(to) else {
                        self.error(file, codes::MIGRATION, to.span, "the new name, written bare: `to = tone`".to_string());
                        return;
                    };
                    let now = step.fate.now.clone().unwrap_or_default();
                    match new_item(step).and_then(|n| n.members.get(&to.name).cloned()) {
                        Some(_) => {}
                        None => {
                            let there: Vec<String> = new_item(step).map(|n| n.members.keys().cloned().collect()).unwrap_or_default();
                            self.error(file, codes::MIGRATION, to.span, format!("{}'s `{}` has no {} `{}` to rename `{}` to; it has {}", label_new(step), now, kind, to.name, m, list(&there)));
                            return;
                        }
                    }
                    step.fate.members.insert(m, Some(to.name.clone()));
                } else if let Some(from) = arg("from") {
                    // a case: `rename(from = state.LATE, to = state.OVERDUE)`
                    let (Some(c), Some(t)) = (case_name(from), case_name(to)) else {
                        self.error(file, codes::MIGRATION, span, "a case is written in full, as everywhere: `rename(from = state.LATE, to = state.OVERDUE)`".to_string());
                        return;
                    };
                    if old_item.as_ref().and_then(|o| o.members.get(&c)).map_or(true, |m| m.kind != "case") {
                        self.error(file, codes::MIGRATION, from.span, format!("`{}` had no case `{}`", step.item, c));
                        return;
                    }
                    if new_item(step).and_then(|n| n.members.get(&t).cloned()).is_none() {
                        self.error(file, codes::MIGRATION, to.span, format!("{}'s `{}` has no case `{}`", label_new(step), step.fate.now.clone().unwrap_or_default(), t));
                        return;
                    }
                    step.fate.members.insert(c, Some(t));
                } else {
                    // a fn on a type whose type was renamed too names both: `to = rich_text.from`
                    if let (ExprKind::Field { target, name }, true) = (&to.kind, step.item.contains('.')) {
                        if let ExprKind::Name(on) = &target.kind {
                            let key = format!("{}.{}", on.name, name.name);
                            match step.new.items.get(&key) {
                                Some(n) if n.kind == "fn" => step.fate.now = Some(key),
                                _ => self.error(file, codes::MIGRATION, to.span, format!("{} provides no fn `{}`", label_new(step), key)),
                            }
                            return;
                        }
                    }
                    let Some(to) = bare(to) else {
                        self.error(file, codes::MIGRATION, to.span, "the new name, written bare: `to = plot`".to_string());
                        return;
                    };
                    let kind = old_item.as_ref().map(|o| o.kind).unwrap_or("");
                    // a type that became one the language has built in
                    if crate::previous::check::BUILTINS.contains(&to.name.as_str()) && matches!(kind, "record" | "enum" | "alias" | "type") && !step.new.items.contains_key(&to.name) {
                        step.fate.now = Some(to.name.clone());
                        step.fate.builtin = true;
                        return;
                    }
                    match step.new.items.get(&rename_key(&step.item, &to.name)) {
                        Some(n) if n.kind == kind => step.fate.now = Some(rename_key(&step.item, &to.name)),
                        _ => {
                            let there: Vec<&String> = step.new.items.iter().filter(|(_, i)| i.kind == kind).map(|(k, _)| k).collect();
                            self.error(file, codes::MIGRATION, to.span, format!("{} provides no {} `{}`; its {}s are {}", label_new(step), kind, to.name, kind, list(&there)));
                        }
                    }
                }
            }
            "drop" if arg("from").is_some() => {
                let from = arg("from").unwrap();
                let Some(c) = case_name(from) else {
                    self.error(file, codes::MIGRATION, from.span, "a case is written in full, as everywhere: `drop(from = state.LATE)`".to_string());
                    return;
                };
                if old_item.as_ref().and_then(|o| o.members.get(&c)).map_or(true, |m| m.kind != "case") {
                    self.error(file, codes::MIGRATION, from.span, format!("`{}` had no case `{}`", step.item, c));
                    return;
                }
                step.fate.members.insert(c, None);
            }
            "drop" => match &member_arg {
                Some((kind, m)) => {
                    if let Some(m) = self.member_named(step, kind, m, span) {
                        step.fate.members.insert(m, None);
                    }
                }
                None => step.fate.dropped = true,
            },
            "set" | "add" => {
                let Some((kind, m)) = &member_arg else {
                    self.error(file, codes::MIGRATION, span, format!("{} names what it gives a value to: `input =`, `field =` or `arg =`", op));
                    return;
                };
                let Some(m) = bare(m) else {
                    self.error(file, codes::MIGRATION, m.span, "a name, written bare: `input = size`".to_string());
                    return;
                };
                if arg("value").is_none() && !(op == "add" && kind == "arg") {
                    self.error(file, codes::MIGRATION, span, format!("{} needs `value`", op));
                    return;
                }
                let has_new = new_item(step).and_then(|n| n.members.get(&m.name).cloned()).is_some();
                if !has_new {
                    let there: Vec<String> = new_item(step).map(|n| n.members.keys().cloned().collect()).unwrap_or_default();
                    self.error(file, codes::MIGRATION, m.span, format!("{}'s `{}` has no {} `{}`; it has {}", label_new(step), step.fate.now.clone().unwrap_or_default(), kind, m.name, list(&there)));
                    return;
                }
                if op == "add" && step.fate.members.values().any(|v| v.as_deref() == Some(m.name.as_str())) {
                    self.error(file, codes::MIGRATION, m.span, format!("`{}` was already there: add is for a member the older version didn't have, and set gives one a value", m.name));
                    return;
                }
                step.fate.given.insert(m.name.clone());
                if kind != "arg" {
                    let p = Pending { names: names_now(&step.fate), member: Some(m.name.clone()), expr: arg("value").cloned(), when: arg("when").cloned(), block: None, now: step.fate.now.clone() };
                    step.fate.pending.push(p);
                }
            }
            "notify" => {
                if let Some(w) = arg("when") {
                    let p = Pending { names: names_now(&step.fate), member: None, expr: None, when: Some(w.clone()), block: None, now: step.fate.now.clone() };
                    step.fate.pending.push(p);
                }
                if let Some((kind, m)) = &member_arg {
                    if let Some(m) = self.member_named(step, kind, m, span) {
                        let now = step.fate.members.get(&m).cloned().flatten().unwrap_or(m);
                        step.fate.given.insert(now);
                    }
                }
            }
            "wrap" => match arg("parent").and_then(bare) {
                Some(p) if step.new.items.get(&p.name).map_or(false, |i| i.kind == "widget") => step.fate.parent = Some(p.name.clone()),
                _ => self.error(file, codes::MIGRATION, span, format!("wrap needs `parent`, a widget {} provides", label_new(step))),
            },
            "move" => {
                let (Some(from), Some(to)) = (arg("from"), arg("to")) else {
                    self.error(file, codes::MIGRATION, span, "move needs `from` and `to`".to_string());
                    return;
                };
                let Some(fm) = path_head(from) else {
                    self.error(file, codes::MIGRATION, from.span, "a place: an input or a slot, or a field of one, `style.color`".to_string());
                    return;
                };
                if let Some(m) = self.member_named(step, "member", &name_expr(&fm, from.span), span) {
                    step.fate.members.insert(m, None);
                }
                match path_head(to) {
                    Some(head) if step.fate.parent.as_deref() == Some(head.as_str()) => {}
                    Some(head) => match new_item(step).and_then(|n| n.members.get(&head).cloned()) {
                        Some(_) => {
                            step.fate.given.insert(head);
                        }
                        None => self.error(file, codes::MIGRATION, to.span, format!("{}'s `{}` has no `{}` to move to", label_new(step), step.fate.now.clone().unwrap_or_default(), head)),
                    },
                    None => self.error(file, codes::MIGRATION, to.span, "a place: an input or a slot, a field of one, or one of the parent's after wrap".to_string()),
                }
            }
            "nest" => {
                let (Some(inputs), Some(into)) = (arg("inputs"), arg("into").and_then(bare)) else {
                    self.error(file, codes::MIGRATION, span, "nest needs `inputs`, a list of inputs, and `into`, the record input they go into".to_string());
                    return;
                };
                let ExprKind::List(items) = &inputs.kind else {
                    self.error(file, codes::MIGRATION, inputs.span, "a list of inputs: `inputs = [color, width]`".to_string());
                    return;
                };
                for x in items.iter() {
                    if let Some(m) = self.member_named(step, "input", x, x.span) {
                        step.fate.members.insert(m, None);
                    }
                }
                step.fate.given.insert(into.name.clone());
            }
            "flatten" => {
                if let Some(m) = arg("input").and_then(|v| self.member_named(step, "input", v, span)) {
                    step.fate.members.insert(m, None);
                }
                if let Some(n) = new_item(step) {
                    let names: Vec<String> = n.members.keys().cloned().collect();
                    step.fate.given.extend(names);
                }
            }
            "split" => {
                if let Some(c) = arg("from").and_then(case_name) {
                    step.fate.members.insert(c, None);
                }
            }
            _ => {}
        }
    }

    /// A statement about one argument of a fn: its calls give it by place.
    fn arg_statement(&mut self, step: &mut Step, op: &str, args: &[(String, Expr)], named: &Expr, span: Span) {
        let file = step.file;
        let Some(old) = step.old.items.get(&step.item).filter(|o| o.kind == "fn") else {
            self.error(file, codes::MIGRATION, named.span, format!("`{}` isn't a fn, so it has no arguments; a widget's are `input =`, and an event's are in its own block", step.item));
            return;
        };
        let _ = old;
        let Some(name) = bare(named).map(|n| n.name.clone()) else {
            self.error(file, codes::MIGRATION, named.span, "a name, written bare: `arg = sep`".to_string());
            return;
        };
        let newer = step.fate.now.as_ref().and_then(|n| step.new.items.get(n)).map(|n| n.args.clone()).unwrap_or_default();
        let names = |xs: &[(String, String)]| list(&xs.iter().map(|(n, _)| n.clone()).collect::<Vec<_>>());
        let here = step.fate.args.iter().position(|(n, _)| *n == name);
        let there = newer.iter().find(|(n, _)| *n == name).cloned();
        let value = args.iter().find(|(k, _)| k == "value").map(|(_, v)| v.clone());
        match op {
            "drop" | "rename" | "set" if here.is_none() => {
                self.error(file, codes::MIGRATION, named.span, format!("`{}` has no argument `{}` at this point; it has {}", step.item, name, names(&step.fate.args)));
            }
            "drop" => {
                step.fate.args.remove(here.unwrap());
            }
            "rename" => match args.iter().find(|(k, _)| k == "to").and_then(|(_, v)| bare(v)) {
                Some(to) if newer.iter().any(|(n, _)| *n == to.name) => step.fate.args[here.unwrap()].0 = to.name.clone(),
                Some(to) => self.error(file, codes::MIGRATION, to.span, format!("{}'s `{}` has no argument `{}`; it has {}", label_new(step), step.fate.now.clone().unwrap_or_default(), to.name, names(&newer))),
                None => self.error(file, codes::MIGRATION, span, "rename needs `to`: the new name, written bare".to_string()),
            },
            "add" | "set" => {
                let Some(there) = there else {
                    self.error(file, codes::MIGRATION, named.span, format!("{}'s `{}` has no argument `{}`; it has {}", label_new(step), step.fate.now.clone().unwrap_or_default(), name, names(&newer)));
                    return;
                };
                if value.is_none() {
                    self.error(file, codes::MIGRATION, span, format!("{} needs `value`", op));
                    return;
                }
                match (op, here) {
                    ("add", Some(_)) => {
                        self.error(file, codes::MIGRATION, named.span, format!("`{}` was already there: add is for an argument the older version didn't have, and set gives one a value", name));
                        return;
                    }
                    ("add", None) => step.fate.args.push(there),
                    (_, at) => step.fate.args[at.unwrap()] = there,
                }
                let names = step.fate.args.iter().map(|(n, _)| (n.clone(), n.clone())).collect();
                step.fate.pending.push(Pending { names, member: Some(name), expr: value, when: args.iter().find(|(k, _)| k == "when").map(|(_, v)| v.clone()), block: None, now: step.fate.now.clone() });
            }
            "notify" => {}
            _ => self.error(file, codes::MIGRATION, span, format!("`{}` says nothing about an argument; add, drop, rename, set and notify do", op)),
        }
    }

    /// The older member a statement names, by the name it has at this point; `None`, reported,
    /// when there is none.
    fn member_named(&mut self, step: &Step, kind: &str, e: &Expr, at: Span) -> Option<String> {
        let Some(name) = bare(e) else {
            self.error(step.file, codes::MIGRATION, e.span, format!("a name, written bare: `{} = color`", kind));
            return None;
        };
        let old = step.old.items.get(&step.item)?;
        let found = step.fate.members.iter().find(|(_, now)| now.as_deref() == Some(name.name.as_str())).map(|(o, _)| o.clone());
        let api_kind = MEMBERS.iter().find(|(k, _)| *k == kind).map(|(_, a)| *a);
        match found {
            Some(o) if api_kind.map_or(true, |k| old.members.get(&o).map_or(false, |m| m.kind == k)) => Some(o),
            Some(o) => {
                self.error(step.file, codes::MIGRATION, name.span, format!("`{}.{}` is a {}, not a {}", step.item, o, old.members[&o].kind, kind));
                None
            }
            None => {
                let there: Vec<String> = step.fate.members.values().flatten().cloned().collect();
                let _ = at;
                self.error(step.file, codes::MIGRATION, name.span, format!("`{}` has no {} `{}` at this point; it has {}", step.item, if kind == "member" { "input or slot" } else { kind }, name.name, list(&there)));
                None
            }
        }
    }
}

/// Each older member a block's code sees, `(name now, older name)`.
fn names_now(f: &Fate) -> Vec<(String, String)> {
    f.members.iter().filter_map(|(o, now)| now.clone().map(|n| (n, o.clone()))).collect()
}

impl Checker {
    /// Each block's code, typed: a `set`'s value as the newer member's type, a condition as a
    /// `bool`, and an `execute` as a fn from the older use to the newer one. The older members
    /// keep their types, with the older version's declarations read as the newer ones they became.
    fn type_check_blocks(&mut self, file: usize, fates: &BTreeMap<String, Fate>, (start, end): (&str, &str)) {
        let mut map: std::collections::HashMap<crate::previous::check::DefId, Ty> = std::collections::HashMap::new();
        for (d, def) in self.defs.iter().enumerate() {
            if def.pack != start {
                continue;
            }
            if let Some(t) = fates.get(&def.name).filter(|f| f.builtin).and_then(|f| f.now.as_deref()).and_then(builtin_ty) {
                map.insert(d, t);
                continue;
            }
            let now = fates.get(&def.name).map(|f| f.now.clone()).unwrap_or_else(|| Some(def.name.clone()));
            if let Some(now) = now {
                if let Some(n) = self.defs.iter().position(|x| x.pack == end && x.name == now) {
                    map.insert(d, Ty::Def(n, Vec::new()));
                }
            }
        }
        for (key, fate) in fates {
            if fate.pending.iter().any(|p| p.block.is_none()) {
                self.type_check_fn(file, key, fate, (start, end), &map);
            }
            let Some(old) = self.defs.iter().position(|x| x.pack == start && x.name == *key) else { continue };
            let olds: Vec<(String, Ty)> = match &self.defs[old].kind {
                DefKind::Widget { inputs, slots, events, .. } => inputs
                    .iter()
                    .map(|i| (i.name.clone(), i.ty.clone()))
                    .chain(slots.iter().map(|s| (s.name.clone(), s.ty.clone())))
                    .chain(events.iter().map(|e| (e.name.clone(), Ty::Fn(e.params.iter().map(|p| crate::previous::check::ty::FnParam { ty: p.ty.clone(), mutable: p.mutable }).collect(), None))))
                    .collect(),
                DefKind::Record { fields } => fields.iter().map(|f| (f.name.clone(), f.ty.clone())).collect(),
                _ => Vec::new(),
            };
            for p in &fate.pending {
                let newer = p.now.as_ref().and_then(|n| {
                    let own = self.defs.iter().position(|x| x.pack == end && x.name == *n);
                    own.or_else(|| match self.lookup_type(file, n) {
                        Some(crate::previous::check::TypeSym::Def(d)) if self.defs[d].pack != "core" => Some(d),
                        _ => None,
                    })
                });
                let mut cx = Cx::new(file);
                cx.push();
                for (now, older) in &p.names {
                    if let Some((_, t)) = olds.iter().find(|(n, _)| n == older) {
                        let ty = map_ty(t, &map);
                        let known = Some(crate::previous::check::proof::Known::of(&self.ir_ty(&ty)));
                        cx.scopes.last_mut().unwrap().push(Local { name: now.clone(), ty, mutable: false, kind: LocalKind::Plain, known, own_origin: false });
                    }
                }
                if let (Some(member), Some(e), Some(n)) = (&p.member, &p.expr, newer) {
                    let field = match &self.defs[n].kind {
                        DefKind::Widget { inputs, .. } => inputs.iter().find(|i| i.name == *member).cloned(),
                        DefKind::Record { fields } => fields.iter().find(|f| f.name == *member).cloned(),
                        _ => None,
                    };
                    if let Some(f) = field {
                        let e = decided(e);
                        let (x, _) = self.expr(&mut cx, &e, Some(&f.ty));
                        self.want(&cx, &e, &x, &f.ir, format!("`{}`'s value", member));
                    }
                }
                if let Some(w) = &p.when {
                    let w = decided(w);
                    let (x, _) = self.expr(&mut cx, &w, Some(&Ty::Bool));
                    let b = self.ir_ty(&Ty::Bool);
                    self.want(&cx, &w, &x, &b, "a condition");
                }
                if let (Some(b), Some(n)) = (&p.block, newer) {
                    let ret = Ty::Opt(Box::new(Ty::Def(n, Vec::new())));
                    cx.ret_ir = Some(self.ir_ty(&ret));
                    cx.ret = Some(Some(ret));
                    let mut b = b.clone();
                    decided_block(&mut b);
                    self.block(&mut cx, &b);
                }
            }
        }
    }
}

impl Checker {
    /// A fn's block, typed: each value as the newer fn's argument, over the older one's.
    fn type_check_fn(&mut self, file: usize, key: &str, fate: &Fate, (start, end): (&str, &str), map: &std::collections::HashMap<crate::previous::check::DefId, Ty>) {
        let params = |c: &Checker, pack: &str, key: &str| {
            let (on, name) = key.rsplit_once('.').map_or((None, key), |(o, n)| (Some(o), n));
            let f = c.fns.iter().find(|f| {
                let of = f.on.map(|r| match r {
                    crate::previous::check::Recv::Builtin(b) => b.to_string(),
                    crate::previous::check::Recv::Def(d) | crate::previous::check::Recv::Iface(d) => c.defs[d].name.clone(),
                });
                f.pack == pack && f.name == name && f.sig.is_some() && of.as_deref() == on
            })?;
            Some(f.params.iter().filter(|p| !p.is_self).cloned().collect::<Vec<_>>())
        };
        let (Some(old), Some(new)) = (params(self, start, key), fate.now.as_ref().and_then(|n| params(self, end, n))) else { return };
        for p in &fate.pending {
            let mut cx = Cx::new(file);
            cx.push();
            for (now, _) in &p.names {
                let Some(ty) = old.iter().find(|o| o.name == *now).map(|o| map_ty(&o.ty, map)) else { continue };
                let known = Some(crate::previous::check::proof::Known::of(&self.ir_ty(&ty)));
                cx.scopes.last_mut().unwrap().push(Local { name: now.clone(), ty, mutable: false, kind: LocalKind::Plain, known, own_origin: false });
            }
            if let (Some(member), Some(e)) = (&p.member, &p.expr) {
                if let Some(t) = new.iter().find(|n| n.name == *member).cloned() {
                    let e = decided(e);
                    let (x, _) = self.expr(&mut cx, &e, Some(&t.ty));
                    self.want(&cx, &e, &x, &t.ir, format!("`{}`'s value", member));
                }
            }
            if let Some(w) = &p.when {
                let w = decided(w);
                let (x, _) = self.expr(&mut cx, &w, Some(&Ty::Bool));
                let b = self.ir_ty(&Ty::Bool);
                self.want(&cx, &w, &x, &b, "a condition");
            }
        }
    }
}

/// A call's arguments as the newer fn takes them: each by its name, and one that has no name there in
/// the place left over, since a call doesn't write an argument's name.
pub fn in_order<T: Clone>(args: &[(String, T)], newer: &[(String, T)]) -> Vec<(String, T)> {
    let mut left: Vec<(String, T)> = args.iter().filter(|(n, _)| !newer.iter().any(|(m, _)| m == n)).cloned().collect();
    let mut out = Vec::new();
    for (n, _) in newer {
        match args.iter().find(|(m, _)| m == n) {
            Some(a) => out.push(a.clone()),
            None if !left.is_empty() => out.push(left.remove(0)),
            None => {}
        }
    }
    out.extend(left);
    out
}

/// A type of the older version, its declarations read as the newer ones they became.
fn map_ty(t: &Ty, map: &std::collections::HashMap<crate::previous::check::DefId, Ty>) -> Ty {
    let m = |t: &Ty| map_ty(t, map);
    let def = |d: &crate::previous::check::DefId| match map.get(d) {
        Some(Ty::Def(n, _)) => *n,
        _ => *d,
    };
    match t {
        Ty::List(x) => Ty::List(Box::new(m(x))),
        Ty::Opt(x) => Ty::Opt(Box::new(m(x))),
        Ty::Range(x) => Ty::Range(Box::new(m(x))),
        // a type that became a built-in one is that one
        Ty::Def(d, _) if map.get(d).map_or(false, |t| !matches!(t, Ty::Def(..))) => map[d].clone(),
        Ty::Def(d, args) => Ty::Def(def(d), args.iter().map(m).collect()),
        Ty::Any(d, args) => Ty::Any(def(d), args.iter().map(m).collect()),
        Ty::Fn(ps, r) => Ty::Fn(ps.iter().map(|p| crate::previous::check::ty::FnParam { ty: m(&p.ty), mutable: p.mutable }).collect(), r.as_ref().map(|r| Box::new(m(r)))),
        Ty::Inline(fs) => Ty::Inline(fs.iter().map(|(n, t)| (n.clone(), m(t))).collect()),
        other => other.clone(),
    }
}

/// The type a built-in name is, for a declaration a migration says became it.
fn builtin_ty(name: &str) -> Option<Ty> {
    Some(match name {
        "rich_text" => Ty::Rich,
        "text" => Ty::Text,
        "number" => Ty::Num,
        "bool" => Ty::Bool,
        "duration" => Ty::Dur,
        "view" => Ty::View,
        _ => return None,
    })
}

/// Code as it is type-checked: what a person decides when migrating stands in as a value of its
/// type. `given(x)` and `confirm(…)` are a `bool`, `ask(…)` its first option, `notify(…)` nothing.
fn decided(e: &Expr) -> Expr {
    let mut e = e.clone();
    decide(&mut e);
    e
}

fn decide(e: &mut Expr) {
    if let ExprKind::Call { callee, args } = &e.kind {
        if let ExprKind::Name(n) = &callee.kind {
            match n.name.as_str() {
                "given" | "confirm" => {
                    e.kind = ExprKind::Bool(true);
                    return;
                }
                "ask" => {
                    let first = args.iter().find(|a| a.name.as_ref().map_or(false, |n| n.name == "options")).and_then(|a| match &a.value.kind {
                        ExprKind::List(xs) => xs.iter().next().cloned(),
                        _ => None,
                    });
                    if let Some(x) = first {
                        *e = x;
                        decide(e);
                        return;
                    }
                }
                _ => {}
            }
        }
    }
    match &mut e.kind {
        ExprKind::Call { callee, args } => {
            decide(callee);
            for a in args.items.iter_mut() {
                decide(&mut a.item.value);
            }
        }
        ExprKind::Field { target, .. } | ExprKind::Paren(target) | ExprKind::Try(target) => decide(target),
        ExprKind::Index { target, index } => {
            decide(target);
            decide(index);
        }
        ExprKind::List(xs) => {
            for x in xs.items.iter_mut() {
                decide(&mut x.item);
            }
        }
        ExprKind::Record { inits, .. } | ExprKind::With { inits, .. } => {
            for i in inits.items.iter_mut() {
                decide(&mut i.item.value);
            }
        }
        ExprKind::Unary { operand, .. } => decide(operand),
        ExprKind::Binary { left, right, .. } => {
            decide(left);
            decide(right);
        }
        ExprKind::Ternary { cond, then, otherwise } => {
            decide(cond);
            decide(then);
            decide(otherwise);
        }
        ExprKind::Lambda(l) => decided_block(&mut l.body),
        ExprKind::View(v) => {
            if let Some(args) = v.args.as_mut() {
                for a in args.items.iter_mut() {
                    decide(&mut a.item.value);
                }
            }
        }
        _ => {}
    }
}

fn decided_block(b: &mut ast::Block) {
    // a notify says something to whoever migrates, and nothing to the code around it
    b.stmts.retain(|n| !matches!(&n.item, Stmt::Expr(Expr { kind: ExprKind::Call { callee, .. }, .. }) if matches!(&callee.kind, ExprKind::Name(n) if n.name == "notify")));
    for n in b.stmts.iter_mut() {
        match &mut n.item {
            Stmt::Expr(e) | Stmt::Return(Some(e)) => decide(e),
            // returning nothing removes the use
            Stmt::Return(r @ None) => {
                let span = Span::default();
                let none = Expr { kind: ExprKind::Case { target: Box::new(Expr { kind: ExprKind::Name(ast::Ident { name: "opt".into(), span }), span }), name: ast::Ident { name: "NONE".into(), span }, args: None }, span };
                *r = Some(none);
            }
            Stmt::Let(v) | Stmt::Mut(v) => decide(&mut v.value),
            Stmt::Assign { place, value } => {
                decide(place);
                decide(value);
            }
            Stmt::If(i) => {
                for (c, blk) in i.branches.iter_mut() {
                    match c {
                        ast::Cond::Expr(e) => decide(e),
                        ast::Cond::Open { value, .. } => decide(value),
                    }
                    decided_block(blk);
                }
                if let Some(o) = i.otherwise.as_mut() {
                    decided_block(o);
                }
            }
            Stmt::For(f) => {
                decide(&mut f.over);
                decided_block(&mut f.body);
            }
            Stmt::Match(m) => {
                decide(&mut m.subject);
                for c in m.cases.items.iter_mut() {
                    decided_block(&mut c.item.body);
                }
            }
            Stmt::Invoke { args, .. } => {
                for a in args.items.iter_mut() {
                    decide(&mut a.item.value);
                }
            }
        }
    }
}

fn label_new(step: &Step) -> String {
    let _ = step;
    "the newer version".to_string()
}

/// `name(a = …, b = …)`, with each argument's name (empty for one written without).
fn call(e: &Expr) -> Option<(String, Vec<(String, Expr)>)> {
    let ExprKind::Call { callee, args } = &e.kind else { return None };
    let ExprKind::Name(n) = &callee.kind else { return None };
    Some((n.name.clone(), args.iter().map(|a| (a.name.as_ref().map(|i| i.name.clone()).unwrap_or_default(), a.value.clone())).collect()))
}

fn bare(e: &Expr) -> Option<&ast::Ident> {
    match &e.kind {
        ExprKind::Name(n) => Some(n),
        _ => None,
    }
}

fn name_expr(name: &str, span: Span) -> Expr {
    Expr { kind: ExprKind::Name(ast::Ident { name: name.to_string(), span }), span }
}

/// The first name of a place: `color`, or `style` in `style.color`.
fn path_head(e: &Expr) -> Option<String> {
    match &e.kind {
        ExprKind::Name(n) => Some(n.name.clone()),
        ExprKind::Field { target, .. } => path_head(target),
        _ => None,
    }
}

/// `state.LATE`'s case.
fn case_name(e: &Expr) -> Option<String> {
    match &e.kind {
        ExprKind::Case { name, .. } => Some(name.name.clone()),
        _ => None,
    }
}

/// A renamed declaration's key: a fn on a type keeps its type, `text.slug` to `text.slugify`.
fn rename_key(old: &str, to: &str) -> String {
    match old.rsplit_once('.') {
        Some((on, _)) => format!("{}.{}", on, to),
        None => to.to_string(),
    }
}

fn kind_of(word: &str) -> &'static str {
    match word {
        "widget" => "widget",
        "record" => "record",
        "enum" => "enum",
        "token" => "token",
        "fn" => "fn",
        "type" => "type",
        "let" => "let",
        "interface" => "interface",
        _ => "",
    }
}

fn word_of(kind: &str) -> &str {
    match kind {
        "token case" => "token",
        "extern" => "extern",
        k => k,
    }
}

fn list<T: AsRef<str>>(names: &[T]) -> String {
    if names.is_empty() {
        return "none".into();
    }
    names.iter().map(|n| format!("`{}`", n.as_ref())).collect::<Vec<_>>().join(", ")
}

fn hint(b: &Break) -> String {
    let member = b.member.clone().unwrap_or_default();
    match (b.kind, b.member.is_some()) {
        ("gone", false) => format!("Add a block for `{}` that renames it, `rename(to = …)`, or drops it", b.item),
        ("gone", true) => format!("In `{}`'s block, rename, move or drop `{}`", b.item, member),
        ("required", _) => format!("In `{}`'s block, give it a value: `add(…, value = …)`", b.item),
        ("type", _) => format!("In `{}`'s block, convert it: `set(… = {}, value = …)`", b.item, member),
        ("default", _) => format!("In `{}`'s block, set the old default where a use leaves it out (`when = !given({})`), or notify", b.item, member),
        _ => format!("In `{}`'s block, say what happens: `execute {{ … }}`, or notify", b.item),
    }
}

fn stmt_span(s: &Stmt) -> Span {
    match s {
        Stmt::Expr(e) | Stmt::Return(Some(e)) => e.span,
        Stmt::For(f) => f.name.span,
        Stmt::Let(v) | Stmt::Mut(v) => v.name.span,
        Stmt::Invoke { name, .. } => name.span,
        Stmt::Assign { place, .. } => place.span,
        Stmt::If(i) => i.branches.first().map(|(c, _)| match c {
            ast::Cond::Expr(e) => e.span,
            ast::Cond::Open { name, .. } => name.span,
        }).unwrap_or_default(),
        Stmt::Match(m) => m.subject.span,
        Stmt::Return(None) => Span::default(),
    }
}

/// An expression with a migration fn's parameters replaced by what the call gave them.
fn subst(e: &Expr, bound: &BTreeMap<String, Expr>) -> Expr {
    let mut e = e.clone();
    crate::previous::syntax::names::replace_names(&mut e, &mut |n, tight| bound.get(n).map(|v| bracketed(v, tight)));
    e
}

fn bracketed(v: &Expr, tight: bool) -> Expr {
    if tight && crate::previous::syntax::names::needs_brackets(v) {
        return Expr { kind: ExprKind::Paren(Box::new(v.clone())), span: v.span };
    }
    v.clone()
}

#[allow(dead_code)]
fn unused(_: &ApiItem) {}
