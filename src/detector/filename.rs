use anyhow::Result;
use std::path::Path;

use super::{Confidence, Signal, SignalBuilder, SignalSource};
use crate::filename_core;

/// Detect AI signals from the filename itself.
pub fn detect(path: &Path) -> Result<Vec<Signal>> {
    let filename = match path.file_name().and_then(|f| f.to_str()) {
        Some(f) => f,
        None => return Ok(vec![]),
    };

    let Some(matched) = filename_core::detect(filename) else {
        return Ok(vec![]);
    };

    Ok(vec![SignalBuilder::new(
        SignalSource::Filename,
        Confidence::Low,
        "signal_filename_pattern",
    )
    .param("pattern", matched.pattern)
    .tool(matched.tool)
    .detail("filename", filename)
    .build()])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn test_elevenlabs_filename() {
        let path = PathBuf::from("/tmp/ElevenLabs_2026-03-11T04_15_43_Liam - Energetic.mp3");
        let signals = detect(&path).unwrap();
        assert_eq!(signals.len(), 1);
        assert_eq!(signals[0].tool, Some("elevenlabs".to_string()));
        assert_eq!(signals[0].confidence, Confidence::Low);
    }

    #[test]
    fn test_soundraw_filename() {
        let path = PathBuf::from("/tmp/soundraw_track_001.mp3");
        let signals = detect(&path).unwrap();
        assert_eq!(signals.len(), 1);
        assert_eq!(signals[0].tool, Some("soundraw".to_string()));
    }

    #[test]
    fn test_normal_filename_no_match() {
        let path = PathBuf::from("/tmp/my_song.mp3");
        let signals = detect(&path).unwrap();
        assert!(signals.is_empty());
    }

    #[test]
    fn test_midjourney_filename() {
        let path = PathBuf::from("/tmp/midjourney_v6_abc123.png");
        let signals = detect(&path).unwrap();
        assert_eq!(signals.len(), 1);
        assert_eq!(signals[0].tool, Some("midjourney".to_string()));
    }

    #[test]
    fn test_whole_word_ai_compounds_and_false_positive_exclusions() {
        let kling_ai = detect(&PathBuf::from("/tmp/KlingAI_scene_01.mp4")).unwrap();
        assert_eq!(kling_ai.len(), 1);
        assert_eq!(kling_ai[0].tool.as_deref(), Some("kling"));

        let sora = detect(&PathBuf::from("/tmp/sora_2026_clip.mp4")).unwrap();
        assert_eq!(sora.len(), 1);
        assert_eq!(sora[0].tool.as_deref(), Some("sora"));

        for benign in [
            "/tmp/taiwan_trip.mp4",
            "/tmp/sparkling_water.jpg",
            "/tmp/individual_track.mp3",
            "/tmp/audio_clip.wav",
        ] {
            let signals = detect(&PathBuf::from(benign)).unwrap();
            assert!(signals.is_empty(), "expected no match for {benign}");
        }
    }
}
