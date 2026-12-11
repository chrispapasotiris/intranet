//! Envelope v2: Argon2id (memory-hard) + AES-256-GCM. Το v1 (PBKDF2-150k) ανοίγει ακόμα.
//! Grover: AES-256 -> 128-bit effective· Argon2id κάνει κάθε μαντεψιά ακριβή σε μνήμη,
//! οπότε η κβαντική/παραλληλική brute-force παύει να είναι φθηνή.
use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use pbkdf2::pbkdf2_hmac;
use sha2::Sha256;

const M_KIB: u32 = 65536;
const T_COST: u32 = 3;
const P_COST: u32 = 1;

fn key_v2(pass: &str, salt: &[u8], m: u32, t: u32, p: u32) -> Result<[u8; 32], String> {
    let params = Params::new(m, t, p, Some(32)).map_err(|e| e.to_string())?;
    let a = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut k = [0u8; 32];
    a.hash_password_into(pass.as_bytes(), salt, &mut k).map_err(|e| e.to_string())?;
    Ok(k)
}
fn key_v1(pass: &str, salt: &[u8]) -> [u8; 32] {
    let mut k = [0u8; 32];
    pbkdf2_hmac::<Sha256>(pass.as_bytes(), salt, 150_000, &mut k);
    k
}
fn encrypt(key: &[u8; 32], iv: &[u8], pt: &[u8]) -> Result<Vec<u8>, String> {
    if iv.len() != 12 { return Err("Άκυρο μήκος IV".into()); }
    let c = Aes256Gcm::new_from_slice(key).map_err(|e| e.to_string())?;
    c.encrypt(Nonce::from_slice(iv), pt).map_err(|e| e.to_string())
}
fn decrypt(key: &[u8; 32], iv: &[u8], ct: &[u8]) -> Result<Vec<u8>, String> {
    if iv.len() != 12 { return Err("Άκυρο μήκος IV".into()); }
    let c = Aes256Gcm::new_from_slice(key).map_err(|e| e.to_string())?;
    c.decrypt(Nonce::from_slice(iv), ct).map_err(|_| "Λάθος κωδικός ή κατεστραμμένο αντίγραφο".to_string())
}
pub fn seal(json: &str, pass: &str) -> Result<String, String> {
    let salt: [u8; 16] = rand::random();
    let iv: [u8; 12] = rand::random();
    let k = key_v2(pass, &salt, M_KIB, T_COST, P_COST)?;
    let ct = encrypt(&k, &iv, json.as_bytes())?;
    Ok(serde_json::json!({
        "app": "intranet", "enc": 2, "kdf": "argon2id",
        "m": M_KIB, "t": T_COST, "p": P_COST,
        "salt": B64.encode(salt), "iv": B64.encode(iv), "ct": B64.encode(ct)
    }).to_string())
}
pub fn seal_v1(json: &str, pass: &str) -> Result<String, String> {
    let salt: [u8; 16] = rand::random();
    let iv: [u8; 12] = rand::random();
    let k = key_v1(pass, &salt);
    let ct = encrypt(&k, &iv, json.as_bytes())?;
    Ok(serde_json::json!({
        "app": "intranet", "enc": true,
        "salt": B64.encode(salt), "iv": B64.encode(iv), "ct": B64.encode(ct)
    }).to_string())
}
pub fn open(text: &str, pass: &str) -> Result<String, String> {
    let v: serde_json::Value = serde_json::from_str(text).map_err(|e| e.to_string())?;
    let enc = v.get("enc");
    let (key, iv, ct) = match enc {
        Some(serde_json::Value::Bool(true)) => {
            let salt = B64.decode(v["salt"].as_str().ok_or("λείπει salt")?).map_err(|e| e.to_string())?;
            let iv = B64.decode(v["iv"].as_str().ok_or("λείπει iv")?).map_err(|e| e.to_string())?;
            let ct = B64.decode(v["ct"].as_str().ok_or("λείπει ct")?).map_err(|e| e.to_string())?;
            (key_v1(pass, &salt), iv, ct)
        }
        Some(serde_json::Value::Number(n)) if n.as_u64() == Some(2) => {
            let salt = B64.decode(v["salt"].as_str().ok_or("λείπει salt")?).map_err(|e| e.to_string())?;
            let iv = B64.decode(v["iv"].as_str().ok_or("λείπει iv")?).map_err(|e| e.to_string())?;
            let ct = B64.decode(v["ct"].as_str().ok_or("λείπει ct")?).map_err(|e| e.to_string())?;
            let m = v["m"].as_u64().unwrap_or(M_KIB as u64) as u32;
            let t = v["t"].as_u64().unwrap_or(T_COST as u64) as u32;
            let p = v["p"].as_u64().unwrap_or(P_COST as u64) as u32;
            (key_v2(pass, &salt, m, t, p)?, iv, ct)
        }
        _ => return Ok(text.to_string()),
    };
    let pt = decrypt(&key, &iv, &ct)?;
    String::from_utf8(pt).map_err(|e| e.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn v2_roundtrip_and_wrong_pass() {
        let s = seal("{\"items\":[]}", "κωδικός").unwrap();
        assert_eq!(open(&s, "κωδικός").unwrap(), "{\"items\":[]}");
        assert!(open(&s, "λάθος").is_err());
    }
    #[test]
    fn legacy_v1_still_opens() {
        let s = seal_v1("{\"a\":1}", "παλιός").unwrap();
        assert_eq!(open(&s, "παλιός").unwrap(), "{\"a\":1}");
        assert!(open(&s, "λάθος").is_err());
    }
    #[test]
    fn plain_passthrough() {
        assert_eq!(open("{\"a\":1}", "x").unwrap(), "{\"a\":1}");
    }
    #[test]
    fn tampered_iv_rejected() {
        let s = seal("{\"a\":1}", "x").unwrap();
        let mut v: serde_json::Value = serde_json::from_str(&s).unwrap();
        v["iv"] = serde_json::Value::String(B64.encode([0u8; 11]));
        assert!(open(&v.to_string(), "x").is_err());
    }
}
/// Μεταφορά sync: AES-256-GCM με ωμό κλειδί (από hybrid KEM), χωρίς passphrase.
pub fn seal_with_key(json: &str, key: &[u8; 32]) -> Result<String, String> {
    let iv: [u8; 12] = rand::random();
    let ct = encrypt(key, &iv, json.as_bytes())?;
    Ok(serde_json::json!({ "app": "intranet", "enc": "key", "iv": B64.encode(iv), "ct": B64.encode(ct) }).to_string())
}
pub fn open_with_key(text: &str, key: &[u8; 32]) -> Result<String, String> {
    let v: serde_json::Value = serde_json::from_str(text).map_err(|e| e.to_string())?;
    if v.get("enc").and_then(|x| x.as_str()) != Some("key") { return Err("Ξένο σχήμα μεταφοράς".into()); }
    let iv = B64.decode(v["iv"].as_str().unwrap_or("")).map_err(|e| e.to_string())?;
    let ct = B64.decode(v["ct"].as_str().unwrap_or("")).map_err(|e| e.to_string())?;
    let pt = decrypt(key, &iv, &ct)?;
    String::from_utf8(pt).map_err(|e| e.to_string())
}
#[cfg(test)]
mod key_tests {
    use super::*;
    #[test]
    fn key_envelope_roundtrip_and_wrong_key() {
        let k: [u8; 32] = rand::random();
        let s = seal_with_key("{\"a\":1}", &k).unwrap();
        assert_eq!(open_with_key(&s, &k).unwrap(), "{\"a\":1}");
        let bad: [u8; 32] = rand::random();
        assert!(open_with_key(&s, &bad).is_err());
    }
}
