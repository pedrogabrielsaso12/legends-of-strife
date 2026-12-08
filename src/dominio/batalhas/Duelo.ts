import { Batalha } from '../Batalha';
import { BatalhaInvalidaError } from '../erros';

/** Modo 1: um contra um. */
export class Duelo extends Batalha {
  get modo(): string { return 'Duelo'; }
  get descricaoModo(): string { return '1 contra 1, vence quem derrubar o adversário.'; }

  protected validar(): void {
    if (this._aliados.length !== 1 || this._inimigos.length !== 1) {
      throw new BatalhaInvalidaError('O Duelo exige exatamente 1 combatente de cada lado.');
    }
  }
}
