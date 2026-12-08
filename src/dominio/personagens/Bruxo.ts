import type { Contexto } from '../Contexto';
import { Aleatorio } from '../Aleatorio';
import { ForcaAlterada } from '../Efeito';
import { BatalhaInvalidaError } from '../erros';
import type { Escolha, Forma, Habilidade, OpcaoEscolha, PlanoHabilidade, Recurso } from '../Habilidade';
import { Jogador } from '../Jogador';
import type { Golpe } from '../Jogador';

const TAXA_MIMICO = 10;
const CUSTO_ARREBATAR = 25;
const ROUBO_ENERGIA = 25;
const FRACAO_FORCA = 0.3;

interface Copia {
  inimigo: Jogador;
  habilidade: Habilidade;
  alvoCopia?: Jogador;
}

function resolverCopia(ator: Jogador, ctx: Contexto, alvo: Jogador | undefined, escolha: Escolha): Copia {
  const inimigo = ator.alvoOuPadrao(ctx, alvo);
  const habilidade = inimigo.habilidades.find((h) => h.id === escolha.copiada);
  if (!habilidade) {
    throw new BatalhaInvalidaError('Escolha uma habilidade do inimigo para copiar.');
  }
  if (habilidade.copiavel === false) {
    throw new BatalhaInvalidaError(`${habilidade.nome} não pode ser copiada.`);
  }
  let alvoCopia: Jogador | undefined;
  if (habilidade.alvo === 'inimigo') {
    alvoCopia = inimigo;
  } else if (habilidade.alvo === 'aliado') {
    alvoCopia = ctx.aliados
      .filter((a) => a.vivo)
      .reduce((a, b) => (b.vida / b.vidaMax < a.vida / a.vidaMax ? b : a));
  }
  return { inimigo, habilidade, alvoCopia };
}

function copiaveis(inimigo: Jogador): Habilidade[] {
  return inimigo.habilidades.filter((h) => h.copiavel !== false);
}

const OPCAO_RECURSO: OpcaoEscolha = {
  chave: 'recurso',
  rotulo: 'Roubar',
  valores: [
    { valor: 'vida', rotulo: 'Vida' },
    { valor: 'forca', rotulo: 'Força de ataque' },
    { valor: 'energia', rotulo: 'Energia' },
  ],
};

function exigirRecurso(escolha: Escolha): Recurso {
  if (!escolha.recurso) {
    throw new BatalhaInvalidaError('Escolha o que roubar: vida, força ou energia.');
  }
  return escolha.recurso;
}

export class Bruxo extends Jogador {
  constructor(id: string, nome: string) {
    super(id, nome, 85, 90, 8, 3);
  }
  get tipo(): string { return 'Bruxo'; }
  get icone(): string { return '🧙'; }

  override get nomeAtaque(): string { return 'Ataque de Energia'; }

  override get descricaoPassiva(): string {
    return 'Ataque de Energia: seu ataque comum é uma rajada de energia de dano moderado.';
  }

  protected override textoAtaque(alvo: Jogador): string {
    return `${this.nome} dispara um Ataque de Energia em ${alvo.nome}`;
  }

  protected override calcularDano(_alvo?: Jogador): Golpe {
    return { valor: this.forcaEfetiva + 1 + Aleatorio.inteiro(1, 6), critico: false };
  }

  override planejarHabilidade(ctx: Contexto): PlanoHabilidade | undefined {
    const vivos = ctx.inimigos.filter((i) => i.vivo);
    if (vivos.length === 0) {
      return undefined;
    }
    const alvo = this.escolherAlvo(ctx);
    if (this.energia >= CUSTO_ARREBATAR && this.vida < this.vidaMax * 0.6) {
      return { alvo, escolha: { habilidade: 'arrebatar', recurso: 'vida' } };
    }
    const copia = this.melhorCopia(ctx, vivos);
    if (copia) {
      return copia;
    }
    if (this.energia >= CUSTO_ARREBATAR) {
      const recurso: Recurso = alvo.forcaEfetiva >= 6 ? 'forca' : alvo.energia > 0 ? 'energia' : 'vida';
      return { alvo, escolha: { habilidade: 'arrebatar', recurso } };
    }
    return undefined;
  }

  private melhorCopia(ctx: Contexto, inimigos: Jogador[]): PlanoHabilidade | undefined {
    const forma: Forma = this.vida < this.vidaMax * 0.55 ? 'natural' : 'ofensiva';
    let melhor: { plano: PlanoHabilidade; custo: number } | undefined;
    for (const inimigo of [...inimigos].sort((a, b) => a.vida - b.vida)) {
      for (const h of copiaveis(inimigo)) {
        const escolha: Escolha = { habilidade: 'mimico', copiada: h.id, forma };
        if (TAXA_MIMICO + h.custo > this.energia || (melhor && h.custo <= melhor.custo)) {
          continue;
        }
        try {
          const { alvoCopia } = resolverCopia(this, ctx, inimigo, escolha);
          if (h.util && !h.util(this, ctx)) {
            continue;
          }
          this.comPassivaTemporaria(h, () => h.validar?.(this, ctx, alvoCopia, escolha));
          if (h.unica && this.jaUsou(h.id)) {
            continue;
          }
          melhor = { plano: { alvo: inimigo, escolha }, custo: h.custo };
        } catch {
   
        }
      }
    }
    return melhor?.plano;
  }

