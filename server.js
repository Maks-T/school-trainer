const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT = __dirname;

const BLOCKED_PREFIXES = [
  '/.git',
  '/.idea',
  '/.playwright-cli',
  '/.aistudio',
  '/node_modules',
  '/scripts',
];
const BLOCKED_EXACT = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/.env',
  '/.env.example',
]);

app.use((req, res, next) => {
  const reqPath = req.path;
  if (
    BLOCKED_EXACT.has(reqPath) ||
    BLOCKED_PREFIXES.some((prefix) => reqPath === prefix || reqPath.startsWith(prefix + '/'))
  ) {
    return res.status(404).type('text/plain').send('Not found');
  }
  next();
});

app.use(
  express.static(ROOT, {
    dotfiles: 'ignore',
    index: 'index.html',
    setHeaders(res, filePath) {
      res.setHeader('Cache-Control', 'no-store');
      if (filePath.endsWith('.mjs')) {
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
      }
    },
  })
);

app.use((req, res) => {
  res.status(404).type('text/plain; charset=utf-8').send('Не найдено');
});

app.listen(PORT, HOST, () => {
  console.log(`School Trainer running at http://${HOST}:${PORT}`);
});
