import { Aleatorio } from './Aleatorio';
import type { Contexto } from './Contexto';
import type { Efeito } from './Efeito';
import {
  BatalhaInvalidaError,
  DadosInvalidosError,
  EnergiaInsuficienteError,
  JogadorDerrotadoError,
} from './erros';
import { Equilibrada } from './Estrategia';
import type { Estrategia } from './Estrategia';
import type { Escolha, Habilidade, PlanoHabilidade } from './Habilidade';
import type { Registro } from './Registro';

export interface Golpe {
  valor: number;
  critico: boolean;
}

export interface DadosJogador {
  tipo: string;
  id: string;
  nome: string;
  nivel: number;
  xp: number;
  vitorias: number;
  derrotas: number;
}


export abstract class Jogador {
  protected _id: string;
  protected _nome = '';
  protected _vidaMax: number;
  protected _vida: number;
  protected _energiaMax: number;
  protected _energia: number;
  protected _forca: number;
  protected _defesa: number;
  protected _defendendo = false;
  protected _efeitos: Efeito[] = [];
  /** Habilidades "únicas" já usadas na batalha atual. */
  protected _usadas = new Set<string>();
  protected _nivel = 1;
  protected _xp = 0;
  protected _vitorias = 0;
  protected _derrotas = 0;

  constructor(id: string, nome: string, vida: number, energia: number, forca: number, defesa: number) {
    if (!id || !id.trim()) {
      throw new DadosInvalidosError('O ID do personagem é obrigatório.');
    }
    this._id = id.trim();
    this.nome = nome;
    this._vidaMax = this._vida = vida;
    this._energiaMax = this._energia = energia;
    this._forca = forca;
    this._defesa = defesa;
  }

  // ---------- identidade da classe (cada subclasse define) ----------
  abstract get tipo(): string;
  abstract get icone(): string;
  abstract get habilidades(): readonly Habilidade[];

  get descricaoPassiva(): string {
    return '';
  }

  get nomeAtaque(): string {
    return 'Atacar';
  }

  // ---------- acesso (get/set) ----------
  get id(): string {
    return this._id;
  }
  get nome(): string {
    return this._nome;
  }
  set nome(valor: string) {
    const limpo = (valor ?? '').trim();
    if (limpo.length < 2 || limpo.length > 20) {
      throw new DadosInvalidosError('O nome deve ter entre 2 e 20 caracteres.');
    }
    this._nome = limpo;
  }
  get vida(): number {
    return this._vida;
  }
  get vidaMax(): number {
    return this._vidaMax;
  }
  get energia(): number {
    return this._energia;
  }
  get energiaMax(): number {
    return this._energiaMax;
  }
  get forca(): number {
    return this._forca;
  }
  get defesa(): number {
    return this._defesa;
  }
  get nivel(): number {
    return this._nivel;
  }
  get xp(): number {
    return this._xp;
  }
  get vitorias(): number {
    return this._vitorias;
  }
  get derrotas(): number {
    return this._derrotas;
  }
  get defendendo(): boolean {
    return this._defendendo;
  }
  get efeitos(): readonly Efeito[] {
    return this._efeitos;
  }
  get vivo(): boolean {
    return this._vida > 0;
  }

  get forcaEfetiva(): number {
    return Math.max(0, this._forca + this._efeitos.reduce((t, e) => t + e.bonusForca(this), 0));
  }

  get defesaEfetiva(): number {
    return Math.max(0, this._defesa + this._efeitos.reduce((t, e) => t + e.bonusDefesa(this), 0));
  }

  get estrategiaPadrao(): Estrategia {
    return new Equilibrada();
  }

  // ---------- ações ----------
  protected exigirVivo(): void {
    if (!this.vivo) {
      throw new JogadorDerrotadoError(`${this._nome} está derrotado e não pode agir.`);
    }
  }

  protected gastarEnergia(custo: number): void {
    if (custo > this._energia) {
      throw new EnergiaInsuficienteError(this._nome, custo, this._energia);
    }
    this._energia -= custo;
  }

  recuperarEnergia(valor: number): void {
    this._energia = Math.min(this._energiaMax, this._energia + valor);
  }

  perderEnergia(valor: number): number {
    const retirada = Math.min(this._energia, Math.max(0, valor));
    this._energia -= retirada;
    return retirada;
  }

  protected calcularDano(_alvo?: Jogador): Golpe {
    return { valor: this.forcaEfetiva + Aleatorio.inteiro(1, 6), critico: false };
  }

