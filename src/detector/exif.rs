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
    let evidence = hit.evidence();
    let signal = |confidence, key| SignalBuilder::new(SignalSource::Exif, confidence, key);
    let builder = match hit {
        ExifHit::Software { value, tool } => signal(Confidence::Low, "signal_exif_software")
            .param("value", &value)
            .tool(tool)
            .detail("Software", value),
        ExifHit::MakeOrModel { tag, value, tool } => {
            signal(Confidence::Low, "signal_exif_tag_value")
                .param("tag", &tag)
                .param("value", &value)
                .tool(tool)
                .detail(tag, value)
        }
        ExifHit::TextReferencesAi { tag, value, tool } => {
            signal(Confidence::Low, "signal_exif_tag_references_ai")
                .param("tag", &tag)
                .tool(tool)
                .detail(tag, value)
        }
        ExifHit::AigcLabel {
            tag,
            value,
            attribution,
        } => signal(Confidence::Medium, "signal_exif_aigc_label")
            .param("tag", &tag)
            .tool_opt(attribution.tool.map(str::to_string))
            .detail(tag, value),
        ExifHit::ArtistHash { value } => signal(Confidence::Low, "signal_exif_artist_hash")
            .param("value", &value[..value.len().min(16)])
            .detail("Artist", &value),
        ExifHit::NoCameraTags => {
            signal(Confidence::Low, "signal_exif_no_camera").detail("camera_tags_present", "0")
        }
    };
    builder.evidence(evidence).build()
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
