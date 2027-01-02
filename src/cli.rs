use clap::{Parser, Subcommand, ValueEnum};
use std::num::NonZeroUsize;
use std::path::PathBuf;

#[derive(Parser)]
#[command(
    name = "aic",
    version,
    about = "Detect AI-generated content via provenance signals"
)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Command,

    /// Output as JSON
    #[arg(long, global = true)]
    pub json: bool,

    /// Quiet mode: only set exit code, no output
    #[arg(short, long, global = true)]
    pub quiet: bool,

    /// Disable colored output
    #[arg(long, global = true)]
    pub no_color: bool,

    /// Override display language (e.g., en, zh-CN, de, ja, ko, hi, es)
    #[arg(long, global = true)]
    pub lang: Option<String>,
}

#[derive(Subcommand)]
pub enum Command {
    /// Analyze files for AI-generation signals
    Check(CheckArgs),
    /// Dump all provenance metadata for a file
    Info(InfoArgs),
}

#[derive(clap::Args, Clone, Debug, Default)]
pub struct C2paTrustArgs {
    /// Path to a PEM file of custom root trust anchor certificates for offline C2PA verification
    #[arg(long, value_name = "PEM_FILE")]
    pub c2pa_trust_anchors: Option<PathBuf>,

    /// Path to a PEM file (or SHA-256 hash list) of explicitly allowed C2PA signing certificates
    #[arg(long, value_name = "PEM_FILE")]
    pub c2pa_allowed_list: Option<PathBuf>,

    /// Disable C2PA trust-list verification (for debugging only)
    #[arg(long)]
    pub no_c2pa_trust_check: bool,
}

impl C2paTrustArgs {
    pub fn to_trust_options(&self) -> std::io::Result<aicheck::c2pa_trust::C2paTrustOptions> {
        let user_anchors_pem = self
            .c2pa_trust_anchors
            .as_deref()
            .map(std::fs::read_to_string)
            .transpose()?;
        let allowed_list_pem = self
            .c2pa_allowed_list
            .as_deref()
            .map(std::fs::read_to_string)
            .transpose()?;
        Ok(aicheck::c2pa_trust::C2paTrustOptions {
            use_bundled_anchors: !self.no_c2pa_trust_check,
            user_anchors_pem,
            allowed_list_pem,
            verify_trust: !self.no_c2pa_trust_check,
        })
    }
}

#[derive(clap::Args)]
pub struct CheckArgs {
    /// Files or directories to analyze
    #[arg(required = true)]
    pub paths: Vec<PathBuf>,

    /// Recurse into directories
    #[arg(short = 'r', long)]
    pub recursive: bool,

    /// Minimum confidence level to report
    #[arg(long, value_enum, default_value = "low")]
    pub min_confidence: ConfidenceFilter,

    /// Enable deep pixel analysis (invisible watermark detection)
    #[arg(long)]
    pub deep: bool,

    /// Number of parallel worker threads (defaults to available CPU cores; pass 1 to disable parallelism and avoid interleaved AIC_DEBUG=1 stderr output)
    #[arg(short = 'j', long, value_name = "N")]
    pub jobs: Option<NonZeroUsize>,

    #[command(flatten)]
    pub c2pa_trust: C2paTrustArgs,
}

#[derive(clap::Args)]
pub struct InfoArgs {
    /// File to inspect
    pub file: PathBuf,

    #[command(flatten)]
    pub c2pa_trust: C2paTrustArgs,
}

#[derive(Clone, ValueEnum)]
pub enum ConfidenceFilter {
    Low,
    Medium,
    High,
}

impl ConfidenceFilter {
    pub fn to_confidence(&self) -> aicheck::detector::Confidence {
        match self {
            ConfidenceFilter::Low => aicheck::detector::Confidence::Low,
            ConfidenceFilter::Medium => aicheck::detector::Confidence::Medium,
            ConfidenceFilter::High => aicheck::detector::Confidence::High,
        }
    }
}
