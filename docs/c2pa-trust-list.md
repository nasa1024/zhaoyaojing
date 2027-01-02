# C2PA Trust List Snapshot

AICheck365 (`aic` CLI and the browser WASM engine) embeds a pinned snapshot of the official **C2PA Trust List** so that C2PA Content Credentials can be verified **100% locally and offline**, with zero runtime network requests.

## What Is Bundled

All trust assets live under `src/c2pa_trust/` and are compiled directly into the Rust core (`src/c2pa_trust.rs`) via `include_str!`:

| File | Purpose |
| --- | --- |
| `src/c2pa_trust/c2pa-trust-list.pem` | Trimmed PEM certificates (`BEGIN/END CERTIFICATE` blocks only, comments stripped) from the official C2PA Trust List (`https://trustlist.c2pa.org/trustlist.json`). |
| `src/c2pa_trust/eku-oids.cfg` | C2PA 2.2 allowed Extended Key Usage (EKU) OIDs (`id-kp-emailProtection`, `id-kp-documentSigning`, and C2PA 2.2 specific EKUs). |
| `src/c2pa_trust/snapshot.txt` | Machine-readable metadata recording the snapshot `date`, upstream `sha`, and certificate count. |

## Verification Behavior & Offline Guarantees

- **Zero runtime network requests**: Both the native CLI (`c2pa` 0.77) and the browser WASM engine (`c2pa` 0.82) explicitly configure:
  - `verify.verify_trust = true`
  - `verify.ocsp_fetch = false`
  - `verify.remote_manifest_fetch = false`
- **Strict State A gating (Web UI)**:
  - **State A (`trusted`)**: Only manifests whose COSE signature is cryptographically valid, whose signing certificate chains to the bundled C2PA Trust List snapshot, and whose assertions indicate AI generation reach State A.
  - **State B (`valid` / untrusted)**: Cryptographically valid manifests signed by self-signed keys or certificates outside the bundled trust list snapshot resolve to `valid` (CLI: `valid_untrusted`) and are downgraded to State B with an explicit untrusted-signer warning.
  - **State D (`expired` / `invalid`)**: Expired signing certificates (without a valid trusted timestamp) and tampered/invalid signatures remain State D.
- **Limitations**: Because verification is strictly offline, real-time OCSP/CRL revocation status is not checked. For legal or forensic audits requiring live revocation checks, use `c2patool` or `contentcredentials.org/verify`.

## CLI Trust Flags

The `aic check` and `aic info` commands enable trust verification against the bundled C2PA Trust List by default, and expose optional flags for custom enterprise or testing trust roots:

```bash
# Append custom root/CA trust anchors (PEM) to the bundled C2PA Trust List
aic check --c2pa-trust-anchors /path/to/custom-roots.pem photo.jpg

# Supply an allowed end-entity signing certificate list (PEM)
aic check --c2pa-allowed-list /path/to/allowed-certs.pem photo.jpg

# Disable trust-anchor verification (cryptographic signature & hash still checked)
aic check --no-c2pa-trust-check photo.jpg
```

## Refreshing the Pinned Snapshot

Use the zero-dependency Python helper script to fetch and trim the latest official C2PA Trust List:

```bash
python3 scripts/update_c2pa_trust_list.py
```

The script:
1. Fetches `https://trustlist.c2pa.org/trustlist.json` (or reads a local file via `--input`).
2. Extracts unique X.509 certificates, trims all comments/headers to bare PEM blocks, and writes `src/c2pa_trust/c2pa-trust-list.pem`.
3. Updates `src/c2pa_trust/snapshot.txt` with the snapshot date, SHA-256 prefix, and certificate count.

After refreshing the snapshot:
1. Update the snapshot date string in `src/web.rs`, `web/src/scripts/engine-messages.js`, `web/public/scripts/c2pa-provenance.js`, `web/public/scripts/render.js`, `web/public/scripts/i18n/*.json`, and `web/public/data/samples.json` if the date changed.
2. Rebuild the browser WASM bundle in `web/public/pkg/`.
3. Run the Rust and Web test suites (`cargo test` and `cd web && npm test`) to verify all fixtures and UI states.
