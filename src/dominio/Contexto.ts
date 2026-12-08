import type { Cenario } from './Cenario';
import type { Jogador } from './Jogador';
import type { Registro } from './Registro';

export interface Contexto {
  aliados: Jogador[];
  inimigos: Jogador[];
  registro: Registro;
  cenario: Cenario;
}
