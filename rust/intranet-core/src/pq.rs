//! Post-quantum: ML-KEM-768 (FIPS 203) για key establishment, ML-DSA-65 (FIPS 204)
//! για υπογραφές, X25519 ως hybrid κλασικό σκέλος. Ο συνδυασμός τους δίνει κλειδί
//! μέσω SHA-256(x25519 || mlkem) — αν σπάσει το ένα, το άλλο κρατάει.
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use ml_dsa::{Generate, KeyExport, KeyInit, Keypair, MlDsa65, Signature, SignatureEncoding, Signer, SigningKey, Verifier, VerifyingKey};
use ml_kem::{Kem, MlKem768, TryKeyInit, kem::{Decapsulate, Encapsulate}};
use sha2::{Digest, Sha256};
use x25519_dalek::{PublicKey, StaticSecret};

fn b64e(b: &[u8]) -> String { B64.encode(b) }
fn b64d(s: &str) -> Result<Vec<u8>, String> { B64.decode(s).map_err(|e| e.to_string()) }

pub fn kem_keygen() -> Result<String, String> {
    let (dk, ek) = MlKem768::generate_keypair();
    Ok(serde_json::json!({ "ek": b64e(ek.to_bytes().as_slice()), "dk": b64e(dk.to_bytes().as_slice()) }).to_string())
}
pub fn kem_encaps(ek_b64: &str) -> Result<String, String> {
    let bytes = b64d(ek_b64)?;
    let ek = ml_kem::EncapsulationKey768::new_from_slice(&bytes).map_err(|e| e.to_string())?;
    let (ct, ss) = ek.encapsulate();
    Ok(serde_json::json!({ "ct": b64e(ct.as_slice()), "ss": b64e(ss.as_slice()) }).to_string())
}
pub fn kem_decaps(dk_b64: &str, ct_b64: &str) -> Result<String, String> {
    let seed = b64d(dk_b64)?;
    let seed = ml_kem::Seed::try_from(seed.as_slice()).map_err(|e| e.to_string())?;
    let dk = ml_kem::DecapsulationKey768::from_seed(seed);
    let ct = b64d(ct_b64)?;
    let ct = ml_kem::ml_kem_768::Ciphertext::try_from(ct.as_slice()).map_err(|e| e.to_string())?;
    let ss = dk.decapsulate(&ct);
    Ok(b64e(ss.as_slice()))
}
pub fn x_keygen() -> Result<String, String> {
    let sk = StaticSecret::random_from_rng(rand_core::OsRng);
    let pk = PublicKey::from(&sk);
    Ok(serde_json::json!({ "sk": b64e(sk.as_bytes()), "pk": b64e(pk.as_bytes()) }).to_string())
}
pub fn x_dh(sk_b64: &str, pk_b64: &str) -> Result<String, String> {
    let sk_b = b64d(sk_b64)?;
    let sk_arr: [u8; 32] = sk_b.try_into().map_err(|_| "λάθος μήκος sk".to_string())?;
    let sk = StaticSecret::from(sk_arr);
    let pk_b = b64d(pk_b64)?;
    let pk_arr: [u8; 32] = pk_b.try_into().map_err(|_| "λάθος μήκος pk".to_string())?;
    let shared = sk.diffie_hellman(&PublicKey::from(pk_arr));
    Ok(b64e(shared.as_bytes()))
}
pub fn hybrid_key(x_shared_b64: &str, kem_ss_b64: &str) -> Result<String, String> {
    let x = b64d(x_shared_b64)?;
    let k = b64d(kem_ss_b64)?;
    let mut h = Sha256::new();
    h.update(&x); h.update(&k);
    Ok(b64e(&h.finalize()))
}
pub fn dsa_keygen() -> Result<String, String> {
    let sk = SigningKey::<MlDsa65>::generate();
    let vk = sk.verifying_key();
    Ok(serde_json::json!({ "sk": b64e(sk.to_bytes().as_slice()), "vk": b64e(vk.to_bytes().as_slice()) }).to_string())
}
pub fn dsa_sign(sk_b64: &str, msg: &[u8]) -> Result<String, String> {
    let b = b64d(sk_b64)?;
    let sk = SigningKey::<MlDsa65>::new_from_slice(&b).map_err(|e| e.to_string())?;
    Ok(b64e(sk.sign(msg).to_bytes().as_slice()))
}
pub fn dsa_verify(vk_b64: &str, msg: &[u8], sig_b64: &str) -> bool {
    let Ok(vb) = b64d(vk_b64) else { return false };
    let Ok(vk) = VerifyingKey::<MlDsa65>::new_from_slice(&vb) else { return false };
    let Ok(sb) = b64d(sig_b64) else { return false };
    let Ok(enc) = ml_dsa::EncodedSignature::<MlDsa65>::try_from(sb.as_slice()) else { return false };
    let Some(sig) = Signature::<MlDsa65>::decode(&enc) else { return false };
    vk.verify(msg, &sig).is_ok()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn kem_roundtrip() {
        let kp: serde_json::Value = serde_json::from_str(&kem_keygen().unwrap()).unwrap();
        let enc: serde_json::Value = serde_json::from_str(&kem_encaps(kp["ek"].as_str().unwrap()).unwrap()).unwrap();
        let ss = kem_decaps(kp["dk"].as_str().unwrap(), enc["ct"].as_str().unwrap()).unwrap();
        assert_eq!(ss, enc["ss"].as_str().unwrap());
    }
    #[test]
    fn dsa_sign_verify_tamper() {
        let kp: serde_json::Value = serde_json::from_str(&dsa_keygen().unwrap()).unwrap();
        let sk = kp["sk"].as_str().unwrap(); let vk = kp["vk"].as_str().unwrap();
        let sig = dsa_sign(sk, b"intranet release").unwrap();
        assert!(dsa_verify(vk, b"intranet release", &sig));
        assert!(!dsa_verify(vk, b"intranet release!", &sig));
    }
    #[test]
    fn hybrid_deterministic() {
        let a = hybrid_key(&b64e(&[1u8; 32]), &b64e(&[2u8; 32])).unwrap();
        let b = hybrid_key(&b64e(&[1u8; 32]), &b64e(&[2u8; 32])).unwrap();
        assert_eq!(a, b);
        assert_ne!(a, hybrid_key(&b64e(&[2u8; 32]), &b64e(&[1u8; 32])).unwrap());
    }
}
