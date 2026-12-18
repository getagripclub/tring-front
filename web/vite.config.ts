import { once } from 'node:events';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';

export default defineConfig({
  plugins: [
    svgr(),
    react(),
    {
      name: 'tring-mock-api',
      async configureServer({ config, httpServer }) {
        if (config.env.VITE_TRING_MODE) return;
        const { createServer } = await import('@msw/serve');
        const { createHandlers } = await import('./mocks/handlers.ts');
        const mock = createServer(...createHandlers());
        mock.listen(0, '127.0.0.1');
        await once(mock, 'listening');
        httpServer?.once('close', () => mock.close());
        const address = mock.address();
        if (!address || typeof address === 'string') throw new Error('MSW 서버 포트를 확인할 수 없습니다.');
        config.server.proxy = {
          '^/api(?:/|\\?|$)': {
            target: `http://127.0.0.1:${address.port}`,
            rewrite: (path) => path.replace(/^\/api/, ''),
          },
        };
      },
    },
  ],
  build: { target: ['safari16.4', 'chrome107'] },
});
