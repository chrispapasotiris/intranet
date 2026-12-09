import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

test('boot smoke: το app.js ζωγραφίζει πραγματικό UI χωρίς σφάλμα', async () => {
  const html = fs.readFileSync('ui/index.html', 'utf8');
  const dom = new JSDOM(html, { url: 'https://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  def('window', window);
  def('document', window.document);
  def('navigator', window.navigator);
  def('localStorage', window.localStorage);
  def('Audio', window.Audio);
  def('MediaMetadata', window.MediaMetadata || function MediaMetadata(init) { Object.assign(this, init); });
  global.matchMedia = window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
  global.IntersectionObserver = window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  global.MutationObserver = window.MutationObserver = class { observe() {} disconnect() {} };
  global.alert = () => {};
  window.Capacitor = { isNativePlatform: () => false, convertFileSrc: p => p, Plugins: {} };
  await import('../ui/app.js');
  await new Promise(r => setTimeout(r, 60));
  assert.ok(window.document.querySelector('.topbar'), 'λείπει η πάνω μπάρα');
  assert.ok(window.document.querySelector('.filterrow'), 'λείπει η γραμμή φίλτρων');
  assert.ok(window.document.querySelector('.drawer'), 'λείπει το συρτάρι');
});
