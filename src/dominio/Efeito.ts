import type { Contexto } from './Contexto';
import type { Jogador } from './Jogador';

export abstract class Efeito {
  protected _turnos: number;

  constructor(protected readonly _nome: string, turnos: number) {
    this._turnos = turnos;
  }

  get nome(): string {
    return this._nome;
  }

  get turnos(): number {
    return this._turnos;
  }

  get ativo(): boolean {
    return this._turnos > 0;
  }

  get permanente(): boolean {
    return this._turnos === Infinity;
  }

  get impedeAgir(): boolean {
    return false;
  }

  // ---------- ganchos (cada efeito sobrescreve o que precisar) ----------
  bonusForca(_portador: Jogador): number {
    return 0;
  }

  bonusDefesa(_portador: Jogador): number {
    return 0;
  }

  aoReceberDano(_portador: Jogador, dano: number, _ctx: Contexto): number {
    return dano;
  }

  aoFimDoTurno(_portador: Jogador): void {}

  reiniciar(): void {}

  descricaoAplicacao(portador: Jogador): string {
    return `${portador.nome} sofre ${this._nome}.`;
  }

  renovar(turnos: number): void {
    this._turnos = Math.max(this._turnos, turnos);
  }

  mesclar(outro: Efeito): void {
    this.renovar(outro.turnos);
  }

  aplicar(portador: Jogador, ctx: Contexto): void {
    this.efeitoDoTurno(portador, ctx);
    this._turnos--;
  }

  protected abstract efeitoDoTurno(portador: Jogador, ctx: Contexto): void;
}

export class Queimadura extends Efeito {
  constructor(turnos = 2, private readonly _dano = 8) {
    super('Queimadura', turnos);
  }

  protected efeitoDoTurno(portador: Jogador, ctx: Contexto): void {
    ctx.registro.adicionar('efeito', `${portador.nome} queima e perde ${this._dano} de vida.`);
    portador.sofrerDanoDireto(this._dano, ctx);
  }
}

export class Congelamento extends Efeito {
  constructor(turnos = 1) {
    super('Congelamento', turnos);
  }

  override get impedeAgir(): boolean {
    return true;
  }

  protected efeitoDoTurno(portador: Jogador, ctx: Contexto): void {
    ctx.registro.adicionar('efeito', `${portador.nome} está congelado e não consegue agir.`);
  }
}

export class Enraizamento extends Efeito {
  constructor(turnos = 1) {
    super('Enraizado', turnos);
  }

  override get impedeAgir(): boolean {
    return true;
  }

  override descricaoAplicacao(portador: Jogador): string {
    return `${portador.nome} é preso por raízes.`;
  }

  protected efeitoDoTurno(portador: Jogador, ctx: Contexto): void {
    ctx.registro.adicionar('efeito', `${portador.nome} está preso pelas raízes e não consegue agir.`);
  }
}

export class Sangramento extends Efeito {
  constructor(turnos = 3, private readonly _dano = 4) {
    super('Sangramento', turnos);
  }

  protected efeitoDoTurno(portador: Jogador, ctx: Contexto): void {
    ctx.registro.adicionar('efeito', `${portador.nome} sangra e perde ${this._dano} de vida.`);
    portador.sofrerDanoDireto(this._dano, ctx);
  }
}


export class Inspiracao extends Efeito {
  constructor(private readonly _forca: number, private readonly _defesa: number, acoes = 2) {
    super('Inspiração', acoes + 1);
  }

  override bonusForca(): number {
    return this._forca;
  }

  override bonusDefesa(): number {
    return this._defesa;
  }

  override descricaoAplicacao(portador: Jogador): string {
    return `${portador.nome} é inspirado (+${this._forca} de força, +${this._defesa} de defesa).`;
  }

  protected efeitoDoTurno(): void {}
}

export class ForcaAlterada extends Efeito {
  constructor(nome: string, private _delta: number, acoes = 2) {
    super(nome, acoes + 1);
  }

  get delta(): number {
    return this._delta;
  }

  override bonusForca(): number {
    return this._delta;
  }

  override mesclar(outro: Efeito): void {
    if (outro instanceof ForcaAlterada) {
      this._delta += outro._delta;
    }
    super.mesclar(outro);
  }

  override descricaoAplicacao(portador: Jogador): string {
    return this._delta >= 0
      ? `${portador.nome} absorve força (+${this._delta}).`
      : `${portador.nome} tem a força drenada (${this._delta}).`;
  }

  protected efeitoDoTurno(): void {}
}
