import { Aleatorio } from '../Aleatorio';
import type { Habilidade } from '../Habilidade';
import { Jogador } from '../Jogador';

export class Guerreiro extends Jogador {
  constructor(id: string, nome: string) {
    super(id, nome, 120, 50, 14, 8);
  }
  get tipo(): string { return 'Guerreiro'; }
  get icone(): string { return '🛡️'; }

  get habilidades(): readonly Habilidade[] {
    return [{
      id: 'golpe-poderoso',
      nome: 'Golpe Poderoso',
      descricao: 'Ataque com 180% da força. Custa 20 de energia.',
      custo: 20,
      alvo: 'inimigo',
      executar: (ator, ctx, alvo) => {
        const inimigo = ator.alvoOuPadrao(ctx, alvo);
        ator.golpeEspecial(inimigo, Math.floor((ator.forcaEfetiva + Aleatorio.inteiro(1, 6)) * 1.8), ctx, 'Golpe Poderoso');
      },
    }];
  }
}
