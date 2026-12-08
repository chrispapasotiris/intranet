import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalize } from '../ui/core/urls.js';

test('youtube: si φεύγει, v μένει', () => {
  const r = canonicalize('https://www.youtube.com/watch?v=abc123&si=xyz&utm_source=x');
  assert.equal(r.url, 'https://youtube.com/watch?v=abc123');
});
test('youtu.be → watch', () => {
  assert.equal(canonicalize('https://youtu.be/abc123?t=42').url, 'https://youtube.com/watch?v=abc123&t=42');
});
test('instagram: igshid φεύγει, path μένει', () => {
  assert.equal(canonicalize('https://www.instagram.com/reel/XYZ/?igshid=abc').url, 'https://instagram.com/reel/XYZ/');
});
test('άγνωστος host: utm φεύγει, λειτουργικό id μένει', () => {
  assert.equal(canonicalize('https://example.org/page?id=7&utm_medium=x').url, 'https://example.org/page?id=7');
});
test('wrapper ξετυλίγεται τοπικά', () => {
  assert.equal(canonicalize('https://l.instagram.com/?u=https%3A%2F%2Fexample.org%2Fa%3Fb%3D1').url, 'https://example.org/a?b=1');
});
test('javascript: απορρίπτεται', () => {
  assert.throws(() => canonicalize('javascript:alert(1)'), /http/);
});