  escolherAlvo(ctx: Contexto): Jogador {
    const vivos = ctx.inimigos.filter((i) => i.vivo);
    if (vivos.length === 0) {
      throw new JogadorDerrotadoError('Não há inimigos vivos para atacar.');
    }
    return vivos.reduce((a, b) => (b.vida < a.vida ? b : a));
  }

  atacar(alvo: Jogador, ctx: Contexto): number {
    this.exigirVivo();
    if (!alvo.vivo) {
      throw new JogadorDerrotadoError(`${alvo.nome} já foi derrotado.`);
    }
    const golpe = this.calcularDano(alvo);
    const bruto = ctx.cenario.ajustarDano(this, alvo, golpe.valor);
    const real = alvo.receberDano(bruto, this, ctx);
    if (real > 0) {
      ctx.registro.adicionar(
        'dano',
        `${this.textoAtaque(alvo)}${golpe.critico ? ' (CRÍTICO!)' : ''} e causa ${real} de dano.`,
      );
    }
    return real;
  }

  protected textoAtaque(alvo: Jogador): string {
    return `${this._nome} ataca ${alvo.nome}`;
  }

  usarHabilidade(ctx: Contexto, alvo?: Jogador, escolha?: Escolha): void {
    this.exigirVivo();
    let alvoFinal = alvo;
    let esc = escolha;
    if (!esc) {
      const plano = this.planejarHabilidade(ctx);
      esc = plano?.escolha ?? {};
      alvoFinal = alvo ?? plano?.alvo;
    }
    const h = this.buscarHabilidade(esc.habilidade);
    if (h.unica && this._usadas.has(h.id)) {
      throw new BatalhaInvalidaError(`${h.nome} só pode ser usada uma vez por batalha.`);
    }
    h.validar?.(this, ctx, alvoFinal, esc);
    this.gastarEnergia(h.custoDinamico ? h.custoDinamico(this, ctx, alvoFinal, esc) : h.custo);
    h.executar(this, ctx, alvoFinal, esc);
    if (h.unica) {
      this._usadas.add(h.id);
    }
  }

  buscarHabilidade(id?: string): Habilidade {
    const lista = this.habilidades;
    const h = id ? lista.find((x) => x.id === id) : lista[0];
    if (!h) {
      throw new BatalhaInvalidaError(`${this._nome} não possui a habilidade "${id}".`);
    }
    return h;
  }

  planejarHabilidade(ctx: Contexto): PlanoHabilidade | undefined {
    const h = this.habilidades[0];
    return this._energia >= h.custo && (h.util ? h.util(this, ctx) : true) ? { escolha: { habilidade: h.id } } : undefined;
  }

  jaUsou(idHabilidade: string): boolean {
    return this._usadas.has(idHabilidade);
  }

  registrarUso(idHabilidade: string): void {
    this._usadas.add(idHabilidade);
  }

  comPassivaTemporaria<T>(h: Habilidade, acao: () => T): T {
    const passiva = h.passivaNecessaria?.();
    if (!passiva) {
      return acao();
    }
    this._efeitos.push(passiva);
    try {
      return acao();
    } finally {
      this._efeitos = this._efeitos.filter((e) => e !== passiva);
    }
  }

  defender(ctx: Contexto): void {
    this.exigirVivo();
    this._defendendo = true;
    this.recuperarEnergia(10);
    ctx.registro.adicionar('info', `${this._nome} assume postura defensiva (metade do dano até o próximo turno, +10 de energia).`);
  }

 
  receberDano(bruto: number, _origem: Jogador | null, ctx: Contexto, perfurante = false): number {
    let dano = bruto;
    if (this._defendendo) {
      dano = Math.floor(dano / 2);
    }
    if (!perfurante) {
      dano -= Math.floor(this.defesaEfetiva / 2);
    }
    dano = Math.max(1, dano);
    return this.perderVida(dano, ctx);
  }

  sofrerDanoDireto(valor: number, ctx: Contexto): void {
    this.perderVida(Math.max(0, valor), ctx);
  }

  protected perderVida(valor: number, ctx: Contexto): number {
    let dano = Math.max(0, valor);
    for (const efeito of [...this._efeitos]) {
      dano = efeito.aoReceberDano(this, dano, ctx);
    }
    this._vida = Math.max(0, this._vida - dano);
    if (this._vida === 0) {
      this._efeitos = this._efeitos.filter((e) => e.permanente);
      ctx.registro.adicionar('morte', `${this._nome} foi derrotado!`);
    }
    return dano;
  }

