//! Shared C2PA trust-anchor configuration for both native CLI (`c2pa` 0.77) and
//! browser WASM (`c2pa` 0.82) verification.
//!
//! Embeds a pinned, trimmed snapshot of the official C2PA Trust List PEM bundle
//! and C2PA 2.2 Extended Key Usage (EKU) OIDs so signer-identity checks run
//! 100% locally with zero runtime network requests.

use c2pa::{Context, Result, Settings};

/// Trimmed PEM bundle of root trust anchors from the official C2PA Trust List.
pub const BUNDLED_TRUST_ANCHORS_PEM: &str = include_str!("c2pa_trust/c2pa-trust-list.pem");

/// Trimmed C2PA 2.2 Extended Key Usage (EKU) OID list.
pub const BUNDLED_TRUST_CONFIG: &str = include_str!("c2pa_trust/eku-oids.cfg");

/// Snapshot metadata (`date=YYYY-MM-DD`, `sha=...`, `certs=...`).
const TRUST_LIST_SNAPSHOT_META: &str = include_str!("c2pa_trust/snapshot.txt");

/// Return the snapshot date (`YYYY-MM-DD`) of the pinned C2PA Trust List.
pub fn snapshot_date() -> &'static str {
    TRUST_LIST_SNAPSHOT_META
        .lines()
        .find_map(|line| line.strip_prefix("date="))
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("unknown")
}

/// Configuration for offline C2PA certificate trust validation.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct C2paTrustOptions {
    /// Load the bundled C2PA Trust List root anchors and EKU config.
    pub use_bundled_anchors: bool,
    /// Optional user-supplied PEM bundle of additional trust anchor certificates.
    pub user_anchors_pem: Option<String>,
    /// Optional PEM bundle (or SHA-256 hash list) of explicitly allowed certificates.
    pub allowed_list_pem: Option<String>,
    /// Whether to verify signing certificates against trust anchors.
    pub verify_trust: bool,
}

impl Default for C2paTrustOptions {
    fn default() -> Self {
        Self {
            use_bundled_anchors: true,
            user_anchors_pem: None,
            allowed_list_pem: None,
            verify_trust: true,
        }
    }
}

/// Build a `c2pa::Context` configured for offline verification with the given
/// trust options. Runtime network fetching (`ocsp_fetch`, `remote_manifest_fetch`)
/// is always disabled.
pub fn build_context(options: &C2paTrustOptions) -> Result<Context> {
    let mut settings = Settings::new()
        .with_value("verify.verify_trust", options.verify_trust)?
        .with_value("verify.ocsp_fetch", false)?
        .with_value("verify.remote_manifest_fetch", false)?;

    if options.verify_trust {
        if options.use_bundled_anchors {
            settings = settings
                .with_value("trust.trust_anchors", BUNDLED_TRUST_ANCHORS_PEM)?
                .with_value("trust.trust_config", BUNDLED_TRUST_CONFIG)?;
        }
        if let Some(ref pem) = options.user_anchors_pem {
            settings = settings.with_value("trust.user_anchors", pem.as_str())?;
        }
        if let Some(ref allowed) = options.allowed_list_pem {
            settings = settings.with_value("trust.allowed_list", allowed.as_str())?;
        }
    }

    Context::new().with_settings(settings)
}

/// Build a `c2pa::Context` using the default bundled C2PA Trust List with
/// `verify_trust` enabled and network fetching disabled.
pub fn default_context() -> Result<Context> {
    build_context(&C2paTrustOptions::default())
}

#[cfg(all(test, not(target_arch = "wasm32")))]
pub(crate) mod test_support {
    use std::io::Cursor;

    /// Test root CA valid 2024-01-01 to 2040-01-01 (ES256).
    pub(crate) const TEST_ROOT_CA_PEM: &str = "\
-----BEGIN CERTIFICATE-----
MIIBnTCCAUSgAwIBAgICEAAwCgYIKoZIzj0EAwIwNjEVMBMGA1UECgwMQUlDaGVj
ayBUZXN0MR0wGwYDVQQDDBRBSUNoZWNrIFRlc3QgUm9vdCBDQTAeFw0yNDAxMDEw
MDAwMDBaFw00MDAxMDEwMDAwMDBaMDYxFTATBgNVBAoMDEFJQ2hlY2sgVGVzdDEd
MBsGA1UEAwwUQUlDaGVjayBUZXN0IFJvb3QgQ0EwWTATBgcqhkjOPQIBBggqhkjO
PQMBBwNCAATu4DWV0BbK0IC/VBvMucNw2Umw/k51+4az6fgGcVovAFDyQI8542jH
OUOQR/n5+FfVJBRBqjoA9VgsyJrlMM0ro0IwQDAPBgNVHRMBAf8EBTADAQH/MA4G
A1UdDwEB/wQEAwIBBjAdBgNVHQ4EFgQU9lXugIv5eOGNPN3Ewhk6+R3s9T0wCgYI
KoZIzj0EAwIDRwAwRAIgIySRl34JHmK5C1+Yxr9DHBCAQj/wi2AGcDOFySQOkr8C
IDIP/xKp877TnKMDI1eNA4Ej7Tdz7sJz8BzvI+9xPYJm
-----END CERTIFICATE-----
";

