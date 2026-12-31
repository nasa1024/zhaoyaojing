use id3::{Tag, TagLike};
use std::io::{Cursor, Read, Seek};

use crate::known_tools;

/// Known AI audio platform URL domains.
pub(crate) const AI_URL_DOMAINS: &[(&str, &str)] = &[
    ("suno.com", "suno"),
    ("udio.com", "udio"),
    ("soundraw.io", "soundraw"),
    ("aiva.ai", "aiva"),
    ("boomy.com", "boomy"),
    ("mubert.com", "mubert"),
];

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Id3HitKind {
    Comment { text: String },
    Url { frame_id: String, url: String },
    TextFrame { frame_id: String, text: String },
    ExtendedText { description: String, value: String },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Id3Hit {
    pub kind: Id3HitKind,
    pub tool: String,
}

pub(crate) fn detect_comments(tag: &Tag) -> Vec<Id3Hit> {
    let mut hits = Vec::new();
    for comment in tag.comments() {
        let text = &comment.text;
        if text.is_empty() {
            continue;
        }
        if let Some(tool_name) = known_tools::match_ai_tool(text) {
            hits.push(Id3Hit {
                kind: Id3HitKind::Comment { text: text.clone() },
                tool: tool_name.to_string(),
            });
        }
    }
    hits
}

pub(crate) fn detect_urls(tag: &Tag) -> Vec<Id3Hit> {
    let mut hits = Vec::new();
    let url_frame_ids = ["WOAS", "WOAF", "WOAR", "WORS", "WPUB"];
    for frame in tag.frames() {
        let frame_id = frame.id();
        if !url_frame_ids.contains(&frame_id) {
            continue;
        }
        if let Some(link) = frame.content().link() {
            check_url(&mut hits, frame_id, link);
        }
    }
    for ext_link in tag.extended_links() {
        check_url(&mut hits, "WXXX", &ext_link.link);
    }
    hits
}

fn check_url(hits: &mut Vec<Id3Hit>, frame_id: &str, url: &str) {
    let lower = url.to_lowercase();
    for &(domain, tool_name) in AI_URL_DOMAINS {
        if lower.contains(domain) {
            hits.push(Id3Hit {
                kind: Id3HitKind::Url {
                    frame_id: frame_id.to_string(),
                    url: url.to_string(),
                },
                tool: tool_name.to_string(),
            });
            break;
        }
    }
}

pub(crate) fn detect_text_frames(tag: &Tag) -> Vec<Id3Hit> {
    let mut hits = Vec::new();
    let check_frames = ["TENC", "TPUB", "TSSE"];
    for frame_id in &check_frames {
        if let Some(text) = tag.get(frame_id).and_then(|f| f.content().text()) {
            if let Some(tool_name) = known_tools::match_ai_tool(text) {
                hits.push(Id3Hit {
                    kind: Id3HitKind::TextFrame {
                        frame_id: (*frame_id).to_string(),
                        text: text.to_string(),
                    },
                    tool: tool_name.to_string(),
                });
            }
        }
    }
    for txxx in tag.extended_texts() {
        let combined = format!("{} {}", txxx.description, txxx.value);
        if let Some(tool_name) = known_tools::match_ai_tool(&combined) {
            hits.push(Id3Hit {
                kind: Id3HitKind::ExtendedText {
                    description: txxx.description.clone(),
                    value: txxx.value.clone(),
                },
                tool: tool_name.to_string(),
            });
        }
    }
    hits
}

pub(crate) fn detect_tag(tag: &Tag) -> Vec<Id3Hit> {
    let mut hits = Vec::new();
    hits.extend(detect_comments(tag));
    hits.extend(detect_urls(tag));
    hits.extend(detect_text_frames(tag));
    hits
}

#[allow(dead_code)]
pub(crate) fn detect_reader<R: Read + Seek>(reader: R) -> Vec<Id3Hit> {
    match Tag::read_from2(reader) {
        Ok(tag) => detect_tag(&tag),
        Err(_) => Vec::new(),
    }
}

#[allow(dead_code)]
pub(crate) fn detect_bytes(bytes: &[u8]) -> Vec<Id3Hit> {
    detect_reader(Cursor::new(bytes))
}
