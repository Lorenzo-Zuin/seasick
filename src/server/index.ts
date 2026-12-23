import { Room } from './room';
import { Port } from './port';
import { Scores } from './scores';
import type { Mode } from '../shared/types';

export { Room, Port, Scores };

export interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace<Room>;
  PORT: DurableObjectNamespace<Port>;
  SCORES: DurableObjectNamespace<Scores>;
  LIMITER: RateLimit;
}

const CODE = /^[A-Z]{3,9}-\d{3}$/;

const json = (data: unknown, status = 200): Response =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const { pathname } = url;

    // Il gioco ha bisogno di una connessione cifrata: chi scrive http:// passa a https://.
    if (url.protocol === 'http:' && url.hostname !== 'localhost') {
      url.protocol = 'https:';
      return Response.redirect(url.href, 301);
    }

    const origin = req.headers.get('origin');
    if (origin && new URL(origin).host !== url.host) return json({ error: 'origin' }, 403);

    if (pathname === '/api/leaderboard' && req.method === 'GET') {
      return json(await env.SCORES.getByName('classifica').top());
    }

    if ((pathname === '/api/quick' || pathname === '/api/rooms') && req.method === 'POST') {
      // L'indirizzo serve solo al contatore di Cloudflare: non viene salvato.
      const { success } = await env.LIMITER.limit({ key: req.headers.get('cf-connecting-ip') ?? 'locale' });
      if (!success) return json({ error: 'slow down' }, 429);
      const body = (await req.json().catch(() => null)) as { mode?: unknown; again?: unknown } | null;
      if (body?.mode !== 2 && body?.mode !== 3) return json({ error: 'mode' }, 400);
      const mode: Mode = body.mode;
      const port = env.PORT.getByName('porto');
      const code =
        pathname === '/api/quick' ? await port.quick(mode) : await port.create(mode, false, body.again !== false);
      return json({ code });
    }

    if (pathname.startsWith('/ws/')) {
      const code = pathname.slice(4).toUpperCase();
      if (!CODE.test(code)) return json({ error: 'code' }, 400);
      if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'upgrade' }, 426);
      return env.ROOMS.getByName(code).fetch(req);
    }

    if (pathname.startsWith('/api/')) return json({ error: 'not found' }, 404);
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
