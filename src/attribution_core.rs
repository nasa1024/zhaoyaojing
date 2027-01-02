//! Attribution and evidence types shared by the native CLI and the browser engine.
//!
//! An attribution is what the file itself declares about its origin. It never
//! comes from the file name or from pixel and audio statistics.

use serde::Serialize;

/// How fine-grained an attribution is, from most to least specific.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AttributionScope {
    /// A specific model ID (e.g. `doubao-seedream-5-0`, `gpt-image-2`).
    ModelId,
    /// A backend / software version (e.g. Luma `Uni-1.1`, Ideogram `V_4_0`).
    Backend,
    /// A model series (e.g. `FLUX.2`).
    Series,
    /// A vendor, or a producer code shared by a group of products.
    Provider,
    /// A generic "AI generated" declaration without vendor information.
    AiOnly,
}

impl AttributionScope {
    #[cfg_attr(target_arch = "wasm32", allow(dead_code))]
    pub fn as_str(&self) -> &'static str {
        match self {
            AttributionScope::ModelId => "model_id",
            AttributionScope::Backend => "backend",
            AttributionScope::Series => "series",
            AttributionScope::Provider => "provider",
            AttributionScope::AiOnly => "ai_only",
        }
    }
}

/// Whether a signal is a structured declaration embedded in the file or a
/// statistical / visual heuristic.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EvidenceKind {
    /// Structured metadata (C2PA, XMP, EXIF, MP4 tags, AIGC labels, ...).
    Declaration,
    /// Pixel statistics, corner badges, spectral analysis, file names, ...
    Heuristic,
}

/// Strongest kind of evidence found for a file.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EvidenceLevel {
    /// At least one structured AI declaration was found.
    Declared,
    /// Only heuristic signals were found (not a confirmed AI declaration).
    Heuristic,
    /// No signals.
    None,
}

/// File-level attribution summary: the finest-grained declared attribution.
#[derive(Debug, Clone, Serialize)]
pub struct Attribution {
    pub scope: AttributionScope,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    /// Product name of a known backend model ID, for display only.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub product_alias: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub evidence_field: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub raw_value: Option<String>,
    /// C2PA validation of the manifest this attribution came from:
    /// `invalid`, `expired`, `valid_untrusted`, `valid` or `trusted`. Absent when the
    /// attribution is not from C2PA. A `valid_untrusted` model is what the
    /// manifest declares, not a verified origin.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub c2pa_validation: Option<String>,
}

/// Detail keys that `summarize` copies into the file-level attribution.
pub(crate) const DETAIL_C2PA_VALIDATION: &str = "c2pa_validation";
pub(crate) const DETAIL_PRODUCT_ALIAS: &str = "known_product_alias";

/// What a detector hit proves, filled in by the shared detector cores so that
/// both engines report the same scope, field and raw value.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Evidence {
    pub kind: EvidenceKind,
    pub scope: Option<AttributionScope>,
    pub model: Option<String>,
    pub field: Option<String>,
    pub raw_value: Option<String>,
}

impl Evidence {
    /// A structured declaration that supports an attribution.
    pub(crate) fn declared(
        scope: AttributionScope,
        field: impl Into<String>,
        raw_value: impl Into<String>,
    ) -> Self {
        Self {
            kind: EvidenceKind::Declaration,
            scope: Some(scope),
            model: None,
            field: Some(field.into()),
            raw_value: Some(raw_value.into()),
        }
    }

    /// A structured declaration that is too vague to attribute the file.
    pub(crate) fn unattributed() -> Self {
        Self {
            kind: EvidenceKind::Declaration,
            scope: None,
            model: None,
            field: None,
            raw_value: None,
        }
    }

    pub(crate) fn heuristic() -> Self {
        Self {
            kind: EvidenceKind::Heuristic,
            ..Self::unattributed()
        }
    }
}

/// The parts of an engine's signal type that the file-level summary needs.
pub(crate) struct SignalView<'a> {
    pub kind: EvidenceKind,
    pub scope: Option<AttributionScope>,
    pub tool: Option<&'a str>,
    pub model: Option<&'a str>,
    pub field: Option<&'a str>,
    pub raw_value: Option<&'a str>,
    pub validation: Option<&'a str>,
    pub product_alias: Option<&'a str>,
}

