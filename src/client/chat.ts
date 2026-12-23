import type { ChatLine, Mark } from '../shared/types';
import { CHAT_GAP_MS, CHAT_MAX } from '../shared/rules';
import { $, h, svg } from './dom';
import { flagSvg } from './flags';
import { EMOTE_FACES } from './texts';

export interface ChatEvents {
  you(): string;
  send(text: string): void;
  /** Reazione mandata a tutta la stanza. */
  emote(id: string): void;
  /** Reazione a un messaggio. */
  mark(n: number, id: string): void;
  /** Il riquadro si è aperto o chiuso: il mare va inquadrato di nuovo. */
  resized(): void;
  /** Qualcosa da far sapere a riquadro chiuso. */
  peek(text: string): void;
}

interface Row {
  line: ChatLine;
  box: HTMLElement;
  marks: HTMLElement;
}

const SMILE = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M8 14.2c1 1.6 2.4 2.4 4 2.4s3-.8 4-2.4" /><circle class="dot" cx="9" cy="9.6" r="1.3" /><circle class="dot" cx="15" cy="9.6" r="1.3" /></svg>';

/** I pulsanti con le facce, uguali nella chat e sul mare. */
export const faceButtons = (pick: (id: string) => void): HTMLElement[] =>
  Object.entries(EMOTE_FACES).map(([id, [face, label]]) =>
    h('button', { type: 'button', title: label, ariaLabel: label, onclick: () => pick(id) }, face));

/** La chat della stanza. I testi dei giocatori passano sempre da textContent. */
export class Chat {
  private unread = 0;
  private last: { by: string; list: HTMLElement; faces: HTMLElement | null } | null = null;
  private readonly rows = new Map<number, Row>();
  /** Le facce tra cui scegliere: sopra la casella di testo, oppure sotto il messaggio a cui si reagisce. */
  private readonly faces = h('div', { id: 'chat-faces', role: 'group', ariaLabel: 'Reazioni' }, ...faceButtons((id) => this.pick(id)));
  private facing: Row | null = null;
  private sentAt = 0;

  constructor(private readonly on: ChatEvents) {
    const input = $<HTMLInputElement>('chat-text');
    input.maxLength = CHAT_MAX;
    $('t-chat').onclick = () => this.toggle(!this.open);
    $('chat-close').onclick = () => {
      this.toggle(false);
      $('t-chat').focus();
    };
    $('chat').onkeydown = (e) => {
      if (e.key !== 'Escape') return;
      if (this.faces.isConnected) this.closeFaces(true);
      else this.toggle(false);
    };
    $('chat-face').append(svg(SMILE));
    $('chat-face').onclick = () => this.openFaces(null);
    $('chat-form').onsubmit = (e) => {
      e.preventDefault();
      const text = input.value.trim();
      const now = performance.now();
      // Il server scarta i messaggi troppo ravvicinati: meglio tenere il testo nella casella.
      if (!text || now - this.sentAt < CHAT_GAP_MS + 100) return;
      this.sentAt = now;
      input.value = '';
      this.closeFaces();
      this.on.send(text);
    };
  }

  get open(): boolean {
    return !$('chat').hidden;
  }

  toggle(open: boolean): void {
    $('chat').hidden = !open;
    $('t-chat').ariaExpanded = String(open);
    this.closeFaces();
    if (open) {
      this.unread = 0;
      this.badge();
      this.bottom();
      $('chat-text').focus({ preventScroll: true });
    }
    this.on.resized();
  }

  /** Riparte da una conversazione intera, o da zero. */
  load(lines: ChatLine[] = []): void {
    this.closeFaces();
    $('chat-log').replaceChildren();
    this.rows.clear();
    this.last = null;
    for (const l of lines) this.put(l);
    this.bottom();
    if (lines.length) return;
    this.unread = 0;
    this.badge();
  }

  add(line: ChatLine): void {
    this.put(line);
    // Chi sta scegliendo una faccia non deve vedersela scappare da sotto il dito.
    if (!this.facing) this.bottom();
    // Le reazioni si vedono già sopra il cartellino di chi le manda.
    if (this.open || line.emote || line.by === this.on.you()) return;
    this.unread++;
    this.badge();
    this.on.peek(`${line.nick}: ${line.text}`);
  }

  /** Le reazioni rimaste sul messaggio n. */
  mark(n: number, marks: Mark[]): void {
    const row = this.rows.get(n);
    if (!row) return;
    const before = row.line.marks ?? [];
    row.line.marks = marks;
    const log = $('chat-log');
    const low = log.scrollHeight - log.scrollTop - log.clientHeight < 8;
    this.renderMarks(row, before);
    if (low && !this.facing) this.bottom();
    const you = this.on.you();
    if (this.open || row.line.by !== you) return;
    const fresh = marks.find((m) => m.by !== you && !before.some((b) => b.by === m.by && b.id === m.id));
    const face = fresh && EMOTE_FACES[fresh.id];
    if (!face) return;
    const { text } = row.line;
    this.on.peek(`${fresh.nick} ${face[0]} «${text.length > 40 ? `${text.slice(0, 39).trimEnd()}…` : text}»`);
  }

