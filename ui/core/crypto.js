/* Backup crypto: μία υλοποίηση (Rust/wasm). v2 Argon2id default, legacy v1 open. */
import { core } from './wasm.js';
export async function encryptBackup(json, pass) { return (await core()).seal(json, pass); }
export async function decryptBackup(text, pass) { return (await core()).open(text, pass); }
