import type { Jogador } from './Jogador';
import type { Registro } from './Registro';
import { Aleatorio } from './Aleatorio';
import { Congelamento, Queimadura } from './Efeito';

export abstract class Cenario {
  constructor(protected readonly _id: string, protected readonly _nome: string, protected readonly _descricao: string) {}

  get id(): string {
    return this._id;
  }

  get nome(): string {
    return this._nome;
  }

  get descricao(): string {
    return this._descricao;
  }

  ajustarDano(_origem: Jogador, _alvo: Jogador, dano: number): number {
    return dano;
  }

  aoIniciarRodada(_participantes: Jogador[], _registro: Registro): void {}
}

export class CenarioNeutro extends Cenario {
  constructor() {
    super('neutro', 'Arena Neutra', 'Sem modificadores.');
  }
}

export class FlorestaSombria extends Cenario {
  constructor() {
    super('floresta', 'Floresta Sombria', 'Copas fechadas ajudam a mira: Arqueiros causam +25% de dano.');
  }

  override ajustarDano(origem: Jogador, _alvo: Jogador, dano: number): number {
    return origem.tipo === 'Arqueiro' ? Math.floor(dano * 1.25) : dano;
  }
}

export class Fornalha extends Cenario {
  constructor() {
    super('fornalha', 'Fornalha de Vharen', 'Brasas no ar: a cada rodada, cada combatente tem 25% de chance de se queimar.');
  }

  override aoIniciarRodada(participantes: Jogador[], registro: Registro): void {
    participantes
      .filter((p) => p.vivo)
      .forEach((p) => {
        if (Aleatorio.chance(0.25)) {
          p.adicionarEfeito(new Queimadura(2), registro);
        }
      });
  }
}

export class GeleiraEterna extends Cenario {
  constructor() {
    super('geleira', 'Geleira Eterna', 'Frio mortal: a cada rodada, um combatente pode ficar congelado por 1 turno (20%).');
  }

  override aoIniciarRodada(participantes: Jogador[], registro: Registro): void {
    const vivos = participantes.filter((p) => p.vivo);
    if (vivos.length > 0 && Aleatorio.chance(0.2)) {
      Aleatorio.escolher(vivos).adicionarEfeito(new Congelamento(1), registro);
    }
  }
}

export const CENARIOS: readonly Cenario[] = [
  new CenarioNeutro(),
  new FlorestaSombria(),
  new Fornalha(),
  new GeleiraEterna(),
];

export function buscarCenario(id?: string): Cenario {
  return CENARIOS.find((c) => c.id === id) ?? CENARIOS[0];
}
