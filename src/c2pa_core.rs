//! AI signals and model attribution read from a parsed C2PA manifest store.
//!
//! The native CLI and the browser engine link different c2pa versions, so this
//! works on the JSON form of the store (`Reader::json`), which both share.

use serde_json::Value;

use crate::attribution_core::{
    AttributionScope, Evidence, DETAIL_C2PA_VALIDATION, DETAIL_PRODUCT_ALIAS,
};
use crate::known_tools;
use crate::mp4_metadata_core::CoreConfidence;

/// IPTC digital source types that indicate AI generation.
pub(crate) const AI_SOURCE_TYPES: &[(&str, CoreConfidence, &str)] = &[
    (
        "trainedAlgorithmicMedia",
        CoreConfidence::High,
        "trainedAlgorithmicMedia (fully AI-generated)",
    ),
    (
        "compositeWithTrainedAlgorithmicMedia",
        CoreConfidence::High,
        "compositeWithTrainedAlgorithmicMedia (AI-edited)",
    ),
    (
        "compositeSynthetic",
        CoreConfidence::High,
        "compositeSynthetic (includes AI elements)",
    ),
    (
        "algorithmicMedia",
        CoreConfidence::Medium,
        "algorithmicMedia (algorithmic, not necessarily AI-trained)",
    ),
    (
        "dataDrivenMedia",
        CoreConfidence::Medium,
        "dataDrivenMedia (data-driven generation)",
    ),
    (
        "trainedAlgorithmicData",
        CoreConfidence::Medium,
        "trainedAlgorithmicData (AI-generated data)",
    ),
];

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum C2paHitKind {
    ClaimGenerator {
        value: String,
    },
    ClaimGeneratorInfo {
        value: String,
    },
    DigitalSourceType {
        source_type: &'static str,
        description: &'static str,
    },
    ModelDeclared {
        scope: AttributionScope,
        value: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct C2paHit {
    pub kind: C2paHitKind,
    pub confidence: CoreConfidence,
    pub tool: Option<String>,
    pub evidence: Evidence,
    pub details: Vec<(String, String)>,
}

/// Validation summary: `trusted`, `valid`, `valid_untrusted` (signer not on a
/// trust list), `expired` (intact, but the signing certificate has run out) or
/// `invalid`.
pub(crate) fn validation_label(reader: &c2pa::Reader) -> &'static str {
    let status = reader.validation_status().unwrap_or_default();
    let mut failures: Vec<&str> = status.iter().map(|s| s.code()).collect();
    let results = reader.validation_results();
    if let Some(active) = results.and_then(|results| results.active_manifest()) {
        failures.extend(active.failure().iter().map(|s| s.code()));
    }
    label_for(reader.validation_state(), &failures)
}

fn label_for(state: c2pa::ValidationState, failures: &[&str]) -> &'static str {
    const UNTRUSTED: &str = "signingCredential.untrusted";
    const EXPIRED: &str = "signingCredential.expired";
    // c2pa also checks the signature and the hashes when the certificate has
    // expired, so a changed file reports further failures.
    let only_expired = failures.contains(&EXPIRED)
        && failures
            .iter()
            .all(|code| [EXPIRED, UNTRUSTED].contains(code));
    match state {
        c2pa::ValidationState::Trusted => "trusted",
        c2pa::ValidationState::Invalid if only_expired => "expired",
        c2pa::ValidationState::Invalid => "invalid",
        _ if failures.contains(&UNTRUSTED) => "valid_untrusted",
        _ => "valid",
    }
}

