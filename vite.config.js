import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => {
  const isPlayer = mode === 'player';
  return {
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
      emptyOutDir: !isPlayer,
      assetsInlineLimit: 100 * 1024 * 1024,
      rollupOptions: {
        input: isPlayer ? 'studio/player.html' : 'studio/index.html'
      }
    },
    server: {
      allowedHosts: [
        'vite-testing-temp.breakmine.com'
      ]
    }
  };
});
