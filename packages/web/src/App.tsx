import { useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { MonacoBinding } from 'y-monaco';
import * as monaco from 'monaco-editor';
import TerminalPane from './Terminal.tsx';

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);

  const projectId = 'demo-project';
  const filePath = 'src/main.cpp';
  const room = `project:${projectId}:${filePath}`;

  const ydoc = useMemo(() => new Y.Doc(), []);
  const provider = useMemo(
    () => new WebsocketProvider(import.meta.env.VITE_WS_URL || 'ws://localhost:1234', room, ydoc, { connect: true }),
    []
  );

  useEffect(() => {
    if (!containerRef.current) return;

    const model = monaco.editor.createModel(
      '#include <bits/stdc++.h>\nusing namespace std;\nint main(){\n  cout << \"Enter a number: \";\n  int x; if(!(cin >> x)) return 0; \n  cout << \"You typed: \" << x << \"\\n\";\n}\n',
      'cpp',
      monaco.Uri.parse(`inmemory://model/${filePath}`)
    );

    const editor = monaco.editor.create(containerRef.current, {
      model,
      automaticLayout: true,
      minimap: { enabled: false },
      theme: 'vs-dark'
    });

    const yText = ydoc.getText('monaco');
    const awareness = provider.awareness;
    awareness.setLocalStateField('user', { name: 'Alice', color: '#4C8BF5' });

    const binding = new MonacoBinding(yText, model, new Set([editor]), awareness);

    setReady(true);
    return () => {
      binding.destroy();
      editor.dispose();
      model.dispose();
      provider.destroy();
    };
  }, []);

  const getCode = () => ydoc.getText('monaco').toString();

  return (
    <div style={{ height: '100vh', width: '100vw', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: 8, borderBottom: '1px solid #222', display: 'flex', gap: 12 }}>
        <strong>Room:</strong> {room} {ready ? '• connected' : '• connecting...'}
        <span>| Language: C++</span>
      </div>
      <div ref={containerRef} style={{ flex: 1 }} />
      <TerminalPane getCode={getCode} />
    </div>
  );
}
