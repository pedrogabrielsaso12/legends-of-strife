import type { Contexto } from '../Contexto';
import { Aleatorio } from '../Aleatorio';
import { Efeito, Enraizamento } from '../Efeito';
import { BatalhaInvalidaError } from '../erros';
import type { Escolha, Forma, Habilidade, OpcaoEscolha, PlanoHabilidade } from '../Habilidade';
import { Jogador } from '../Jogador';

const CURA_NATURAL = 6;
const MAX_ACUMULOS = 3;
const BONUS_POR_ACUMULO = 2;
const BONUS_EXTRA = 3;

const OPCAO_FORMA: OpcaoEscolha = {
  chave: 'forma',
  rotulo: 'Forma',
  valores: [
    { valor: 'ofensiva', rotulo: 'Ofensiva (+dano, acumula)' },
    { valor: 'natural', rotulo: `Natural (cura ${CURA_NATURAL})` },
  ],
};

export class AfinidadeNatural extends Efeito {
  private _acumulos = 0;
  private _ofensivaNoTurno = false;

  constructor(permanente = true) {
    super('Afinidade Natural', permanente ? Infinity : 1);
  }

  get acumulos(): number {
    return this._acumulos;
  }

  aplicarForma(forma: Forma, portador: Jogador, ctx: Contexto): number {
    if (forma === 'natural') {
      this._acumulos = 0;
      const curado = portador.curar(CURA_NATURAL);
      if (curado > 0) {
        ctx.registro.adicionar('cura', `${portador.nome} assume a Forma Natural e recupera ${curado} de vida.`);
      }
      return 0;
    }
    this._acumulos = Math.min(MAX_ACUMULOS, this._acumulos + 1);
    this._ofensivaNoTurno = true;
    const bonus = BONUS_POR_ACUMULO * this._acumulos + (this._acumulos >= MAX_ACUMULOS ? BONUS_EXTRA : 0);
    ctx.registro.adicionar('info', `${portador.nome} assume a Forma Ofensiva (${this._acumulos}/${MAX_ACUMULOS}): +${bonus} de dano.`);
    return bonus;
  }

  override aoFimDoTurno(): void {
    if (!this._ofensivaNoTurno) {
      this._acumulos = 0;
    }
    this._ofensivaNoTurno = false;
  }

  override reiniciar(): void {
    this._acumulos = 0;
    this._ofensivaNoTurno = false;
  }

  protected efeitoDoTurno(): void {}
}

function exigirForma(escolha: Escolha): Forma {
  if (escolha.forma !== 'ofensiva' && escolha.forma !== 'natural') {
    throw new BatalhaInvalidaError('Escolha uma forma (Ofensiva ou Natural) antes de usar a habilidade.');
  }
  return escolha.forma;
}

function aplicarForma(ator: Jogador, ctx: Contexto, escolha: Escolha): number {
  const afinidade = ator.efeitoDoTipo(AfinidadeNatural) as AfinidadeNatural;
  return afinidade.aplicarForma(exigirForma(escolha), ator, ctx);
}

export class Druida extends Jogador {
  constructor(id: string, nome: string) {
    super(id, nome, 100, 70, 9, 5);
    this.instalarPassiva(new AfinidadeNatural(true));
  }
  get tipo(): string { return 'Druida'; }
  get icone(): string { return '🌿'; }

  override get descricaoPassiva(): string {
    return `Afinidade Natural: antes de usar uma habilidade, escolha a forma. Ofensiva: +${BONUS_POR_ACUMULO} de dano por acúmulo em turnos seguidos (máx. ${MAX_ACUMULOS}; no máximo, +${BONUS_EXTRA} extra). Natural: recupera ${CURA_NATURAL} de vida.`;
  }

  override planejarHabilidade(ctx: Contexto): PlanoHabilidade | undefined {
    const forma: Forma = this.vida < this.vidaMax * 0.55 ? 'natural' : 'ofensiva';
    const livres = ctx.inimigos.filter((i) => i.vivo && !i.efeitoDoTipo(Enraizamento));
    if (this.energia >= 45 && livres.length > 0) {
      const maisForte = livres.reduce((a, b) => (b.forcaEfetiva > a.forcaEfetiva ? b : a));
      return { alvo: maisForte, escolha: { habilidade: 'raizes', forma } };
    }
    if (this.energia >= 15) {
      return { escolha: { habilidade: 'espinhos', forma } };
    }
    return undefined;
  }

  get habilidades(): readonly Habilidade[] {
    return [
      {
        id: 'raizes',
        nome: 'Raízes',
        descricao: 'Prende o inimigo (ele não age por 1 turno) e causa dano baixo. Recebe o bônus da Forma Ofensiva. Custa 30.',
        custo: 30,
        alvo: 'inimigo',
        usaForma: true,
        passivaNecessaria: () => new AfinidadeNatural(false),
        opcoes: () => [OPCAO_FORMA],
        validar: (ator, ctx, alvo, escolha) => {
          ator.alvoOuPadrao(ctx, alvo);
          exigirForma(escolha);
        },
        executar: (ator, ctx, alvo, escolha) => {
          const inimigo = ator.alvoOuPadrao(ctx, alvo);
          const bonus = aplicarForma(ator, ctx, escolha);
          const dano = Math.floor(ator.forcaEfetiva / 2) + Aleatorio.inteiro(1, 4) + 2 + bonus;
          ator.golpeEspecial(inimigo, dano, ctx, 'Raízes');
          if (inimigo.vivo) {
            inimigo.adicionarEfeito(new Enraizamento(1), ctx.registro);
          }
        },
      },
      {
        id: 'espinhos',
        nome: 'Espinhos',
        descricao: 'Dano moderado. Recebe o bônus da Forma Ofensiva. Custa 15.',
        custo: 15,
        alvo: 'inimigo',
        usaForma: true,
        passivaNecessaria: () => new AfinidadeNatural(false),
        opcoes: () => [OPCAO_FORMA],
        validar: (ator, ctx, alvo, escolha) => {
          ator.alvoOuPadrao(ctx, alvo);
          exigirForma(escolha);
        },
        executar: (ator, ctx, alvo, escolha) => {
          const inimigo = ator.alvoOuPadrao(ctx, alvo);
          const bonus = aplicarForma(ator, ctx, escolha);
          ator.golpeEspecial(inimigo, ator.forcaEfetiva + Aleatorio.inteiro(1, 6) + 5 + bonus, ctx, 'Espinhos');
        },
      },
    ];
  }
}
