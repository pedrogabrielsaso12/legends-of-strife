import type { Contexto } from '../Contexto';
import { Aleatorio } from '../Aleatorio';
import { Efeito, Sangramento } from '../Efeito';
import type { Habilidade } from '../Habilidade';
import { Jogador } from '../Jogador';
import type { Golpe } from '../Jogador';

const BONUS_POR_GOLPE = 0.08;
const MAX_GOLPES = 4;
const BONUS_FURTIVO = 0.15;
const MULT_FURTIVO = 1.4;

export function chanceSangramento(dano: number): number {
  return Math.min(0.8, Math.max(0, dano) / 50);
}

export class PassivaEncadeada extends Efeito {
  private _alvo?: Jogador;
  private _cadeia = 0;
  private _atacou = false;

  constructor(permanente = true) {
    super('Golpes Encadeados', permanente ? Infinity : 1);
  }

  bonusPara(alvo: Jogador): number {
    return this._alvo === alvo ? Math.min(this._cadeia, MAX_GOLPES) * BONUS_POR_GOLPE : 0;
  }

  registrar(alvo: Jogador): void {
    this._cadeia = this._alvo === alvo ? this._cadeia + 1 : 1;
    this._alvo = alvo;
    this._atacou = true;
  }

  override aoFimDoTurno(): void {
    if (!this._atacou) {
      this.reiniciar();
    }
    this._atacou = false;
  }

  override reiniciar(): void {
    this._alvo = undefined;
    this._cadeia = 0;
    this._atacou = false;
  }

  protected efeitoDoTurno(): void {}
}

export class Ladino extends Jogador {
  private readonly _passiva = new PassivaEncadeada(true);

  constructor(id: string, nome: string) {
    super(id, nome, 85, 60, 11, 4);
    this.instalarPassiva(this._passiva);
  }
  get tipo(): string { return 'Ladino'; }
  get icone(): string { return '🗡️'; }

  override get descricaoPassiva(): string {
    return `Golpes Encadeados: cada ataque seguido no mesmo alvo causa +${BONUS_POR_GOLPE * 100}% de dano (até +${BONUS_POR_GOLPE * MAX_GOLPES * 100}%). Passar o turno sem atacar quebra a sequência.`;
  }

  protected override calcularDano(alvo?: Jogador): Golpe {
    const base = super.calcularDano(alvo);
    const bonus = alvo ? this._passiva.bonusPara(alvo) : 0;
    return { valor: Math.round(base.valor * (1 + bonus)), critico: false };
  }

  override atacar(alvo: Jogador, ctx: Contexto): number {
    const dano = super.atacar(alvo, ctx);
    this._passiva.registrar(alvo);
    return dano;
  }

  get habilidades(): readonly Habilidade[] {
    return [{
      id: 'ataque-furtivo',
      nome: 'Ataque Furtivo',
      descricao: `Golpe de ${MULT_FURTIVO * 100}% da força com +${BONUS_FURTIVO * 100}% de bônus, somado ao bônus da passiva. A chance de sangramento cresce com o dano causado. Custa 25.`,
      custo: 25,
      alvo: 'inimigo',
      passivaNecessaria: () => new PassivaEncadeada(false),
      validar: (ator, ctx, alvo) => { ator.alvoOuPadrao(ctx, alvo); },
      executar: (ator, ctx, alvo) => {
        const inimigo = ator.alvoOuPadrao(ctx, alvo);
        const passiva = ator.efeitoDoTipo(PassivaEncadeada);
        const bonusPassiva = passiva ? passiva.bonusPara(inimigo) : 0;
        const bruto = Math.floor((ator.forcaEfetiva + Aleatorio.inteiro(1, 6)) * MULT_FURTIVO * (1 + BONUS_FURTIVO + bonusPassiva));
        const dano = ator.golpeEspecial(inimigo, bruto, ctx, 'Ataque Furtivo');
        passiva?.registrar(inimigo);
        if (inimigo.vivo && dano > 0 && Aleatorio.chance(chanceSangramento(dano))) {
          inimigo.adicionarEfeito(new Sangramento(3, 4), ctx.registro);
        }
      },
    }];
  }
}
