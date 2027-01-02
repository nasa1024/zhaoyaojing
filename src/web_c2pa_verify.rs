#![cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]

use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum ProvenanceState {
    Trusted,
    Valid,
    Invalid,
    Unsigned,
}

pub(crate) fn provenance_state_str(state: ProvenanceState) -> &'static str {
    match state {
        ProvenanceState::Trusted => "trusted",
        ProvenanceState::Valid => "valid",
        ProvenanceState::Invalid => "invalid",
        ProvenanceState::Unsigned => "unsigned",
    }
}

#[derive(Serialize, Clone, Default)]
pub(crate) struct ValidationIssue {
    pub code: String,
    pub url: Option<String>,
    pub explanation: Option<String>,
}

#[derive(Serialize, Clone, Default)]
pub(crate) struct ProvenanceManifest {
    pub title: Option<String>,
    pub format: Option<String>,
    pub claim_generator: Option<String>,
    pub digital_source_type: Option<String>,
    /// Model or backend version the active manifest declares.
    pub model: Option<String>,
    pub assertions: Vec<String>,
}

#[derive(Serialize, Clone)]
pub(crate) struct Provenance {
    pub state: String,
    pub manifest: Option<ProvenanceManifest>,
    pub validation_status: Vec<ValidationIssue>,
    pub raw_json: Option<String>,
}

impl Default for Provenance {
    fn default() -> Self {
        Provenance {
            state: provenance_state_str(ProvenanceState::Unsigned).to_string(),
            manifest: None,
            validation_status: Vec::new(),
            raw_json: None,
        }
    }
}

/// Classify a `Reader::from_context(...).with_stream(...)` error into a provenance state.
///
/// `JumbfNotFound` / `UnsupportedType` mean there simply is no readable C2PA data
/// in the asset — that is "unsigned" (evidence state C), not a failure. Any other
/// error means C2PA data *was* present but could not be parsed/decoded (corrupt,
/// truncated, or malformed manifest) — we surface that as an invalid provenance
/// claim (evidence state D) rather than silently downgrading it to "unsigned".
#[cfg(any(target_arch = "wasm32", test))]
fn state_for_reader_error(err: &c2pa::Error) -> ProvenanceState {
    use c2pa::Error;
    match err {
        Error::JumbfNotFound | Error::UnsupportedType => ProvenanceState::Unsigned,
        _ => ProvenanceState::Invalid,
    }
}

/// Read the C2PA data of a file once, for both the provenance panel and the AI
/// signals, using the default bundled C2PA Trust List.
#[cfg(target_arch = "wasm32")]
pub(crate) fn read(bytes: &[u8], mime: &str) -> (Provenance, Vec<crate::c2pa_core::C2paHit>) {
    let context = crate::c2pa_trust::default_context().unwrap_or_else(|_| c2pa::Context::new());
    read_with_context(bytes, mime, context)
}