  curar(valor: number): number {
    if (!this.vivo) {
      throw new JogadorDerrotadoError(`${this._nome} está derrotado e não pode ser curado.`);
    }
    const antes = this._vida;
    this._vida = Math.min(this._vidaMax, this._vida + Math.max(0, valor));
    return this._vida - antes;
  }

  golpeEspecial(alvo: Jogador, bruto: number, ctx: Contexto, rotulo: string, perfurante = false): number {
    if (!alvo.vivo) {
      return 0;
    }
    const ajustado = ctx.cenario.ajustarDano(this, alvo, bruto);
    const real = alvo.receberDano(ajustado, this, ctx, perfurante);
    ctx.registro.adicionar('dano', `${this._nome} usa ${rotulo} em ${alvo.nome}: ${real} de dano.`);
    return real;
  }

  alvoOuPadrao(ctx: Contexto, alvo?: Jogador): Jogador {
    if (alvo) {
      if (!alvo.vivo) {
        throw new JogadorDerrotadoError(`${alvo.nome} já foi derrotado.`);
      }
      if (ctx.aliados.includes(alvo)) {
        throw new BatalhaInvalidaError('Esta ação deve ter um inimigo como alvo.');
      }
      return alvo;
    }
    return this.escolherAlvo(ctx);
  }

  // ---------- ciclo de turno ----------
  adicionarEfeito(efeito: Efeito, registro: Registro): void {
    const existente = this._efeitos.find((e) => e.nome === efeito.nome);
    if (existente) {
      existente.mesclar(efeito);
    } else {
      this._efeitos.push(efeito);
    }
    registro.adicionar('efeito', efeito.descricaoAplicacao(this));
  }

  protected instalarPassiva(efeito: Efeito): void {
    this._efeitos.push(efeito);
  }

  efeitoDoTipo<T extends Efeito>(Tipo: abstract new (...args: never[]) => T): T | undefined {
    return this._efeitos.find((e): e is T => e instanceof Tipo);
  }

  iniciarTurno(ctx: Contexto): boolean {
    this._defendendo = false;
    this.recuperarEnergia(8);
    let podeAgir = true;
    for (const efeito of [...this._efeitos]) {
      efeito.aplicar(this, ctx);
      if (efeito.impedeAgir) {
        podeAgir = false;
      }
    }
    this._efeitos = this._efeitos.filter((e) => e.ativo);
    return this.vivo && podeAgir;
  }

  aoFimDoTurno(_ctx: Contexto): void {
    this._efeitos.forEach((e) => e.aoFimDoTurno(this));
  }

  restaurar(): void {
    this._vida = this._vidaMax;
    this._energia = this._energiaMax;
    this._defendendo = false;
    this._efeitos = this._efeitos.filter((e) => e.permanente);
    this._efeitos.forEach((e) => e.reiniciar());
    this._usadas.clear();
  }

  // ---------- evolução ----------
  protected subirNivel(): void {
    this._nivel++;
    this._vidaMax += 8;
    this._forca += 1;
  }

  ganharXp(quantidade: number): number {
    this._xp += Math.max(0, quantidade);
    let niveis = 0;
    while (this._xp >= this._nivel * 50) {
      this._xp -= this._nivel * 50;
      this.subirNivel();
      niveis++;
    }
    return niveis;
  }

  registrarVitoria(): void {
    this._vitorias++;
  }

  registrarDerrota(): void {
    this._derrotas++;
  }

  escalar(fator: number): void {
    this._vidaMax = Math.round(this._vidaMax * fator);
    this._vida = this._vidaMax;
    this._forca = Math.round(this._forca * fator);
    this._defesa = Math.round(this._defesa * fator);
  }

  // ---------- persistência ----------
  dados(): DadosJogador {
    return {
      tipo: this.tipo,
      id: this._id,
      nome: this._nome,
      nivel: this._nivel,
      xp: this._xp,
      vitorias: this._vitorias,
      derrotas: this._derrotas,
    };
  }

  aplicarDados(d: DadosJogador): void {
    while (this._nivel < d.nivel) {
      this.subirNivel();
    }
    this._xp = d.xp;
    this._vitorias = d.vitorias;
    this._derrotas = d.derrotas;
    this.restaurar();
  }
}
