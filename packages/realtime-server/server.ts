import http from 'http';
import express from 'express';
import { WebSocketServer } from 'ws';
import { setupWSConnection } from 'y-websocket/bin/utils';

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  const params = new URLSearchParams(req.url?.split('?')[1]);
  const room = params.get('room') || 'default';

  // TODO: validate JWT if you add auth later
  setupWSConnection(ws, req, { docName: room });
});

app.get('/health', (_req, res) => res.send('ok'));

const port = Number(process.env.PORT) || 1234;
server.listen(port, () => console.log(`Realtime server running on :${port}`));