/// Read AI signals from a manifest store. The active manifest comes first, then
/// its ingredients. Ingredient history does not describe the current asset, so
/// those hits carry no attribution scope.
pub(crate) fn detect(store_json: &str, validation: &str) -> Vec<C2paHit> {
    let store: Value = serde_json::from_str(store_json).unwrap_or_default();
    let Some(manifests) = store.get("manifests").and_then(Value::as_object) else {
        return Vec::new();
    };
    let active_label = str_at(&store, "active_manifest");
    let mut labels: Vec<&String> = manifests.keys().collect();
    labels.sort_by_key(|label| (Some(label.as_str()) != active_label, *label));

    let mut hits = Vec::new();
    for label in labels {
        let is_active = Some(label.as_str()) == active_label;
        for mut hit in manifest_hits(&manifests[label]) {
            hit.details
                .push((DETAIL_C2PA_VALIDATION.into(), validation.into()));
            if !is_active {
                hit.details.push(("manifest".into(), "ingredient".into()));
                hit.evidence.scope = None;
            }
            hits.push(hit);
        }
    }

    // A model is read from the active manifest only, and never from a manifest
    // whose signature or integrity checks fail. An expired certificate leaves
    // the declaration itself intact.
    if validation != "invalid" {
        if let Some(manifest) = active_label.and_then(|label| manifests.get(label)) {
            hits.extend(
                extract_model_attributions(manifest)
                    .into_iter()
                    .map(|attribution| attribution.into_hit(validation)),
            );
        }
    }
    hits
}

fn manifest_hits(manifest: &Value) -> Vec<C2paHit> {
    let source_types = source_type_hits(manifest);
    let declares_ai = !source_types.is_empty();
    let mut hits = Vec::new();

    if let Some(generator) = str_at(manifest, "claim_generator") {
        if let Some((tool, confidence)) = claim_tool(generator, generator, declares_ai) {
            hits.push(C2paHit {
                kind: C2paHitKind::ClaimGenerator {
                    value: generator.to_string(),
                },
                confidence,
                tool: Some(tool.to_string()),
                evidence: Evidence::declared(
                    AttributionScope::Provider,
                    "claim_generator",
                    generator,
                ),
                details: vec![("claim_generator".into(), generator.into())],
            });
        }
    }

    // Only the descriptive fields (name, version) are matched, not icons or
    // other nested data.
    for info in array_at(manifest, "claim_generator_info") {
        let name = str_at(info, "name").unwrap_or("");
        let text = format!("{name} {}", str_at(info, "version").unwrap_or(""));
        if let Some((tool, confidence)) = claim_tool(&text, name, declares_ai) {
            hits.push(C2paHit {
                kind: C2paHitKind::ClaimGeneratorInfo { value: name.into() },
                confidence,
                tool: Some(tool.to_string()),
                evidence: Evidence::declared(
                    AttributionScope::Provider,
                    "claim_generator_info.name",
                    name,
                ),
                details: vec![("claim_generator_info".into(), info.to_string())],
            });
        }
    }

    hits.extend(source_types);
    hits
}

/// AI tool named by a claim generator. Google signs Imagen and Gemini output
/// with a generic library name, and camera photos with a similar one, so
/// "Google" only counts when the same manifest declares an AI source type.
fn claim_tool(text: &str, name: &str, declares_ai: bool) -> Option<(&'static str, CoreConfidence)> {
    if let Some(tool) = known_tools::match_ai_tool(text) {
        Some((tool, CoreConfidence::High))
    } else if declares_ai && name.to_lowercase().contains("google") {
        Some(("google ai", CoreConfidence::Medium))
    } else {
        None
    }
}

/// Match an IPTC URL or bare token against the AI source types.
pub(crate) fn ai_source_type(
    value: &str,
) -> Option<&'static (&'static str, CoreConfidence, &'static str)> {
    let tail = value.trim().rsplit('/').next().unwrap_or(value);
    AI_SOURCE_TYPES
        .iter()
        .find(|(name, ..)| name.eq_ignore_ascii_case(tail))
}

/// One hit per action that declares an AI source type. Manifests that only
/// declare it elsewhere (IPTC assertions, vendor parameters) yield one hit.
fn source_type_hits(manifest: &Value) -> Vec<C2paHit> {
    let mut hits = Vec::new();
    for action in actions(manifest) {
        let Some(source) = str_at(action, "digitalSourceType").and_then(ai_source_type) else {
            continue;
        };
        let name = str_at(action, "action").unwrap_or("action");
        let mut details = vec![("action".to_string(), name.to_string())];
        let agent = action.get("softwareAgent").filter(|agent| !agent.is_null());
        let tool = agent
            .map(software_agent_text)
            .and_then(|text| known_tools::match_ai_tool(&text));
        details.push(("digitalSourceType".into(), source.2.into()));
        if let Some(agent) = agent {
            details.push(("softwareAgent".into(), agent.to_string()));
        }
        hits.push(source_type_hit(
            source,
            tool,
            &format!("{name}.digitalSourceType"),
            details,
        ));
    }
    if hits.is_empty() {
        for assertion in array_at(manifest, "assertions") {
            let Some((field, source)) = assertion.get("data").and_then(nested_source_type) else {
                continue;
            };
            let label = str_at(assertion, "label").unwrap_or("assertion");
            let details = vec![
                ("assertion".to_string(), label.to_string()),
                ("digitalSourceType".to_string(), source.2.to_string()),
            ];
            hits.push(source_type_hit(
                source,
                None,
                &format!("{label}.{field}"),
                details,
            ));
            break;
        }
    }
    hits
}

