import type { ReactNode } from 'react';
import './workspace.css';

type IconName = 'game' | 'library' | 'folder' | 'file' | 'chevron' | 'upload' |
  'bot' | 'check' | 'send' | 'clip' | 'panel' | 'close' | 'arrow' | 'plus' | 'edit' | 'trash';

const iconPaths: Record<IconName, ReactNode> = {
  game: <><path d="M7.5 6h9a4 4 0 0 1 4 3.4l1.2 6.2a2.1 2.1 0 0 1-3.5 1.9L15 15H9l-3.2 2.5a2.1 2.1 0 0 1-3.5-1.9l1.2-6.2a4 4 0 0 1 4-3.4Z"/><path d="M8 9v4m-2-2h4m5 1h.01m3-2h.01"/></>,
  library: <path d="M4 5v14m5-14v14m5-12 5 12"/>,
  folder: <path d="M3 19V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v2M3 19h15a2 2 0 0 0 2-1.5l2-6.5H6l-3 8Z"/>,
  file: <><path d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M9 10h6m-6 4h6"/></>,
  chevron: <path d="m9 18 6-6-6-6"/>,
  upload: <path d="M12 16V4m-4 4 4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>,
  bot: <><rect x="3" y="7" width="18" height="13" rx="4"/><path d="M12 3v4M8 13h.01m8 0h.01m-6 3h4"/></>,
  check: <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
  send: <path d="M12 19V5m-6 6 6-6 6 6"/>,
  clip: <path d="M9 13V6a3 3 0 0 1 6 0v11a4.5 4.5 0 0 1-9 0V7m6 0v10a1.5 1.5 0 0 0 3 0"/>,
  panel: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  arrow: <path d="M4 12h15m-5-5 5 5-5 5"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  edit: <path d="m5 15 10-10a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Zm9-9 3 3M5 21h14"/>,
  trash: <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>,
};

export function Icon({ name }: { name: IconName }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {iconPaths[name]}
    </svg>
  );
}

export function WikiHeader({ page, children }: { page: 'workspace' | 'manage'; children?: ReactNode }) {
  const isWorkspace = page === 'workspace';
  return (
    <header className="wiki-topbar">
      <div className="wiki-brand">
        <span className="wiki-logo"><Icon name="game" /></span>
        <span>GameWiki <strong>Agent</strong></span>
        <span className="wiki-preview-tag">{isWorkspace ? '界面预览' : '管理控制台'}</span>
      </div>
      <div className="wiki-top-actions">
        {children}
        <a className="wiki-manage-link" href={isWorkspace ? '#manage' : '#workspace'}>
          {!isWorkspace && <span className="wiki-back-arrow"><Icon name="arrow" /></span>}
          {isWorkspace ? '知识库管理' : '返回工作台'}
          {isWorkspace && <Icon name="arrow" />}
        </a>
      </div>
    </header>
  );
}
