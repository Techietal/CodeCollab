import type { Server } from 'http';
import { WebSocketServer } from 'ws';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { execFile, spawn } from 'child_process';
import type { ChildProcessWithoutNullStreams } from 'child_process';

type Msg =
  | { type: 'run'; code: string }
  | { type: 'stdin'; data: string }
  | { type: 'kill' };

export function attachRunnerWs(server: Server) {
  const wss = new WebSocketServer({ server, path: '/ws/run-cpp' });

  wss.on('connection', (ws) => {
    let child: ChildProcessWithoutNullStreams | null = null;
    let killTimer: NodeJS.Timeout | null = null;

    const safeKill = () => {
      if (child) { try { child.kill('SIGKILL'); } catch {} child = null; }
      if (killTimer) { clearTimeout(killTimer); killTimer = null; }
    };

    ws.on('message', (buf) => {
      let msg: Msg;
      try { msg = JSON.parse(buf.toString()); } catch { return; }

      if (msg.type === 'run') {
        safeKill();

        const dir = mkdtempSync(join(tmpdir(), 'cpp-'));
        const src = join(dir, 'main.cpp');
        const bin = join(dir, process.platform === 'win32' ? 'a.exe' : 'a.out');
        writeFileSync(src, msg.code);

        execFile('g++', ['-O2', '-std=c++17', src, '-o', bin], { timeout: 15000 }, (err, _o, stderr) => {
          if (err) { ws.send(JSON.stringify({ type: 'compile_error', data: String(stderr || err) })); return; }

          child = spawn(bin, [], { stdio: ['pipe', 'pipe', 'pipe'] });
          child.stdin.setDefaultEncoding?.('utf-8');

          killTimer = setTimeout(() => { safeKill(); ws.send(JSON.stringify({ type: 'exit', code: null, signal: 'SIGKILL' })); }, 60000);

          child.stdout.on('data', (d) => ws.send(JSON.stringify({ type: 'stdout', data: d.toString() })));
          child.stderr.on('data', (d) => ws.send(JSON.stringify({ type: 'stderr', data: d.toString() })));
          child.on('close', (code, signal) => {
            if (killTimer) { clearTimeout(killTimer); killTimer = null; }
            ws.send(JSON.stringify({ type: 'exit', code, signal }));
            child = null;
          });

          ws.send(JSON.stringify({ type: 'started' }));
        });
      }

      if (msg.type === 'stdin') {
        if (child && child.stdin.writable) {
          let data = msg.data;
          if (data === '\r') data = '\n';
          if (data === '\x03') { try { child.kill('SIGINT'); } catch {} return; } // Ctrl-C
          if (data === '\x04') { try { child.stdin.end(); } catch {} return; }   // Ctrl-D
          child.stdin.write(data);
        }
      }

      if (msg.type === 'kill') {
        safeKill();
        ws.send(JSON.stringify({ type: 'exit', code: null, signal: 'SIGKILL' }));
      }
    });

    ws.on('close', () => { safeKill(); });
  });
}
