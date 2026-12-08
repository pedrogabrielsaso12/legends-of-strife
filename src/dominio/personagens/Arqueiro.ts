import { Aleatorio } from '../Aleatorio';
import type { Habilidade } from '../Habilidade';
import { Jogador } from '../Jogador';
import type { Golpe } from '../Jogador';

export class Arqueiro extends Jogador {
  constructor(id: string, nome: string) {
    super(id, nome, 90, 60, 11, 4);
  }
  get tipo(): string { return 'Arqueiro'; }
  get icone(): string { return '🏹'; }

  protected override calcularDano(alvo?: Jogador): Golpe {
    const base = super.calcularDano(alvo);
    return Aleatorio.chance(0.3) ? { valor: base.valor * 2, critico: true } : base;
  }

  get habilidades(): readonly Habilidade[] {
    return [{
      id: 'chuva-de-flechas',
      nome: 'Chuva de Flechas',
      descricao: 'Atinge todos os inimigos. Ataques comuns têm 30% de chance de crítico (dano dobrado). Custa 25.',
      custo: 25,
      alvo: 'nenhum',
      executar: (ator, ctx) => {
        const alvos = ctx.inimigos.filter((i) => i.vivo);
        ctx.registro.adicionar('info', `${ator.nome} dispara uma chuva de flechas!`);
        alvos.forEach((a) => ator.golpeEspecial(a, ator.forcaEfetiva + Aleatorio.inteiro(1, 6), ctx, 'Chuva de Flechas'));
      },
    }];
  }
}