impl<'a> SignalView<'a> {
    pub(crate) fn from_parts<'d>(
        kind: EvidenceKind,
        scope: Option<AttributionScope>,
        tool: Option<&'a str>,
        model: Option<&'a str>,
        field: Option<&'a str>,
        raw_value: Option<&'a str>,
        details: impl Iterator<Item = (&'d str, &'a str)>,
    ) -> Self {
        let mut validation = None;
        let mut product_alias = None;
        for (key, value) in details {
            if validation.is_none() && key == DETAIL_C2PA_VALIDATION {
                validation = Some(value);
            } else if product_alias.is_none() && key == DETAIL_PRODUCT_ALIAS {
                product_alias = Some(value);
            }
            if validation.is_some() && product_alias.is_some() {
                break;
            }
        }
        Self {
            kind,
            scope,
            tool,
            model,
            field,
            raw_value,
            validation,
            product_alias,
        }
    }
}

/// Evidence level of a file and its finest declared attribution. Heuristic
/// signals never produce an attribution. Ties keep the first signal, so pass
/// them in detector priority order.
pub(crate) fn summarize<'a>(
    signals: impl Iterator<Item = SignalView<'a>>,
) -> (EvidenceLevel, Option<Attribution>) {
    let mut level = EvidenceLevel::None;
    let mut best: Option<(AttributionScope, SignalView<'a>)> = None;
    for signal in signals {
        if signal.kind == EvidenceKind::Heuristic {
            if level == EvidenceLevel::None {
                level = EvidenceLevel::Heuristic;
            }
            continue;
        }
        level = EvidenceLevel::Declared;
        let Some(scope) = signal.scope else { continue };
        if best.as_ref().is_none_or(|(current, _)| scope < *current) {
            best = Some((scope, signal));
        }
    }
    let attribution = best.map(|(scope, signal)| Attribution {
        scope,
        tool: signal.tool.map(str::to_string),
        model: signal.model.map(str::to_string),
        product_alias: signal.product_alias.map(str::to_string),
        evidence_field: signal.field.map(str::to_string),
        raw_value: signal.raw_value.map(str::to_string),
        c2pa_validation: signal.validation.map(str::to_string),
    });
    (level, attribution)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn declared(scope: AttributionScope, validation: Option<&'static str>) -> SignalView<'static> {
        SignalView {
            kind: EvidenceKind::Declaration,
            scope: Some(scope),
            tool: Some("t"),
            model: Some("m"),
            field: Some("f"),
            raw_value: Some("r"),
            validation,
            product_alias: None,
        }
    }

    #[test]
    fn validation_follows_the_selected_signal() {
        // The finer C2PA model wins over a coarser EXIF provider and brings
        // its own validation state.
        let (level, attribution) = summarize(
            [
                declared(AttributionScope::Provider, None),
                declared(AttributionScope::ModelId, Some("valid_untrusted")),
            ]
            .into_iter(),
        );
        let attribution = attribution.unwrap();
        assert_eq!(level, EvidenceLevel::Declared);
        assert_eq!(attribution.scope, AttributionScope::ModelId);
        assert_eq!(
            attribution.c2pa_validation.as_deref(),
            Some("valid_untrusted")
        );
    }

    #[test]
    fn ties_keep_the_first_signal_and_omit_missing_validation() {
        let (_, attribution) = summarize(
            [
                declared(AttributionScope::Provider, None),
                declared(AttributionScope::Provider, Some("trusted")),
            ]
            .into_iter(),
        );
        let json = serde_json::to_value(attribution.unwrap()).unwrap();
        assert!(json.get("c2pa_validation").is_none());
    }

    #[test]
    fn heuristics_never_attribute() {
        let heuristic = || SignalView {
            kind: EvidenceKind::Heuristic,
            ..declared(AttributionScope::ModelId, None)
        };
        let (level, attribution) = summarize([heuristic()].into_iter());
        assert_eq!(level, EvidenceLevel::Heuristic);
        assert!(attribution.is_none());

        let unattributed = SignalView {
            scope: None,
            ..declared(AttributionScope::ModelId, None)
        };
        let (level, attribution) = summarize([heuristic(), unattributed].into_iter());
        assert_eq!(level, EvidenceLevel::Declared);
        assert!(attribution.is_none());

        assert_eq!(summarize(std::iter::empty()).0, EvidenceLevel::None);
    }
}
