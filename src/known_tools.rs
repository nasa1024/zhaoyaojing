/// Known AI content generation tool name patterns (case-insensitive matching).
pub const AI_TOOL_PATTERNS: &[&str] = &[
    "dall-e",
    "dall·e",
    "dalle",
    "midjourney",
    "stable diffusion",
    "stablediffusion",
    "comfyui",
    "automatic1111",
    "a1111",
    "novelai",
    "adobe firefly",
    "firefly",
    "bing image creator",
    "copilot designer",
    "microsoft designer",
    "imagen",
    "ideogram",
    "flux",
    "leonardo.ai",
    "leonardo ai",
    "runway",
    "pika",
    "sora",
    "google veo",
    "veo",
    "kling",
    "vidu",
    "meta ai",
    "canva ai",
    "stability ai",
    "invoke ai",
    "invokeai",
    "dreamstudio",
    "nightcafe",
    "craiyon",
    "glide",
    "parti",
    "muse",
    "deepai",
    "foocus",
    "fooocus",
    "gpt-4o",
    "gpt-4",
    "gpt image",
    "openai",
    "chatgpt",
    "seedream",
    "recraft",
    "elevenlabs",
    "eleven labs",
    "suno",
    "udio",
    "soundraw",
    "aiva",
    "boomy",
    "mubert",
    "loudly.com",
    "beatoven",
    "soundful",
    // New image generation tools
    "grok",
    "gemini",
    "google ai",
    "jimeng",
    "即梦",
    "dreamina",
    "qwen",
    "通义万相",
    // New video generation tools
    "wan",
    "luma",
    "hailuo",
    "海螺",
    "pixverse",
    "genmo",
    "haiper",
    // New audio generation tools
    "hume",
    "fish audio",
];

/// Check if a string contains any known AI tool pattern (case-insensitive).
/// Returns the matched tool name if found.
pub fn match_ai_tool(text: &str) -> Option<&'static str> {
    let lower = text.to_lowercase();
    AI_TOOL_PATTERNS
        .iter()
        .find(|&&pattern| contains_word(&lower, pattern))
        .copied()
}

/// Substring match that refuses to start or end inside a Latin word, so short
/// names such as "udio", "vidu" or "parti" do not fire on "audio",
/// "individual" or "particle". Digits, punctuation, underscores and CJK text
/// still count as boundaries, which keeps "wan2.6", "dall-e3" and
/// "gemini_generated_image" matching.
pub(crate) fn contains_word(haystack: &str, pattern: &str) -> bool {
    let is_letter = |c: Option<char>| c.is_some_and(|c| c.is_ascii_alphabetic());
    haystack.match_indices(pattern).any(|(start, matched)| {
        let before = haystack[..start].chars().next_back();
        let after = haystack[start + matched.len()..].chars().next();
        let joins_before = is_letter(pattern.chars().next()) && is_letter(before);
        let joins_after = is_letter(pattern.chars().next_back()) && is_letter(after);
        !(joins_before || joins_after)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_match_known_tools() {
        assert_eq!(match_ai_tool("DALL-E 3/OpenAI"), Some("dall-e"));
        assert_eq!(match_ai_tool("Adobe Firefly 2.0"), Some("adobe firefly"));
        assert_eq!(match_ai_tool("Canon EOS R5"), None);
        assert_eq!(match_ai_tool("ComfyUI v1.2"), Some("comfyui"));
        assert_eq!(match_ai_tool("Midjourney v6"), Some("midjourney"));
        assert_eq!(match_ai_tool("Dreamina by ByteDance"), Some("dreamina"));
        assert_eq!(match_ai_tool("Made with Google AI"), Some("google ai"));
        assert_eq!(match_ai_tool("Wan 2.6"), Some("wan"));
        assert_eq!(match_ai_tool("Qwen VL Image"), Some("qwen"));
        assert_eq!(match_ai_tool("wan2.6_t2v"), Some("wan"));
        assert_eq!(match_ai_tool("Gemini_Generated_Image_x1"), Some("gemini"));
        assert_eq!(match_ai_tool("即梦AI"), Some("即梦"));
        assert_eq!(match_ai_tool("Adobe_Firefly"), Some("firefly"));
        assert_eq!(match_ai_tool("doubao-seedream-4-0"), Some("seedream"));
        assert_eq!(match_ai_tool("kling-ai"), Some("kling"));
        assert_eq!(match_ai_tool("gpt-4o-audio-preview"), Some("gpt-4o"));
    }

    #[test]
    fn test_no_match_inside_ordinary_words() {
        assert_eq!(match_ai_tool("SoundHandler audio track"), None);
        assert_eq!(match_ai_tool("individual particle influx"), None);
        assert_eq!(match_ai_tool("swan lake"), None);
        assert_eq!(match_ai_tool("Lavf60 audio"), None);
        assert_eq!(match_ai_tool("Museum guide"), None);
    }
}