fn source_type_hit(
    source: &'static (&'static str, CoreConfidence, &'static str),
    tool: Option<&'static str>,
    field: &str,
    details: Vec<(String, String)>,
) -> C2paHit {
    let scope = if tool.is_some() {
        AttributionScope::Provider
    } else {
        AttributionScope::AiOnly
    };
    C2paHit {
        kind: C2paHitKind::DigitalSourceType {
            source_type: source.0,
            description: source.2,
        },
        confidence: source.1,
        tool: tool.map(str::to_string),
        evidence: Evidence::declared(scope, field, source.0),
        details,
    }
}

/// Find the first `*digitalSourceType` field with an AI value, e.g.
/// `Iptc4xmpExt:DigitalSourceType` or `com.adobe.digitalSourceType`.
fn nested_source_type(
    data: &Value,
) -> Option<(
    String,
    &'static (&'static str, CoreConfidence, &'static str),
)> {
    match data {
        Value::Object(object) => object.iter().find_map(|(key, value)| {
            let source = value
                .as_str()
                .filter(|_| key.to_ascii_lowercase().ends_with("digitalsourcetype"))
                .and_then(ai_source_type);
            match source {
                Some(source) => Some((key.clone(), source)),
                None => nested_source_type(value),
            }
        }),
        Value::Array(items) => items.iter().find_map(nested_source_type),
        _ => None,
    }
}

fn str_at<'a>(value: &'a Value, key: &str) -> Option<&'a str> {
    value
        .get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
}

fn array_at<'a>(value: &'a Value, key: &str) -> &'a [Value] {
    value
        .get(key)
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or_default()
}

/// Data of every assertion with this label, whatever its version (`.v2`) or
/// instance suffix (`__1`).
fn assertion_data<'a>(manifest: &'a Value, label: &str) -> Vec<&'a Value> {
    array_at(manifest, "assertions")
        .iter()
        .filter(|assertion| {
            str_at(assertion, "label")
                .and_then(|found| found.strip_prefix(label))
                .is_some_and(|rest| {
                    rest.is_empty() || rest.starts_with(".v") || rest.starts_with("__")
                })
        })
        .filter_map(|assertion| assertion.get("data"))
        .collect()
}

/// Actions of a manifest. A `c2pa.actions.v2` assertion supersedes v1.
fn actions(manifest: &Value) -> Vec<&Value> {
    ["c2pa.actions.v2", "c2pa.actions"]
        .iter()
        .map(|label| {
            assertion_data(manifest, label)
                .into_iter()
                .flat_map(|data| array_at(data, "actions"))
                .collect::<Vec<_>>()
        })
        .find(|actions| !actions.is_empty())
        .unwrap_or_default()
}

/// Software agent name and version. The agent is a string in v1 actions and an
/// object in v2.
fn software_agent(agent: &Value) -> (Option<&str>, Option<&str>) {
    match agent {
        Value::String(name) => (Some(name.trim()).filter(|name| !name.is_empty()), None),
        _ => (str_at(agent, "name"), str_at(agent, "version")),
    }
}

fn software_agent_text(agent: &Value) -> String {
    let (name, version) = software_agent(agent);
    format!("{} {}", name.unwrap_or(""), version.unwrap_or(""))
}

/// A model / version / vendor declaration read from the active manifest.
#[derive(Debug, Clone, PartialEq)]
struct ModelAttribution {
    tool: &'static str,
    scope: AttributionScope,
    model: Option<String>,
    field: &'static str,
    raw_value: String,
    /// Other fields in the same manifest that declare the same value.
    corroborated_by: Vec<String>,
}