    /// Leaf signing certificate issued by `TEST_ROOT_CA_PEM` with `emailProtection` EKU.
    pub(crate) const TEST_LEAF_CERT_PEM: &str = "\
-----BEGIN CERTIFICATE-----
MIIB0DCCAXagAwIBAgICEAEwCgYIKoZIzj0EAwIwNjEVMBMGA1UECgwMQUlDaGVj
ayBUZXN0MR0wGwYDVQQDDBRBSUNoZWNrIFRlc3QgUm9vdCBDQTAeFw0yNDAxMDEw
MDAwMDBaFw00MDAxMDEwMDAwMDBaMDUxFTATBgNVBAoMDEFJQ2hlY2sgVGVzdDEc
MBoGA1UEAwwTQUlDaGVjayBUZXN0IFNpZ25lcjBZMBMGByqGSM49AgEGCCqGSM49
AwEHA0IABK3VHZt0/6MZEtSvI8LyN1dzKJKxum+rG4bSqGbYOSgFsLntFCWCK1O6
KQ8UMcnUZojnRix6NjJ8XbmFw3YfzXCjdTBzMAwGA1UdEwEB/wQCMAAwDgYDVR0P
AQH/BAQDAgeAMBMGA1UdJQQMMAoGCCsGAQUFBwMEMB0GA1UdDgQWBBR2tH1U9SOc
vzMuvLueYpwrhYVxxzAfBgNVHSMEGDAWgBT2Ve6Ai/l44Y083cTCGTr5Hez1PTAK
BggqhkjOPQQDAgNIADBFAiB+bJ4WqjQ+GGQsHMEqkrgt7x5eNId2bGtBx/II/6Xr
OAIhAIYCnsMeC6DuSuJdOeS7tip8vAUGL2BEfy40sj7BklDg
-----END CERTIFICATE-----
";

    /// Private key for `TEST_LEAF_CERT_PEM` (PKCS#8, test-only).
    const TEST_LEAF_KEY_PEM: &str = "\
-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgW+P/eZxF6stbbLda
cyXlWJkMjJ8XBDs82v1Wurw6v2ehRANCAASt1R2bdP+jGRLUryPC8jdXcyiSsbpv
qxuG0qhm2DkoBbC57RQlgitTuikPFDHJ1GaI50YsejYyfF25hcN2H81w
-----END PRIVATE KEY-----
";

    /// Sign a minimal 2x2 PNG with an AI `trainedAlgorithmicMedia` C2PA manifest
    /// using the test certificate chain.
    pub(crate) fn sign_test_ai_png() -> Vec<u8> {
        let mut png_bytes = Vec::new();
        let img = image::RgbaImage::new(2, 2);
        img.write_to(
            &mut Cursor::new(&mut png_bytes),
            image::ImageOutputFormat::Png,
        )
        .expect("encode test PNG");

        let manifest_json = serde_json::json!({
            "claim_generator": "AICheckTestGenerator/1.0",
            "title": "test-signed.png",
            "assertions": [
                {
                    "label": "c2pa.actions.v2",
                    "data": {
                        "actions": [
                            {
                                "action": "c2pa.created",
                                "digitalSourceType": "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"
                            }
                        ]
                    }
                }
            ]
        })
        .to_string();

        let chain_pem = format!("{TEST_LEAF_CERT_PEM}{TEST_ROOT_CA_PEM}");
        let signer = c2pa::create_signer::from_keys(
            chain_pem.as_bytes(),
            TEST_LEAF_KEY_PEM.as_bytes(),
            c2pa::SigningAlg::Es256,
            None,
        )
        .expect("create ES256 test signer");

        let mut builder = c2pa::Builder::from_json(&manifest_json).expect("create builder");
        let mut output = Cursor::new(Vec::new());
        builder
            .sign(
                &*signer,
                "image/png",
                &mut Cursor::new(&png_bytes),
                &mut output,
            )
            .expect("sign test PNG");
        output.into_inner()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_trust_list_loads_and_has_snapshot_date() {
        assert!(!BUNDLED_TRUST_ANCHORS_PEM.is_empty());
        assert!(BUNDLED_TRUST_ANCHORS_PEM.contains("-----BEGIN CERTIFICATE-----"));
        assert!(!BUNDLED_TRUST_CONFIG.is_empty());
        let date = snapshot_date();
        assert_eq!(
            date.len(),
            10,
            "expected YYYY-MM-DD snapshot date, got {date}"
        );
        assert_ne!(date, "unknown");

        let ctx = default_context().expect("default bundled trust context should build");
        assert!(ctx.settings().trust.trust_anchors.is_some());
        assert!(ctx.settings().trust.trust_config.is_some());
        assert!(!ctx.settings().verify.ocsp_fetch);
        assert!(!ctx.settings().verify.remote_manifest_fetch);
    }

    #[test]
    fn disabled_trust_check_builds_without_anchors() {
        let opts = C2paTrustOptions {
            verify_trust: false,
            ..Default::default()
        };
        let ctx = build_context(&opts).expect("trust-disabled context should build");
        assert!(ctx.settings().trust.trust_anchors.is_none());
        assert!(!ctx.settings().verify.ocsp_fetch);
        assert!(!ctx.settings().verify.remote_manifest_fetch);
    }
}
