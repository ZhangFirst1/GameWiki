import { useEffect, useId, useRef, useState } from 'react';
import { gamesPath } from './games';
import { documentError } from './DocumentUpload';
import { Icon } from './WikiChrome';

type PreviewState = { status: 'loading' } |
  { status: 'success'; content: string } |
  { status: 'error'; message: string };

export function DocumentPreview({ gameId, documentId, name, onClose }: {
  gameId: number;
  documentId: number;
  name: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [state, setState] = useState<PreviewState>({ status: 'loading' });

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const response = await fetch(`${gamesPath}/${gameId}/documents/${documentId}/preview`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) throw await documentError(response, '无法预览文档');
        const data: unknown = await response.json();
        if (typeof data !== 'object' || data === null || !('content' in data) || typeof data.content !== 'string') {
          throw new Error('文档预览格式不正确。');
        }
        if (!controller.signal.aborted) setState({ status: 'success', content: data.content });
      } catch (reason) {
        if (!controller.signal.aborted) setState({
          status: 'error',
          message: reason instanceof TypeError ? '无法连接后端，请关闭后重试。'
            : reason instanceof Error ? reason.message : '无法预览文档。',
        });
      }
    }
    void read();
    return () => controller.abort();
  }, [gameId, documentId]);

  return (
    <dialog className="wiki-upload-dialog wiki-preview-dialog" ref={dialog} aria-labelledby={title} onClose={onClose}>
      <header>
        <h2 id={title}>{name}</h2>
        <button type="button" className="wiki-icon-button" aria-label="关闭文档预览"
          onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      </header>
      <p>原文预览</p>
      {state.status === 'loading' && <p role="status">正在加载正文…</p>}
      {state.status === 'error' && <p className="wiki-document-error" role="alert">{state.message}</p>}
      {/* 按文本渲染文件内容，Markdown 中夹带的 HTML 不会成为页面元素。 */}
      {state.status === 'success' && <pre tabIndex={0} aria-label="文档正文">{state.content}</pre>}
    </dialog>
  );
}
