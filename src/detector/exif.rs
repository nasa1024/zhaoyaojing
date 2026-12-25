use anyhow::Result;
use exif::Reader;
use std::fs::File;
use std::io::BufReader;
use std::path::Path;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::metadata_core::{self, ExifHit};

/// Detect AI signals from EXIF metadata.
pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let file = File::open(path)?;
    let mut reader = BufReader::new(file);
    Ok(metadata_core::detect_exif_from_reader(&mut reader)
        .into_iter()
        .map(signal_from_hit)
        .collect())
}

fn signal_from_hit(hit: ExifHit) -> Signal {
    match hit {
        ExifHit::Software { value, tool } => {
            SignalBuilder::new(SignalSource::Exif, Confidence::Low, "signal_exif_software")
                .param("value", &value)
                .tool(tool)
                .detail("Software", value)
                .build()
        }
        ExifHit::MakeOrModel { tag, value, tool } => {
            SignalBuilder::new(SignalSource::Exif, Confidence::Low, "signal_exif_tag_value")
                .param("tag", &tag)
                .param("value", &value)
                .tool(tool)
                .detail(tag, value)
                .build()
        }
        ExifHit::TextReferencesAi { tag, value, tool } => SignalBuilder::new(
            SignalSource::Exif,
            Confidence::Low,
            "signal_exif_tag_references_ai",
        )
        .param("tag", &tag)
        .tool(tool)
        .detail(tag, value)
        .build(),
        ExifHit::AigcLabel { tag, value, tool } => SignalBuilder::new(
            SignalSource::Exif,
            Confidence::Medium,
            "signal_exif_aigc_label",
        )
        .param("tag", &tag)
        .tool_opt(tool)
        .detail(tag, value)
        .build(),
        ExifHit::ArtistHash { value } => {
            let prefix = &value[..value.len().min(16)];
            SignalBuilder::new(
                SignalSource::Exif,
                Confidence::Low,
                "signal_exif_artist_hash",
            )
            .param("value", prefix)
            .detail("Artist", &value)
            .build()
        }
        ExifHit::NoCameraTags => {
            SignalBuilder::new(SignalSource::Exif, Confidence::Low, "signal_exif_no_camera")
                .detail("camera_tags_present", "0")
                .build()
        }
    }
}

/// Dump all EXIF fields for the `info` subcommand.
pub fn dump_info(path: &Path) -> Result<Vec<(String, String)>> {
    let file = File::open(path)?;
    let exif = match Reader::new().read_from_container(&mut BufReader::new(file)) {
        Ok(e) => e,
        Err(_) => return Ok(vec![]),
    };

    let mut fields = Vec::new();
    for field in exif.fields() {
        fields.push((format!("{}", field.tag), field.display_value().to_string()));
    }
    Ok(fields)
}
