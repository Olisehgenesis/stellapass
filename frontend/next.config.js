/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { isServer }) => {
    // Node.js module polyfills for browser-only libraries
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
      crypto: false,
      stream: false,
      os: false,
      net: false,
      tls: false,
      'node:crypto': false,
      'node:path': false,
      'node:fs': false,
      buffer: require.resolve('buffer/'),
    };

    // Enable async WASM for snarkjs
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
      layers: true,
    };

    // Increase size limit for ZK proving keys (~50 MB)
    config.performance = {
      ...config.performance,
      maxAssetSize: 50 * 1024 * 1024,
      maxEntrypointSize: 50 * 1024 * 1024,
    };

    // Exclude server-side modules from client bundle
    if (!isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        'node-fetch': false,
      };

      // Keep browser-only ZK and wallet flows bundled for the client.
      // Only truly server-side native bindings should stay out of the browser bundle.
      const nodeOnlyPackages = [
        '@stellar/stellar-base',
        'sodium-native',
        'require-addon',
        'canvas',
        '@tensorflow/tfjs-node',
        'sharp',
        '@mediapipe/tasks-vision',
      ];
      for (const pkg of nodeOnlyPackages) {
        config.resolve.alias[pkg] = false;
      }
    }

    return config;
  },

  // face-api.js and MediaPipe use singleton patterns that break React StrictMode
  reactStrictMode: false,

  // These packages contain Node.js native bindings and must never be bundled
  // for the browser. They are only used in server-side API routes or via
  // dynamic import() inside async functions in client components.
  // Allow large headers for ZK keys served as static assets
  async headers() {
    return [
      {
        source: '/circuits/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400' },
          { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
