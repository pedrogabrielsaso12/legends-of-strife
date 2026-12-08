import { Batalha } from '../Batalha';
import type { Cenario } from '../Cenario';
import { BatalhaInvalidaError } from '../erros';
import { Fabrica } from '../Fabrica';
import type { Jogador } from '../Jogador';

/** Modo 3: ondas de inimigos cada vez mais fortes. */
export class Sobrevivencia extends Batalha {
  static readonly ONDAS = 5;
  private _onda = 0;

  constructor(aliados: Jogador[], cenario: Cenario) {
    super(aliados, [], cenario);
  }

  get modo(): string { return 'Sobrevivência'; }
  get descricaoModo(): string { return `resista a ${Sobrevivencia.ONDAS} ondas de inimigos cada vez mais fortes.`; }
  get onda(): number { return this._onda; }

  protected validar(): void {
    if (this._aliados.length < 1 || this._aliados.length > 4) {
      throw new BatalhaInvalidaError('A Sobrevivência aceita de 1 a 4 combatentes.');
    }
  }

  override iniciar(): void {
    if (this.iniciada) {
      throw new BatalhaInvalidaError('A batalha já foi iniciada.');
    }
    // a primeira onda é gerada antes da validação comum
    this.gerarOnda();
    super.iniciar();
  }

  private gerarOnda(): void {
    this._onda++;
    const quantidade = Math.min(1 + Math.ceil(this._onda / 2), 4);
    const tipos = Fabrica.tipos().filter((t) => t !== 'Curandeiro');
    const nova: Jogador[] = [];
    for (let i = 0; i < quantidade; i++) {
      const tipo = tipos[(this._onda * 3 + i * 2) % tipos.length];
      const inimigo = Fabrica.criar(tipo, `onda${this._onda}-${i + 1}`, `${tipo} ${this._onda}.${i + 1}`);
      inimigo.escalar(1 + 0.12 * (this._onda - 1));
      nova.push(inimigo);
    }
    this._inimigos.splice(0, this._inimigos.length, ...nova);
  }

  protected override verificarFim(): void {
    if (this.encerrada) {
      return;
    }
    const aliadosVivos = this._aliados.some((p) => p.vivo);
    const inimigosVivos = this._inimigos.some((p) => p.vivo);
    if (aliadosVivos && !inimigosVivos && this._onda < Sobrevivencia.ONDAS) {
      this.registro.adicionar('fase', `Onda ${this._onda} vencida! Uma nova onda se aproxima.`);
      this._aliados.filter((p) => p.vivo).forEach((p) => {
        p.curar(Math.floor(p.vidaMax * 0.25));
        p.recuperarEnergia(20);
      });
      this.gerarOnda();
      this._inimigos.forEach((i) => i.restaurar());
      this.registro.adicionar('info', `Onda ${this._onda}: ${this._inimigos.map((i) => i.nome).join(', ')}.`);
      return;
    }
    super.verificarFim();
  }

  protected override bonusXp(): number {
    return 40;
  }
}
