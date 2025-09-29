"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.attachRunnerWs = attachRunnerWs;
const ws_1 = require("ws");
const fs_1 = require("fs");
const os_1 = require("os");
const path_1 = require("path");
const child_process_1 = require("child_process");
function attachRunnerWs(server) {
    const wss = new ws_1.WebSocketServer({ server, path: '/ws/run-cpp' });
    wss.on('connection', (ws) => {
        let child = null;
        let killTimer = null;
        const safeKill = () => {
            if (child) {
                try {
                    child.kill('SIGKILL');
                }
                catch { }
                child = null;
            }
            if (killTimer) {
                clearTimeout(killTimer);
                killTimer = null;
            }
        };
        ws.on('message', (buf) => {
            let msg;
            try {
                msg = JSON.parse(buf.toString());
            }
            catch {
                return;
            }
            if (msg.type === 'run') {
                safeKill();
                const dir = (0, fs_1.mkdtempSync)((0, path_1.join)((0, os_1.tmpdir)(), 'cpp-'));
                const src = (0, path_1.join)(dir, 'main.cpp');
                const bin = (0, path_1.join)(dir, process.platform === 'win32' ? 'a.exe' : 'a.out');
                (0, fs_1.writeFileSync)(src, msg.code);
                (0, child_process_1.execFile)('g++', ['-O2', '-std=c++17', src, '-o', bin], { timeout: 15000 }, (err, _o, stderr) => {
                    if (err) {
                        ws.send(JSON.stringify({ type: 'compile_error', data: String(stderr || err) }));
                        return;
                    }
                    child = (0, child_process_1.spawn)(bin, [], { stdio: ['pipe', 'pipe', 'pipe'] });
                    child.stdin.setDefaultEncoding?.('utf-8');
                    killTimer = setTimeout(() => { safeKill(); ws.send(JSON.stringify({ type: 'exit', code: null, signal: 'SIGKILL' })); }, 60000);
                    child.stdout.on('data', (d) => ws.send(JSON.stringify({ type: 'stdout', data: d.toString() })));
                    child.stderr.on('data', (d) => ws.send(JSON.stringify({ type: 'stderr', data: d.toString() })));
                    child.on('close', (code, signal) => {
                        if (killTimer) {
                            clearTimeout(killTimer);
                            killTimer = null;
                        }
                        ws.send(JSON.stringify({ type: 'exit', code, signal }));
                        child = null;
                    });
                    ws.send(JSON.stringify({ type: 'started' }));
                });
            }
            if (msg.type === 'stdin') {
                if (child && child.stdin.writable) {
                    let data = msg.data;
                    if (data === '\r')
                        data = '\n';
                    if (data === '\x03') {
                        try {
                            child.kill('SIGINT');
                        }
                        catch { }
                        return;
                    } // Ctrl-C
                    if (data === '\x04') {
                        try {
                            child.stdin.end();
                        }
                        catch { }
                        return;
                    } // Ctrl-D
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
