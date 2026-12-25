import { useState } from 'react';
import type { FormEvent } from 'react';
import cover from './assets/timber-hearth.svg';
import { Icon, WikiHeader } from './WikiChrome';
import { useGames } from './useGames';
import { DocumentList } from './DocumentList';
import { DocumentUpload } from './DocumentUpload';

const demoSteps = ['检索游戏知识库', '定位木炉星相关文档', '筛选无剧透内容'];

export function Workspace() {
  const { state, reload } = useGames();
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [documentRevision, setDocumentRevision] = useState(0);
  const [uploadNotice, setUploadNotice] = useState('');
  const selected = state.status === 'success' ? state.games.find((game) => game.id === expandedId) : undefined;

  function submitDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim()) setNotice('这是界面原型，问题未发送。');
  }

  return (
    <div className="wiki-page">
      <div className="wiki-shell">
        <WikiHeader page="workspace">
          <button type="button" className="wiki-mobile-toggle wiki-icon-button" aria-label="知识库列表"
            aria-controls="wiki-sidebar" aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}>
            <Icon name="panel" />
          </button>
        </WikiHeader>

        <aside id="wiki-sidebar" className={`wiki-sidebar${sidebarOpen ? ' wiki-sidebar-open' : ''}`} aria-label="知识库列表">
          <div className="wiki-sidebar-heading"><Icon name="library" /><h2>知识库</h2></div>
          <p className="wiki-sidebar-caption">与管理页共用游戏知识库</p>
          <div className="wiki-folders">
            {state.status === 'loading' && <p className="wiki-sidebar-state" role="status">正在加载知识库…</p>}
            {state.status === 'error' && (
              <div className="wiki-sidebar-state">
                <p role="alert">无法加载知识库，请确认后端已启动。</p>
                <button className="wiki-sidebar-action" type="button" onClick={reload}>重新加载</button>
              </div>
            )}
            {state.status === 'success' && state.games.length === 0 && (
              <div className="wiki-sidebar-state">
                <p>暂无游戏知识库。</p>
                <a className="wiki-sidebar-action" href="#manage">去管理页新建</a>
              </div>
            )}
            {state.status === 'success' && state.games.map((game) => (
              <div className="wiki-folder" key={game.id}>
                <button className="wiki-folder-button" type="button" aria-expanded={expandedId === game.id}
                  aria-controls={`wiki-library-${game.id}`}
                  onClick={() => setExpandedId((id) => id === game.id ? null : game.id)}>
                  <Icon name="folder" /><span>{game.name}</span><Icon name="chevron" />
                </button>
                <div id={`wiki-library-${game.id}`} className="wiki-library-detail" hidden={expandedId !== game.id}>
                  {game.description && <p>{game.description}</p>}
                  {expandedId === game.id && <DocumentList key={documentRevision} gameId={game.id} />}
                </div>
              </div>
            ))}
          </div>
          <button type="button" className="wiki-upload-button" disabled={state.status !== 'success'} onClick={() => {
            setUploadNotice('');
            setUploadOpen(true);
          }}>
            <Icon name="upload" /> 上传文档
          </button>
          {uploadNotice && <p className="wiki-document-message" role="status">{uploadNotice}</p>}
        </aside>

        <main className="wiki-chat">
          <header className="wiki-chat-header">
            <div><p className="wiki-kicker">GAME KNOWLEDGE WORKSPACE</p><h1>游戏知识助手</h1></div>
            <span className="wiki-demo-badge"><span /> 演示模式</span>
          </header>

          <div className="wiki-chat-scroll">
            <div className="wiki-thread">
              <p className="wiki-user-message">帮我查询星际拓荒木炉星相关的内容，不要剧透。</p>
              <article className="wiki-reply" aria-labelledby="wiki-reply-title">
                <div className="wiki-reply-heading">
                  <span className="wiki-bot-icon"><Icon name="bot" /></span>
                  <h2 id="wiki-reply-title">GameWiki Agent</h2>
                  <span>示例回复</span>
                </div>
                <ul className="wiki-demo-steps" aria-label="示例检索步骤">
                  {demoSteps.map((step) => <li key={step}><Icon name="check" />{step}</li>)}
                </ul>
                <figure className="wiki-cover">
                  <img src={cover} alt="想象中的太空村落夜景：松林、行星、木屋与篝火" width="960" height="360" />
                  <figcaption>星际拓荒 · 概念插画</figcaption>
                </figure>
                <h3>木炉星 <span>（Timber Hearth）</span></h3>
                <p className="wiki-answer">木炉星是游戏的初始星球，也是玩家踏上太空探索旅程的出发点。你可以在村庄了解基本操作、与居民交流，并在出发前熟悉探索设备。</p>
                <div className="wiki-citations" aria-label="示例引用">
                  <span><Icon name="file" /> 木炉星.md</span><span><Icon name="file" /> 探索攻略.md</span>
                </div>
              </article>
            </div>
          </div>

          <footer className="wiki-composer-area">
            <p className="wiki-composer-context">当前知识库：{selected?.name ?? '未选择'}</p>
            <form className="wiki-composer" onSubmit={submitDraft}>
              <input aria-label="输入问题" placeholder="询问游戏知识或操作文档…" value={draft}
                onChange={(event) => { setDraft(event.target.value); setNotice(''); }} />
              <button type="button" className="wiki-icon-button" aria-label="上传文档到知识库"
                disabled={state.status !== 'success'} onClick={() => {
                setUploadNotice('');
                setUploadOpen(true);
              }}>
                <Icon name="clip" />
              </button>
              <button className="wiki-send" type="submit" aria-label="发送问题" disabled={!draft.trim()}><Icon name="send" /></button>
            </form>
            <p className="wiki-composer-note" role="status">{notice || '对话仅为演示；上传的文档归入知识库，不随对话发送。'}</p>
          </footer>
        </main>
      </div>

      {uploadOpen && <DocumentUpload games={state.status === 'success' ? state.games : []}
        initialGameId={selected?.id} onClose={() => setUploadOpen(false)} onUploaded={(gameId) => {
          setUploadOpen(false);
          setExpandedId(gameId);
          setSidebarOpen(true);
          setDocumentRevision((value) => value + 1);
          setUploadNotice('文档已上传，可在库内预览。');
        }} />}
    </div>
  );
}
