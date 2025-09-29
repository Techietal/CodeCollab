import express from 'express';
import http from 'http';
import { execFile } from 'child_process';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { attachRunnerWs } from './runner-ws';  // <-- no .ts/.js

const app = express();
app.use(express.json({ limit: '256kb' }));

app.post('/run/cpp', (req, res) => {
  const code: string = req.body.code || '';
  const dir = mkdtempSync(join(tmpdir(), 'cpp-'));
  const src = join(dir, 'main.cpp');
  const bin = join(dir, process.platform === 'win32' ? 'a.exe' : 'a.out');
  writeFileSync(src, code);

  execFile('g++', ['-O2', '-std=c++17', src, '-o', bin], { timeout: 15000 }, (err, _out, stderr) => {
    if (err) return res.json({ stdout: '', stderr: String(stderr || err) });
    execFile(bin, { timeout: 60000 }, (err2, stdout2, stderr2) => {
      res.json({ stdout: stdout2?.toString() || '', stderr: String(stderr2 || err2 || '') });
    });
  });
});

app.get('/health', (_req, res) => res.send('ok'));

const port = Number(process.env.PORT) || 3000;
const server = http.createServer(app);
attachRunnerWs(server);
server.listen(port, () => console.log(`API + WS running on :${port}`));
