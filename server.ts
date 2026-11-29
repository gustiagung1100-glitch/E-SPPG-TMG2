import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(import.meta.dirname, 'dist');
const distIndexPath = path.join(distDir, 'index.html');

const isProd =
  process.env.APP_DEV !== 'true' &&
  (process.env.NODE_ENV === 'production' ||
    Boolean(process.env.K_SERVICE) ||
    fs.existsSync(distIndexPath));

function resolvePort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } else if (args[i].startsWith('--port=')) {
      const parsed = Number(args[i].split('=')[1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  if (isProd) {
    return Number(process.env.PORT) || 8080;
  }
  return Number(process.env.DEFAULT_APP_PORT) || 3000;
}

async function startServer() {
  const app = express();
  const port = resolvePort();

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', mode: isProd ? 'production' : 'development' });
  });

  if (isProd) {
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('version.json')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );

    app.get('*', (_req: Request, res: Response) => {
      if (!fs.existsSync(distIndexPath)) {
        res.status(500).send('Build output not found. Run npm run build first.');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(distIndexPath);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`E-SPPG TMG2 server listening on http://0.0.0.0:${port} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
