//! The shared layout cases (checks/frames/layout.json): a frame arranges its children as the browser does.

use serde_json::Value;
use xtmd_egui_widgets::frame::{Align, Child, Frame, Narrow};

fn n(v: &Value) -> f32 {
    v.as_f64().unwrap() as f32
}

#[test]
fn a_frame_arranges_its_children_as_the_shared_cases_say() {
    let file = concat!(env!("CARGO_MANIFEST_DIR"), "/../../checks/frames/layout.json");
    let all: Value = serde_json::from_str(&std::fs::read_to_string(file).unwrap()).unwrap();
    let mut wrong = Vec::new();
    let cases = all["cases"].as_array().unwrap();
    for c in cases {
        let f = &c["frame"];
        let frame = Frame {
            across: f["across"] == true,
            align: match f["align"].as_str() {
                Some("CENTER") => Align::Center,
                Some("END") => Align::End,
                Some("STRETCH") => Align::Stretch,
                _ => Align::Start,
            },
            narrow: match f["narrow"].as_str() {
                Some("KEEP") => Narrow::Keep,
                Some("STACK") => Narrow::Stack,
                Some("SCROLL") => Narrow::Scroll,
                _ => Narrow::Wrap,
            },
            between: f["between"] == true,
            to: f["to"].as_u64().map(|n| n as usize),
            shares: f["shares"].as_array().map(|s| s.iter().map(n).collect()).unwrap_or_default(),
            columns: f["columns"].as_u64().map(|n| n as usize),
            each: f["each"].as_f64().map(|v| v as f32),
            width: None,
            gap: n(&f["gap"]),
        };
        let kids = c["children"].as_array().unwrap();
        let children: Vec<Child> = kids.iter().map(|k| Child { least: n(&k["least"]), likes: n(&k["likes"]) }).collect();
        let at = frame.widths(n(&c["room"]), &children);
        let (places, high) = frame.heights(&at, &kids.iter().map(|k| n(&k["height"])).collect::<Vec<_>>());
        let got: Vec<[f32; 4]> = at.iter().zip(&places).map(|(a, (y, h))| [a.x, *y, a.width, *h]).collect();
        let want: Vec<[f32; 4]> = c["boxes"].as_array().map(|b| b.iter().map(|b| [n(&b[0]), n(&b[1]), n(&b[2]), n(&b[3])]).collect()).unwrap_or_default();
        let near = got.len() == want.len() && got.iter().flatten().zip(want.iter().flatten()).all(|(a, b)| (a - b).abs() < 0.6);
        if !near || (high - n(&c["height"])).abs() >= 0.6 {
            wrong.push(format!("{}: {:?} high {}\n   not {:?} high {}", c["name"], got, high, want, c["height"]));
        }
    }
    assert!(cases.len() > 20);
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}

#[test]
fn egui_takes_each_of_cores_widgets_to_need_what_core_says() {
    let core = concat!(env!("CARGO_MANIFEST_DIR"), "/../../core/");
    let mut said = Vec::new();
    for f in ["blocks", "controls", "gfx", "layout"] {
        let mut widget = String::new();
        for line in std::fs::read_to_string(format!("{core}{f}.xtmdpack")).unwrap().lines() {
            if let Some(w) = line.strip_prefix("extern widget ") {
                widget = w.chars().take_while(|c| c.is_alphanumeric() || *c == '_').collect();
            }
            let Some(l) = line.strip_prefix("    least ").and_then(|l| l.strip_suffix(';')) else { continue };
            let (l, beside) = l.split_once(" + ").unwrap_or((l, "0"));
            let (width, of) = l.split_once(" for ").map_or((l, None), |(w, of)| (w, Some(of.to_string())));
            said.push((format!("core/{widget}"), width.parse::<f32>().unwrap(), of, beside.parse::<f32>().unwrap()));
        }
    }
    let mut ours: Vec<_> = xtmd_egui_widgets::least::LEAST.iter().map(|l| (l.0.to_string(), l.1, l.2.map(String::from), l.3)).collect();
    said.sort_by(|a, b| a.0.cmp(&b.0));
    ours.sort_by(|a, b| a.0.cmp(&b.0));
    assert!(said.len() > 15);
    assert_eq!(ours, said);
}
