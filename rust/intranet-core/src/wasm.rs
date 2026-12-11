//! Μία υλοποίηση για κινητό/υπολογιστή/δοκιμές: το ίδιο crate σε wasm.
use wasm_bindgen::prelude::*;
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
fn js(e: String) -> JsValue { JsValue::from_str(&e) }
#[wasm_bindgen]
pub fn seal(json: &str, pass: &str) -> Result<String, JsValue> { crate::envelope::seal(json, pass).map_err(js) }
#[wasm_bindgen]
pub fn open(text: &str, pass: &str) -> Result<String, JsValue> { crate::envelope::open(text, pass).map_err(js) }
#[wasm_bindgen]
pub fn sha256_hex(bytes: &[u8]) -> String { crate::verify::sha256_bytes(bytes) }
#[wasm_bindgen]
pub fn merge_json(local: &str, remote: &str) -> Result<String, JsValue> { crate::merge::merge(local, remote).map_err(js) }
#[wasm_bindgen]
pub fn private_ip(ip: &str) -> bool { crate::net::is_private_ip(ip) }
#[wasm_bindgen]
pub fn sync_token() -> String { crate::net::new_token() }
#[wasm_bindgen]
pub fn pq_kem_keygen() -> Result<String, JsValue> { crate::pq::kem_keygen().map_err(js) }
#[wasm_bindgen]
pub fn pq_kem_encaps(ek: &str) -> Result<String, JsValue> { crate::pq::kem_encaps(ek).map_err(js) }
#[wasm_bindgen]
pub fn pq_kem_decaps(dk: &str, ct: &str) -> Result<String, JsValue> { crate::pq::kem_decaps(dk, ct).map_err(js) }
#[wasm_bindgen]
pub fn pq_x_keygen() -> Result<String, JsValue> { crate::pq::x_keygen().map_err(js) }
#[wasm_bindgen]
pub fn pq_x_dh(sk: &str, pk: &str) -> Result<String, JsValue> { crate::pq::x_dh(sk, pk).map_err(js) }
#[wasm_bindgen]
pub fn pq_hybrid_key(x: &str, kem: &str) -> Result<String, JsValue> { crate::pq::hybrid_key(x, kem).map_err(js) }
#[wasm_bindgen]
pub fn pq_dsa_keygen() -> Result<String, JsValue> { crate::pq::dsa_keygen().map_err(js) }
#[wasm_bindgen]
pub fn pq_dsa_sign(sk: &str, msg: &[u8]) -> Result<String, JsValue> { crate::pq::dsa_sign(sk, msg).map_err(js) }
#[wasm_bindgen]
pub fn pq_dsa_verify(vk: &str, msg: &[u8], sig: &str) -> bool { crate::pq::dsa_verify(vk, msg, sig) }
#[wasm_bindgen]
pub fn seal_key(json: &str, key_b64: &str) -> Result<String, JsValue> {
    let k = B64.decode(key_b64).map_err(|e| js(e.to_string()))?;
    let arr: [u8; 32] = k.try_into().map_err(|_| js("κλειδί 32 bytes".into()))?;
    crate::envelope::seal_with_key(json, &arr).map_err(js)
}
#[wasm_bindgen]
pub fn open_key(text: &str, key_b64: &str) -> Result<String, JsValue> {
    let k = B64.decode(key_b64).map_err(|e| js(e.to_string()))?;
    let arr: [u8; 32] = k.try_into().map_err(|_| js("κλειδί 32 bytes".into()))?;
    crate::envelope::open_with_key(text, &arr).map_err(js)
}
