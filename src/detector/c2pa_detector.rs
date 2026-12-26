use anyhow::Result;
use c2pa::{Context, Error, Reader};
use std::fs::File;
use std::path::Path;

use super::{Signal, SignalBuilder, SignalSource};
use crate::c2pa_core::{self, C2paHit, C2paHitKind};

/// Detect AI signals from C2PA manifests.
pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let Some(reader) = open_reader(path)? else {
        return Ok(vec![]);
    };
    let store = reader.json();
    if std::env::var("AIC_DEBUG").is_ok() {
        eprintln!("  [debug] C2PA manifest store: {store}");
    }
    let validation = c2pa_core::validation_label(&reader);
    Ok(c2pa_core::detect(&store, validation)
        .into_iter()
        .map(signal_from_hit)
        .collect())
}

/// Open the manifest store of a file, or `None` when it has no C2PA data.
///
/// The format comes from the file content, so a JPEG saved as `.png` still has
/// its manifest read. The path-based reader is kept for formats that cannot be
/// sniffed (e.g. SVG) and for sidecar (`.c2pa`) manifests.
fn open_reader(path: &Path) -> Result<Option<Reader>> {
    let mut reader = Err(Error::UnsupportedType);
    if let Some(kind) = infer::get_from_path(path)? {
        reader =
            Reader::from_context(Context::new()).with_stream(kind.mime_type(), File::open(path)?);
    }
    let try_path = match &reader {
        Err(Error::UnsupportedType) => true,
        Err(Error::JumbfNotFound) => path.with_extension("c2pa").exists(),
        _ => false,
    };
    if try_path {
        reader = Reader::from_context(Context::new()).with_file(path);
    }
    match reader {
        Ok(reader) => Ok(Some(reader)),
        Err(Error::JumbfNotFound | Error::UnsupportedType | Error::ProvenanceMissing) => Ok(None),
        Err(error) => Err(error.into()),
    }
}

fn signal_from_hit(hit: C2paHit) -> Signal {
    let signal = |key| SignalBuilder::new(SignalSource::C2pa, hit.confidence.into(), key);
    let builder = match hit.kind {
        C2paHitKind::ClaimGenerator { value } => {
            signal("signal_c2pa_claim_generator").param("value", value)
        }
        C2paHitKind::ClaimGeneratorInfo { .. } => signal("signal_c2pa_claim_generator_info"),
        C2paHitKind::DigitalSourceType { description, .. } => {
            signal("signal_c2pa_digital_source_type").param("value", description)
        }
        C2paHitKind::ModelDeclared { scope, value } => signal("signal_c2pa_model_declared")
            .param("scope", scope.as_str())
            .param("value", value),
    };
    builder
        .tool_opt(hit.tool)
        .details(hit.details)
        .evidence(hit.evidence)
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::Builder;

    #[test]
    fn non_c2pa_png_returns_empty_signals() {
        let file = Builder::new().suffix(".png").tempfile().unwrap();
        let img = image::RgbaImage::new(2, 2);
        img.save(file.path()).unwrap();

        let signals = detect(file.path()).expect("non-C2PA PNG should not error");
        assert!(signals.is_empty(), "expected no signals, got {signals:?}");
    }

    #[test]
    fn unsupported_file_type_returns_empty_signals() {
        let mut file = Builder::new().suffix(".txt").tempfile().unwrap();
        file.write_all(b"plain text without c2pa").unwrap();

        let signals = detect(file.path()).expect("unsupported file type should not error");
        assert!(signals.is_empty(), "expected no signals, got {signals:?}");
    }

    #[test]
    fn missing_file_propagates_error() {
        let dir = tempfile::tempdir().unwrap();
        let missing = dir.path().join("does_not_exist.png");

        let result = detect(&missing);
        assert!(result.is_err(), "expected error for missing file");
    }
}
