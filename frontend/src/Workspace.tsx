import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import cover from './assets/timber-hearth.svg';
import { Icon, WikiHeader } from './WikiChrome';
import { useGames } from './useGames';
import { DocumentList } from './DocumentList';
import { DocumentUpload } from './DocumentUpload';
import { DocumentPreview } from './DocumentPreview';
import { askChat, chatQuestionLimit } from './chat';
import type { ChatReply, Citation } from './chat';

type Turn = { id: number; question: string; reply: ChatReply | null };

export function Workspace() {
  const { state, reload } = useGames();
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [preview, setPreview] = useState<Citation | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const nextId = useRef(0);
  const chatScroll = useRef<HTMLDivElement>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [documentRevision, setDocumentRevision] = useState(0);
  const [uploadNotice, setUploadNotice] = useState('');
  const selected = state.status === 'success' ? state.games.find((game) => game.id === expandedId) : undefined;

  const busy = turns.some((turn) => turn.reply === null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  useEffect(() => {
    const scroll = chatScroll.current;
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
  }, [turns]);

  async function sendQuestion(turn: Turn) {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setTurns((items) => items.some((item) => item.id === turn.id)
      ? items.map((item) => item.id === turn.id ? { ...turn, reply: null } : item)
      : [...items, turn]);
    let reply: ChatReply;
    try {
      reply = await askChat(turn.question, controller.signal);
    } catch {
      reply = { status: 'error', message: '无法连接问答服务，请确认服务已启动后重试。' };
    } finally {
      activeRequest.current = null;
    }
    if (!controller.signal.aborted) {
      setTurns((items) => items.map((item) => item.id === turn.id ? { ...item, reply } : item));
    }
  }

  function submitDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || activeRequest.current) return;
    setDraft('');
    void sendQuestion({ id: ++nextId.current, question, reply: null });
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
            <span className="wiki-demo-badge"><span /> 知识库问答</span>
          </header>

          <div className="wiki-chat-scroll" ref={chatScroll}>
            <div className="wiki-thread" role="log" aria-label="问答记录">
              {turns.length === 0 && (
                <article className="wiki-reply">
                  <figure className="wiki-cover">
                    <img src={cover} alt="太空村落的概念插画" width="960" height="360" />
                    <figcaption>星际拓荒 · 概念插画</figcaption>
                  </figure>
                  <h2>从一个游戏问题开始</h2>
                  <p className="wiki-answer">例如：飞船被深巨星的海流推回，应该找哪种旋风？</p>
                </article>
              )}
              {turns.map((turn) => (
                <section className="wiki-turn" key={turn.id}>
                  <p className="wiki-user-message">{turn.question}</p>
                  <article className="wiki-reply">
                    <div className="wiki-reply-heading">
                      <span className="wiki-bot-icon"><Icon name="bot" /></span>
                      <h2>GameWiki Agent</h2>
                      {turn.reply?.status === 'answered' && <span>知识库：{turn.reply.answer.game_name}</span>}
                    </div>
                    {turn.reply === null ? (
                      <p className="wiki-answer" role="status">正在查阅知识库…</p>
                    ) : turn.reply.status === 'answered' ? (
                      <>
                        <ul className="wiki-answer wiki-answer-points">
                          {turn.reply.answer.points.map((point, index) => (
                            <li key={index}>{point.text} {point.source_ids.map((number) => `[${number}]`).join(' ')}</li>
                          ))}
                        </ul>
                        <div className="wiki-citations" role="group" aria-label="回答来源">
                          {turn.reply.answer.citations.map((citation) => (
                            <button type="button" className="wiki-sidebar-action" key={citation.number} onClick={() => setPreview(citation)}>
                              <Icon name="file" /> [{citation.number}] {citation.original_name}
                            </button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <>
                        <p className={`wiki-answer${turn.reply.status === 'error' ? ' wiki-chat-error' : ''}`}
                          role={turn.reply.status === 'error' ? 'alert' : 'status'}>{turn.reply.message}</p>
                        {turn.reply.status === 'error' && (
                          <button type="button" className="wiki-sidebar-action" disabled={busy}
                            onClick={() => void sendQuestion(turn)}>重试</button>
                        )}
                      </>
                    )}
                  </article>
                </section>
              ))}
            </div>
          </div>

          <footer className="wiki-composer-area">
            <p className="wiki-composer-context">问答自动选库 · 侧栏展开：{selected?.name ?? '未选择'}</p>
            <form className="wiki-composer" onSubmit={submitDraft}>
              <input aria-label="输入问题" placeholder="询问游戏知识…" value={draft} maxLength={chatQuestionLimit}
                onChange={(event) => setDraft(event.target.value)} />
              <button type="button" className="wiki-icon-button" aria-label="上传文档到知识库"
                disabled={state.status !== 'success'} onClick={() => {
                setUploadNotice('');
                setUploadOpen(true);
              }}>
                <Icon name="clip" />
              </button>
              <button className="wiki-send" type="submit" aria-label="发送问题" disabled={!draft.trim() || busy}><Icon name="send" /></button>
            </form>
            <p className="wiki-composer-note">每次提问独立处理；上传的文档归入知识库，不随对话发送。</p>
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
      {preview && <DocumentPreview gameId={preview.game_id} documentId={preview.document_id}
        name={preview.original_name} onClose={() => setPreview(null)} />}
    </div>
  );
}
