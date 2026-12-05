use std::path::Path;

use anyhow::Result;

use crate::library::{guitarpro, midi, scan};
use crate::model::FileInspection;

pub fn inspect_file(path: &Path) -> Result<FileInspection> {
    if scan::is_guitar_pro(path) {
        let data = std::fs::read(path)?;
        return guitarpro::inspect_guitarpro(path, &data);
    }
    midi::inspect_midi(path)
}
