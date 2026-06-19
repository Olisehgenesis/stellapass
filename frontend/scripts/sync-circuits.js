const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const frontendCircuitsDir = path.join(repoRoot, 'frontend', 'public', 'circuits');
const frontendTempBuildDir = path.join(frontendCircuitsDir, '.tmp');
const circuitsBuildDir = fs.existsSync(frontendTempBuildDir)
  ? frontendTempBuildDir
  : path.join(repoRoot, 'circuits', 'build');

const filesToSync = [
  {
    target: 'kyc_verifier.wasm',
    sources: [
      path.join(circuitsBuildDir, 'kyc_verifier.wasm'),
      path.join(circuitsBuildDir, 'kyc_verifier_js', 'kyc_verifier.wasm'),
    ],
  },
  {
    target: 'kyc_verifier_final.zkey',
    sources: [path.join(circuitsBuildDir, 'kyc_verifier_final.zkey')],
  },
  {
    target: 'verification_key.json',
    sources: [path.join(circuitsBuildDir, 'verification_key.json')],
  },
];

function main() {
  if (!fs.existsSync(circuitsBuildDir)) {
    throw new Error(`Circuit build directory not found: ${circuitsBuildDir}`);
  }

  fs.mkdirSync(frontendCircuitsDir, { recursive: true });

  for (const file of filesToSync) {
    const source = file.sources.find((candidate) => fs.existsSync(candidate));
    const target = path.join(frontendCircuitsDir, file.target);

    if (!source) {
      throw new Error(`Expected circuit artifact not found. Tried: ${file.sources.join(', ')}`);
    }

    fs.copyFileSync(source, target);
    console.log(`Synced ${path.relative(repoRoot, source)} -> ${path.relative(repoRoot, target)}`);
  }

  console.log(`Circuit assets are ready in ${path.relative(repoRoot, frontendCircuitsDir)}`);
}

main();
