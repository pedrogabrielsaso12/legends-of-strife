import { BatalhaInvalidaError } from './erros';
import type { Acao } from './Estrategia';
import type { Escolha } from './Habilidade';
import type { Estrategia } from './Estrategia';
import type { Cenario } from './Cenario';
import { Registro } from './Registro';
import type { Jogador } from './Jogador';
import type { Contexto } from './Contexto';

export type Lado = 'aliados' | 'inimigos' | 'empate';

export interface Resultado {
  vencedor: Lado;
  rodadas: number;
}

const XP_VITORIA = 40;


export abstract class Batalha {
  readonly registro = new Registro();
  protected _aliados: Jogador[];
  protected _inimigos: Jogador[];
  private _fila: Jogador[] = [];
  private _atual?: Jogador;
  private _rodada = 0;
  private _iniciada = false;
  private _resultado?: Resultado;
  private readonly _estrategias = new Map<Jogador, Estrategia>();

  constructor(aliados: Jogador[], inimigos: Jogador[], protected readonly _cenario: Cenario) {
    this._aliados = [...aliados];
    this._inimigos = [...inimigos];
  }

  abstract get modo(): string;
  abstract get descricaoModo(): string;
  /** Falha com BatalhaInvalidaError se a composição dos times não servir ao modo. */
  protected abstract validar(): void;

  get cenario(): Cenario { return this._cenario; }
  get aliados(): readonly Jogador[] { return this._aliados; }
  get inimigos(): readonly Jogador[] { return this._inimigos; }
  get rodada(): number { return this._rodada; }
  get iniciada(): boolean { return this._iniciada; }
  get encerrada(): boolean { return this._resultado !== undefined; }
  get resultado(): Resultado | undefined { return this._resultado; }
  get atorAtual(): Jogador | undefined { return this._atual; }
  get aguardandoJogador(): boolean {
    return !!this._atual && this._aliados.includes(this._atual) && !this.encerrada;
  }

  definirEstrategia(jogador: Jogador, estrategia: Estrategia): void {
    this._estrategias.set(jogador, estrategia);
  }

  protected contextoDe(ator: Jogador): Contexto {
    const doTime = this._aliados.includes(ator);
    return {
      aliados: doTime ? this._aliados : this._inimigos,
      inimigos: doTime ? this._inimigos : this._aliados,
      registro: this.registro,
      cenario: this._cenario,
    };
  }

  get contextoAtual(): Contexto | undefined {
    return this._atual ? this.contextoDe(this._atual) : undefined;
  }

  iniciar(): void {
    if (this._iniciada) {
      throw new BatalhaInvalidaError('A batalha já foi iniciada.');
    }
    if (this._aliados.length === 0 || this._inimigos.length === 0) {
      throw new BatalhaInvalidaError('Os dois lados precisam de pelo menos um combatente.');
    }
    const todos = [...this._aliados, ...this._inimigos];
    if (new Set(todos).size !== todos.length) {
      throw new BatalhaInvalidaError('O mesmo personagem não pode lutar nos dois lados.');
    }
    this.validar();
    todos.forEach((p) => {
      p.restaurar();
      this._estrategias.set(p, this._estrategias.get(p) ?? p.estrategiaPadrao);
    });
    this._iniciada = true;
    this.registro.adicionar('info', `${this.modo} em ${this._cenario.nome}: ${this.descricaoModo}`);
    this.prepararProximo();
  }

  executar(acao: Acao, alvo?: Jogador, escolha?: Escolha): void {
    this.exigirAndamento();
    const ator = this._atual as Jogador;
    const ctx = this.contextoDe(ator);
    switch (acao) {
      case 'atacar':
        if (alvo && !ctx.inimigos.includes(alvo)) {
          throw new BatalhaInvalidaError('Só é possível atacar um inimigo.');
        }
        ator.atacar(alvo ?? ator.escolherAlvo(ctx), ctx);
        break;
      case 'habilidade':
        ator.usarHabilidade(ctx, alvo, escolha);
        break;
      case 'defender':
        ator.defender(ctx);
        break;
    }
    this.concluirTurno(ator);
  }

