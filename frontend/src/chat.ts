export const chatQuestionLimit = 2000;

export type Citation = {
  number: number;
  game_id: number;
  document_id: number;
  original_name: string;
};

type AnswerPoint = { text: string; source_ids: number[] };
type Answer = { game_id: number; game_name: string; points: AnswerPoint[]; citations: Citation[] };

export type ChatReply =
  | { status: 'answered'; answer: Answer }
  | { status: 'clarification' | 'insufficient' | 'error'; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isAnswer(value: unknown): value is Answer {
  if (!isRecord(value) || !isId(value.game_id) || typeof value.game_name !== 'string' ||
      !Array.isArray(value.citations) || !Array.isArray(value.points) ||
      value.citations.length === 0 || value.points.length === 0) return false;
  const numbers = new Set<number>();
  for (const citation of value.citations) {
    if (!isRecord(citation) || !isId(citation.number) || citation.game_id !== value.game_id ||
        !isId(citation.document_id) || typeof citation.original_name !== 'string' ||
        numbers.has(citation.number)) return false;
    numbers.add(citation.number);
  }
  return value.points.every((point: unknown) => isRecord(point) && typeof point.text === 'string' &&
    Array.isArray(point.source_ids) && point.source_ids.length > 0 &&
    point.source_ids.every((id: unknown) => isId(id) && numbers.has(id)));
}

export async function askChat(question: string, signal: AbortSignal): Promise<ChatReply> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
    signal,
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (isRecord(data) && data.status === 'error' && typeof data.message === 'string') {
      return { status: 'error', message: data.message };
    }
    return {
      status: 'error',
      message: response.status === 422 ? '请输入不超过 2000 字符的问题。' : '无法获取回答，请确认 Agent 服务已启动后重试。',
    };
  }
  if (isRecord(data)) {
    if (data.status === 'answered' && isAnswer(data.answer)) return { status: data.status, answer: data.answer };
    if ((data.status === 'clarification' || data.status === 'insufficient') && typeof data.message === 'string') {
      return { status: data.status, message: data.message };
    }
  }
  return { status: 'error', message: '问答接口返回了无法识别的内容，请重试。' };
}
