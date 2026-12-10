//! Μία υλοποίηση επαλήθευσης για import/export/move/integrity — όχι τέσσερις.
use sha2::{Digest, Sha256};
use std::fs::File;
use std::io::{BufReader, Read};

fn hex(b: &[u8]) -> String { b.iter().map(|x| format!("{:02x}", x)).collect() }
pub fn sha256_bytes(b: &[u8]) -> String { hex(&Sha256::digest(b)) }
pub fn sha256_file(path: &str) -> Result<String, String> {
    let f = File::open(path).map_err(|e| e.to_string())?;
    let mut r = BufReader::new(f);
    let mut h = Sha256::new();
    let mut buf = [0u8; 1 << 20];
    loop {
        let n = r.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 { break; }
        h.update(&buf[..n]);
    }
    Ok(hex(&h.finalize()))
}
pub fn verify_copy(src: &str, dst: &str) -> Result<String, String> {
    let a = sha256_file(src)?;
    let b = sha256_file(dst)?;
    if a != b { return Err("Ασυμφωνία hash πηγής/προορισμού".into()); }
    Ok(a)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn known_vector() {
        assert_eq!(sha256_bytes(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }
    #[test]
    fn copy_verify() {
        let d = std::env::temp_dir();
        let a = d.join("ic_a.bin"); let b = d.join("ic_b.bin"); let c = d.join("ic_c.bin");
        std::fs::write(&a, b"intranet").unwrap();
        std::fs::write(&b, b"intranet").unwrap();
        std::fs::write(&c, b"altered").unwrap();
        assert!(verify_copy(a.to_str().unwrap(), b.to_str().unwrap()).is_ok());
        assert!(verify_copy(a.to_str().unwrap(), c.to_str().unwrap()).is_err());
    }
}
