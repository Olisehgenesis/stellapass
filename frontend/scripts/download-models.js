/**
 * Script to download face-api.js model weights into public/models/.
 * Run: node scripts/download-models.js
 */
const https = require('https');
const fs    = require('fs');
const path  = require('path');

const BASE_URL = 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights';
const OUT_DIR  = path.join(__dirname, '..', 'public', 'models');

const MODEL_FILES = [
  'ssd_mobilenetv1_model-weights_manifest.json',
  'ssd_mobilenetv1_model-shard1',
  'face_landmark_68_model-weights_manifest.json',
  'face_landmark_68_model-shard1',
  'face_recognition_model-weights_manifest.json',
  'face_recognition_model-shard1',
  'face_recognition_model-shard2',
  'tiny_face_detector_model-weights_manifest.json',
  'tiny_face_detector_model-shard1',
];

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

async function download(filename) {
  return new Promise((resolve, reject) => {
    const dest = path.join(OUT_DIR, filename);
    if (fs.existsSync(dest)) {
      console.log(`  SKIP  ${filename} (already exists)`);
      return resolve();
    }
    const file = fs.createWriteStream(dest);
    https.get(`${BASE_URL}/${filename}`, (res) => {
      res.pipe(file);
      file.on('finish', () => { file.close(); console.log(`  OK    ${filename}`); resolve(); });
    }).on('error', (err) => { fs.unlink(dest, () => {}); reject(err); });
  });
}

(async () => {
  console.log('Downloading face-api.js model weights...');
  for (const f of MODEL_FILES) {
    await download(f);
  }
  console.log('\nDone! Models are in public/models/');
})();
