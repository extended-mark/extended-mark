//! No text is wider in egui's own fonts than the check of FRAMES.md takes it for (tools/frames/texts.json).

/// egui's text is drawn at the sizes a page has, and has no bold: a heavier text is the same letters.
#[test]
fn no_text_is_wider_than_the_check_takes_it_for() {
    let file = concat!(env!("CARGO_MANIFEST_DIR"), "/../../tools/frames/texts.json");
    let texts: Vec<serde_json::Value> = serde_json::from_str(&std::fs::read_to_string(file).unwrap()).unwrap();
    let ctx = egui::Context::default();
    let mut wider = Vec::new();
    let mut most = (0.0f32, String::new());
    let mut measured = 0;
    let mut out = ctx.run_ui(egui::RawInput::default(), |ui| {
        for t in texts.iter().filter(|t| t["bold"] == false) {
            let text = t["text"].as_str().unwrap();
            let font = egui::FontId::proportional(16.0);
            // a letter none of egui's fonts has is drawn as a box: there is nothing to measure
            if !ui.ctx().fonts_mut(|f| f.has_glyphs(&font, text)) {
                continue;
            }
            measured += 1;
            let width = ui.ctx().fonts_mut(|f| f.layout_no_wrap(text.to_string(), font, egui::Color32::BLACK)).size().x / 16.0;
            let widest = t["widest"].as_f64().unwrap() as f32;
            if width / widest > most.0 {
                most = (width / widest, text.to_string());
            }
            if width > widest {
                wider.push(format!("{text}: {width:.2} em, taken for {widest:.2}"));
            }
        }
    });
    // nobody draws this frame, so its fonts' picture goes nowhere
    out.textures_delta.clear();
    println!("{measured} texts; the closest is {:?} at {:.0} %", most.1, most.0 * 100.0);
    assert!(measured > 100, "{measured} measured");
    assert!(wider.is_empty(), "{}", wider.join("\n"));
}
