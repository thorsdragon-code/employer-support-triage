import express from 'express';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual } from 'node:crypto';
import { ZodError } from 'zod';
import { createService, DEADLINE_MS } from './triage.js';
import { samples } from './fixtures.js';
import { ToolError } from './tools.js';
import { runId, toolRequests } from './schemas.js';

export function createApp(config, options) {
  const service = createService(config, options);
  const app = express();
  app.locals.dispose = service.dispose;
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy':
        "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });
    if (req.method === 'POST' && !req.is('application/json'))
      return res.status(415).json({ error: 'json_required' });
    next();
  });
  app.use(express.json({ limit: '12kb' }));
  const catalog =
    options?.cases?.map(({ id, ticket, account_ref }) => ({ id, ticket, account_ref })) ?? samples;
  app.get('/api/samples', (req, res) =>
    res.json({ mode: config.mode, samples: catalog, deadline_ms: DEADLINE_MS }),
  );
  app.post('/api/triage', async (req, res) => res.json(await service.triage(req.body)));
  app.post('/api/runs/:id/review', (req, res) =>
    res.json(service.review(runId.parse(req.params.id), req.body)),
  );
  if (config.mode === 'live-n8n') {
    for (const name of Object.keys(toolRequests)) {
      app.post('/internal/' + name, (req, res) => {
        const key = Buffer.from(req.get('x-tool-key') || '');
        const expected = Buffer.from(config.toolKey);
        if (!key.length || key.length !== expected.length || !timingSafeEqual(key, expected))
          return res.status(401).json({ error: 'unauthorized' });
        res.json(service.tool(name, req.body));
      });
    }
  }
  app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))));
  app.use((req, res) => res.status(404).json({ error: 'not_found' }));
  app.use((err, req, res, next) => {
    if (err instanceof ToolError) return res.status(err.status).json({ error: err.message });
    if (err instanceof ZodError || err.status === 400 || err.status === 413)
      return res.status(400).json({ error: 'invalid_request' });
    res.status(500).json({ error: 'internal_error' });
  });
  return app;
}
