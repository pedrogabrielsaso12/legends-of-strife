export type TipoEvento = 'info' | 'dano' | 'cura' | 'efeito' | 'morte' | 'fase' | 'erro' | 'vitoria';

export interface Evento {
  tipo: TipoEvento;
  texto: string;
}

export class Registro {
  private _eventos: Evento[] = [];

  adicionar(tipo: TipoEvento, texto: string): void {
    this._eventos.push({ tipo, texto });
  }

  get eventos(): readonly Evento[] {
    return this._eventos;
  }

  get total(): number {
    return this._eventos.length;
  }
}
