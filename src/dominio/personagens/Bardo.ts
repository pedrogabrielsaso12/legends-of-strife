import type { Contexto } from '../Contexto';
import { Inspiracao } from '../Efeito';
import type { Habilidade } from '../Habilidade';
import { Jogador } from '../Jogador';

const ENERGIA_POR_RODADA = 5;
const BONUS_FORCA = 5;
const BONUS_DEFESA = 4;

export class Bardo extends Jogador {
  constructor(id: string, nome: string) {
    super(id, nome, 105, 80, 10, 6);
  }
  get tipo(): string { return 'Bardo'; }
  get icone(): string { return '🎵'; }

  override get descricaoPassiva(): string {
    return `Melodia Constante: a cada rodada, todos os aliados vivos (ele incluído) recuperam ${ENERGIA_POR_RODADA} de energia.`;
  }

  override iniciarTurno(ctx: Contexto): boolean {
    const podeAgir = super.iniciarTurno(ctx);
    if (this.vivo) {
      let total = 0;
      ctx.aliados.filter((a) => a.vivo).forEach((a) => {
        const antes = a.energia;
        a.recuperarEnergia(ENERGIA_POR_RODADA);
        total += a.energia - antes;
      });
      if (total > 0) {
        ctx.registro.adicionar('info', `${this.nome} toca uma melodia e o grupo recupera energia.`);
      }
    }
    return podeAgir;
  }

  get habilidades(): readonly Habilidade[] {
    return [{
      id: 'hino-de-guerra',
      nome: 'Hino de Guerra',
      descricao: `Todos os aliados ganham +${BONUS_FORCA} de força e +${BONUS_DEFESA} de defesa por 2 turnos. Custa 30.`,
      custo: 30,
      alvo: 'nenhum',
      util: (_ator, ctx) => ctx.aliados.some((a) => a.vivo && !a.efeitoDoTipo(Inspiracao)),
      executar: (ator, ctx) => {
        ctx.registro.adicionar('info', `${ator.nome} entoa o Hino de Guerra!`);
        ctx.aliados
          .filter((a) => a.vivo)
          .forEach((a) => a.adicionarEfeito(new Inspiracao(BONUS_FORCA, BONUS_DEFESA, 2), ctx.registro));
      },
    }];
  }
}
