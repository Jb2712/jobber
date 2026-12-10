import { handle, int } from '@/server/http';
import { recordShare } from '@/server/services/challenges';
import { fileDispute, getPlayState, getResults, revealQuestion, skipQuestion, submitAnswer } from '@/server/services/plays';

type Ctx = { params: Promise<{ id: string; action: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { id, action } = await params;
  return handle(req, 'read', 120, ({ db, player }) => {
    if (action === 'results') return getResults(db, id, player.id);
    return getPlayState(db, id, player.id);
  });
}

export async function POST(req: Request, { params }: Ctx) {
  const { id, action } = await params;
  return handle(req, action, action === 'answer' ? 90 : 30, ({ db, player, body }) => {
    const position = int(body.position);
    switch (action) {
      case 'reveal':
        return revealQuestion(db, id, player.id, position);
      case 'answer':
        return submitAnswer(db, id, player.id, { position, answer: body.answer, clientId: String(body.clientId ?? '').slice(0, 64) });
      case 'skip':
        return skipQuestion(db, id, player.id, position);
      case 'challenge':
        return recordShare(db, id, player.id, body.outcome, body.method);
      case 'dispute':
        return fileDispute(db, id, player.id, { position, text: body.text, comment: body.comment });
      default:
        return Promise.resolve({ error: 'unknown' });
    }
  });
}
