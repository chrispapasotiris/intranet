//! Ίδιο envelope με το JS crypto.js: {app,enc,salt,iv,ct} base64, PBKDF2-SHA256 150k, AES-256-GCM.
use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use pbkdf2::pbkdf2_hmac;
use sha2::Sha256;

fn derive(pass: &str, salt: &[u8]) -> [u8; 32] {
    let mut k = [0u8; 32];
    pbkdf2_hmac::<Sha256>(pass.as_bytes(), salt, 150_000, &mut k);
    k
}
pub fn seal(json: &str, pass: &str) -> Result<String, String> {
    let salt: [u8; 16] = rand::random();
    let iv: [u8; 12] = rand::random();
    let key = derive(pass, &salt);
    let c = Aes256Gcm::new_from_slice(&key).map_err(|e| e.to_string())?;
    let ct = c.encrypt(Nonce::from_slice(&iv), json.as_bytes()).map_err(|e| e.to_string())?;
    Ok(serde_json::json!({
        "app": "intranet", "enc": true,
        "salt": B64.encode(salt), "iv": B64.encode(iv), "ct": B64.encode(ct)
    }).to_string())
}
pub fn open(text: &str, pass: &str) -> Result<String, String> {
    let v: serde_json::Value = serde_json::from_str(text).map_err(|e| e.to_string())?;
    if v.get("enc").and_then(|x| x.as_bool()) != Some(true) { return Ok(text.to_string()); }
    let salt = B64.decode(v["salt"].as_str().ok_or("λείπει salt")?).map_err(|e| e.to_string())?;
    let iv = B64.decode(v["iv"].as_str().ok_or("λείπει iv")?).map_err(|e| e.to_string())?;
    let ct = B64.decode(v["ct"].as_str().ok_or("λείπει ct")?).map_err(|e| e.to_string())?;
    let key = derive(pass, &salt);
    let c = Aes256Gcm::new_from_slice(&key).map_err(|e| e.to_string())?;
    let pt = c.decrypt(Nonce::from_slice(&iv), ct.as_slice())
        .map_err(|_| "Λάθος κωδικός ή κατεστραμμένο αντίγραφο".to_string())?;
    String::from_utf8(pt).map_err(|e| e.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn roundtrip_and_wrong_pass() {
        let s = seal("{\"items\":[]}", "κωδικός").unwrap();
        assert_eq!(open(&s, "κωδικός").unwrap(), "{\"items\":[]}");
        assert!(open(&s, "λάθος").is_err());
    }
    #[test]
    fn plain_passthrough() {
        assert_eq!(open("{\"a\":1}", "x").unwrap(), "{\"a\":1}");
    }
}
