"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const http_1 = __importDefault(require("http"));
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const os_1 = require("os");
const path_1 = require("path");
const runner_ws_1 = require("./runner-ws"); // <-- no .ts/.js
const app = (0, express_1.default)();
app.use(express_1.default.json({ limit: '256kb' }));
app.post('/run/cpp', (req, res) => {
    const code = req.body.code || '';
    const dir = (0, fs_1.mkdtempSync)((0, path_1.join)((0, os_1.tmpdir)(), 'cpp-'));
    const src = (0, path_1.join)(dir, 'main.cpp');
    const bin = (0, path_1.join)(dir, process.platform === 'win32' ? 'a.exe' : 'a.out');
    (0, fs_1.writeFileSync)(src, code);
    (0, child_process_1.execFile)('g++', ['-O2', '-std=c++17', src, '-o', bin], { timeout: 15000 }, (err, _out, stderr) => {
        if (err)
            return res.json({ stdout: '', stderr: String(stderr || err) });
        (0, child_process_1.execFile)(bin, { timeout: 60000 }, (err2, stdout2, stderr2) => {
            res.json({ stdout: stdout2?.toString() || '', stderr: String(stderr2 || err2 || '') });
        });
    });
});
app.get('/health', (_req, res) => res.send('ok'));
const port = Number(process.env.PORT) || 3000;
const server = http_1.default.createServer(app);
(0, runner_ws_1.attachRunnerWs)(server);
server.listen(port, () => console.log(`API + WS running on :${port}`));
