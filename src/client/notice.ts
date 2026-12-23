import { sound } from './audio';

/** Richiama chi sta guardando un'altra scheda: titolo che lampeggia e campana di bordo. */
export class Notice {
  private readonly title = document.title;
  private timer = 0;

  constructor() {
    const back = () => !document.hidden && this.stop();
    document.addEventListener('visibilitychange', back);
    addEventListener('focus', back);
  }

  get away(): boolean {
    return document.hidden || !document.hasFocus();
  }

  call(text: string): void {
    this.stop();
    if (!this.away) return;
    let on = false;
    const flip = () => (document.title = (on = !on) ? `⚓ ${text}` : this.title);
    flip();
    this.timer = window.setInterval(flip, 1000);
    if (document.hidden) sound.play('campana');
  }

  stop(): void {
    clearInterval(this.timer);
    document.title = this.title;
  }

  /** Solo i telefoni Android: gli altri ignorano la richiesta. */
  buzz(pattern: number[]): void {
    // Prima di un tocco sulla pagina il browser la rifiuta.
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern);
  }
}
