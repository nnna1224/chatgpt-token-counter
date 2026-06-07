use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

#[derive(Debug, Clone, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
    #[serde(default)]
    pub name: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct MessageCount {
    pub role: String,
    pub name: Option<String>,
    pub content_tokens: usize,
    pub name_tokens: usize,
    pub structural_tokens: usize,
    pub total_tokens: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct CountReport {
    pub app: String,
    pub version: String,
    pub model: String,
    pub encoding: String,
    pub method: String,
    pub tokens_per_message: usize,
    pub tokens_per_name: usize,
    pub assistant_reply_primer_tokens: usize,
    pub message_count: usize,
    pub content_tokens: usize,
    pub structural_tokens: usize,
    pub total_tokens: usize,
    pub messages: Vec<MessageCount>,
}

fn encoding_name_for_model(model: &str) -> &'static str {
    let m = model.to_ascii_lowercase();
    if m.starts_with("gpt-5")
        || m.contains("gpt-4o")
        || m.contains("gpt-4.1")
        || m.contains("gpt-4.5")
        || m.starts_with("o1")
        || m.starts_with("o3")
        || m.starts_with("o4")
        || m == "chatgpt-latest"
        || m == "gpt-5-chat-latest"
    {
        "o200k_base"
    } else {
        "cl100k_base"
    }
}

fn chat_overhead_for_model(_model: &str) -> (usize, usize, usize) {
    // OpenAI CookbookのChat Completions用カウント式に基づく。
    // モデル側のメッセージシリアライズは将来変わる可能性があるため、
    // レポート内に方式名と係数を必ず記録する。
    let tokens_per_message = 3;
    let tokens_per_name = 1;
    let assistant_reply_primer_tokens = 3;
    (tokens_per_message, tokens_per_name, assistant_reply_primer_tokens)
}

#[wasm_bindgen]
pub fn count_chat_json(model: &str, messages_json: &str) -> Result<JsValue, JsValue> {
    let messages: Vec<ChatMessage> = serde_json::from_str(messages_json)
        .map_err(|e| JsValue::from_str(&format!("messages JSON parse error: {e}")))?;

    let encoding_name = encoding_name_for_model(model);
    let enc = tiktoken::get_encoding(encoding_name)
        .ok_or_else(|| JsValue::from_str(&format!("failed to load encoding {encoding_name}")))?;

    let (tokens_per_message, tokens_per_name, assistant_reply_primer_tokens) =
        chat_overhead_for_model(model);

    let mut rows = Vec::with_capacity(messages.len());
    let mut content_tokens_sum = 0usize;
    let mut structural_tokens_sum = assistant_reply_primer_tokens;

    for msg in messages.iter() {
        let role_tokens = enc.count(&msg.role);
        let content_tokens = enc.count(&msg.content);
        let name_tokens = msg.name.as_ref().map(|n| enc.count(n) + tokens_per_name).unwrap_or(0);
        let structural_tokens = tokens_per_message + role_tokens + name_tokens;
        let total_tokens = structural_tokens + content_tokens;

        content_tokens_sum += content_tokens;
        structural_tokens_sum += structural_tokens;
        rows.push(MessageCount {
            role: msg.role.clone(),
            name: msg.name.clone(),
            content_tokens,
            name_tokens,
            structural_tokens,
            total_tokens,
        });
    }

    let report = CountReport {
        app: "TOKN ChatGPT WASM Counter".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        model: model.to_string(),
        encoding: encoding_name.to_string(),
        method: "tiktoken-compatible BPE + OpenAI Cookbook Chat Completions message overhead".to_string(),
        tokens_per_message,
        tokens_per_name,
        assistant_reply_primer_tokens,
        message_count: messages.len(),
        content_tokens: content_tokens_sum,
        structural_tokens: structural_tokens_sum,
        total_tokens: content_tokens_sum + structural_tokens_sum,
        messages: rows,
    };

    serde_wasm_bindgen::to_value(&report)
        .map_err(|e| JsValue::from_str(&format!("serialize report error: {e}")))
}

#[wasm_bindgen]
pub fn count_text(model: &str, text: &str) -> Result<usize, JsValue> {
    let encoding_name = encoding_name_for_model(model);
    let enc = tiktoken::get_encoding(encoding_name)
        .ok_or_else(|| JsValue::from_str(&format!("failed to load encoding {encoding_name}")))?;
    Ok(enc.count(text))
}
