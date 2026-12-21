import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the same build runs from a web server or a desktop wrapper.
  base: './',
  // Reads the @contracts alias from tsconfig.json.
  resolve: { tsconfigPaths: true },
  build: {
    target: 'esnext',
    // Models stay separate files instead of being inlined into the JavaScript.
    assetsInlineLimit: 0,
  },
});
