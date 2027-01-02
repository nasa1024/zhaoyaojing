use anyhow::Result;
use c2pa::{Error, Reader};
use std::fs::File;
use std::path::Path;

use super::{Signal, SignalBuilder, SignalSource};
use crate::c2pa_core::{self, C2paHit, C2paHitKind};
use crate::c2pa_trust::{self, C2paTrustOptions};

/// Detect AI signals from C2PA manifests using the default bundled C2PA Trust List.
pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    detect_with_trust(path, &C2paTrustOptions::default())
}

/// Detect AI signals from C2PA manifests with explicit trust-anchor options.
pub fn detect_with_trust(path: &Path, trust: &C2paTrustOptions) -> Result<Vec<Signal>> {
    let Some(reader) = open_reader(path, trust)? else {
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
fn open_reader(path: &Path, trust: &C2paTrustOptions) -> Result<Option<Reader>> {
    let mut reader = Err(Error::UnsupportedType);
    if let Some(kind) = infer::get_from_path(path)? {
        let context = c2pa_trust::build_context(trust)?;
        reader = Reader::from_context(context).with_stream(kind.mime_type(), File::open(path)?);
    }
    let try_path = match &reader {
        Err(Error::UnsupportedType) => true,
        Err(Error::JumbfNotFound) => path.with_extension("c2pa").exists(),
        _ => false,
    };
    if try_path {
        let context = c2pa_trust::build_context(trust)?;
        reader = Reader::from_context(context).with_file(path);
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

    #[test]
    fn signed_manifest_distinguishes_trusted_anchor_from_untrusted_signer() {
        use crate::c2pa_trust::test_support;

        let signed_png = test_support::sign_test_ai_png();
        let mut file = Builder::new().suffix(".png").tempfile().unwrap();
        file.write_all(&signed_png).unwrap();

        let validation_of = |signals: &[Signal]| -> Vec<String> {
            signals
                .iter()
                .flat_map(|s| s.details.iter())
                .filter(|(k, _)| k == "c2pa_validation")
                .map(|(_, v)| v.clone())
                .collect()
        };

        // 1. Default bundled trust list: test self-signed cert is valid_untrusted.
        let untrusted = detect(file.path()).expect("detect untrusted");
        let untrusted_vals = validation_of(&untrusted);
        assert!(!untrusted_vals.is_empty());
        assert!(
            untrusted_vals.iter().all(|v| v == "valid_untrusted"),
            "expected valid_untrusted, got {untrusted_vals:?}"
        );

        // 2. Custom trust anchor: test root CA promotes the signer to trusted.
        let trusted = detect_with_trust(
            file.path(),
            &C2paTrustOptions {
                user_anchors_pem: Some(test_support::TEST_ROOT_CA_PEM.to_string()),
                ..Default::default()
            },
        )
        .expect("detect trusted");
        let trusted_vals = validation_of(&trusted);
        assert!(!trusted_vals.is_empty());
        assert!(
            trusted_vals.iter().all(|v| v == "trusted"),
            "expected trusted, got {trusted_vals:?}"
        );

        // 3. Explicit allowed list: leaf certificate promotes the signer to trusted.
        let allowed = detect_with_trust(
            file.path(),
            &C2paTrustOptions {
                allowed_list_pem: Some(test_support::TEST_LEAF_CERT_PEM.to_string()),
                ..Default::default()
            },
        )
        .expect("detect allowed");
        let allowed_vals = validation_of(&allowed);
        assert!(!allowed_vals.is_empty());
        assert!(
            allowed_vals.iter().all(|v| v == "trusted"),
            "expected trusted via allowed_list, got {allowed_vals:?}"
        );

        // 4. Disabled trust check: reports valid without untrusted failure.
        let no_trust = detect_with_trust(
            file.path(),
            &C2paTrustOptions {
                use_bundled_anchors: false,
                verify_trust: false,
                ..Default::default()
            },
        )
        .expect("detect no trust");
        let no_trust_vals = validation_of(&no_trust);
        assert!(!no_trust_vals.is_empty());
        assert!(
            no_trust_vals.iter().all(|v| v == "valid"),
            "expected valid when trust check is disabled, got {no_trust_vals:?}"
        );
    }
}