impl ModelAttribution {
    fn new(
        tool: &'static str,
        scope: AttributionScope,
        field: &'static str,
        raw_value: &str,
    ) -> Self {
        Self {
            tool,
            scope,
            // A provider scope names no model.
            model: (scope != AttributionScope::Provider).then(|| raw_value.to_string()),
            field,
            raw_value: raw_value.to_string(),
            corroborated_by: Vec::new(),
        }
    }

    fn into_hit(self, validation: &str) -> C2paHit {
        let mut details = vec![
            (self.field.to_string(), self.raw_value.clone()),
            (DETAIL_C2PA_VALIDATION.into(), validation.into()),
        ];
        details.extend(
            self.corroborated_by
                .into_iter()
                .map(|field| ("corroborated_by".to_string(), field)),
        );
        if let Some(alias) = self.model.as_deref().and_then(product_alias) {
            details.push((DETAIL_PRODUCT_ALIAS.into(), alias.into()));
        }
        C2paHit {
            kind: C2paHitKind::ModelDeclared {
                scope: self.scope,
                value: self.raw_value.clone(),
            },
            confidence: CoreConfidence::High,
            tool: Some(self.tool.to_string()),
            evidence: Evidence {
                model: self.model,
                ..Evidence::declared(self.scope, self.field, self.raw_value)
            },
            details,
        }
    }
}

/// Product names for backend model IDs observed in sample batches. The raw ID
/// is always reported; this alias is informational only.
fn product_alias(model: &str) -> Option<&'static str> {
    Some(match model {
        "doubao-seedream-4-0" => "Seedream 4.0",
        "doubao-seedream-4-5" => "Seedream 4.5",
        "doubao-seedream-5-0" => "Seedream 5.0 Lite",
        "doubao-seedream-5-0-pro" => "Seedream 5.0 Pro",
        "doubao-seedream-5-5" => "Seedream 5.5",
        "doubao-seedance-2-0" => "Seedance 2.0",
        "doubao-seedance-2-0-fast" => "Seedance 2.0 Fast",
        "doubao-seedance-2-0-mini" => "Seedance 2.0 Mini",
        "doubao-seedance-2-5" => "Seedance 2.5",
        "doubao-seedance-2-5-flash" => "Seedance 2.5 Flash",
        _ => return None,
    })
}

/// Extract model attributions from the JSON form of the active manifest.
///
/// Only `c2pa.created` actions declaring trained-algorithmic media are used,
/// and vendor-specific fields are only read when the claim generator belongs
/// to that vendor.
fn extract_model_attributions(manifest: &Value) -> Vec<ModelAttribution> {
    let claims: Vec<String> = str_at(manifest, "claim_generator")
        .into_iter()
        .chain(
            array_at(manifest, "claim_generator_info")
                .iter()
                .filter_map(|info| str_at(info, "name")),
        )
        .map(str::to_lowercase)
        .collect();
    let claim_has = |vendor: &str| claims.iter().any(|claim| claim.contains(vendor));

    let mut out: Vec<ModelAttribution> = Vec::new();
    for action in actions(manifest) {
        let is_generated = str_at(action, "action") == Some("c2pa.created")
            && str_at(action, "digitalSourceType")
                .and_then(ai_source_type)
                .is_some_and(|(name, ..)| {
                    matches!(
                        *name,
                        "trainedAlgorithmicMedia" | "compositeWithTrainedAlgorithmicMedia"
                    )
                });
        if !is_generated {
            continue;
        }
        if let Some(attribution) = attribute_created_action(action, &claim_has) {
            if !out.contains(&attribution) {
                out.push(attribution);
            }
        }
    }

    // Vendor-specific assertions in the same manifest corroborate the value;
    // they are not separate evidence.
    for attribution in &mut out {
        let (label, field) = match attribution.tool {
            "flux" => ("c2pa.ai-disclosure", "modelName"),
            "ideogram" => ("com.ideogram.generation", "system_version"),
            _ => continue,
        };
        for data in assertion_data(manifest, label) {
            if str_at(data, field) == Some(attribution.raw_value.as_str()) {
                attribution
                    .corroborated_by
                    .push(format!("{label}.{field}={}", attribution.raw_value));
            }
        }
    }

    // BFL files may only carry the model in the AI disclosure assertion.
    if claim_has("black forest labs") && !out.iter().any(|a| a.tool == "flux") {
        out.extend(
            assertion_data(manifest, "c2pa.ai-disclosure")
                .into_iter()
                .filter_map(|data| str_at(data, "modelName"))
                .find(|model| model.to_lowercase().starts_with("flux"))
                .map(|model| {
                    ModelAttribution::new(
                        "flux",
                        AttributionScope::Series,
                        "c2pa.ai-disclosure.modelName",
                        model,
                    )
                }),
        );
    }

    out
}

