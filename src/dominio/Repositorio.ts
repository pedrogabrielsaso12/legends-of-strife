import type { DadosJogador } from './Jogador';

export interface Repositorio {
  carregar(): DadosJogador[];
  salvar(dados: DadosJogador[]): void;
}

export class RepositorioMemoria implements Repositorio {
  private _dados: DadosJogador[] = [];

  carregar(): DadosJogador[] {
    return this._dados.map((d) => ({ ...d }));
  }

  salvar(dados: DadosJogador[]): void {
    this._dados = dados.map((d) => ({ ...d }));
  }
}

export class RepositorioLocalStorage implements Repositorio {
  private static readonly CHAVE_ANTIGA = 'arena-de-batalha-2';

  constructor(private readonly _chave = 'legends-of-strife') {}

  carregar(): DadosJogador[] {
    try {
      const bruto = localStorage.getItem(this._chave) ?? localStorage.getItem(RepositorioLocalStorage.CHAVE_ANTIGA);
      const lista: unknown = bruto ? JSON.parse(bruto) : [];
      return Array.isArray(lista) ? (lista as DadosJogador[]) : [];
    } catch {
      return [];
    }
  }

  salvar(dados: DadosJogador[]): void {
    try {
      localStorage.setItem(this._chave, JSON.stringify(dados));
    } catch {
      /* armazenamento indisponível: o jogo segue sem persistir */
    }
  }
}
