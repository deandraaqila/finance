const fs = require('fs');
const path = require('path');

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

console.log(`Prepared ${webFiles.length} web assets in www/`);
