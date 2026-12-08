import { Batalha } from '../Batalha';
import { BatalhaInvalidaError } from '../erros';

/** Modo 2: times de 2 a 4 combatentes. */
export class Equipes extends Batalha {
  get modo(): string { return 'Equipes'; }
  get descricaoModo(): string { return 'times de 2 a 4 combatentes; vence o último time de pé.'; }

  protected validar(): void {
    const ok = (n: number): boolean => n >= 2 && n <= 4;
    if (!ok(this._aliados.length) || !ok(this._inimigos.length)) {
      throw new BatalhaInvalidaError('Cada time precisa ter de 2 a 4 combatentes.');
    }
  }
}
