import { defineConfig } from 'vite'

export default defineConfig({
  assetsInclude: ['**/*.spz', '**/*.wasm'],
  optimizeDeps: {
    exclude: ['@sparkjsdev/spark'],
  },
  build: {
    target: 'esnext',
  },
  server: {
    fs: {
      allow: ['..']
    },
  },
  // Don't transform data URLs in SparkJS
  resolve: {
    dedupe: ['three'],
  },
  // Ensure proper WASM handling
  esbuild: {
    supported: {
      'top-level-await': true
    },
  }
})
