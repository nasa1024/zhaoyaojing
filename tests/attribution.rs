//! Model attribution, evidence levels and content-sniffed C2PA reading.
//!
//! The `attr_*` fixtures are unmodified generator outputs.
//! `attr_seedream_5_0_lite_jpeg_named.png` is a JPEG that was delivered with a
//! `.png` name; it must still have its C2PA manifest read. Cases that need Git
//! LFS fixtures live in the image, video and watermark tests.

#![cfg(not(target_arch = "wasm32"))]

use assert_cmd::cargo_bin_cmd;
use serde_json::Value;

fn check_json(path: &str) -> Value {
    let out = cargo_bin_cmd!("aic")
        .args(["--lang", "en", "--json", "check", path])
        .output()
        .expect("run aic");
    serde_json::from_slice(&out.stdout).expect("valid JSON")
}

fn file(v: &Value) -> &Value {
    &v["files"][0]
}

/// `c2pa_validation` of `attr_gpt_image_2.png`, which has no trusted timestamp:
/// its signing certificate chains to the bundled C2PA Trust List and runs out
/// on 2027-04-23.
fn openai_validation() -> &'static str {
    let now = std::time::UNIX_EPOCH.elapsed().unwrap().as_secs();
    if now > 1_808_495_464 {
        "expired"
    } else {
        "trusted"
    }
}

// --- C2PA is read by content type, not by extension ---

#[test]
fn seedream_jpeg_with_png_name_reads_c2pa_model_id() {
    let v = check_json("tests/fixtures/attr_seedream_5_0_lite_jpeg_named.png");
    let f = file(&v);
    assert_eq!(f["mime_type"], "image/jpeg");
    assert_eq!(f["ai_generated"], true);
    assert_eq!(f["overall_confidence"], "high");
    assert_eq!(f["evidence_level"], "declared");
    let a = &f["attribution"];
    assert_eq!(a["scope"], "model_id");
    assert_eq!(a["tool"], "seedream");
    assert_eq!(a["model"], "doubao-seedream-5-0");
    assert_eq!(a["evidence_field"], "c2pa.created.parameters.model_name");
    assert_eq!(a["raw_value"], "doubao-seedream-5-0");
}

#[test]
fn same_bytes_with_correct_suffix_give_same_model() {
    let dir = tempfile::tempdir().unwrap();
    let dst = dir.path().join("seedream.jpg");
    std::fs::copy("tests/fixtures/attr_seedream_5_0_lite_jpeg_named.png", &dst).unwrap();
    let a = check_json("tests/fixtures/attr_seedream_5_0_lite_jpeg_named.png");
    let b = check_json(dst.to_str().unwrap());
    assert_eq!(file(&a)["attribution"], file(&b)["attribution"]);
    assert_eq!(
        file(&a)["overall_confidence"],
        file(&b)["overall_confidence"]
    );
}

// --- Model fields from the active manifest ---

#[test]
fn openai_software_agent_version_is_model_id() {
    let v = check_json("tests/fixtures/attr_gpt_image_2.png");
    let a = &file(&v)["attribution"];
    assert_eq!(a["scope"], "model_id");
    assert_eq!(a["tool"], "openai");
    assert_eq!(a["model"], "gpt-image-2");
    assert_eq!(a["evidence_field"], "c2pa.created.softwareAgent.version");
}

#[test]
fn c2pa_validation_state_is_reported() {
    let v = check_json("tests/fixtures/attr_gpt_image_2.png");
    let signals = file(&v)["signals"].as_array().unwrap();
    let states: Vec<String> = signals
        .iter()
        .flat_map(|s| s["details"].as_array().cloned().unwrap_or_default())
        .filter(|d| d[0] == "c2pa_validation")
        .filter_map(|d| d[1].as_str().map(str::to_string))
        .collect();
    assert!(!states.is_empty());
    assert!(states.iter().all(|state| state == openai_validation()));
}

// --- Unified AIGC label parsing ---

#[test]
fn minimax_exif_aigc_label_gives_vendor() {
    let v = check_json("tests/fixtures/attr_minimax_h3_image.jpeg");
    let a = &file(&v)["attribution"];
    assert_eq!(a["scope"], "provider");
    assert_eq!(a["tool"], "minimax");
    assert_eq!(a["raw_value"], "MiniMax");
}

#[test]
fn qwen_png_tc260_xmp_label_is_candidate_group_not_wan() {
    let v = check_json("tests/fixtures/attr_qwen_image_3_0_pro.png");
    let f = file(&v);
    let a = &f["attribution"];
    assert_eq!(a["scope"], "provider");
    assert_eq!(a["tool"], "qwen/wan");
    assert_eq!(a["raw_value"], "001191330106MA2CFLDG4R10001");
    assert!(a["evidence_field"]
        .as_str()
        .unwrap()
        .starts_with("XMP.TC260.AIGC"));
}