/// Read the C2PA data of a file using an explicit `c2pa::Context`.
#[cfg(any(target_arch = "wasm32", test))]
pub(crate) fn read_with_context(
    bytes: &[u8],
    mime: &str,
    context: c2pa::Context,
) -> (Provenance, Vec<crate::c2pa_core::C2paHit>) {
    use crate::c2pa_core;
    use c2pa::{Reader, ValidationState};
    use std::io::Cursor;

    let reader = match Reader::from_context(context).with_stream(mime, Cursor::new(bytes)) {
        Ok(reader) => reader,
        Err(e) => match state_for_reader_error(&e) {
            // No C2PA data present / unsupported for C2PA reading => unsigned.
            ProvenanceState::Unsigned => return Default::default(),
            // C2PA data present but unparseable => invalid provenance claim (state D).
            _ => {
                let provenance = Provenance {
                    state: provenance_state_str(ProvenanceState::Invalid).to_string(),
                    manifest: None,
                    validation_status: vec![ValidationIssue {
                        code: "manifest.parseError".to_string(),
                        url: None,
                        explanation: Some(format!(
                            "C2PA data present but could not be parsed: {e}"
                        )),
                    }],
                    raw_json: None,
                };
                return (provenance, Vec::new());
            }
        },
    };

    let state = match reader.validation_state() {
        ValidationState::Trusted => ProvenanceState::Trusted,
        ValidationState::Valid => ProvenanceState::Valid,
        ValidationState::Invalid => ProvenanceState::Invalid,
    };

    let mut validation_status = Vec::new();
    if let Some(statuses) = reader.validation_status() {
        for s in statuses {
            validation_status.push(ValidationIssue {
                code: s.code().to_string(),
                url: s.url().map(|u| u.to_string()),
                explanation: s.explanation().map(|e| e.to_string()),
            });
        }
    }

    // Capture raw JSON once before borrowing active_manifest
    let raw_json = reader.json();
    let digital_source_type_value = extract_digital_source_type(&raw_json);
    let hits = c2pa_core::detect(&raw_json, c2pa_core::validation_label(&reader));

    // Extract manifest info from active_manifest
    let manifest = reader.active_manifest().map(|m| {
        // claim_generator() and format() return Option<&str> in c2pa 0.77 and 0.82.
        // Version 2 claims only fill claim_generator_info.
        let claim_generator = m.claim_generator().map(|s| s.to_string()).or_else(|| {
            let info = m.claim_generator_info.as_ref()?.first()?;
            Some(info.name.clone())
        });

        // Collect assertion labels
        let assertion_labels: Vec<String> = m
            .assertions()
            .iter()
            .map(|a| a.label().to_string())
            .collect();

        ProvenanceManifest {
            title: m.title().map(|t| t.to_string()),
            format: m.format().map(|f| f.to_string()),
            claim_generator,
            digital_source_type: digital_source_type_value.clone(),
            model: hits.iter().find_map(|hit| hit.evidence.model.clone()),
            assertions: assertion_labels,
        }
    });

    let provenance = Provenance {
        state: provenance_state_str(state).to_string(),
        manifest,
        validation_status,
        raw_json: Some(raw_json),
    };
    (provenance, hits)
}

