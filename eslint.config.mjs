const browser = {
  window: 'readonly', document: 'readonly', navigator: 'readonly', localStorage: 'readonly',
  sessionStorage: 'readonly', location: 'readonly', history: 'readonly', screen: 'readonly',
  matchMedia: 'readonly', IntersectionObserver: 'readonly', MutationObserver: 'readonly',
  ResizeObserver: 'readonly', alert: 'readonly', confirm: 'readonly', prompt: 'readonly',
  setTimeout: 'readonly', clearTimeout: 'readonly', setInterval: 'readonly', clearInterval: 'readonly',
  requestAnimationFrame: 'readonly', cancelAnimationFrame: 'readonly', crypto: 'readonly',
  indexedDB: 'readonly', URL: 'readonly', Blob: 'readonly', FileReader: 'readonly',
  TextEncoder: 'readonly', TextDecoder: 'readonly', btoa: 'readonly', atob: 'readonly',
  globalThis: 'readonly', console: 'readonly', MediaMetadata: 'readonly', Audio: 'readonly', AudioContext: 'readonly', webkitAudioContext: 'readonly', URLSearchParams: 'readonly', File: 'readonly',
  FileList: 'readonly', FormData: 'readonly', fetch: 'readonly', AbortController: 'readonly',
  performance: 'readonly', getComputedStyle: 'readonly', HTMLElement: 'readonly', Element: 'readonly',
  Node: 'readonly', Event: 'readonly', CustomEvent: 'readonly', DOMParser: 'readonly',
  Image: 'readonly', Audio: 'readonly', structuredClone: 'readonly', queueMicrotask: 'readonly'
};
const strict = {
  'no-redeclare': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error',
  'no-const-assign': 'error', 'no-dupe-args': 'error', 'no-func-assign': 'error',
  'no-import-assign': 'error', 'no-self-assign': 'error', 'no-undef': 'error'
};
export default [
  { ignores: ['ui/vendor/**', 'android/**', 'node_modules/**', 'scripts/**'] },
  { files: ['ui/**/*.js'], languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: browser }, rules: strict },
  { files: ['tests/**/*.mjs', 'eslint.config.mjs'], languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...browser, process: 'readonly', require: 'readonly', module: 'readonly', __dirname: 'readonly' } }, rules: { ...strict, 'no-undef': 'off' } }
];
