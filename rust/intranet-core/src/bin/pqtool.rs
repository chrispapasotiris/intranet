//! Εργαλείο υπογραφής releases: keygen / sign / verify με ML-DSA-65.
use std::{env, fs};
fn main() {
    let a: Vec<String> = env::args().collect();
    match a.get(1).map(|s| s.as_str()) {
        Some("keygen") => println!("{}", intranet_core::pq::dsa_keygen().expect("keygen")),
        Some("sign") => {
            let data = fs::read(&a[3]).expect("file");
            println!("{}", intranet_core::pq::dsa_sign(&a[2], &data).expect("sign"));
        }
        Some("verify") => {
            let data = fs::read(&a[3]).expect("file");
            let ok = intranet_core::pq::dsa_verify(&a[2], &data, &a[4]);
            println!("{}", ok);
            if !ok { std::process::exit(1); }
        }
        _ => { eprintln!("usage: pqtool keygen | sign <sk_b64> <file> | verify <vk_b64> <file> <sig_b64>"); std::process::exit(1); }
    }
}
