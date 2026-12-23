use anyhow::Result;
use std::fs;
use std::path::Path;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::metadata_core::{self, XmpHit};

/// Detect AI signals from XMP/IPTC metadata embedded in the file.
pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let data = fs::read(path)?;
    Ok(metadata_core::detect_xmp(&data)
        .into_iter()
        .map(signal_from_hit)
        .collect())
}

fn signal_from_hit(hit: XmpHit) -> Signal {
    match hit {
        XmpHit::DigitalSourceType { source_type, value } => SignalBuilder::new(
            SignalSource::Xmp,
            Confidence::Medium,
            "signal_xmp_digital_source_type",
        )
        .param("value", source_type)
        .detail("DigitalSourceType", value)
        .build(),
        XmpHit::AiSystemUsed { value, tool } => SignalBuilder::new(
            SignalSource::Xmp,
            Confidence::Medium,
            "signal_xmp_ai_system_used",
        )
        .param("value", &value)
        .tool_opt(tool)
        .detail("AISystemUsed", value)
        .build(),
        XmpHit::AiPromptInformation { value } => SignalBuilder::new(
            SignalSource::Xmp,
            Confidence::Medium,
            "signal_xmp_ai_prompt",
        )
        .detail("AIPromptInformation", value)
        .build(),
        XmpHit::CreatorTool { value, tool } => SignalBuilder::new(
            SignalSource::Xmp,
            Confidence::Medium,
            "signal_xmp_creator_tool",
        )
        .param("value", &value)
        .tool(tool)
        .detail("CreatorTool", value)
        .build(),
        XmpHit::Credit { value, tool } => {
            SignalBuilder::new(SignalSource::Xmp, Confidence::Medium, "signal_xmp_credit")
                .param("value", &value)
                .tool(tool)
                .detail("Credit", value)
                .build()
        }
    }
}

/// Dump all XMP properties for the `info` subcommand.
pub fn dump_info(path: &Path) -> Result<Vec<(String, String)>> {
    let data = fs::read(path)?;
    Ok(metadata_core::dump_xmp_properties(&data))
}
