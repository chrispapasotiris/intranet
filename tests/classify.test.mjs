import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../ui/core/classify.js';

test('mime image → image', () => assert.equal(classify('image/png', 'x.bin'), 'image'));
test('mime video → video', () => assert.equal(classify('video/mp4', 'x.bin'), 'video'));
test('χωρίς mime, επέκταση φωτογραφίας → image', () => assert.equal(classify('', 'photo.JPG'), 'image'));
test('χωρίς mime, επέκταση βίντεο → video', () => assert.equal(classify('', 'clip.mkv'), 'video'));
test('άγνωστο → video fallback', () => assert.equal(classify('', 'file.bin'), 'video'));
