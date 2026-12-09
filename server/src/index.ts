import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));

const app = await buildApp({
  password: process.env.APP_PASSWORD ?? '',
  dataDir: path.resolve(process.env.DATA_DIR ?? path.join(here, '../../data')),
  clientDir: path.resolve(process.env.CLIENT_DIR ?? path.join(here, '../../client/dist')),
  cookieSecure: process.env.COOKIE_SECURE !== 'false',
  logger: true,
});

const port = Number(process.env.PORT ?? 3000);
await app.listen({ port, host: process.env.HOST ?? '0.0.0.0' });

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => void app.close().then(() => process.exit(0)));
}