fn attribute_created_action(
    action: &Value,
    claim_has: &dyn Fn(&str) -> bool,
) -> Option<ModelAttribution> {
    const AGENT_NAME: &str = "c2pa.created.softwareAgent.name";
    const AGENT_VERSION: &str = "c2pa.created.softwareAgent.version";

    let (name, version) = software_agent(action.get("softwareAgent")?);
    let name = name?;
    let lower_name = name.to_lowercase();

    // Volcengine Ark (Seedream / Seedance): parameters.model_name is the
    // backend model ID.
    if lower_name.starts_with("volcengine") {
        let model = str_at(action.get("parameters")?, "model_name")?;
        let lower_model = model.to_lowercase();
        let tool = if lower_model.contains("seedance") {
            "seedance"
        } else if lower_model.contains("seedream") {
            "seedream"
        } else {
            "volcengine"
        };
        return Some(ModelAttribution::new(
            tool,
            AttributionScope::ModelId,
            "c2pa.created.parameters.model_name",
            model,
        ));
    }

    // OpenAI: softwareAgent {name: "API", version: "<model>"}. A bare
    // "gpt-image" only supports the vendor.
    if claim_has("openai") && name == "API" {
        let version = version?;
        let lower_version = version.to_lowercase();
        let scope =
            if lower_version.starts_with("gpt-image-") || lower_version.starts_with("dall-e-") {
                AttributionScope::ModelId
            } else {
                AttributionScope::Provider
            };
        return Some(ModelAttribution::new(
            "openai",
            scope,
            AGENT_VERSION,
            version,
        ));
    }

    // Black Forest Labs: softwareAgent name is the series (FLUX.2, FLUX.3).
    if claim_has("black forest labs") && lower_name.starts_with("flux") {
        return Some(ModelAttribution::new(
            "flux",
            AttributionScope::Series,
            AGENT_NAME,
            name,
        ));
    }

    // Luma: softwareAgent name is the backend (e.g. Uni-1.1).
    if claim_has("luma") {
        return Some(ModelAttribution::new(
            "luma",
            AttributionScope::Backend,
            AGENT_NAME,
            name,
        ));
    }

    // Ideogram: softwareAgent {name: "Ideogram", version: "V_4_0"}.
    if claim_has("ideogram") && lower_name == "ideogram" {
        return Some(ModelAttribution::new(
            "ideogram",
            AttributionScope::Backend,
            AGENT_VERSION,
            version?,
        ));
    }

    // Kling: vendor only.
    if lower_name == "kling ai" || lower_name == "kling" {
        return Some(ModelAttribution::new(
            "kling",
            AttributionScope::Provider,
            AGENT_NAME,
            name,
        ));
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const TRAINED: &str = "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";

    fn manifest(claim: &str, agent: Value, params: Value, extra: Vec<Value>) -> Value {
        let mut assertions = vec![json!({
            "label": "c2pa.actions.v2",
            "data": {"actions": [{
                "action": "c2pa.created",
                "digitalSourceType": TRAINED,
                "softwareAgent": agent,
                "parameters": params,
            }]}
        })];
        assertions.extend(extra);
        json!({"claim_generator_info": [{"name": claim}], "assertions": assertions})
    }

    fn store(active: Value, ingredient: Option<Value>) -> String {
        let mut manifests = json!({"urn:b": active});
        if let Some(ingredient) = ingredient {
            manifests["urn:a"] = ingredient;
        }
        json!({"active_manifest": "urn:b", "manifests": manifests}).to_string()
    }

    #[test]
    fn volcengine_model_name() {
        let m = manifest(
            "Volcengine",
            json!({"name": "Volcengine_Ark_CN", "version": "1.0.0"}),
            json!({"model_name": "doubao-seedream-5-0"}),
            vec![],
        );
        let a = extract_model_attributions(&m);
        assert_eq!(a.len(), 1);
        assert_eq!(a[0].scope, AttributionScope::ModelId);
        assert_eq!(a[0].tool, "seedream");
        assert_eq!(a[0].model.as_deref(), Some("doubao-seedream-5-0"));

        let hit = a[0].clone().into_hit("valid_untrusted");
        assert!(hit
            .details
            .contains(&("known_product_alias".into(), "Seedream 5.0 Lite".into())));
    }

    #[test]
    fn openai_version_specific_and_generic() {
        let model = |version: &str| {
            extract_model_attributions(&manifest(
                "OpenAI Media Service API",
                json!({"name": "API", "version": version}),
                json!({}),
                vec![],
            ))
            .remove(0)
        };
        let specific = model("gpt-image-2");
        assert_eq!(specific.scope, AttributionScope::ModelId);
        assert_eq!(specific.model.as_deref(), Some("gpt-image-2"));

        let generic = model("gpt-image");
        assert_eq!(generic.scope, AttributionScope::Provider);
        assert_eq!(generic.model, None);
        assert_eq!(generic.raw_value, "gpt-image");
    }

    #[test]
    fn flux_series_with_disclosure_corroboration() {
        let disclosure = json!({"label": "c2pa.ai-disclosure", "data": {"modelName": "FLUX.2"}});
        let a = extract_model_attributions(&manifest(
            "Black Forest Labs API",
            json!({"name": "FLUX.2"}),
            json!({}),
            vec![disclosure.clone()],
        ));
        assert_eq!(a.len(), 1);
        assert_eq!(a[0].scope, AttributionScope::Series);
        assert_eq!(a[0].field, "c2pa.created.softwareAgent.name");
        assert_eq!(
            a[0].corroborated_by,
            ["c2pa.ai-disclosure.modelName=FLUX.2"]
        );

        // The disclosure alone is enough when the action names no agent.
        let a = extract_model_attributions(&manifest(
            "Black Forest Labs API",
            Value::Null,
            json!({}),
            vec![disclosure],
        ));
        assert_eq!(a.len(), 1);
        assert_eq!(a[0].field, "c2pa.ai-disclosure.modelName");
    }

    #[test]
    fn luma_and_ideogram_backends_and_kling_provider() {
        let a = extract_model_attributions(&manifest(
            "Luma AI",
            json!({"name": "Uni-1.1"}),
            json!({}),
            vec![],
        ));
        assert_eq!(a[0].scope, AttributionScope::Backend);
        assert_eq!(a[0].model.as_deref(), Some("Uni-1.1"));

        let a = extract_model_attributions(&manifest(
            "Ideogram",
            json!({"name": "Ideogram", "version": "V_4_0"}),
            json!({}),
            vec![
                json!({"label": "com.ideogram.generation", "data": {"system_name": "Ideogram", "system_version": "V_4_0"}}),
            ],
        ));
        assert_eq!(a[0].scope, AttributionScope::Backend);
        assert_eq!(a[0].model.as_deref(), Some("V_4_0"));
        assert_eq!(a[0].corroborated_by.len(), 1);

        let a = extract_model_attributions(&manifest(
            "ks-c2pa-service",
            json!({"name": "Kling AI"}),
            json!({}),
            vec![],
        ));
        assert_eq!(a[0].scope, AttributionScope::Provider);
        assert_eq!(a[0].tool, "kling");
        assert_eq!(a[0].model, None);
    }

    #[test]
    fn vendor_fields_require_vendor_claim() {
        // "API" agent outside an OpenAI claim is not attributed.
        let m = manifest(
            "Some Other Service",
            json!({"name": "API", "version": "gpt-image-2"}),
            json!({}),
            vec![],
        );
        assert!(extract_model_attributions(&m).is_empty());
    }

    #[test]
    fn non_created_or_non_ai_actions_ignored() {
        let m = json!({
            "claim_generator_info": [{"name": "Volcengine"}],
            "assertions": [{"label": "c2pa.actions", "data": {"actions": [
                {"action": "c2pa.edited", "digitalSourceType": TRAINED,
                 "softwareAgent": {"name": "Volcengine_Ark_CN"}, "parameters": {"model_name": "x"}},
                {"action": "c2pa.created", "digitalSourceType": "http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture",
                 "softwareAgent": {"name": "Volcengine_Ark_CN"}, "parameters": {"model_name": "y"}}
            ]}}]
        });
        assert!(extract_model_attributions(&m).is_empty());
    }

    #[test]
    fn expiry_is_reported_only_when_nothing_else_fails() {
        use c2pa::ValidationState::{Invalid, Valid};
        let (expired, untrusted) = ("signingCredential.expired", "signingCredential.untrusted");
        assert_eq!(label_for(Invalid, &[expired, untrusted]), "expired");
        for changed in [
            "assertion.dataHash.mismatch",
            "assertion.hashedURI.mismatch",
            "claimSignature.mismatch",
        ] {
            assert_eq!(
                label_for(Invalid, &[expired, untrusted, changed]),
                "invalid"
            );
        }
        assert_eq!(label_for(Invalid, &[untrusted]), "invalid");
        assert_eq!(label_for(Valid, &[untrusted]), "valid_untrusted");
    }

    #[test]
    fn invalid_manifest_keeps_the_provider_but_declares_no_model() {
        let m = manifest(
            "OpenAI Media Service API",
            json!({"name": "API", "version": "gpt-image-2"}),
            json!({}),
            vec![],
        );
        let is_model = |hit: &C2paHit| matches!(hit.kind, C2paHitKind::ModelDeclared { .. });

        for intact in ["valid_untrusted", "expired"] {
            let hits = detect(&store(m.clone(), None), intact);
            assert_eq!(hits.iter().filter(|hit| is_model(hit)).count(), 1);
        }

        let hits = detect(&store(m, None), "invalid");
        assert!(!hits.iter().any(is_model));
        assert_eq!(hits[0].tool.as_deref(), Some("openai"));
        assert!(hits[0]
            .details
            .contains(&("c2pa_validation".into(), "invalid".into())));
    }

    #[test]
    fn ingredient_hits_follow_the_active_manifest_and_carry_no_scope() {
        let active = json!({
            "claim_generator_info": [{"name": "Adobe Photoshop"}],
            "assertions": [{"label": "c2pa.actions.v2", "data": {"actions": [{"action": "c2pa.opened"}]}}]
        });
        let ingredient = manifest("Sora", json!({"name": "Sora"}), json!({}), vec![]);
        let hits = detect(&store(active, Some(ingredient)), "valid_untrusted");
        assert!(!hits.is_empty());
        for hit in &hits {
            assert_eq!(hit.evidence.scope, None);
            assert!(hit
                .details
                .contains(&("manifest".into(), "ingredient".into())));
        }

        let both = detect(
            &store(
                manifest("Sora", json!({"name": "Sora"}), json!({}), vec![]),
                Some(manifest("Sora", json!({"name": "Sora"}), json!({}), vec![])),
            ),
            "valid",
        );
        assert_eq!(both[0].evidence.scope, Some(AttributionScope::Provider));
    }

    #[test]
    fn google_claim_needs_an_ai_source_type() {
        let google = |source: &str| {
            json!({
                "claim_generator_info": [{"name": "Google C2PA Core Generator Library", "version": "1:1"}],
                "assertions": [{"label": "c2pa.actions.v2", "data": {"actions": [
                    {"action": "c2pa.created", "digitalSourceType": source}
                ]}}]
            })
        };
        let hits = detect(&store(google(TRAINED), None), "valid_untrusted");
        assert_eq!(hits[0].tool.as_deref(), Some("google ai"));

        let photo = "http://cv.iptc.org/newscodes/digitalsourcetype/computationalCapture";
        assert!(detect(&store(google(photo), None), "valid_untrusted").is_empty());
    }

    #[test]
    fn source_type_outside_actions_is_found() {
        let m = json!({
            "claim_generator": "Some Editor",
            "assertions": [
                {"label": "stds.iptc", "data": {"Iptc4xmpExt:DigitalSourceType": TRAINED}}
            ]
        });
        let hits = detect(&store(m, None), "valid");
        assert_eq!(hits.len(), 1);
        assert_eq!(
            hits[0].evidence.field.as_deref(),
            Some("stds.iptc.Iptc4xmpExt:DigitalSourceType")
        );
        assert_eq!(hits[0].evidence.scope, Some(AttributionScope::AiOnly));
    }
}