/// The `digitalSourceType` value (an IPTC URL or bare token) of a manifest store. A store can
/// hold several, e.g. a camera capture that was then edited with AI, in no fixed order. The first
/// one that points to AI wins; otherwise the first one is returned.
pub(crate) fn extract_digital_source_type(store_json: &str) -> Option<String> {
    let values: Vec<&str> = store_json
        .split("\"digitalSourceType\"")
        .skip(1)
        .filter_map(|rest| {
            let value = rest
                .trim_start_matches(|c: char| c.is_whitespace() || c == ':')
                .strip_prefix('"')?;
            value.split('"').next().filter(|value| !value.is_empty())
        })
        .collect();
    values
        .iter()
        .find(|value| crate::c2pa_core::ai_source_type(value).is_some())
        .or(values.first())
        .map(|value| value.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[cfg(target_arch = "wasm32")]
    use wasm_bindgen_test::*;

    #[cfg_attr(target_arch = "wasm32", wasm_bindgen_test)]
    #[cfg_attr(not(target_arch = "wasm32"), test)]
    fn maps_validation_states_to_stable_strings() {
        assert_eq!(provenance_state_str(ProvenanceState::Trusted), "trusted");
        assert_eq!(provenance_state_str(ProvenanceState::Valid), "valid");
        assert_eq!(provenance_state_str(ProvenanceState::Invalid), "invalid");
        assert_eq!(provenance_state_str(ProvenanceState::Unsigned), "unsigned");
    }

    #[cfg_attr(target_arch = "wasm32", wasm_bindgen_test)]
    #[cfg_attr(not(target_arch = "wasm32"), test)]
    fn provenance_default_is_unsigned_empty() {
        let p = Provenance::default();
        assert_eq!(p.state, "unsigned");
        assert!(p.manifest.is_none());
        assert!(p.validation_status.is_empty());
    }

    #[cfg_attr(target_arch = "wasm32", wasm_bindgen_test)]
    #[cfg_attr(not(target_arch = "wasm32"), test)]
    fn extract_digital_source_type_finds_iptc_url() {
        let json = r#"{"assertions":[{"label":"c2pa.actions","data":{"actions":[{"action":"c2pa.created","digitalSourceType":"http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"}]}}]}"#;
        let result = extract_digital_source_type(json);
        assert!(result.is_some(), "expected Some but got None");
        let val = result.unwrap();
        assert!(
            val.contains("trainedAlgorithmicMedia"),
            "value='{}' missing trainedAlgorithmicMedia",
            val
        );
    }

    #[cfg_attr(target_arch = "wasm32", wasm_bindgen_test)]
    #[cfg_attr(not(target_arch = "wasm32"), test)]
    fn extract_digital_source_type_returns_none_when_absent() {
        let json = r#"{"assertions":[{"label":"c2pa.actions","data":{"actions":[{"action":"c2pa.created"}]}}]}"#;
        assert_eq!(extract_digital_source_type(json), None);
    }

    #[cfg_attr(target_arch = "wasm32", wasm_bindgen_test)]
    #[cfg_attr(not(target_arch = "wasm32"), test)]
    fn extract_digital_source_type_prefers_the_ai_value() {
        let store = |types: [&str; 2]| {
            types
                .map(|t| format!(r#"{{"digitalSourceType": "http://cv.iptc.org/newscodes/digitalsourcetype/{t}"}}"#))
                .join(",")
        };
        let value = extract_digital_source_type(&store([
            "digitalCapture",
            "compositeWithTrainedAlgorithmicMedia",
        ]));
        assert!(value
            .unwrap()
            .ends_with("/compositeWithTrainedAlgorithmicMedia"));

        let value = extract_digital_source_type(&store(["digitalCapture", "screenCapture"]));
        assert!(value.unwrap().ends_with("/digitalCapture"));
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn trusted_anchor_resolves_trusted_and_self_signed_resolves_valid_untrusted() {
        use crate::c2pa_trust::{self, test_support, C2paTrustOptions};

        let signed_png = test_support::sign_test_ai_png();

        // 1. Without the test root CA in trust anchors, a valid self-signed manifest
        // resolves to provenance state "valid" and hit validation "valid_untrusted".
        let default_ctx = c2pa_trust::default_context().expect("default context");
        let (untrusted_prov, untrusted_hits) =
            read_with_context(&signed_png, "image/png", default_ctx);
        assert_eq!(untrusted_prov.state, "valid");
        assert!(
            untrusted_prov
                .validation_status
                .iter()
                .any(|issue| issue.code == "signingCredential.untrusted"),
            "expected signingCredential.untrusted in validation_status"
        );
        assert!(!untrusted_hits.is_empty());
        assert!(untrusted_hits.iter().all(|hit| {
            hit.details
                .iter()
                .any(|(k, v)| k == "c2pa_validation" && v == "valid_untrusted")
        }));

        // 2. With the test root CA added to user_anchors, the same manifest resolves to "trusted".
        let trusted_ctx = c2pa_trust::build_context(&C2paTrustOptions {
            user_anchors_pem: Some(test_support::TEST_ROOT_CA_PEM.to_string()),
            ..Default::default()
        })
        .expect("trusted context");
        let (trusted_prov, trusted_hits) = read_with_context(&signed_png, "image/png", trusted_ctx);
        assert_eq!(trusted_prov.state, "trusted");
        assert!(!trusted_hits.is_empty());
        assert!(trusted_hits.iter().all(|hit| {
            hit.details
                .iter()
                .any(|(k, v)| k == "c2pa_validation" && v == "trusted")
        }));
    }

    // The error-classification helper only exists on the wasm target (it depends on
    // c2pa::Error from the wasm-target c2pa dependency).
    #[cfg(target_arch = "wasm32")]
    #[wasm_bindgen_test]
    fn read_error_absent_manifest_is_unsigned() {
        use c2pa::Error;
        assert_eq!(
            state_for_reader_error(&Error::JumbfNotFound),
            ProvenanceState::Unsigned
        );
        assert_eq!(
            state_for_reader_error(&Error::UnsupportedType),
            ProvenanceState::Unsigned
        );
    }

    #[cfg(target_arch = "wasm32")]
    #[wasm_bindgen_test]
    fn read_error_corrupt_manifest_is_invalid() {
        use c2pa::Error;
        // C2PA data present but a JUMBF box is missing/broken => invalid (state D),
        // distinct from "no manifest at all".
        assert_eq!(
            state_for_reader_error(&Error::JumbfBoxNotFound),
            ProvenanceState::Invalid
        );
    }
}
