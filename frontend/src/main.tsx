import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { Workspace } from './Workspace';
import { Icon, WikiHeader } from './WikiChrome';
import { gamesPath, writeGame } from './games';
import type { Game, GameDraft } from './games';
import { useGames } from './useGames';
import { DocumentList } from './DocumentList';
import { DocumentUpload } from './DocumentUpload';
import './management.css';

const emptyDraft: GameDraft = { name: '', description: '' };

function GameLibrary({ initialGames }: { initialGames: Game[] }) {
  const [games, setGames] = useState(initialGames);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [documentsId, setDocumentsId] = useState<number | null>(null);
  const [uploadTarget, setUploadTarget] = useState<Game | null>(null);
  const [documentRevision, setDocumentRevision] = useState(0);
  const [draft, setDraft] = useState<GameDraft>(emptyDraft);
  const [deleteTarget, setDeleteTarget] = useState<Game | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const nameInput = useRef<HTMLInputElement>(null);

  function resetForm() {
    setEditingId(null);
    setDraft(emptyDraft);
  }

  function edit(game: Game) {
    setEditingId(game.id);
    setDraft({ name: game.name, description: game.description });
    setDeleteTarget(null);
    setError('');
    setNotice('');
    nameInput.current?.focus();
  }

  function startCreate() {
    resetForm();
    setDeleteTarget(null);
    setError('');
    setNotice('');
    nameInput.current?.focus();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setNotice('');
    if (!draft.name.trim()) {
      setError('知识库名称不能为空。');
      return;
    }

    setError('');
    setBusy(true);
    try {
      const creating = editingId === null;
      const saved = await writeGame(
        creating ? gamesPath : `${gamesPath}/${editingId}`,
        creating ? 'POST' : 'PATCH',
        draft,
      );
      if (!saved) throw new Error('响应缺少保存结果，请刷新列表后检查。');
      // 只在后端确认写入后更新页面，并使用后端返回的 ID 和字段。
      setGames((items) => creating
        ? [...items, saved]
        : items.map((game) => (game.id === saved.id ? saved : game)));
      resetForm();
      setNotice(creating ? '知识库已创建。' : '知识库已更新。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败，请重试。');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!deleteTarget || busy) return;
    const id = deleteTarget.id;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await writeGame(`${gamesPath}/${id}`, 'DELETE');
      setGames((items) => items.filter((game) => game.id !== id));
      if (editingId === id) resetForm();
      if (documentsId === id) setDocumentsId(null);
      setDeleteTarget(null);
      setNotice('知识库已删除。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '删除失败，请重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {error && <p className="manage-banner manage-error" role="alert">{error}</p>}
      {notice && <p className="manage-banner manage-notice" role="status"><Icon name="check" />{notice}</p>}

      <div className="manage-grid">
        <section className="manage-list" aria-labelledby="list-title">
          <div className="manage-list-heading">
            <div>
              <p className="wiki-kicker">COLLECTION</p>
              <h2 id="list-title">游戏知识库 <span className="manage-count" aria-label={`${games.length} 个知识库`}>{games.length}</span></h2>
            </div>
            <button className="manage-button manage-secondary" type="button" disabled={busy} onClick={startCreate}>
              <Icon name="plus" /> 新建
            </button>
          </div>
          {games.length === 0 ? (
            <div className="manage-empty">
              <span className="manage-card-icon"><Icon name="folder" /></span>
              <h3>暂无游戏知识库</h3>
              <p>通过「新建」添加第一个知识库。</p>
            </div>
          ) : (
            <ul className="manage-card-list" role="list">
              {games.map((game) => (
                <li className={`manage-card${editingId === game.id ? ' manage-card-active' : ''}`} key={game.id}>
                  <div className="manage-card-content">
                    <span className="manage-card-icon"><Icon name="folder" /></span>
                    <div>
                      <p className="manage-card-id">知识库 #{game.id}</p>
                      <h3>{game.name}</h3>
                      <p className="manage-card-description">{game.description || '暂无描述。'}</p>
                    </div>
                  </div>
                  {deleteTarget?.id === game.id ? (
                    <div className="manage-confirm">
                      <p>确定删除「{game.name}」吗？此操作无法撤销。</p>
                      <div className="actions">
                        <button type="button" className="manage-button manage-danger" disabled={busy} onClick={remove}>确认删除</button>
                        <button type="button" className="manage-button manage-secondary" disabled={busy}
                          onClick={() => { setDeleteTarget(null); setError(''); }}>取消删除</button>
                      </div>
                    </div>
                  ) : (
                    <div className="actions manage-card-actions">
                      <button type="button" className="manage-button manage-secondary"
                        aria-label={`管理文档 ${game.name}`} aria-expanded={documentsId === game.id}
                        aria-controls={`manage-documents-${game.id}`} disabled={busy}
                        onClick={() => setDocumentsId((id) => id === game.id ? null : game.id)}>
                        <Icon name="file" /> 管理文档
                      </button>
                      <button type="button" className="manage-button manage-secondary" aria-label={`编辑 ${game.name}`}
                        disabled={busy} onClick={() => edit(game)}><Icon name="edit" /> 编辑</button>
                      <button type="button" className="manage-button manage-remove" aria-label={`删除 ${game.name}`}
                        disabled={busy} onClick={() => {
                          setError('');
                          setNotice('');
                          setDeleteTarget(game);
                        }}><Icon name="trash" /> 删除</button>
                    </div>
                  )}
                  <section id={`manage-documents-${game.id}`} className="manage-documents" hidden={documentsId !== game.id}
                    aria-label={`${game.name}的文档`}>
                    {documentsId === game.id && (
                      <>
                        <h4>库内文档</h4>
                        <button className="manage-button manage-secondary" type="button" disabled={busy}
                          onClick={() => { setNotice(''); setUploadTarget(game); }}>
                          <Icon name="upload" /> 上传文档
                        </button>
                        <DocumentList key={documentRevision} gameId={game.id} />
                      </>
                    )}
                  </section>
                </li>
              ))}
            </ul>
          )}
        </section>

        <form className="manage-form" onSubmit={save} aria-labelledby="form-title">
          <header className="manage-form-heading">
            <span className="manage-form-icon"><Icon name={editingId === null ? 'plus' : 'edit'} /></span>
            <div>
              <p className="wiki-kicker">{editingId === null ? 'NEW KNOWLEDGE BASE' : 'EDIT KNOWLEDGE BASE'}</p>
              <h2 id="form-title">{editingId === null ? '新建知识库' : '编辑知识库'}</h2>
            </div>
          </header>
          <p className="manage-form-help">名称用于识别知识库，描述可记录资料范围或整理目标。</p>
          <label htmlFor="game-name">名称 <span>必填</span></label>
          <input id="game-name" ref={nameInput} required value={draft.name} disabled={busy}
            placeholder="例如：星际拓荒" onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          <label htmlFor="game-description">描述 <span>可选</span></label>
          <textarea id="game-description" rows={4} value={draft.description} disabled={busy}
            placeholder="简单说明这个知识库收录的内容…" onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
          <div className="actions manage-form-actions">
            <button type="submit" className="manage-button manage-primary" disabled={busy || deleteTarget !== null}>
              <Icon name={editingId === null ? 'plus' : 'check'} />
              {editingId === null ? '创建知识库' : '保存修改'}
            </button>
            {editingId !== null && (
              <button type="button" className="manage-button manage-secondary" disabled={busy}
                onClick={() => { resetForm(); setError(''); }}>取消编辑</button>
            )}
          </div>
        </form>
      </div>
      {uploadTarget && <DocumentUpload games={[uploadTarget]} onClose={() => setUploadTarget(null)}
        onUploaded={(gameId) => {
          setUploadTarget(null);
          setDocumentsId(gameId);
          setDocumentRevision((value) => value + 1);
          setNotice('文档已上传，可在库内预览。');
        }} />}
    </>
  );
}

function Management() {
  const { state, reload } = useGames();

  return (
    <div className="wiki-page">
      <div className="manage-shell">
        <WikiHeader page="manage" />
        <main className="manage-main">
          <header className="manage-hero">
            <div>
              <p className="wiki-kicker">KNOWLEDGE BASE · MANAGEMENT</p>
              <h1>知识库管理</h1>
              <p className="manage-intro">创建、编辑和整理游戏知识库，给不同游戏的资料各留一个空间。</p>
              <p className="manage-storage"><span /> PostgreSQL 存储<span className="manage-storage-note">· 知识库与文档元数据</span></p>
            </div>
            <span className="manage-hero-art" aria-hidden="true"><Icon name="library" /></span>
          </header>
          {state.status === 'loading' && <p className="manage-empty" role="status">正在加载知识库…</p>}
          {state.status === 'error' && (
            <div className="manage-empty">
              <p role="alert">无法加载知识库，请确认后端已启动。</p>
              <button className="manage-button manage-secondary" type="button" onClick={reload}>重新加载</button>
            </div>
          )}
          {state.status === 'success' && <GameLibrary initialGames={state.games} />}
        </main>
      </div>
    </div>
  );
}

function Root() {
  const [page, setPage] = useState(window.location.hash);

  useEffect(() => {
    // 哈希切换不会重新加载页面；同时支持浏览器前进、后退与直接访问管理页。
    const syncPage = () => setPage(window.location.hash);
    window.addEventListener('hashchange', syncPage);
    return () => window.removeEventListener('hashchange', syncPage);
  }, []);

  return page === '#manage' ? <Management /> : <Workspace />;
}

createRoot(document.getElementById('root')!).render(<Root />);
