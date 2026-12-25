import { useEffect, useState } from 'react';
import { listGames } from './games';
import type { Game } from './games';

type GamesState =
  | { status: 'loading' }
  | { status: 'success'; games: Game[] }
  | { status: 'error' };

export function useGames() {
  const [state, setState] = useState<GamesState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    void listGames(controller.signal).then(
      (games) => {
        if (!controller.signal.aborted) setState({ status: 'success', games });
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      },
    );

    // 离开页面或开始一次新请求时，取消尚未完成的读取。
    return () => controller.abort();
  }, [attempt]);

  function reload() {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  }

  return { state, reload };
}
