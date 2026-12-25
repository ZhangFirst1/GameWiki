import { useEffect, useState } from 'react';
import { gamesPath } from './games';
import { Icon } from './WikiChrome';
import { DocumentPreview } from './DocumentPreview';

type DocumentEntry = { id: number; original_name: string; size_bytes: number };
type DocumentState =
  | { status: 'loading' }
  | { status: 'success'; documents: DocumentEntry[] }
  | { status: 'error'; message: string };

function isDocument(value: unknown): value is DocumentEntry {
  return typeof value === 'object' && value !== null &&
    'id' in value && typeof value.id === 'number' && Number.isInteger(value.id) &&
    'original_name' in value && typeof value.original_name === 'string' &&
    'size_bytes' in value && typeof value.size_bytes === 'number' &&
    Number.isSafeInteger(value.size_bytes) && value.size_bytes >= 0;
}

const formatSize = new Intl.NumberFormat('zh-CN');

export function DocumentList({ gameId }: { gameId: number }) {
  const [state, setState] = useState<DocumentState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<DocumentEntry | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDocuments() {
      try {
        const response = await fetch(`${gamesPath}/${gameId}/documents`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (response.status === 404) {
          if (!controller.signal.aborted) {
            setState({ status: 'error', message: '该知识库已不存在，请刷新知识库列表。' });
          }
          return;
        }
        if (!response.ok) throw new Error('无法加载文档，请稍后重试。');
        const data: unknown = await response.json();
        if (!Array.isArray(data) || !data.every(isDocument)) {
          throw new Error('文档列表格式不正确。');
        }
        if (!controller.signal.aborted) setState({ status: 'success', documents: data });
      } catch {
        if (!controller.signal.aborted) {
          setState({ status: 'error', message: '无法加载文档，请稍后重试。' });
        }
      }
    }

    void loadDocuments();
    // 展开时才读取；关闭后中止未完成的请求，避免影响下一个展开的库。
    return () => controller.abort();
  }, [gameId, attempt]);

  if (state.status === 'loading') return <p className="wiki-document-message" role="status">正在加载文档…</p>;
  if (state.status === 'error') {
    return (
      <div className="wiki-document-message">
        <p role="alert">{state.message}</p>
        <button className="wiki-sidebar-action" type="button" onClick={() => {
          setState({ status: 'loading' });
          setAttempt((value) => value + 1);
        }}>重新加载文档</button>
      </div>
    );
  }
  if (state.documents.length === 0) return <p className="wiki-document-message">此知识库暂无文档。</p>;

  return (
    <>
      <ul className="wiki-document-list" aria-label="库内文档" role="list">
        {state.documents.map((document) => (
          <li key={document.id}>
            <Icon name="file" />
            <span>{document.original_name}<small>{formatSize.format(document.size_bytes)} 字节</small></span>
            <button type="button" className="wiki-sidebar-action" aria-label={`预览 ${document.original_name}`}
              onClick={() => setPreview(document)}>预览</button>
          </li>
        ))}
      </ul>
      {preview && <DocumentPreview gameId={gameId} documentId={preview.id} name={preview.original_name}
        onClose={() => setPreview(null)} />}
    </>
  );
}
