import React, { useState } from 'react';
import { Play, Terminal, Loader2, Sparkles, RotateCcw } from 'lucide-react';

let pyodideInstancePromise = null;

async function loadPyodideRunner() {
  if (!pyodideInstancePromise) {
    pyodideInstancePromise = (async () => {
      if (!window.loadPyodide) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js';
          script.onload = resolve;
          script.onerror = () => reject(new Error('Could not load Python WASM runtime'));
          document.head.appendChild(script);
        });
      }
      return window.loadPyodide();
    })();
  }
  return pyodideInstancePromise;
}

function detectRuntime(skill = '', initialCode = '') {
  const s = `${skill} ${initialCode}`.toLowerCase();
  if (s.includes('python') || s.includes('def ') || s.includes('print(')) return 'python';
  return 'javascript';
}

export default function CodeSandbox({ skill, initialCode = '', onAskWithOutput }) {
  const defaultLang = detectRuntime(skill, initialCode);
  const [runtime, setRuntime] = useState(defaultLang);
  const [code, setCode] = useState(
    initialCode ||
      (defaultLang === 'python'
        ? '# Try editing and running Python!\nfor i in range(1, 4):\n    print(f"Step {i}: Learning {skill}")'
        : '// Try editing and running JavaScript!\nconst steps = [1, 2, 3];\nconsole.log(steps.map(n => `Step ${n}`));')
  );
  const [output, setOutput] = useState('');
  const [running, setRunning] = useState(false);
  const [hasError, setHasError] = useState(false);

  async function handleRun() {
    setRunning(true);
    setHasError(false);
    setOutput('');

    try {
      if (runtime === 'python') {
        setOutput('Loading Python WASM runtime...');
        const pyodide = await loadPyodideRunner();
        let stdout = '';
        pyodide.setStdout({ batched: (msg) => { stdout += msg + '\n'; } });
        pyodide.setStderr({ batched: (msg) => { stdout += msg + '\n'; } });
        const result = await pyodide.runPythonAsync(code);
        const finalOut = stdout.trim() || (result !== undefined ? String(result) : '(Finished with no output)');
        setOutput(finalOut);
      } else {
        const logs = [];
        const runnerHtml = `<!doctype html><html><body><script>
          const send = (type, args) => parent.postMessage({ source: 'ss-sandbox', type, text: args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ') }, '*');
          console.log = (...a) => send('log', a);
          console.error = (...a) => send('error', a);
          try {
            const res = eval(${JSON.stringify(code)});
            if (res !== undefined) send('log', [res]);
          } catch (e) {
            send('error', [e.message]);
          }
          send('done', []);
        <\/script></body></html>`;

        await new Promise((resolve) => {
          const iframe = document.createElement('iframe');
          iframe.sandbox = 'allow-scripts';
          iframe.style.display = 'none';
          const timeout = setTimeout(() => {
            cleanup();
            setHasError(true);
            setOutput('Execution timed out (3s).');
            resolve();
          }, 3000);

          function cleanup() {
            clearTimeout(timeout);
            window.removeEventListener('message', onMsg);
            iframe.remove();
          }

          function onMsg(ev) {
            if (ev.data?.source !== 'ss-sandbox') return;
            if (ev.data.type === 'error') setHasError(true);
            if (ev.data.type === 'log' || ev.data.type === 'error') logs.push(ev.data.text);
            if (ev.data.type === 'done') {
              cleanup();
              setOutput(logs.join('\n') || '(Finished with no output)');
              resolve();
            }
          }

          window.addEventListener('message', onMsg);
          iframe.srcdoc = runnerHtml;
          document.body.appendChild(iframe);
        });
      }
    } catch (err) {
      setHasError(true);
      setOutput(err.message || 'Execution failed');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="mt-4 rounded-2xl border-3 border-ink bg-ink text-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-xs font-extrabold text-yellow uppercase tracking-wide">
          <Terminal className="w-4 h-4" />
          Interactive Sandbox
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Sandbox runtime"
            value={runtime}
            onChange={(e) => setRuntime(e.target.value)}
            className="bg-white/10 text-white text-xs font-bold rounded-lg px-2 py-1 border border-white/25 cursor-pointer"
          >
            <option value="python" className="text-ink">Python (WASM)</option>
            <option value="javascript" className="text-ink">JavaScript</option>
          </select>
          <button
            type="button"
            onClick={() => setCode(initialCode || '')}
            className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
            title="Reset code"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleRun}
            disabled={running}
            className="px-3 py-1 rounded-lg bg-green text-ink text-xs font-extrabold cursor-pointer inline-flex items-center gap-1 disabled:opacity-60"
          >
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            Run
          </button>
        </div>
      </div>

      <textarea
        value={code}
        onChange={(e) => setCode(e.target.value)}
        rows={6}
        spellCheck={false}
        className="w-full rounded-xl bg-black/40 border border-white/20 p-3 font-mono text-xs text-yellow focus:outline-none focus:border-yellow"
      />

      {output && (
        <div className={`mt-3 rounded-xl p-3 font-mono text-xs border ${hasError ? 'bg-pink/15 border-pink text-pink' : 'bg-white/10 border-white/20 text-white'}`}>
          <div className="text-[10px] uppercase tracking-wider opacity-75 mb-1">Output</div>
          <pre className="whitespace-pre-wrap break-words">{output}</pre>
          {onAskWithOutput && (
            <button
              type="button"
              onClick={() => onAskWithOutput(`I ran this ${runtime} code:\n\`\`\`\n${code}\n\`\`\`\nAnd got output:\n${output}\nCan you review or explain this?`)}
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-yellow hover:underline cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Ask Tutor about this output
            </button>
          )}
        </div>
      )}
    </div>
  );
}
