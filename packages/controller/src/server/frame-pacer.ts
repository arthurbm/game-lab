/** Teto de cerca de 60 quadros por segundo. */
export const FRAME_INTERVAL_MS = 1000 / 60;
/** Sem nenhuma mudança, um quadro repetido mantém vivo o relógio da página. */
export const HEARTBEAT_MS = 100;

/**
 * Decide quando um quadro sai, no relógio dos próprios eventos. Por isso uma
 * travada na leitura não funde vários toques em um quadro só: eventos lidos em
 * lote ainda saem espaçados, com o instante em que aconteceram.
 */
export class FramePacer {
  private lastSent = Number.NEGATIVE_INFINITY;
  private pendingSince: number | null = null;

  constructor(private readonly send: (t: number) => void) {}

  /** Antes de aplicar um evento de instante `t`: o que já venceu sai primeiro. */
  beforeEvent(t: number) {
    if (this.pendingSince === null) {
      return;
    }
    const due = Math.max(this.lastSent + FRAME_INTERVAL_MS, this.pendingSince);
    if (t > due) {
      this.emit(due);
    }
  }

  /** Fim de um pacote de eventos que mudou o estado. */
  changed(t: number) {
    if (t >= this.lastSent + FRAME_INTERVAL_MS) {
      this.emit(t);
    } else {
      this.pendingSince ??= t;
    }
  }

  /** Chamado pelo laço de leitura com o relógio atual. */
  tick(now: number) {
    const wait = this.pendingSince === null ? HEARTBEAT_MS : FRAME_INTERVAL_MS;
    if (now >= this.lastSent + wait) {
      this.emit(now);
    }
  }

  /** Quanto o laço pode dormir, em ms, até o próximo quadro devido. */
  timeout(now: number) {
    const wait = this.pendingSince === null ? HEARTBEAT_MS : FRAME_INTERVAL_MS;
    return Math.max(0, Math.min(HEARTBEAT_MS, this.lastSent + wait - now));
  }

  private emit(t: number) {
    // Os três nós têm filas separadas: o relógio enviado nunca anda para trás.
    this.lastSent = Math.max(t, this.lastSent);
    this.pendingSince = null;
    this.send(this.lastSent);
  }
}
