//! How a frame arranges its children (page 5, "Frames"): sums alone, no ui. First how wide each child is and which
//! line it goes on, then, once each was drawn at its width and has a height, where it goes.
//!
//! The web gives this to the browser, whose flexbox and grid do the same. checks/frames/layout.json holds the
//! browser, this and Android's (Frame.kt) to one another.

/// The widest a child of a frame that scrolls is, unless it needs more, in px at a text 16 high.
pub const SCROLLED: f32 = 320.0;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub enum Align {
    #[default]
    Start,
    Center,
    End,
    Stretch,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub enum Narrow {
    #[default]
    Wrap,
    Keep,
    Stack,
    Scroll,
}

#[derive(Clone, Debug, Default)]
pub struct Frame {
    pub across: bool,
    pub align: Align,
    pub narrow: Narrow,
    /// The room left over goes between the children, or to one of them, counted from 1.
    pub between: bool,
    pub to: Option<usize>,
    pub shares: Vec<f32>,
    pub columns: Option<usize>,
    /// How wide a child is worth being beside others, and the widest the frame gets.
    pub each: Option<f32>,
    pub width: Option<f32>,
    pub gap: f32,
}

/// The least width a child is of use at, and the width it takes where nothing presses it.
#[derive(Clone, Copy, Debug)]
pub struct Child {
    pub least: f32,
    pub likes: f32,
}

/// Where a child goes on its line, and how wide it is.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Across {
    pub line: usize,
    pub x: f32,
    pub width: f32,
}

impl Frame {
    /// The room on one line at which each child has what it needs, at its share of it.
    fn beside(&self, kids: &[Child]) -> f32 {
        let share = |k: usize| self.shares.get(k).copied().unwrap_or(1.0);
        let all: f32 = (0..kids.len()).map(share).sum();
        kids.iter().enumerate().map(|(k, c)| c.least.max(self.each.unwrap_or(0.0)) * all / share(k)).fold(0.0, f32::max) + self.gap * kids.len().saturating_sub(1) as f32
    }

    /// Each child's line, place on it and width, in a frame with `room` between its edges.
    pub fn widths(&self, room: f32, kids: &[Child]) -> Vec<Across> {
        let n = kids.len();
        if let Some(c) = self.columns.map(|c| c.max(1)) {
            let w = ((room - self.gap * (c - 1) as f32) / c as f32).max(0.0);
            return (0..n).map(|k| Across { line: k / c, x: (k % c) as f32 * (w + self.gap), width: w }).collect();
        }
        if !self.across {
            return kids
                .iter()
                .enumerate()
                .map(|(line, k)| {
                    let own = k.likes.max(k.least).min(room);
                    match self.align {
                        Align::Start | Align::Stretch => Across { line, x: 0.0, width: room },
                        Align::Center => Across { line, x: (room - own) / 2.0, width: own },
                        Align::End => Across { line, x: room - own, width: own },
                    }
                })
                .collect();
        }
        if !self.shares.is_empty() && self.narrow != Narrow::Stack {
            let c = self.shares.len();
            let all: f32 = self.shares.iter().sum();
            let free = (room - self.gap * (c - 1) as f32).max(0.0);
            let widths: Vec<f32> = self.shares.iter().map(|s| free * s / all).collect();
            return (0..n).map(|k| Across { line: k / c, x: widths[..k % c].iter().sum::<f32>() + self.gap * (k % c) as f32, width: widths[k % c] }).collect();
        }
        if let (Some(each), Narrow::Wrap) = (self.each, self.narrow) {
            // equally wide, as many on a line as there is room for
            let least = kids.iter().map(|k| k.least).fold(each, f32::max).min(room);
            let c = (((room + self.gap + 0.01) / (least + self.gap)).floor() as usize).clamp(1, n.max(1));
            let w = (room - self.gap * (c - 1) as f32) / c as f32;
            return (0..n).map(|k| Across { line: k / c, x: (k % c) as f32 * (w + self.gap), width: w }).collect();
        }
        match self.narrow {
            Narrow::Keep => self.line(0, room, &self.kept(room, kids), 0),
            Narrow::Scroll => {
                let widths: Vec<f32> = kids.iter().map(|k| k.likes.min(SCROLLED).max(k.least)).collect();
                let mut x = 0.0;
                widths
                    .into_iter()
                    .map(|width| {
                        let at = Across { line: 0, x, width };
                        x += width + self.gap;
                        at
                    })
                    .collect()
            }
            Narrow::Stack => {
                if self.beside(kids) <= room + 0.01 {
                    let share = |k: usize| self.shares.get(k).copied().unwrap_or(1.0);
                    let all: f32 = (0..n).map(share).sum();
                    let free = room - self.gap * n.saturating_sub(1) as f32;
                    let mut x = 0.0;
                    return (0..n)
                        .map(|k| {
                            let at = Across { line: 0, x, width: free * share(k) / all };
                            x += at.width + self.gap;
                            at
                        })
                        .collect();
                }
                (0..n).map(|line| Across { line, x: 0.0, width: room }).collect()
            }
            Narrow::Wrap => {
                // the one that gets the room left over starts from the least it is of use at
                let widths: Vec<f32> = kids.iter().enumerate().map(|(k, c)| if self.to == Some(k + 1) { c.least } else { c.likes.max(c.least) }.min(room)).collect();
                let mut out = Vec::new();
                let (mut from, mut line) = (0, 0);
                while from < n {
                    let mut to = from + 1;
                    let mut used = widths[from];
                    // a hair over is no reason to wrap: widths are measured, and rounded
                    while to < n && used + self.gap + widths[to] <= room + 0.01 {
                        used += self.gap + widths[to];
                        to += 1;
                    }
                    out.extend(self.line(line, room, &widths[from..to], from));
                    from = to;
                    line += 1;
                }
                out
            }
        }
    }