  private openFaces(row: Row | null): void {
    const again = this.faces.isConnected && this.facing === row;
    this.closeFaces();
    if (again) return;
    this.facing = row;
    if (row) row.box.append(this.faces);
    else $('chat-form').before(this.faces);
    (row?.box.querySelector('.react') ?? $('chat-face')).ariaExpanded = 'true';
    if (row) this.faces.scrollIntoView({ block: 'nearest' });
    else this.bottom();
  }

  private closeFaces(refocus = false): void {
    if (!this.faces.isConnected) return;
    const from = this.facing?.box.querySelector<HTMLElement>('.react') ?? $('chat-face');
    from.ariaExpanded = 'false';
    this.faces.remove();
    this.facing = null;
    if (refocus) from.focus();
  }

  private pick(id: string): void {
    const row = this.facing;
    this.closeFaces(true);
    if (row) this.on.mark(row.line.n, id);
    else this.on.emote(id);
  }

  private renderMarks({ line, box, marks }: Row, before: Mark[] = line.marks ?? []): void {
    const you = this.on.you();
    const focused = marks.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : undefined;
    const by = new Map<string, Mark[]>();
    for (const m of line.marks ?? []) if (EMOTE_FACES[m.id]) by.set(m.id, [...(by.get(m.id) ?? []), m]);
    marks.replaceChildren(...[...by].map(([id, list]) => {
      const who = list.map((m) => (m.by === you ? 'Tu' : m.nick)).join(', ');
      const [face, label] = EMOTE_FACES[id];
      const fresh = list.some((m) => !before.some((b) => b.by === m.by && b.id === id));
      return h('button', {
        type: 'button', className: fresh ? 'fresh' : '', data: { id }, title: who, ariaLabel: `${label}: ${who}`,
        ariaPressed: String(list.some((m) => m.by === you)), onclick: () => this.on.mark(line.n, id),
      }, face, list.length > 1 && h('b', {}, String(list.length)));
    }));
    // I pulsanti sono nuovi: chi era su uno di questi non deve perdere il punto in cui si trovava.
    if (focused) (marks.querySelector<HTMLElement>(`[data-id='${focused}']`) ?? box.querySelector<HTMLElement>('.react'))?.focus({ preventScroll: true });
  }

  /** I messaggi di fila della stessa persona stanno sotto un solo nome. */
  private put(l: ChatLine): void {
    if (this.last?.by !== l.by) {
      const mine = l.by === this.on.you();
      const list = h('div', { className: 'lines' });
      $('chat-log').append(h('li', { className: mine ? 'mine' : '' }, h('strong', {}, svg(flagSvg(l.flag)), h('span', {}, mine ? 'Tu' : l.nick)), list));
      this.last = { by: l.by, list, faces: null };
    }
    const { last } = this;
    if (l.emote) {
      // Le facce di fila stanno sulla stessa riga.
      if (!last.faces) last.list.append((last.faces = h('p', { className: 'faces' })));
      const [face, label] = EMOTE_FACES[l.emote] ?? ['❔', ''];
      last.faces.append(h('span', { title: label }, face));
      return;
    }
    last.faces = null;
    const marks = h('div', { className: 'marks' });
    const text = h('p', {}, l.text);
    const react = h('button', { type: 'button', className: 'react', title: 'Reagisci', ariaLabel: `Reagisci a: ${l.text}`, ariaExpanded: 'false' }, svg(SMILE));
    const box = h('div', { className: 'said' }, h('div', { className: 'said-line' }, text, react), marks);
    const row: Row = { line: l, box, marks };
    react.onclick = () => this.openFaces(row);
    // Basta toccare il messaggio, a meno che non si stia selezionando il testo.
    text.onclick = () => {
      if (getSelection()?.isCollapsed ?? true) this.openFaces(row);
    };
    this.rows.set(l.n, row);
    this.renderMarks(row);
    last.list.append(box);
  }

  private bottom(): void {
    const log = $('chat-log');
    log.scrollTop = log.scrollHeight;
  }

  private badge(): void {
    const b = $('chat-count');
    b.hidden = !this.unread;
    b.textContent = this.unread > 9 ? '9+' : String(this.unread);
    $('t-chat').ariaLabel = this.unread ? `Chat, ${this.unread} da leggere` : 'Chat';
  }
}
