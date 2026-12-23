use anyhow::Result;
use std::fs;
use std::path::Path;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::metadata_core;

pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let data = fs::read(path)?;
    Ok(metadata_core::detect_png_text(&data)
        .into_iter()
        .map(|hit| {
            SignalBuilder::new(
                SignalSource::PngText,
                Confidence::Low,
                "signal_png_text_chunk",
            )
            .param("keyword", &hit.keyword)
            .tool(hit.tool)
            .detail(hit.keyword, metadata_core::truncate_chars(&hit.value, 200))
            .build()
        })
        .collect())
}
