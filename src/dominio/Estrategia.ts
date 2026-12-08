import { Aleatorio } from './Aleatorio';
import type { Contexto } from './Contexto';
import type { Jogador } from './Jogador';

export type Acao = 'atacar' | 'habilidade' | 'defender';

export abstract class Estrategia {
  abstract escolher(ator: Jogador, ctx: Contexto): Acao;

  protected podeUsarHabilidade(ator: Jogador, ctx: Contexto): boolean {
    return ator.planejarHabilidade(ctx) !== undefined;
  }
}

export class Agressiva extends Estrategia {
  escolher(ator: Jogador, ctx: Contexto): Acao {
    return this.podeUsarHabilidade(ator, ctx) ? 'habilidade' : 'atacar';
  }
}

export class Equilibrada extends Estrategia {
  escolher(ator: Jogador, ctx: Contexto): Acao {
    if (ator.vida < ator.vidaMax * 0.3 && Aleatorio.chance(0.35)) {
      return 'defender';
    }
    if (this.podeUsarHabilidade(ator, ctx) && Aleatorio.chance(0.55)) {
      return 'habilidade';
    }
    return 'atacar';
  }
}

export class Defensiva extends Estrategia {
  escolher(ator: Jogador, ctx: Contexto): Acao {
    if (ator.vida < ator.vidaMax * 0.5 && Aleatorio.chance(0.5)) {
      return 'defender';
    }
    return this.podeUsarHabilidade(ator, ctx) ? 'habilidade' : 'atacar';
  }
}
