import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { gamesPath } from './games';
import type { Game } from './games';
import { Icon } from './WikiChrome';

const maxFileBytes = 1024 * 1024;

export async function documentError(response: Response, fallback: string) {
  const body = await response.json().catch(() => null);
  return new Error(typeof body?.message === 'string' ? body.message : `${fallback}（HTTP ${response.status}）。`);
}

export function DocumentUpload({ games, initialGameId, onClose, onUploaded }: {
  games: Game[];
  initialGameId?: number;
  onClose: () => void;
  onUploaded: (gameId: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [gameId, setGameId] = useState(initialGameId ?? games[0]?.id ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fixedGame = games.length === 1;
  const target = games.find((game) => game.id === gameId);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !target || !file) return;
    if (!/\.(md|txt)$/i.test(file.name) || file.size === 0 || file.size > maxFileBytes) {
      setError('请选择不超过 1 MiB 的非空 .md 或 .txt 文件。');
      return;
    }

    setError('');
    setBusy(true);
    try {
      const body = new FormData();
      body.append('file', file);
      // 不手动设置 Content-Type；浏览器会同时生成 multipart 所需的 boundary。
      const response = await fetch(`${gamesPath}/${target.id}/documents`, { method: 'POST', body });
      if (!response.ok) throw await documentError(response, '上传失败');
      onUploaded(target.id);
    } catch (reason) {
      setError(reason instanceof TypeError
        ? '未收到上传结果，请刷新文档列表确认后再试。'
        : reason instanceof Error ? reason.message : '上传失败，请稍后重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog className="wiki-upload-dialog" ref={dialog} aria-labelledby={title}
      onClose={onClose} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <form onSubmit={submit}>
        <header>
          <h2 id={title}>上传文档</h2>
          <button type="button" className="wiki-icon-button" aria-label="关闭上传窗口" disabled={busy}
            onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </header>
        {games.length === 0 ? (
          <p>没有可用的知识库。请先到<a href="#manage" onClick={onClose}>知识库管理</a>创建一个。</p>
        ) : (
          <>
            <label className="wiki-document-field">
              目标知识库
              {fixedGame ? <strong>{games[0].name}</strong> : (
                <select value={gameId} onChange={(event) => setGameId(Number(event.target.value))} disabled={busy}>
                  {games.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}
                </select>
              )}
            </label>
            <label className="wiki-document-field">
              选择文件
              <input type="file" accept=".md,.txt" disabled={busy} onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setError('');
              }} />
            </label>
            <p>UTF-8 Markdown / TXT，单个文件最多 1 MiB。</p>
            {error && <p className="wiki-document-error" role="alert">{error}</p>}
            <button type="submit" className="wiki-dialog-dismiss" disabled={!file || !target || busy}>
              {busy ? '上传中…' : '确认上传'}
            </button>
          </>
        )}
      </form>
    </dialog>
  );
}
