import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [
    viteSingleFile(),
    {
      name: 'redirect-to-studio',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (req.url === '/') {
            res.writeHead(302, { Location: '/studio/index.html' });
            res.end();
            return;
          }
          next();
        });
      },
    },
  ],
  build: {
    outDir: 'dist',
    assetsInlineLimit: 100 * 1024 * 1024,
    rollupOptions: {
      input: 'studio/index.html'
    }
  },
  server: {
    allowedHosts: [
      'vite-testing-temp.breakmine.com'
    ]
  }
});