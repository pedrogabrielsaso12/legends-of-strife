import { Batalha } from './Batalha';
import { Duelo } from './batalhas/Duelo';
import { Equipes } from './batalhas/Equipes';
import { Sobrevivencia } from './batalhas/Sobrevivencia';
import { buscarCenario } from './Cenario';
import { BatalhaInvalidaError, JogadorDuplicadoError, JogadorNaoEncontradoError } from './erros';
import { Fabrica } from './Fabrica';
import type { Jogador } from './Jogador';
import type { Repositorio } from './Repositorio';

export type ModoId = 'duelo' | 'equipes' | 'sobrevivencia';

export const MODOS: ReadonlyArray<{ id: ModoId; nome: string }> = [
  { id: 'duelo', nome: 'Duelo (1x1)' },
  { id: 'equipes', nome: 'Equipes (2 a 4 por time)' },
  { id: 'sobrevivencia', nome: 'Sobrevivência (5 ondas)' },
];

/** Cadastro de personagens + montagem de batalhas. */
export class Arena {
  private readonly _jogadores = new Map<string, Jogador>();

  constructor(private readonly _repositorio: Repositorio) {}

  cadastrar(tipo: string, id: string, nome: string): Jogador {
    const chave = (id ?? '').trim();
    if (this._jogadores.has(chave)) {
      throw new JogadorDuplicadoError(chave);
    }
    const jogador = Fabrica.criar(tipo, chave, nome);
    this._jogadores.set(jogador.id, jogador);
    this.salvar();
    return jogador;
  }

  buscar(id: string): Jogador {
    const jogador = this._jogadores.get(id);
    if (!jogador) {
      throw new JogadorNaoEncontradoError(id);
    }
    return jogador;
  }

  remover(id: string): void {
    this.buscar(id);
    this._jogadores.delete(id);
    this.salvar();
  }

  listar(): Jogador[] {
    return [...this._jogadores.values()];
  }

  /** Mais vitórias primeiro; desempate por nível e depois por nome. */
  ranking(): Jogador[] {
    return this.listar().sort(
      (a, b) => b.vitorias - a.vitorias || b.nivel - a.nivel || a.nome.localeCompare(b.nome),
    );
  }

  salvar(): void {
    this._repositorio.salvar(this.listar().map((j) => j.dados()));
  }

  carregar(): void {
    this._jogadores.clear();
    for (const d of this._repositorio.carregar()) {
      try {
        const jogador = Fabrica.criar(d.tipo, d.id, d.nome);
        jogador.aplicarDados(d);
        this._jogadores.set(jogador.id, jogador);
      } catch {
        /* registro corrompido: ignorado */
      }
    }
  }

  montarBatalha(modo: ModoId, idsAliados: string[], idsInimigos: string[] = [], cenarioId?: string): Batalha {
    const cenario = buscarCenario(cenarioId);
    const aliados = idsAliados.map((id) => this.buscar(id));
    switch (modo) {
      case 'duelo':
        return new Duelo(aliados, idsInimigos.map((id) => this.buscar(id)), cenario);
      case 'equipes':
        return new Equipes(aliados, idsInimigos.map((id) => this.buscar(id)), cenario);
      case 'sobrevivencia':
        return new Sobrevivencia(aliados, cenario);
      default:
        throw new BatalhaInvalidaError('Modo de batalha desconhecido.');
    }
  }
}