  get habilidades(): readonly Habilidade[] {
    return [
      {
        id: 'mimico',
        nome: 'Mímico',
        descricao: `Escolha um inimigo e uma habilidade ativa dele: o Bruxo a usa na hora, com seus próprios atributos. Passivas não são copiadas, mas ele recebe temporariamente o que a habilidade exigir. Custa ${TAXA_MIMICO} + o custo da habilidade copiada.`,
        custo: TAXA_MIMICO,
        custoVariavel: true,
        alvo: 'inimigo',
        copiavel: false,
        custoDinamico: (ator, ctx, alvo, escolha) => TAXA_MIMICO + resolverCopia(ator, ctx, alvo, escolha).habilidade.custo,
        opcoes: (ator, ctx, alvo, escolha) => {
          let inimigo: Jogador;
          try {
            inimigo = ator.alvoOuPadrao(ctx, alvo);
          } catch {
            return [];
          }
          const lista = copiaveis(inimigo);
          const opcoes: OpcaoEscolha[] = [{
            chave: 'copiada',
            rotulo: `Habilidade de ${inimigo.nome}`,
            valores: lista.map((h) => ({ valor: h.id, rotulo: `${h.nome} (custo ${TAXA_MIMICO + h.custo})` })),
          }];
          const atual = lista.find((h) => h.id === escolha.copiada) ?? lista[0];
          const alvoCopia = atual?.alvo === 'inimigo' ? inimigo : undefined;
          opcoes.push(...(atual?.opcoes?.(ator, ctx, alvoCopia, escolha) ?? []));
          return opcoes;
        },
        validar: (ator, ctx, alvo, escolha) => {
          const { habilidade, alvoCopia } = resolverCopia(ator, ctx, alvo, escolha);
          if (habilidade.unica && ator.jaUsou(habilidade.id)) {
            throw new BatalhaInvalidaError(`${habilidade.nome} só pode ser usada uma vez por batalha.`);
          }
          ator.comPassivaTemporaria(habilidade, () => habilidade.validar?.(ator, ctx, alvoCopia, escolha));
        },
        executar: (ator, ctx, alvo, escolha) => {
          const { inimigo, habilidade, alvoCopia } = resolverCopia(ator, ctx, alvo, escolha);
          ctx.registro.adicionar('info', `${ator.nome} imita ${habilidade.nome} de ${inimigo.nome}!`);
          ator.comPassivaTemporaria(habilidade, () => habilidade.executar(ator, ctx, alvoCopia, escolha));
          if (habilidade.unica) {
            ator.registrarUso(habilidade.id);
          }
        },
      },
      {
        id: 'arrebatar',
        nome: 'Arrebatar',
        descricao: `Rouba vida (cura o Bruxo e pode derrotar o alvo), força (o alvo perde ${FRACAO_FORCA * 100}% da força e o Bruxo ganha o valor roubado multiplicado por 1 a 2, por 2 turnos) ou energia (até ${ROUBO_ENERGIA}). Custa ${CUSTO_ARREBATAR}.`,
        custo: CUSTO_ARREBATAR,
        alvo: 'inimigo',
        opcoes: () => [OPCAO_RECURSO],
        validar: (ator, ctx, alvo, escolha) => {
          const inimigo = ator.alvoOuPadrao(ctx, alvo);
          const recurso = exigirRecurso(escolha);
          if (recurso === 'energia' && inimigo.energia <= 0) {
            throw new BatalhaInvalidaError(`${inimigo.nome} não tem energia para ser roubada.`);
          }
          if (recurso === 'forca' && inimigo.forcaEfetiva < 1) {
            throw new BatalhaInvalidaError(`${inimigo.nome} não tem força para ser roubada.`);
          }
        },
        executar: (ator, ctx, alvo, escolha) => {
          const inimigo = ator.alvoOuPadrao(ctx, alvo);
          const recurso = exigirRecurso(escolha);
          if (recurso === 'vida') {
            const antes = inimigo.vida;
            inimigo.sofrerDanoDireto(10 + ator.forcaEfetiva + Aleatorio.inteiro(1, 6), ctx);
            const roubado = antes - inimigo.vida;
            ctx.registro.adicionar('dano', `${ator.nome} arrebata ${roubado} de vida de ${inimigo.nome}.`);
            const curado = ator.curar(roubado);
            if (curado > 0) {
              ctx.registro.adicionar('cura', `${ator.nome} recupera ${curado} de vida.`);
            }
          } else if (recurso === 'forca') {
            const drenado = Math.max(1, Math.min(inimigo.forcaEfetiva, Math.floor(inimigo.forcaEfetiva * FRACAO_FORCA)));
            const ganho = Math.round(drenado * (1 + Aleatorio.proximo()));
            inimigo.adicionarEfeito(new ForcaAlterada('Força Drenada', -drenado, 2), ctx.registro);
            ator.adicionarEfeito(new ForcaAlterada('Força Roubada', ganho, 2), ctx.registro);
          } else {
            const roubada = inimigo.perderEnergia(ROUBO_ENERGIA);
            ator.recuperarEnergia(roubada);
            ctx.registro.adicionar('efeito', `${ator.nome} arrebata ${roubada} de energia de ${inimigo.nome}.`);
          }
        },
      },
    ];
  }
}
