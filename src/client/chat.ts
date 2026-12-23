import type { ChatLine } from '../shared/types';
import { CHAT_GAP_MS, CHAT_MAX } from '../shared/rules';
import { $, h, svg } from './dom';
import { flagSvg } from './flags';

export interface ChatEvents {
  you(): string;
  send(text: string): void;
  /** Il riquadro si è aperto o chiuso: il mare va inquadrato di nuovo. */
  resized(): void;
  /** Messaggio arrivato a riquadro chiuso. */
  peek(line: ChatLine): void;
}

/** La chat della stanza. I testi dei giocatori passano sempre da textContent. */
export class Chat {
  private unread = 0;
  private last: { by: string; list: HTMLElement } | null = null;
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
      if (e.key === 'Escape') this.toggle(false);
    };
    $('chat-form').onsubmit = (e) => {
      e.preventDefault();
      const text = input.value.trim();
      const now = performance.now();
      // Il server scarta i messaggi troppo ravvicinati: meglio tenere il testo nella casella.
      if (!text || now - this.sentAt < CHAT_GAP_MS + 100) return;
      this.sentAt = now;
      input.value = '';
      this.on.send(text);
    };
  }

  get open(): boolean {
    return !$('chat').hidden;
  }

  toggle(open: boolean): void {
    $('chat').hidden = !open;
    $('t-chat').ariaExpanded = String(open);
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
    $('chat-log').replaceChildren();
    this.last = null;
    for (const l of lines) this.put(l);
    this.bottom();
    if (lines.length) return;
    this.unread = 0;
    this.badge();
  }

  add(line: ChatLine): void {
    this.put(line);
    this.bottom();
    if (this.open || line.by === this.on.you()) return;
    this.unread++;
    this.badge();
    this.on.peek(line);
  }

  /** I messaggi di fila della stessa persona stanno sotto un solo nome. */
  private put(l: ChatLine): void {
    if (this.last?.by !== l.by) {
      const mine = l.by === this.on.you();
      const list = h('div', {});
      $('chat-log').append(h('li', { className: mine ? 'mine' : '' }, h('strong', {}, svg(flagSvg(l.flag)), h('span', {}, mine ? 'Tu' : l.nick)), list));
      this.last = { by: l.by, list };
    }
    this.last.list.append(h('p', {}, l.text));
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
