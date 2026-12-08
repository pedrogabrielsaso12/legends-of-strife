import type { Contexto } from '../Contexto';
import { Aleatorio } from '../Aleatorio';
import { Efeito } from '../Efeito';
import { BatalhaInvalidaError } from '../erros';
import type { Habilidade, PlanoHabilidade } from '../Habilidade';
import { Jogador } from '../Jogador';

const COEF_PASSIVA = 1.0;
const REDUCAO_NO_ESTADO = 0.5;
const VIDA_MINIMA_ESTADO = 0.1;
const LIMITE_GOLPE_DEVASTADOR = 0.3;
const FRACAO_CONVERTIDA = 0.7;
const CUSTO_ESTADO = 25;
const CUSTO_FURIA = 15;

export class EstadoBerserker extends Efeito {
  constructor() {
    super('Estado Berserker', 2);
  }

  override descricaoAplicacao(portador: Jogador): string {
    return `${portador.nome} entra em Estado Berserker!`;
  }

  private get segundoTurno(): boolean {
    return this._turnos === 1;
  }

  override aoReceberDano(portador: Jogador, dano: number, ctx: Contexto): number {
    if (!this.ativo) {
      return dano;
    }
    if (this.segundoTurno && dano >= portador.vidaMax * LIMITE_GOLPE_DEVASTADOR) {
      this._turnos = 0;
      ctx.registro.adicionar('efeito', `O golpe devastador quebra o Estado Berserker de ${portador.nome}!`);
      return dano;
    }
    if (dano >= portador.vida) {
      ctx.registro.adicionar('efeito', `${portador.nome} resiste ao golpe fatal e fica com 1 de vida!`);
      return portador.vida - 1;
    }
    return dano;
  }

  protected efeitoDoTurno(): void {}
}

export class PassivaBerserker extends Efeito {
  private _gasto = 0;
  private _turnosGasto = 0;

  constructor(permanente = true) {
    super('Sangue Fervente', permanente ? Infinity : 1);
  }

  override bonusForca(portador: Jogador): number {
    const perdida = 1 - portador.vida / portador.vidaMax;
    let bonus = Math.floor(portador.forca * COEF_PASSIVA * perdida);
    if (portador.efeitoDoTipo(EstadoBerserker)?.ativo) {
      bonus = Math.floor(bonus * REDUCAO_NO_ESTADO);
    }
    return Math.max(0, bonus - this._gasto);
  }

  previaConversao(portador: Jogador): number {
    return Math.floor(this.bonusForca(portador) * FRACAO_CONVERTIDA);
  }

  converter(portador: Jogador): number {
    const convertido = this.previaConversao(portador);
    this._gasto += convertido;
    this._turnosGasto = 2;
    return convertido;
  }

  override aplicar(portador: Jogador, ctx: Contexto): void {
    super.aplicar(portador, ctx);
    if (this._turnosGasto > 0 && --this._turnosGasto === 0) {
      this._gasto = 0;
    }
  }

  override reiniciar(): void {
    this._gasto = 0;
    this._turnosGasto = 0;
  }

  protected efeitoDoTurno(): void {}
}

export class Berserker extends Jogador {
  constructor(id: string, nome: string) {
    super(id, nome, 130, 40, 12, 5);
    this.instalarPassiva(new PassivaBerserker(true));
  }
  get tipo(): string { return 'Berserker'; }
  get icone(): string { return '🪓'; }

  override get descricaoPassiva(): string {
    return 'Sangue Fervente: ganha até +100% da força base conforme perde vida (pela metade durante o Estado Berserker).';
  }

  override planejarHabilidade(ctx: Contexto): PlanoHabilidade | undefined {
    const razao = this.vida / this.vidaMax;
    const estado = this.buscarHabilidade('estado');
    const furia = this.buscarHabilidade('furia');
    if (razao <= 0.45 && this.energia >= CUSTO_ESTADO && this.podeUsar(estado, ctx)) {
      return { escolha: { habilidade: 'estado' } };
    }
    if (razao <= 0.6 && this.energia >= CUSTO_FURIA && this.podeUsar(furia, ctx)) {
      return { escolha: { habilidade: 'furia' } };
    }
    return undefined;
  }

  private podeUsar(h: Habilidade, ctx: Contexto): boolean {
    if (h.unica && this.jaUsou(h.id)) {
      return false;
    }
    try {
      h.validar?.(this, ctx, undefined, {});
      return true;
    } catch {
      return false;
    }
  }

  get habilidades(): readonly Habilidade[] {
    return [
      {
        id: 'estado',
        nome: 'Estado Berserker',
        descricao: `Exige pelo menos 10% da vida máxima. Por 2 turnos, golpes fatais deixam 1 de vida, mas um golpe de 30% ou mais da vida máxima no 2º turno quebra o estado. O bônus da passiva cai pela metade. Custa ${CUSTO_ESTADO}.`,
        custo: CUSTO_ESTADO,
        alvo: 'nenhum',
        validar: (ator) => {
          if (ator.vida < ator.vidaMax * VIDA_MINIMA_ESTADO) {
            throw new BatalhaInvalidaError(`${ator.nome} precisa de pelo menos 10% da vida máxima para entrar em Estado Berserker.`);
          }
          if (ator.efeitoDoTipo(EstadoBerserker)?.ativo) {
            throw new BatalhaInvalidaError(`${ator.nome} já está em Estado Berserker.`);
          }
        },
        executar: (ator, ctx) => {
          ator.adicionarEfeito(new EstadoBerserker(), ctx.registro);
        },
      },
      {
        id: 'furia',
        nome: 'Fúria',
        descricao: `Converte ${FRACAO_CONVERTIDA * 100}% do bônus de ataque da passiva em cura (de 1,2 a 2 vezes o bônus convertido). Uma vez por batalha. Custa ${CUSTO_FURIA}.`,
        custo: CUSTO_FURIA,
        alvo: 'nenhum',
        unica: true,
        passivaNecessaria: () => new PassivaBerserker(false),
        validar: (ator) => {
          const passiva = ator.efeitoDoTipo(PassivaBerserker);
          if (!passiva || passiva.previaConversao(ator) < 1) {
            throw new BatalhaInvalidaError(`${ator.nome} ainda não acumulou bônus de ataque suficiente para a Fúria.`);
          }
        },
        executar: (ator, ctx) => {
          const passiva = ator.efeitoDoTipo(PassivaBerserker) as PassivaBerserker;
          const convertido = passiva.converter(ator);
          const multiplicador = 1.2 + 0.8 * Aleatorio.proximo();
          const curado = ator.curar(Math.round(convertido * multiplicador));
          ctx.registro.adicionar('cura', `${ator.nome} converte ${convertido} de bônus de ataque em ${curado} de vida (Fúria).`);
        },
      },
    ];
  }
}
