import type { ClientMsg, ServerMsg, Side } from '../shared/types';

const keep = (store: Storage, key: string): string => {
  let id = store.getItem(key);
  if (!id) store.setItem(key, (id = crypto.randomUUID()));
  return id;
};

export type Link = 'open' | 'lost' | 'closed';

/** Connessione alla stanza, con ripresa automatica se cade la rete. */
export class Net {
  private ws: WebSocket | null = null;
  private tries = 0;
  private timer = 0;
  private ping = 0;
  code = '';

  constructor(
    private readonly nick: () => string,
    private readonly onMsg: (m: ServerMsg) => void,
    private readonly onLink: (l: Link) => void,
  ) {
    addEventListener('online', () => this.code && this.ws?.readyState !== WebSocket.OPEN && this.open());
  }

  join(code: string): void {
    this.leave(false);
    this.code = code;
    this.tries = 0;
    this.open();
  }

  private open(): void {
    clearTimeout(this.timer);
    const code = this.code;
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}`);
    this.ws?.close();
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      // Il gettone vive nella scheda: ricaricare la pagina non fa perdere il posto.
      this.send({ t: 'join', token: keep(sessionStorage, 'gettone'), lid: keep(localStorage, 'giocatore'), nick: this.nick() });
      this.onLink('open');
      clearInterval(this.ping);
      this.ping = window.setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), 25_000);
    };
    ws.onmessage = ({ data }) => {
      if (ws === this.ws && data !== 'pong') this.onMsg(JSON.parse(data as string) as ServerMsg);
    };
    ws.onclose = (e) => {
      if (ws !== this.ws) return;
      clearInterval(this.ping);
      this.ws = null;
      if (!this.code || (e.code >= 4000 && e.code < 5000)) {
        this.code = '';
        return this.onLink('closed');
      }
      this.onLink('lost');
      this.timer = window.setTimeout(() => this.open(), Math.min(8000, 500 * 2 ** this.tries++));
    };
  }

  send(m: ClientMsg): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  leave(tell = true): void {
    if (tell) this.send({ t: 'leave' });
    this.code = '';
    clearTimeout(this.timer);
    clearInterval(this.ping);
    const ws = this.ws;
    this.ws = null;
    ws?.close(1000);
  }
}

/** Il server ha contato troppe richieste da questo indirizzo. */
export class Crowded extends Error {}

export async function askRoom(kind: 'quick' | 'rooms', mode: 2 | 3, side: Side): Promise<string> {
  const r = await fetch(`/api/${kind}`, { method: 'POST', body: JSON.stringify({ mode, side }), headers: { 'content-type': 'application/json' } });
  if (r.status === 429) throw new Crowded();
  if (!r.ok) throw new Error(String(r.status));
  return ((await r.json()) as { code: string }).code;
}
