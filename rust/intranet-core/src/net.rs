//! Μόνο τοπικοί peers: RFC1918 + loopback + ULA. Καμία έξοδος στο internet.
use std::net::IpAddr;
pub fn is_private_ip(ip: &str) -> bool {
    match ip.parse::<IpAddr>() {
        Ok(IpAddr::V4(v)) => {
            let o = v.octets();
            o[0] == 10 || (o[0] == 172 && (16..=31).contains(&o[1])) || (o[0] == 192 && o[1] == 168) || o[0] == 127
        }
        Ok(IpAddr::V6(v)) => v.is_loopback() || (v.segments()[0] & 0xfe00) == 0xfc00,
        Err(_) => false,
    }
}
pub fn new_token() -> String {
    const C: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    (0..8).map(|_| C[rand::random::<usize>() % C.len()] as char).collect()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn private_only() {
        assert!(is_private_ip("192.168.1.5"));
        assert!(is_private_ip("10.0.0.2"));
        assert!(is_private_ip("172.16.0.1"));
        assert!(!is_private_ip("8.8.8.8"));
        assert!(!is_private_ip("172.32.0.1"));
        assert!(!is_private_ip("not-an-ip"));
    }
    #[test]
    fn token_shape() {
        let t = new_token();
        assert_eq!(t.len(), 8);
        assert!(t.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit()));
    }
}
