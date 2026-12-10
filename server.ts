import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import quotesHandler from './api/quotes.ts';
import fundamentalsHandler from './api/fundamentals.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.get('/api/quotes', async (req, res) => {
    await quotesHandler(
      {
        url: req.originalUrl,
        query: req.query as Record<string, string | string[] | undefined>,
      },
      res
    );
  });

  app.get('/api/fundamentals', async (req, res) => {
    await fundamentalsHandler(
      {
        url: req.originalUrl,
        query: req.query as Record<string, string | string[] | undefined>,
      },
      res
    );
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
