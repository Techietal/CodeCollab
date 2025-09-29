import { useEffect, useRef, useState } from 'react';
import { Terminal } from 'xterm';
import 'xterm/css/xterm.css';

type Props = { getCode: () => string };

export default function TerminalPane({ getCode }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const term = new Terminal({ convertEol: true, fontSize: 14, cursorBlink: true });
    termRef.current = term;
    if (containerRef.current) term.open(containerRef.current);

    term.writeln('Interactive C++ terminal. Type and press Enter. Ctrl+C to interrupt, Ctrl+D to send EOF.');
    term.writeln('');

    // Echo what the user types, and send to backend
    term.onData((data) => {
      const ws = wsRef.current;
      // Local echo for better UX (program may not echo when not attached to a PTY)
      if (data === '\r') {
        term.write('\r\n');           // show newline
      } else if (data === '\x03') {   // Ctrl-C
        term.writeln('^C');
      } else if (data === '\x04') {   // Ctrl-D
        term.writeln('^D');
      } else {
        term.write(data);
      }
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'stdin', data }));
      }
    });

    return () => {
      term.dispose();
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  const connect = () => {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws/run-cpp`);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onmessage = (ev) => {
      let msg: any;
      try { msg = JSON.parse(ev.data); } catch { return; }

      if (msg.type === 'compile_error') termRef.current?.writeln(`\x1b[31m[compile error]\x1b[0m\n${msg.data}`);
      if (msg.type === 'stdout') termRef.current?.write(msg.data);
      if (msg.type === 'stderr') termRef.current?.write(`\x1b[31m${msg.data}\x1b[0m`);
      if (msg.type === 'started') termRef.current?.writeln('\n\x1b[32m[program started]\x1b[0m');
      if (msg.type === 'exit') termRef.current?.writeln(`\n\x1b[33m[program exited] code=${msg.code} signal=${msg.signal}\x1b[0m`);
    };
  };

  const run = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      connect();
      setTimeout(() => run(), 150);
      return;
    }
    const code = getCode();
    termRef.current?.clear();
    termRef.current?.writeln('[compiling & running...]');
    wsRef.current.send(JSON.stringify({ type: 'run', code }));
  };

  const kill = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'kill' }));
    }
  };

  const clear = () => termRef.current?.clear();

  return (
    <div style={{ height: '40vh', borderTop: '1px solid #333', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: 6, gap: 8, display: 'flex', alignItems: 'center', background: '#111', color: '#ddd' }}>
        <button onClick={run}>Run (interactive)</button>
        <button onClick={kill} disabled={!connected}>Kill</button>
        <button onClick={clear}>Clear</button>
        <span style={{ marginLeft: 'auto' }}>WS: {connected ? 'connected' : 'disconnected'}</span>
      </div>
      <div ref={containerRef} style={{ flex: 1, background: '#000' }} />
    </div>
  );
}
