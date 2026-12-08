import type { Contexto } from './Contexto';
import type { Efeito } from './Efeito';
import type { Jogador } from './Jogador';

export type AlvoHabilidade = 'inimigo' | 'aliado' | 'nenhum';
export type Forma = 'ofensiva' | 'natural';
export type Recurso = 'vida' | 'forca' | 'energia';

export interface Escolha {
  habilidade?: string;
  forma?: Forma;
  recurso?: Recurso;
  copiada?: string;
}

export type ChaveOpcao = 'forma' | 'recurso' | 'copiada';

export interface OpcaoEscolha {
  chave: ChaveOpcao;
  rotulo: string;
  valores: ReadonlyArray<{ valor: string; rotulo: string }>;
}


export interface Habilidade {
  readonly id: string;
  readonly nome: string;
  readonly descricao: string;
  readonly custo: number;
  readonly alvo: AlvoHabilidade;
  
  readonly unica?: boolean;

  readonly copiavel?: boolean;
  
  readonly usaForma?: boolean;
 
  readonly custoVariavel?: boolean;
  passivaNecessaria?(): Efeito;
  util?(ator: Jogador, ctx: Contexto): boolean;
  custoDinamico?(ator: Jogador, ctx: Contexto, alvo: Jogador | undefined, escolha: Escolha): number;
  opcoes?(ator: Jogador, ctx: Contexto, alvo: Jogador | undefined, escolha: Escolha): readonly OpcaoEscolha[];
  /** Lança erro se a habilidade não puder ser usada; roda antes de gastar energia. */
  validar?(ator: Jogador, ctx: Contexto, alvo: Jogador | undefined, escolha: Escolha): void;
  executar(ator: Jogador, ctx: Contexto, alvo: Jogador | undefined, escolha: Escolha): void;
}

export interface PlanoHabilidade {
  alvo?: Jogador;
  escolha: Escolha;
}
