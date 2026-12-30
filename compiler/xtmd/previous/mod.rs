//! 0.4.0's front end, copied from tag v0.4.0 by tools/release/previous.mjs: the release before this
//! one, which reads a tree written for it (src/migrate/readers/previous.rs). Not edited by hand.

/// The release it is.
pub const RELEASE: &str = "0.4.0";
/// The tag it was copied from.
pub const TAG: &str = "v0.4.0";

pub mod core_files;
pub mod check;
pub mod decompile;
pub mod eval;
pub mod formats;
pub mod lower;
pub mod markdown;
pub mod syntax;
