// This binary is not built for wasm32 targets.
// wasm-pack requires a valid main function even for lib-only builds that include this binary.
#[cfg(target_arch = "wasm32")]
fn main() {}

#[cfg(not(target_arch = "wasm32"))]
mod cli;
#[cfg(not(target_arch = "wasm32"))]
mod output;

#[cfg(not(target_arch = "wasm32"))]
use clap::Parser;
#[cfg(not(target_arch = "wasm32"))]
use cli::{Cli, Command};
#[cfg(not(target_arch = "wasm32"))]
use colored::control::set_override;
#[cfg(not(target_arch = "wasm32"))]
use rayon::prelude::*;
#[cfg(not(target_arch = "wasm32"))]
use std::num::NonZeroUsize;
#[cfg(not(target_arch = "wasm32"))]
use std::path::{Path, PathBuf};
#[cfg(not(target_arch = "wasm32"))]
use std::process::ExitCode;

#[cfg(not(target_arch = "wasm32"))]
use aicheck::c2pa_trust::C2paTrustOptions;
#[cfg(not(target_arch = "wasm32"))]
use aicheck::detector::{Confidence, FileReport};
#[cfg(not(target_arch = "wasm32"))]
use aicheck::{detector, i18n, scanner};

#[cfg(not(target_arch = "wasm32"))]
fn main() -> ExitCode {
    let args = Cli::parse();

    if args.no_color {
        set_override(false);
    }

    i18n::init_locale(args.lang.as_deref());

    match args.command {
        Command::Check(ref check_args) => cmd_check(&args, check_args),
        Command::Info(ref info_args) => cmd_info(info_args),
    }
}

#[cfg(not(target_arch = "wasm32"))]
fn resolve_jobs(jobs: Option<NonZeroUsize>) -> usize {
    jobs.map(NonZeroUsize::get).unwrap_or_else(|| {
        std::thread::available_parallelism()
            .map(NonZeroUsize::get)
            .unwrap_or(1)
    })
}

#[cfg(not(target_arch = "wasm32"))]
fn analyze_file(
    path: &Path,
    deep: bool,
    min_confidence: Confidence,
    c2pa_trust: &C2paTrustOptions,
) -> FileReport {
    let mut report = detector::run_all_detectors_with_trust(path, deep, c2pa_trust);
    // Filter signals below min confidence
    report.signals.retain(|s| s.confidence >= min_confidence);
    // Recompute derived fields after filtering
    report.recompute();
    report
}

#[cfg(not(target_arch = "wasm32"))]
fn analyze_files(
    files: &[PathBuf],
    deep: bool,
    min_confidence: Confidence,
    jobs: usize,
    c2pa_trust: &C2paTrustOptions,
) -> Vec<FileReport> {
    let workers = jobs.min(files.len());
    if workers <= 1 {
        return files
            .iter()
            .map(|f| analyze_file(f, deep, min_confidence, c2pa_trust))
            .collect();
    }

    match rayon::ThreadPoolBuilder::new().num_threads(workers).build() {
        Ok(pool) => pool.install(|| {
            files
                .par_iter()
                .map(|f| analyze_file(f, deep, min_confidence, c2pa_trust))
                .collect()
        }),
        Err(e) => {
            if std::env::var("AIC_DEBUG").is_ok() {
                eprintln!(
                    "  [debug] Failed to build rayon thread pool ({} workers): {}; falling back to sequential execution",
                    workers, e
                );
            }
            files
                .iter()
                .map(|f| analyze_file(f, deep, min_confidence, c2pa_trust))
                .collect()
        }
    }
}

#[cfg(not(target_arch = "wasm32"))]
fn cmd_check(args: &Cli, check_args: &cli::CheckArgs) -> ExitCode {
    let c2pa_trust = match check_args.c2pa_trust.to_trust_options() {
        Ok(opts) => opts,
        Err(e) => {
            if !args.quiet {
                eprintln!("{}", i18n::t("error_generic", &[("msg", &e.to_string())]));
            }
            return ExitCode::from(2);
        }
    };

    let files = match scanner::discover_files(&check_args.paths, check_args.recursive) {
        Ok(f) => f,
        Err(e) => {
            if !args.quiet {
                eprintln!("{}", i18n::t("error_generic", &[("msg", &e.to_string())]));
            }
            return ExitCode::from(2);
        }
    };

    if files.is_empty() {
        if !args.quiet {
            eprintln!("{}", i18n::t("error_no_files", &[]));
        }
        return ExitCode::from(2);
    }

    let min_confidence = check_args.min_confidence.to_confidence();
    let jobs = resolve_jobs(check_args.jobs);
    let reports = analyze_files(&files, check_args.deep, min_confidence, jobs, &c2pa_trust);

    if args.quiet {
        // Quiet mode: just exit code
    } else if args.json {
        output::print_json(&reports);
    } else {
        output::print_human(&reports);
    }

    // Exit 0 if any AI detected, 1 if none
    if reports.iter().any(|r| r.ai_generated) {
        ExitCode::from(0)
    } else {
        ExitCode::from(1)
    }
}

