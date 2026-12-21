import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  define: { __GAME__: 'false' },
  build: {
    outDir: 'dist-graft',
    assetsInlineLimit: 0,
    modulePreload: false,
    rollupOptions: { input: 'graft.html', output: { inlineDynamicImports: true } },
  },
});
