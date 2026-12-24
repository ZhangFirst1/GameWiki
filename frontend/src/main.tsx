import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

type HelloState =
  | { status: 'loading' }
  | { status: 'success'; message: string }
  | { status: 'error' };

function App() {
  const [hello, setHello] = useState<HelloState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();

    async function loadHello() {
      try {
        const response = await fetch('/api/hello', { signal: controller.signal });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        if (typeof data?.message !== 'string') {
          throw new Error('Invalid hello response');
        }

        setHello({ status: 'success', message: data.message });
      } catch {
        if (!controller.signal.aborted) {
          setHello({ status: 'error' });
        }
      }
    }

    void loadHello();
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>GameWiki</h1>
      <p role="status">
        {hello.status === 'loading' && '正在请求后端…'}
        {hello.status === 'success' && hello.message}
        {hello.status === 'error' && '无法获取问候语，请确认后端已启动后刷新页面。'}
      </p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
