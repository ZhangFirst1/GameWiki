export type Game = {
  id: number;
  name: string;
  description: string;
};

export type GameDraft = Pick<Game, 'name' | 'description'>;
export const gamesPath = '/api/games';

function isGame(value: unknown): value is Game {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'number' &&
    Number.isInteger(value.id) &&
    'name' in value &&
    typeof value.name === 'string' &&
    'description' in value &&
    typeof value.description === 'string'
  );
}

export async function listGames(signal: AbortSignal): Promise<Game[]> {
  // 两个页面切换时都读取当前后端状态，不使用旧的 HTTP 缓存。
  const response = await fetch(gamesPath, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  // TypeScript 类型无法替代对网络响应的运行时检查。
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isGame)) {
    throw new Error('Invalid games response');
  }
  return data;
}

export async function writeGame(path: string, method: 'POST' | 'PATCH' | 'DELETE', draft?: GameDraft) {
  const response = await fetch(path, {
    method,
    ...(draft && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
    }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(
      typeof body?.message === 'string' ? body.message : `操作失败（HTTP ${response.status}）。`,
    );
  }
  // DELETE 返回 204，没有 JSON 可读取。
  if (method === 'DELETE') return;

  const data: unknown = await response.json();
  if (!isGame(data)) throw new Error('响应格式异常，请刷新列表后检查是否已保存。');
  return data;
}
