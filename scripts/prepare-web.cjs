const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const babel = require('@babel/core');
const esbuild = require('esbuild');

const projectRoot = path.resolve(__dirname, '..');
const webDirectory = path.join(projectRoot, 'www');
const webFiles = ['index.html', 'firebase-config.js', 'finance_1.png'];

fs.mkdirSync(webDirectory, { recursive: true });

for (const file of webFiles) {
  const source = path.join(projectRoot, file);
  if (!fs.existsSync(source)) {
    throw new Error(`Required app file not found: ${file}`);
  }
  fs.copyFileSync(source, path.join(webDirectory, file));
}

const fontSourceDirectory = path.join(
  projectRoot,
  'node_modules',
  '@fontsource',
  'plus-jakarta-sans',
  'files',
);
const fontOutputDirectory = path.join(webDirectory, 'files');
fs.mkdirSync(fontOutputDirectory, { recursive: true });

for (const weight of ['400', '500', '600', '700']) {
  const fontFile = `plus-jakarta-sans-latin-${weight}-normal.woff2`;
  const source = path.join(fontSourceDirectory, fontFile);
  if (!fs.existsSync(source)) {
    throw new Error(`Required font file not found: ${source}`);
  }
  fs.copyFileSync(source, path.join(fontOutputDirectory, fontFile));
}

const vendorEntry = [
  "import React from 'react';",
  "import ReactDOM from 'react-dom/client';",
  "import firebase from 'firebase/compat/app';",
  "import 'firebase/compat/auth';",
  "import 'firebase/compat/firestore';",
  "import Chart from 'chart.js/auto';",
  'window.React = React;',
  'window.ReactDOM = ReactDOM;',
  'window.firebase = firebase;',
  'window.Chart = Chart;',
].join('\n');

esbuild.buildSync({
  stdin: {
    contents: vendorEntry,
    resolveDir: projectRoot,
    sourcefile: 'vendor.js',
    loader: 'js',
  },
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2018',
  outfile: path.join(webDirectory, 'vendor.js'),
});

execFileSync(process.execPath, [
  require.resolve('tailwindcss/lib/cli.js'),
  '--input',
  path.join(__dirname, 'tailwind.css'),
  '--output',
  path.join(webDirectory, 'app.css'),
  '--config',
  path.join(projectRoot, 'tailwind.config.cjs'),
  '--minify',
], { stdio: 'inherit' });

const indexPath = path.join(webDirectory, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

const tailwindBlockPattern = /<!-- Tailwind CSS v3 -->\s*<script src="https:\/\/cdn\.tailwindcss\.com"><\/script>\s*<script>[\s\S]*?<\/script>/;
if (!tailwindBlockPattern.test(html)) {
  throw new Error('Tailwind CDN configuration was not found in index.html');
}
html = html.replace(tailwindBlockPattern, '<link rel="stylesheet" href="./app.css" />');

const bundledScriptUrls = [
  'https://unpkg.com/react@18/umd/react.production.min.js',
  'https://unpkg.com/react-dom@18/umd/react-dom.production.min.js',
  'https://unpkg.com/@babel/standalone/babel.min.js',
  'https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore-compat.js',
  'https://cdn.jsdelivr.net/npm/chart.js',
];

for (const url of bundledScriptUrls) {
  const escapedUrl = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const scriptPattern = new RegExp(`<script\\b[^>]*\\bsrc="${escapedUrl}"[^>]*><\\/script>`, 'g');
  const matches = html.match(scriptPattern);
  if (!matches || matches.length !== 1) {
    throw new Error(`Expected one script tag for ${url} in index.html`);
  }
  html = html.replace(scriptPattern, '');
}

html = html.replace(
  '<script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>',
  '<script async src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>',
);
html = html.replace(
  '<script src="https://unpkg.com/lucide@latest"></script>',
  '<script async src="https://unpkg.com/lucide@latest"></script>',
);
html = html.replace(
  /^\s*@import url\('https:\/\/fonts\.googleapis\.com[^']+'\);\s*\r?\n/m,
  '',
);

const babelScriptPattern = /<script type="text\/babel">([\s\S]*?)<\/script>/;
const babelScript = html.match(babelScriptPattern);
if (!babelScript) {
  throw new Error('React application script was not found in index.html');
}

const compiledScript = babel.transformSync(babelScript[1], {
  presets: [[require.resolve('@babel/preset-react'), { runtime: 'classic' }]],
  sourceType: 'script',
});
html = html.replace(babelScriptPattern, () => `<script>\n${compiledScript.code}\n</script>`);

html = html.replace(
  /<script src="\.\/firebase-config\.js"><\/script>/,
  '<script src="./vendor.js"></script>\n  <script src="./firebase-config.js"></script>',
);
if (!html.includes('<script src="./vendor.js"></script>')) {
  throw new Error('Could not insert local vendor bundle into index.html');
}

fs.writeFileSync(indexPath, html);

console.log('Prepared web assets and local runtime bundles in www/');
