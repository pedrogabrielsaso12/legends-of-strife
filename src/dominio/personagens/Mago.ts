import type { Contexto } from '../Contexto';
import { Aleatorio } from '../Aleatorio';
import { Queimadura } from '../Efeito';
import type { Habilidade } from '../Habilidade';
import { Jogador } from '../Jogador';

export class Mago extends Jogador {
  constructor(id: string, nome: string) {
    super(id, nome, 80, 100, 6, 3);
  }
  get tipo(): string { return 'Mago'; }
  get icone(): string { return '🔮'; }

  override atacar(alvo: Jogador, ctx: Contexto): number {
    const dano = super.atacar(alvo, ctx);
    this.recuperarEnergia(5);
    return dano;
  }

  get habilidades(): readonly Habilidade[] {
    return [{
      id: 'bola-de-fogo',
      nome: 'Bola de Fogo',
      descricao: 'Dano mágico alto e 50% de chance de queimar o alvo. Custa 30 de energia.',
      custo: 30,
      alvo: 'inimigo',
      executar: (ator, ctx, alvo) => {
        const inimigo = ator.alvoOuPadrao(ctx, alvo);
        ator.golpeEspecial(inimigo, 18 + ator.forca + Aleatorio.inteiro(1, 8), ctx, 'Bola de Fogo');
        if (inimigo.vivo && Aleatorio.chance(0.5)) {
          inimigo.adicionarEfeito(new Queimadura(2), ctx.registro);
        }
      },
    }];
  }
}