  /** Executa a jogada automática do ator atual (usada pelos inimigos e pelo modo automático). */
  jogarAutomatico(): void {
    this.exigirAndamento();
    const ator = this._atual as Jogador;
    const ctx = this.contextoDe(ator);
    const estrategia = this._estrategias.get(ator) ?? ator.estrategiaPadrao;
    this.executar(estrategia.escolher(ator, ctx));
  }

  avancar(): void {
    while (this._iniciada && !this.encerrada && !this.aguardandoJogador) {
      this.jogarAutomatico();
    }
  }

  simular(limiteRodadas = 150): Resultado {
    if (!this._iniciada) {
      this.iniciar();
    }
    while (!this.encerrada) {
      if (this._rodada > limiteRodadas) {
        this.encerrar({ vencedor: 'empate', rodadas: this._rodada });
        break;
      }
      this.jogarAutomatico();
    }
    return this._resultado as Resultado;
  }

  // ---------- internos ----------
  private exigirAndamento(): void {
    if (!this._iniciada) {
      throw new BatalhaInvalidaError('A batalha ainda não foi iniciada.');
    }
    if (this.encerrada || !this._atual) {
      throw new BatalhaInvalidaError('A batalha já terminou.');
    }
  }

  private concluirTurno(ator: Jogador): void {
    ator.aoFimDoTurno(this.contextoDe(ator));
    this._atual = undefined;
    this.verificarFim();
    if (!this.encerrada) {
      this.prepararProximo();
    }
  }

  private prepararProximo(): void {
    while (!this.encerrada) {
      if (this._fila.length === 0) {
        this.novaRodada();
        if (this.encerrada) {
          return;
        }
      }
      const proximo = this._fila.shift() as Jogador;
      if (!proximo.vivo) {
        continue;
      }
      const podeAgir = proximo.iniciarTurno(this.contextoDe(proximo));
      if (!proximo.vivo) {
        this.verificarFim();
        continue;
      }
      if (!podeAgir) {
        proximo.aoFimDoTurno(this.contextoDe(proximo));
        this.verificarFim();
        continue;
      }
      this._atual = proximo;
      return;
    }
  }

  private novaRodada(): void {
    this._rodada++;
    this.registro.adicionar('info', `— Rodada ${this._rodada} —`);
    const todos = [...this._aliados, ...this._inimigos];
    this._cenario.aoIniciarRodada(todos, this.registro);
    this._fila = todos.filter((p) => p.vivo);
    this.verificarFim();
  }

  protected verificarFim(): void {
    if (this.encerrada) {
      return;
    }
    const aliadosVivos = this._aliados.some((p) => p.vivo);
    const inimigosVivos = this._inimigos.some((p) => p.vivo);
    if (aliadosVivos && inimigosVivos) {
      return;
    }
    this.encerrar({
      vencedor: aliadosVivos ? 'aliados' : inimigosVivos ? 'inimigos' : 'empate',
      rodadas: this._rodada,
    });
  }

  protected encerrar(resultado: Resultado): void {
    this._resultado = resultado;
    this._atual = undefined;
    this._fila = [];
    if (resultado.vencedor === 'aliados') {
      this.registro.adicionar('vitoria', `Vitória dos aliados em ${resultado.rodadas} rodadas!`);
    } else if (resultado.vencedor === 'inimigos') {
      this.registro.adicionar('vitoria', `Derrota dos aliados em ${resultado.rodadas} rodadas.`);
    } else {
      this.registro.adicionar('vitoria', 'A batalha terminou empatada.');
    }
    this.recompensar(resultado);
  }

  protected recompensar(resultado: Resultado): void {
    if (resultado.vencedor === 'aliados') {
      this._aliados.forEach((p) => {
        p.registrarVitoria();
        const bonus = this.bonusXp();
        const niveis = p.ganharXp(XP_VITORIA + bonus);
        if (niveis > 0) {
          this.registro.adicionar('info', `${p.nome} subiu para o nível ${p.nivel}!`);
        }
      });
    } else if (resultado.vencedor === 'inimigos') {
      this._aliados.forEach((p) => p.registrarDerrota());
    }
  }

  protected bonusXp(): number {
    return 0;
  }
}
