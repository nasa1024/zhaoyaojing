use anyhow::Result;
use std::fs::File;
use std::io::Read;
use std::path::Path;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::aigc_core::MediaKind;
use crate::metadata_core::{self, XmpHit};

const MAX_XMP_SCAN_BYTES: u64 = metadata_core::MAX_XMP_SCAN_BYTES as u64;

fn read_bounded_prefix_from_reader<R: Read>(reader: R, capacity_hint: usize) -> Result<Vec<u8>> {
    let mut buf = Vec::with_capacity(capacity_hint);
    reader.take(MAX_XMP_SCAN_BYTES).read_to_end(&mut buf)?;
    Ok(buf)
}

fn read_bounded_prefix(path: &Path) -> Result<Vec<u8>> {
    let file = File::open(path)?;
    let cap = file
        .metadata()
        .map(|m| m.len().min(MAX_XMP_SCAN_BYTES) as usize)
        .unwrap_or(0);
    read_bounded_prefix_from_reader(file, cap)
}

/// Detect AI signals from an already-extracted XMP XML packet.
pub(crate) fn detect_xml(xml: &str, media_kind: MediaKind) -> Vec<Signal> {
    metadata_core::detect_xmp_xml(xml, media_kind)
        .into_iter()
        .map(signal_from_hit)
        .collect()
}

/// Detect AI signals from XMP/IPTC metadata embedded in the file.
pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let search_data = read_bounded_prefix(path)?;
    Ok(metadata_core::detect_xmp(&search_data)
        .into_iter()
        .map(signal_from_hit)
        .collect())
}

fn signal_from_hit(hit: XmpHit) -> Signal {
    let evidence = hit.evidence();
    let signal = |key| SignalBuilder::new(SignalSource::Xmp, Confidence::Medium, key);
    let builder = match hit {
        XmpHit::AigcLabel {
            value,
            produce_id,
            attribution,
        } => {
            let builder = signal("signal_xmp_aigc_label")
                .tool_opt(attribution.tool.map(str::to_string))
                .detail("TC260 AIGC", value);
            match produce_id {
                Some(id) => builder.detail("ProduceID", id),
                None => builder,
            }
        }
        XmpHit::DigitalSourceType { source_type, value } => {
            signal("signal_xmp_digital_source_type")
                .param("value", source_type)
                .detail("DigitalSourceType", value)
        }
        XmpHit::AiSystemUsed { value, tool } => signal("signal_xmp_ai_system_used")
            .param("value", &value)
            .tool_opt(tool)
            .detail("AISystemUsed", value),
        XmpHit::AiPromptInformation { value } => {
            signal("signal_xmp_ai_prompt").detail("AIPromptInformation", value)
        }
        XmpHit::CreatorTool { value, tool } => signal("signal_xmp_creator_tool")
            .param("value", &value)
            .tool(tool)
            .detail("CreatorTool", value),
        XmpHit::Credit { value, tool } => signal("signal_xmp_credit")
            .param("value", &value)
            .tool(tool)
            .detail("Credit", value),
    };
    builder.evidence(evidence).build()
}

/// Dump all XMP properties for the `info` subcommand.
pub fn dump_info(path: &Path) -> Result<Vec<(String, String)>> {
    let search_data = read_bounded_prefix(path)?;
    Ok(metadata_core::dump_xmp_properties(&search_data))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    struct CountingReader<R> {
        inner: R,
        bytes_read: u64,
    }

    impl<R: Read> Read for CountingReader<R> {
        fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
            let n = self.inner.read(buf)?;
            self.bytes_read += n as u64;
            Ok(n)
        }
    }

    #[test]
    fn test_read_bounded_prefix_caps_at_10_mib() {
        let data = vec![0u8; 12 * 1_048_576];
        let mut reader = CountingReader {
            inner: Cursor::new(data),
            bytes_read: 0,
        };
        let buf = read_bounded_prefix_from_reader(&mut reader, 0).unwrap();
        assert_eq!(buf.len() as u64, MAX_XMP_SCAN_BYTES);
        assert_eq!(reader.bytes_read, MAX_XMP_SCAN_BYTES);
    }

    #[test]
    fn test_detect_and_dump_info_on_large_file_with_header_xmp() {
        let mut data = Vec::with_capacity(11 * 1_048_576);
        data.extend_from_slice(
            b"<x:xmpmeta><rdf:RDF><xmp:CreatorTool>Midjourney</xmp:CreatorTool></rdf:RDF></x:xmpmeta>",
        );
        data.resize(11 * 1_048_576, 0);

        let tmp = tempfile::NamedTempFile::new().unwrap();
        std::fs::write(tmp.path(), &data).unwrap();

        let signals = detect(tmp.path()).unwrap();
        assert_eq!(signals.len(), 1);
        assert_eq!(signals[0].tool.as_deref(), Some("midjourney"));

        let info = dump_info(tmp.path()).unwrap();
        assert!(info
            .iter()
            .any(|(k, v)| k == "CreatorTool" && v == "Midjourney"));
    }
}