// --- C2PA trust status travels with the attribution ---

#[test]
fn untrusted_c2pa_model_attribution_reports_validation() {
    let v = check_json("tests/fixtures/attr_gpt_image_2.png");
    let a = &file(&v)["attribution"];
    assert_eq!(a["model"], "gpt-image-2");
    assert_eq!(a["c2pa_validation"], openai_validation());
}

#[test]
fn trusted_c2pa_status_shown_next_to_model_in_cli() {
    let out = cargo_bin_cmd!("aic")
        .args([
            "--lang",
            "en",
            "check",
            "tests/fixtures/attr_gpt_image_2.png",
        ])
        .output()
        .unwrap();
    let stdout = String::from_utf8_lossy(&out.stdout);
    let line = stdout
        .lines()
        .find(|l| l.contains("Attribution:"))
        .expect("attribution line");
    assert!(line.contains("gpt-image-2"));
    let status = match openai_validation() {
        "expired" => "[C2PA expired: signing certificate expired]",
        _ => "[C2PA trusted: signer trusted]",
    };
    assert!(line.contains(status), "unexpected line: {line}");
}

#[test]
fn untrusted_c2pa_status_shown_for_non_trust_list_signer() {
    let v = check_json("tests/fixtures/attr_seedream_5_0_lite_jpeg_named.png");
    let a = &file(&v)["attribution"];
    assert_eq!(a["model"], "doubao-seedream-5-0");
    assert_eq!(a["c2pa_validation"], "valid_untrusted");

    let out = cargo_bin_cmd!("aic")
        .args([
            "--lang",
            "en",
            "check",
            "tests/fixtures/attr_seedream_5_0_lite_jpeg_named.png",
        ])
        .output()
        .unwrap();
    let stdout = String::from_utf8_lossy(&out.stdout);
    let line = stdout
        .lines()
        .find(|l| l.contains("Attribution:"))
        .expect("attribution line");
    assert!(line.contains("doubao-seedream-5-0"));
    assert!(
        line.contains("[C2PA valid_untrusted: declared by the manifest, signer not trusted]"),
        "unexpected line: {line}"
    );
}

#[test]
fn no_c2pa_trust_check_flag_skips_trust_verification() {
    if openai_validation() == "expired" {
        return;
    }
    let out = cargo_bin_cmd!("aic")
        .args([
            "--lang",
            "en",
            "--json",
            "check",
            "--no-c2pa-trust-check",
            "tests/fixtures/attr_gpt_image_2.png",
        ])
        .output()
        .expect("run aic");
    let v: Value = serde_json::from_slice(&out.stdout).expect("valid JSON");
    assert_eq!(file(&v)["attribution"]["c2pa_validation"], "valid");
}

#[test]
fn missing_c2pa_trust_anchors_file_exits_with_error() {
    let out = cargo_bin_cmd!("aic")
        .args([
            "--lang",
            "en",
            "check",
            "--c2pa-trust-anchors",
            "/nonexistent/anchors.pem",
            "tests/fixtures/attr_gpt_image_2.png",
        ])
        .output()
        .expect("run aic");
    assert_eq!(out.status.code(), Some(2));
}

#[test]
fn expired_certificate_keeps_the_model_but_changed_content_does_not() {
    // Signed by Black Forest Labs with a certificate that has since run out.
    let source = "tests/fixtures/ai_flux_max.jpeg";
    let v = check_json(source);
    let a = &file(&v)["attribution"];
    assert_eq!(a["scope"], "series");
    assert_eq!(a["model"], "Flux.2");
    assert_eq!(a["c2pa_validation"], "expired");

    let mut bytes = std::fs::read(source).unwrap();
    let image_data = bytes.len() - 2000;
    bytes[image_data] ^= 1;
    let dir = tempfile::tempdir().unwrap();
    let changed = dir.path().join("changed.jpeg");
    std::fs::write(&changed, bytes).unwrap();
    let v = check_json(changed.to_str().unwrap());
    let a = &file(&v)["attribution"];
    assert_eq!(a["tool"], "flux");
    assert!(a.get("model").is_none());
    assert_eq!(a["c2pa_validation"], "invalid");
}

#[test]
fn non_c2pa_attribution_has_no_validation() {
    let v = check_json("tests/fixtures/attr_minimax_h3_image.jpeg");
    let a = &file(&v)["attribution"];
    assert_eq!(a["tool"], "minimax");
    assert!(a.get("c2pa_validation").is_none());

    let out = cargo_bin_cmd!("aic")
        .args([
            "--lang",
            "en",
            "check",
            "tests/fixtures/attr_minimax_h3_image.jpeg",
        ])
        .output()
        .unwrap();
    let stdout = String::from_utf8_lossy(&out.stdout);
    let line = stdout
        .lines()
        .find(|l| l.contains("Attribution:"))
        .expect("attribution line");
    assert!(!line.contains("C2PA"));
}