#[cfg(not(target_arch = "wasm32"))]
fn cmd_info(info_args: &cli::InfoArgs) -> ExitCode {
    let path = &info_args.file;

    if !path.exists() {
        eprintln!(
            "{}",
            i18n::t("error_not_found", &[("path", &path.display().to_string())])
        );
        return ExitCode::from(2);
    }

    let c2pa_trust = match info_args.c2pa_trust.to_trust_options() {
        Ok(opts) => opts,
        Err(e) => {
            eprintln!("{}", i18n::t("error_generic", &[("msg", &e.to_string())]));
            return ExitCode::from(2);
        }
    };

    let report = detector::run_all_detectors_with_trust(path, true, &c2pa_trust);
    let xmp_props = detector::xmp::dump_info(path).unwrap_or_default();
    let exif_fields = detector::exif::dump_info(path).unwrap_or_default();
    let mp4_meta = detector::mp4_metadata::dump_info(path).unwrap_or_default();
    let id3_tags = detector::id3_metadata::dump_info(path).unwrap_or_default();
    let wav_meta = detector::wav_metadata::dump_info(path).unwrap_or_default();

    output::print_info(
        &report,
        &xmp_props,
        &exif_fields,
        &mp4_meta,
        &id3_tags,
        &wav_meta,
    );

    ExitCode::from(0)
}

#[cfg(all(test, not(target_arch = "wasm32")))]
mod tests {
    use super::*;
    use clap::Parser;
    use image::{Rgb, RgbImage};

    #[test]
    fn check_args_parses_jobs_flag_and_rejects_zero() {
        // Default: None (resolves to >= 1)
        let cli_default = Cli::try_parse_from(["aic", "check", "a.png"]).unwrap();
        let Command::Check(check_default) = cli_default.command else {
            panic!("expected Check command");
        };
        assert_eq!(check_default.jobs, None);
        assert!(resolve_jobs(check_default.jobs) >= 1);

        // Explicit --jobs 1
        let cli_one = Cli::try_parse_from(["aic", "check", "--jobs", "1", "a.png"]).unwrap();
        let Command::Check(check_one) = cli_one.command else {
            panic!("expected Check command");
        };
        assert_eq!(check_one.jobs.map(NonZeroUsize::get), Some(1));
        assert_eq!(resolve_jobs(check_one.jobs), 1);

        // Explicit -j 4
        let cli_four = Cli::try_parse_from(["aic", "check", "-j", "4", "a.png"]).unwrap();
        let Command::Check(check_four) = cli_four.command else {
            panic!("expected Check command");
        };
        assert_eq!(check_four.jobs.map(NonZeroUsize::get), Some(4));
        assert_eq!(resolve_jobs(check_four.jobs), 4);

        // Invalid --jobs 0 must fail clap parsing
        assert!(Cli::try_parse_from(["aic", "check", "--jobs", "0", "a.png"]).is_err());
        assert!(Cli::try_parse_from(["aic", "check", "-j", "0", "a.png"]).is_err());
    }

    #[test]
    fn check_and_info_parse_c2pa_trust_flags() {
        let cli = Cli::try_parse_from([
            "aic",
            "check",
            "--c2pa-trust-anchors",
            "roots.pem",
            "--c2pa-allowed-list",
            "allowed.pem",
            "--no-c2pa-trust-check",
            "a.png",
        ])
        .unwrap();
        let Command::Check(check) = cli.command else {
            panic!("expected Check command");
        };
        assert_eq!(
            check.c2pa_trust.c2pa_trust_anchors.as_deref(),
            Some(Path::new("roots.pem"))
        );
        assert_eq!(
            check.c2pa_trust.c2pa_allowed_list.as_deref(),
            Some(Path::new("allowed.pem"))
        );
        assert!(check.c2pa_trust.no_c2pa_trust_check);

        let info_cli =
            Cli::try_parse_from(["aic", "info", "--c2pa-trust-anchors", "roots.pem", "a.png"])
                .unwrap();
        let Command::Info(info) = info_cli.command else {
            panic!("expected Info command");
        };
        assert_eq!(
            info.c2pa_trust.c2pa_trust_anchors.as_deref(),
            Some(Path::new("roots.pem"))
        );
        assert!(!info.c2pa_trust.no_c2pa_trust_check);
    }

    #[test]
    fn analyze_files_parallel_preserves_order_and_matches_sequential() {
        i18n::init_locale(Some("en"));
        let dir = tempfile::tempdir().unwrap();

        let names = [
            "01_midjourney_test.png",
            "02_plain_image.png",
            "03_dalle_sample.png",
            "04_another_plain.png",
            "05_suno_clip.png",
        ];
        let mut files = Vec::with_capacity(names.len());
        for (idx, name) in names.iter().enumerate() {
            let path = dir.path().join(name);
            let img = RgbImage::from_pixel(64, 64, Rgb([idx as u8 * 30, 120, 180]));
            img.save(&path).unwrap();
            files.push(path);
        }
        files.sort();

        let trust = C2paTrustOptions::default();
        let seq = analyze_files(&files, true, Confidence::Low, 1, &trust);
        let par = analyze_files(&files, true, Confidence::Low, 4, &trust);

        assert_eq!(seq.len(), files.len());
        assert_eq!(par.len(), files.len());

        // Order must match sorted input files
        let par_paths: Vec<&PathBuf> = par.iter().map(|r| &r.path).collect();
        let expected_paths: Vec<&PathBuf> = files.iter().collect();
        assert_eq!(par_paths, expected_paths);

        // Serialized JSON reports must be identical
        let seq_json = serde_json::to_string(&seq).unwrap();
        let par_json = serde_json::to_string(&par).unwrap();
        assert_eq!(seq_json, par_json);
    }
}
