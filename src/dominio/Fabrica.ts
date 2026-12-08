import { DadosInvalidosError } from './erros';
import type { Jogador } from './Jogador';
import { Arqueiro } from './personagens/Arqueiro';
import { Bardo } from './personagens/Bardo';
import { Berserker } from './personagens/Berserker';
import { Bruxo } from './personagens/Bruxo';
import { Curandeiro } from './personagens/Curandeiro';
import { Druida } from './personagens/Druida';
import { Guerreiro } from './personagens/Guerreiro';
import { Ladino } from './personagens/Ladino';
import { Mago } from './personagens/Mago';

type Construtor = new (id: string, nome: string) => Jogador;

const CLASSES: Record<string, Construtor> = {
  Guerreiro,
  Mago,
  Arqueiro,
  Curandeiro,
  Bardo,
  Ladino,
  Berserker,
  Bruxo,
  Druida,
};

/** Factory: único lugar que conhece as classes concretas. */
export class Fabrica {
  static tipos(): string[] {
    return Object.keys(CLASSES);
  }

  static criar(tipo: string, id: string, nome: string): Jogador {
    const Classe = CLASSES[tipo];
    if (!Classe) {
      throw new DadosInvalidosError(`Tipo de personagem desconhecido: "${tipo}".`);
    }
    return new Classe(id, nome);
  }
}
