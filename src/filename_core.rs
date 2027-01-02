use crate::known_tools;

/// Known AI tool filename patterns.
///
/// Matched as whole words, so "taiwan", "sparkling" or "individual" do not hit
/// a short tool name. An "ai" suffix ("KlingAI") is always accepted; other
/// compounds in common use are listed.
pub(crate) const FILENAME_PATTERNS: &[(&str, &str)] = &[
    ("elevenlabs", "elevenlabs"),
    ("suno", "suno"),
    ("udio", "udio"),
    ("soundraw", "soundraw"),
    ("aiva", "aiva"),
    ("mubert", "mubert"),
    ("boomy", "boomy"),
    ("beatoven", "beatoven"),
    ("dall-e", "dall-e"),
    ("dalle", "dall-e"),
    ("midjourney", "midjourney"),
    ("midjourneyv", "midjourney"),
    ("comfyui", "comfyui"),
    ("stability_", "stable diffusion"),
    ("novelai", "novelai"),
    ("gemini", "gemini"),
    ("imagen", "imagen"),
    ("google-ai", "google ai"),
    ("google_ai", "google ai"),
    ("dreamina", "dreamina"),
    ("jimeng", "jimeng"),
    ("qwen", "qwen"),
    ("qwenimage", "qwen"),
    ("sora", "sora"),
    ("kling", "kling"),
    ("wan", "wan"),
    ("wanx", "wan"),
    ("wanvideo", "wan"),
    ("runway", "runway"),
    ("runwayml", "runway"),
    ("runwaygen", "runway"),
    ("pika", "pika"),
    ("pikalabs", "pika"),
    ("veo", "veo"),
    ("vidu", "vidu"),
    ("luma", "luma"),
    ("hailuo", "hailuo"),
    ("pixverse", "pixverse"),
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct FilenameMatch {
    pub pattern: &'static str,
    pub tool: &'static str,
}

/// Match a filename against known AI tool patterns using whole-word boundaries.
pub(crate) fn detect(file_name: &str) -> Option<FilenameMatch> {
    let lower = file_name.to_lowercase();
    for &(pattern, tool) in FILENAME_PATTERNS {
        if known_tools::contains_word(&lower, pattern)
            || known_tools::contains_word(&lower, &format!("{pattern}ai"))
        {
            return Some(FilenameMatch { pattern, tool });
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_known_ai_tool_filenames() {
        assert_eq!(
            detect("ElevenLabs_2026-03-11T04_15_43_Liam - Energetic.mp3"),
            Some(FilenameMatch {
                pattern: "elevenlabs",
                tool: "elevenlabs",
            })
        );
        assert_eq!(
            detect("KlingAI_clip_01.mp4"),
            Some(FilenameMatch {
                pattern: "kling",
                tool: "kling",
            })
        );
        assert_eq!(
            detect("wan2.6_t2v_demo.mp4"),
            Some(FilenameMatch {
                pattern: "wan",
                tool: "wan",
            })
        );
        assert_eq!(
            detect("stability_sdxl_001.png"),
            Some(FilenameMatch {
                pattern: "stability_",
                tool: "stable diffusion",
            })
        );
    }

    #[test]
    fn rejects_false_positive_substrings_inside_words() {
        for benign in [
            "taiwan_travel_vlog.mp4",
            "sparkling_water.jpg",
            "individual_track.mp3",
            "audio_recording.wav",
            "my_song.mp3",
            "swan_lake.mp4",
            "luminous_night.png",
        ] {
            assert_eq!(
                detect(benign),
                None,
                "expected no filename match for {benign}"
            );
        }
    }
}
