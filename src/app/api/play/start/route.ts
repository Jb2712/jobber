import { handle, int } from '@/server/http';
import { startPlay, type PlayMode } from '@/server/services/plays';

export async function POST(req: Request) {
  return handle(req, 'start', 30, ({ db, player, body }) => {
    const mode = (['daily', 'archive', 'practice'].includes(String(body.mode)) ? body.mode : 'daily') as PlayMode;
    return startPlay(db, player.id, {
      mode,
      number: mode === 'archive' ? int(body.number) : undefined,
      theme: typeof body.theme === 'string' ? body.theme : null,
      challenge: typeof body.challenge === 'string' ? body.challenge : null,
      src: body.src,
    });
  });
}
