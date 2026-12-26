import { createHash, timingSafeEqual } from 'node:crypto';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const root = path.dirname(fileURLToPath(import.meta.url));
const dev = process.argv.includes('--dev');
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || (dev ? 5173 : 4173));
const password = process.env.FAMILY_PASSWORD;
const dataFile = path.resolve(root, process.env.FAMILY_DATA_FILE || 'data/family.private.json');
const correctionsFile = path.resolve(root, process.env.FAMILY_CORRECTIONS_FILE || 'data/corrections.private.jsonl');

if (!password && (!dev || !['127.0.0.1', '::1', 'localhost'].includes(host))) {
  throw new Error('Set FAMILY_PASSWORD before serving the family tree outside local development.');
}

const { root: ancestorId, people, branches, unions, childrenByUnion } = JSON.parse(await readFile(dataFile, 'utf8'));
const publicPeople = Object.fromEntries(Object.entries(people).map(([id, person]) => {
  if (!person.birthday) return [id, person];
  const [month, day] = person.birthday;
  return [id, { ...person, birthday: [month, day] }];
}));

const app = express();
const httpServer = createServer(app);
app.disable('x-powered-by');
if (password) {
  const digest = (value) => createHash('sha256').update(value).digest();
  const expected = digest(`family:${password}`);

  app.use((request, response, next) => {
    response.set('Cache-Control', 'private, no-store');
    const [scheme, token] = (request.get('authorization') || '').split(' ', 2);
    if (scheme?.toLowerCase() === 'basic' && token) {
      const credentials = Buffer.from(token, 'base64').toString('utf8');
      if (timingSafeEqual(digest(credentials), expected)) return next();
    }
    response.set('WWW-Authenticate', 'Basic realm="Family tree", charset="UTF-8"');
    response.status(401).send('Sign in with the family username and password.');
  });
}

app.get('/api/family', (_request, response) => {
  response.set('Cache-Control', 'private, no-store');
  response.json({ root: ancestorId, people: publicPeople, branches, unions, childrenByUnion });
});

app.post('/api/corrections', express.json({ limit: '8kb' }), async (request, response) => {
  const { personId, name, message } = request.body ?? {};
  const validPerson = personId === null || (typeof personId === 'string' && Object.hasOwn(people, personId));
  if (!validPerson || typeof name !== 'string' || name.trim().length > 80 ||
      typeof message !== 'string' || !message.trim() || message.trim().length > 1000) {
    return response.status(400).json({ error: '入力内容を確認してください。' });
  }

  await mkdir(path.dirname(correctionsFile), { recursive: true });
  await appendFile(correctionsFile, JSON.stringify({
    submittedAt: new Date().toISOString(),
    personId,
    name: name.trim(),
    message: message.trim(),
  }) + '\n', 'utf8');
  response.status(201).json({ saved: true });
});

app.use('/api', (_request, response) => response.sendStatus(404));

if (dev) {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root,
    server: {
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/*.private.*'] },
      middlewareMode: true,
      hmr: { server: httpServer },
      watch: { ignored: ['**/data/**'] },
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(root, 'dist')));
  app.get('/', (_request, response) => response.sendFile(path.join(root, 'dist', 'index.html')));
}

app.use((error, request, response, next) => {
  if (response.headersSent) return next(error);
  if (request.path.startsWith('/api/')) {
    if (error.status !== 400 && error.status !== 413) console.error(error);
    return response.status(error.status || 500).json({ error: '保存できませんでした。' });
  }
  console.error(error);
  response.sendStatus(500);
});

httpServer.listen(port, host, () => console.log(`Family tree at http://${host}:${port}`));