    /// The children of one line, the room left over given where the frame says.
    fn line(&self, line: usize, room: f32, widths: &[f32], first: usize) -> Vec<Across> {
        let n = widths.len();
        let left = (room - widths.iter().sum::<f32>() - self.gap * n.saturating_sub(1) as f32).max(0.0);
        let more = if self.between && n > 1 { left / (n - 1) as f32 } else { 0.0 };
        let mut x = 0.0;
        widths
            .iter()
            .enumerate()
            .map(|(k, w)| {
                let width = if self.to == Some(first + k + 1) { w + left } else { *w };
                let at = Across { line, x, width };
                x += width + self.gap + more;
                at
            })
            .collect()
    }

    /// Children kept on one line: each gives back by its own width where there is too little room, and none goes
    /// under what it is of use at.
    fn kept(&self, room: f32, kids: &[Child]) -> Vec<f32> {
        let free = room - self.gap * kids.len().saturating_sub(1) as f32;
        let mut widths: Vec<f32> = kids.iter().map(|k| k.likes.max(k.least)).collect();
        if widths.iter().sum::<f32>() <= free {
            return widths;
        }
        let mut held: Vec<bool> = kids.iter().map(|k| k.likes <= k.least).collect();
        loop {
            let left = free - widths.iter().zip(&held).filter(|(_, h)| **h).map(|(w, _)| w).sum::<f32>();
            let likes: f32 = kids.iter().zip(&held).filter(|(_, h)| !**h).map(|(k, _)| k.likes).sum();
            let mut again = false;
            for (i, k) in kids.iter().enumerate() {
                if held[i] {
                    continue;
                }
                widths[i] = (k.likes * left / likes).max(0.0);
                if widths[i] < k.least {
                    widths[i] = k.least;
                    held[i] = true;
                    again = true;
                }
            }
            if !again {
                return widths;
            }
        }
    }

    /// Each child's top, and how high it is, once its height is known; and how high the frame is.
    pub fn heights(&self, at: &[Across], heights: &[f32]) -> (Vec<(f32, f32)>, f32) {
        let lines = at.iter().map(|a| a.line + 1).max().unwrap_or(0);
        let mut high = vec![0.0f32; lines];
        for (a, h) in at.iter().zip(heights) {
            high[a.line] = high[a.line].max(*h);
        }
        let mut tops = vec![0.0; lines];
        for l in 1..lines {
            tops[l] = tops[l - 1] + high[l - 1] + self.gap;
        }
        let total = tops.last().map_or(0.0, |t| t + high[lines - 1]);
        // going down, `align` is about the width
        let align = if self.across || self.columns.is_some() { self.align } else { Align::Start };
        let places = at
            .iter()
            .zip(heights)
            .map(|(a, h)| match align {
                Align::Start => (tops[a.line], *h),
                Align::Center => (tops[a.line] + (high[a.line] - h) / 2.0, *h),
                Align::End => (tops[a.line] + high[a.line] - h, *h),
                Align::Stretch => (tops[a.line], high[a.line]),
            })
            .collect();
        (places, total)
    }
}
