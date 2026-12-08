import type { Contexto } from '../Contexto';
import { Aleatorio } from '../Aleatorio';
import { BatalhaInvalidaError, JogadorDerrotadoError } from '../erros';
import type { Habilidade } from '../Habilidade';
import { Jogador } from '../Jogador';

function alvoDeCura(ctx: Contexto, alvo?: Jogador): Jogador {
  if (alvo) {
    if (!ctx.aliados.includes(alvo)) {
      throw new BatalhaInvalidaError('A Cura Divina só pode ser usada em aliados.');
    }
    if (!alvo.vivo) {
      throw new JogadorDerrotadoError(`${alvo.nome} está derrotado e não pode ser curado.`);
    }
    return alvo;
  }
  return ctx.aliados
    .filter((a) => a.vivo)
    .reduce((a, b) => (b.vida / b.vidaMax < a.vida / a.vidaMax ? b : a));
}

export class Curandeiro extends Jogador {
  constructor(id: string, nome: string) {
    super(id, nome, 85, 100, 5, 4);
  }
  get tipo(): string { return 'Curandeiro'; }
  get icone(): string { return '✨'; }

  get habilidades(): readonly Habilidade[] {
    return [{
      id: 'cura-divina',
      nome: 'Cura Divina',
      descricao: 'Recupera 30 + 1d10 de vida de um aliado (o mais ferido, se nenhum for escolhido). Custa 25.',
      custo: 25,
      alvo: 'aliado',
      util: (_ator, ctx) => ctx.aliados.some((a) => a.vivo && a.vida < a.vidaMax * 0.7),
      validar: (_ator, ctx, alvo) => { alvoDeCura(ctx, alvo); },
      executar: (ator, ctx, alvo) => {
        const destino = alvoDeCura(ctx, alvo);
        const curado = destino.curar(30 + Aleatorio.inteiro(1, 10));
        ctx.registro.adicionar('cura', `${ator.nome} cura ${destino.nome} em ${curado} de vida.`);
      },
    }];
  }
}
