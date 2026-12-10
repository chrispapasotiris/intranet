//! LAN sync: newest-wins ανά id (ή sha256 για links), tombstones ως κανονικές εγγραφές.
use serde_json::Value;

const ARR: [&str; 5] = ["creators", "categories", "items", "links", "collections"];
fn key_of(rec: &Value, arr: &str) -> String {
    if arr == "links" { rec["sha256"].as_str().unwrap_or("").to_string() }
    else { rec["id"].as_str().unwrap_or("").to_string() }
}
fn stamp(rec: &Value) -> String { rec["updatedAt"].as_str().unwrap_or("").to_string() }
pub fn merge(local: &str, remote: &str) -> Result<String, String> {
    let mut l: Value = serde_json::from_str(local).map_err(|e| e.to_string())?;
    let r: Value = serde_json::from_str(remote).map_err(|e| e.to_string())?;
    for arr in ARR {
        let la = l[arr].as_array_mut().ok_or("λείπει πίνακας")?;
        let ra = r[arr].as_array().ok_or("λείπει πίνακας")?;
        for rec in ra {
            let k = key_of(rec, arr);
            if k.is_empty() { continue; }
            match la.iter_mut().find(|x| key_of(x, arr) == k) {
                Some(cur) => { if stamp(rec) > stamp(cur) { *cur = rec.clone(); } }
                None => la.push(rec.clone()),
            }
        }
    }
    Ok(l.to_string())
}
#[cfg(test)]
mod tests {
    use super::*;
    fn doc(ts: &str, deleted: bool) -> String {
        serde_json::json!({
            "creators": [], "categories": [],
            "items": [{"id":"a","updatedAt":ts,"deleted":deleted,"title":"t"}],
            "links": [{"sha256":"s","updatedAt":ts,"url":"u"}],
            "collections": []
        }).to_string()
    }
    #[test]
    fn newer_remote_wins_and_tombstone_wins() {
        let l = doc("2026-01-01T00:00:00Z", false);
        let r = doc("2026-01-02T00:00:00Z", true);
        let m: Value = serde_json::from_str(&merge(&l, &r).unwrap()).unwrap();
        assert_eq!(m["items"][0]["deleted"], true);
        let back: Value = serde_json::from_str(&merge(&r, &l).unwrap()).unwrap();
        assert_eq!(back["items"][0]["deleted"], true);
    }
    #[test]
    fn local_only_preserved() {
        let l = doc("2026-01-01T00:00:00Z", false);
        let r = serde_json::json!({"creators":[],"categories":[],"items":[],"links":[],"collections":[]}).to_string();
        let m: Value = serde_json::from_str(&merge(&l, &r).unwrap()).unwrap();
        assert_eq!(m["items"].as_array().unwrap().len(), 1);
    }
}
