declare const process: { exit(codigo: number): never };

import { Aleatorio } from '../dominio/Aleatorio';
import { Arena, MODOS } from '../dominio/Arena';
import { Batalha } from '../dominio/Batalha';
import { Duelo } from '../dominio/batalhas/Duelo';
import { Equipes } from '../dominio/batalhas/Equipes';
import { Sobrevivencia } from '../dominio/batalhas/Sobrevivencia';
import { CenarioNeutro, FlorestaSombria, Fornalha, GeleiraEterna } from '../dominio/Cenario';
import { Congelamento, Queimadura } from '../dominio/Efeito';
import {
  BatalhaInvalidaError,
  DadosInvalidosError,
  EnergiaInsuficienteError,
  JogadorDerrotadoError,
  JogadorDuplicadoError,
  JogadorNaoEncontradoError,
} from '../dominio/erros';
import { Fabrica } from '../dominio/Fabrica';
import type { Jogador } from '../dominio/Jogador';
import { chanceSangramento } from '../dominio/personagens/Ladino';
import { Enraizamento } from '../dominio/Efeito';
import { RepositorioMemoria } from '../dominio/Repositorio';
import { Registro } from '../dominio/Registro';
import type { Contexto } from '../dominio/Contexto';

// ---------- mini-framework ----------
interface Caso { nome: string; fn: () => void }
const casos: Caso[] = [];
const teste = (nome: string, fn: () => void): void => { casos.push({ nome, fn }); };

function igual<T>(real: T, esperado: T, msg = ''): void {
  if (real !== esperado) {
    throw new Error(`${msg} esperado=${String(esperado)} real=${String(real)}`.trim());
  }
}
function verdade(cond: boolean, msg = 'condição falsa'): void {
  if (!cond) { throw new Error(msg); }
}
function lanca(fn: () => void, Tipo: new (...a: never[]) => Error): void {
  try { fn(); } catch (e) {
    if (e instanceof Tipo) { return; }
    throw new Error(`lançou ${(e as Error).name}, esperado ${Tipo.name}`);
  }
  throw new Error(`não lançou ${Tipo.name}`);
}

/** Aleatório determinístico: sempre 0 => dado = 1, chance() sempre verdadeira. */
const fixarMinimo = (): void => Aleatorio.fixar(() => 0);
/** sempre ~1 => dado = máximo, chance() sempre falsa. */
const fixarMaximo = (): void => Aleatorio.fixar(() => 0.999999);

function ctxDe(aliados: Jogador[], inimigos: Jogador[], cenario = new CenarioNeutro()): Contexto {
  return { aliados, inimigos, registro: new Registro(), cenario };
}

// ---------- testes ----------
teste('Fábrica cria todos os tipos e rejeita tipo desconhecido', () => {
  Fabrica.tipos().forEach((t, i) => igual(Fabrica.criar(t, `id${i}`, `Nome ${i}`).tipo, t));
  lanca(() => Fabrica.criar('Dragão', 'x1', 'Nome'), DadosInvalidosError);
  igual(Fabrica.tipos().join(','), 'Guerreiro,Mago,Arqueiro,Curandeiro,Bardo,Ladino,Berserker,Bruxo,Druida');
  ['Paladino', 'Vampiro', 'Bárbaro', 'Ninja', 'Necromante', 'Chefe'].forEach((t) => lanca(() => Fabrica.criar(t, 'x2', 'Nome'), DadosInvalidosError));
});

teste('Validação: nome curto e ID vazio são rejeitados', () => {
  lanca(() => Fabrica.criar('Guerreiro', 'a1', 'A'), DadosInvalidosError);
  lanca(() => Fabrica.criar('Guerreiro', '  ', 'Nome'), DadosInvalidosError);
});

teste('Ataque causa dano considerando a defesa do alvo', () => {
  fixarMinimo();
  try {
    const g = Fabrica.criar('Guerreiro', 'g1', 'Gui');
    const alvo = Fabrica.criar('Mago', 'm1', 'Mia');
    const ctx = ctxDe([g], [alvo]);
    const dano = g.atacar(alvo, ctx);
    igual(dano, 14 + 1 - Math.floor(3 / 2)); // força + d6(=1) - defesa/2
    igual(alvo.vida, 80 - dano);
  } finally { Aleatorio.restaurar(); }
});

teste('Defender reduz o dano à metade e devolve energia', () => {
  fixarMinimo();
  try {
    const g = Fabrica.criar('Guerreiro', 'g2', 'Gui');
    const alvo = Fabrica.criar('Guerreiro', 'g3', 'Gil');
    const ctx = ctxDe([g], [alvo]);
    const semDefesa = g.atacar(alvo, ctx);
    alvo.restaurar();
    alvo.defender(ctx);
    const comDefesa = g.atacar(alvo, ctx);
    verdade(comDefesa < semDefesa, 'defender deveria reduzir o dano');
  } finally { Aleatorio.restaurar(); }
});

teste('Energia insuficiente lança erro e não gasta energia', () => {
  const m = Fabrica.criar('Mago', 'm2', 'Mia');
  const alvo = Fabrica.criar('Guerreiro', 'g4', 'Gui');
  const ctx = ctxDe([m], [alvo]);
  m.usarHabilidade(ctx, alvo);
  m.usarHabilidade(ctx, alvo);
  m.usarHabilidade(ctx, alvo);
  const antes = m.energia;
  lanca(() => m.usarHabilidade(ctx, alvo), EnergiaInsuficienteError);
  igual(m.energia, antes);
});

teste('Personagem derrotado não pode atacar nem ser curado', () => {
  const g = Fabrica.criar('Guerreiro', 'g5', 'Gui');
  const alvo = Fabrica.criar('Guerreiro', 'g6', 'Gil');
  const ctx = ctxDe([g], [alvo]);
  g.sofrerDanoDireto(9999, ctx);
  igual(g.vivo, false);
  lanca(() => g.atacar(alvo, ctx), JogadorDerrotadoError);
  lanca(() => g.curar(10), JogadorDerrotadoError);
});

teste('Arqueiro: crítico dobra o dano (chance fixada)', () => {
  fixarMinimo();
  try {
    const a = Fabrica.criar('Arqueiro', 'a2', 'Ari');
    const alvo = Fabrica.criar('Guerreiro', 'g7', 'Gui');
    const ctx = ctxDe([a], [alvo]);
    const dano = a.atacar(alvo, ctx);
    igual(dano, (11 + 1) * 2 - Math.floor(8 / 2));
  } finally { Aleatorio.restaurar(); }
});

teste('Curandeiro: cura limitada à vida máxima e só em aliados', () => {
  fixarMinimo();
  try {
    const c = Fabrica.criar('Curandeiro', 'c1', 'Cris');
    const ferido = Fabrica.criar('Guerreiro', 'g8', 'Gui');
    const inimigo = Fabrica.criar('Mago', 'm3', 'Mia');
    const ctx = ctxDe([c, ferido], [inimigo]);
    ferido.sofrerDanoDireto(5, ctx);
    c.usarHabilidade(ctx, ferido);
    igual(ferido.vida, ferido.vidaMax);
    lanca(() => c.usarHabilidade(ctx, inimigo), BatalhaInvalidaError);
  } finally { Aleatorio.restaurar(); }
});

// ---------- efeitos e cenários mantidos ----------
teste('Queimadura causa dano a cada turno e expira', () => {
  const g = Fabrica.criar('Guerreiro', 'g11', 'Gui');
  const ctx = ctxDe([g], [Fabrica.criar('Mago', 'm7', 'Mia')]);
  g.adicionarEfeito(new Queimadura(2, 5), ctx.registro);
  g.iniciarTurno(ctx);
  g.iniciarTurno(ctx);
  igual(g.vida, g.vidaMax - 10);
  igual(g.efeitos.length, 0, 'efeito deveria ter expirado');
});

teste('Congelamento impede o turno; cenários Fornalha e Geleira ainda aplicam seus efeitos', () => {
  fixarMinimo();
  try {
    const a = Fabrica.criar('Guerreiro', 'cz1', 'Gui');
    const b = Fabrica.criar('Mago', 'cz2', 'Mia');
    const ctx = ctxDe([a], [b]);
    new Fornalha().aoIniciarRodada([a, b], ctx.registro);
    verdade(a.efeitos.some((e) => e.nome === 'Queimadura') && b.efeitos.some((e) => e.nome === 'Queimadura'));
    new GeleiraEterna().aoIniciarRodada([a, b], ctx.registro);
    verdade([a, b].some((p) => p.efeitos.some((e) => e instanceof Congelamento)));
    const congelado = [a, b].find((p) => p.efeitos.some((e) => e instanceof Congelamento)) as Jogador;
    igual(congelado.iniciarTurno(ctx), false);
  } finally { Aleatorio.restaurar(); }
});

teste('Modos: só Duelo, Equipes e Sobrevivência; modo do chefe não existe mais', () => {
  igual(MODOS.map((m) => m.id).join(','), 'duelo,equipes,sobrevivencia');
  const arena = new Arena(new RepositorioMemoria());
  arena.cadastrar('Guerreiro', 'mo1', 'Gui');
  lanca(() => arena.montarBatalha('chefe' as never, ['mo1']), BatalhaInvalidaError);
});

// ---------- Bardo ----------
teste('Bardo: passiva devolve energia a todos os aliados vivos a cada rodada', () => {
  const b = Fabrica.criar('Bardo', 'bd1', 'Bia');
  const g = Fabrica.criar('Guerreiro', 'bd2', 'Gui');
  const morto = Fabrica.criar('Mago', 'bd3', 'Mia');
  const ctx = ctxDe([b, g, morto], [Fabrica.criar('Arqueiro', 'bd4', 'Ari')]);
  morto.sofrerDanoDireto(9999, ctx);
  g.perderEnergia(30);
  b.perderEnergia(30);
  const antesG = g.energia;
  b.iniciarTurno(ctx);
  verdade(g.energia >= antesG + 5, 'aliado deveria recuperar energia');
  igual(morto.energia, morto.energiaMax - 0, 'morto não é afetado');
});

teste('Bardo: Hino aumenta força e defesa de todos os aliados e expira', () => {
  const b = Fabrica.criar('Bardo', 'bh1', 'Bia');
  const g = Fabrica.criar('Guerreiro', 'bh2', 'Gui');
  const inimigo = Fabrica.criar('Mago', 'bh3', 'Mia');
  const ctx = ctxDe([b, g], [inimigo]);
  const forca = g.forcaEfetiva, defesa = g.defesaEfetiva;
  b.usarHabilidade(ctx);
  verdade(g.forcaEfetiva > forca && g.defesaEfetiva > defesa && b.forcaEfetiva > b.forca);
  g.iniciarTurno(ctx);
  verdade(g.forcaEfetiva > forca, 'ainda ativo na 1ª ação');
  g.iniciarTurno(ctx);
  verdade(g.forcaEfetiva > forca, 'ainda ativo na 2ª ação');
  g.iniciarTurno(ctx);
  igual(g.forcaEfetiva, forca, 'bônus deveria ter acabado');
});

// ---------- Ladino ----------
teste('Ladino: ataques seguidos no mesmo alvo aumentam o dano e trocar de alvo reinicia', () => {
  fixarMinimo();
  try {
    const l = Fabrica.criar('Ladino', 'l1', 'Lia');
    const a = Fabrica.criar('Guerreiro', 'l2', 'Gui');
    const b = Fabrica.criar('Guerreiro', 'l3', 'Gil');
    const ctx = ctxDe([l], [a, b]);
    const d1 = l.atacar(a, ctx);
    const d2 = l.atacar(a, ctx);
    const d3 = l.atacar(a, ctx);
    verdade(d2 > d1 && d3 >= d2, `esperado crescimento: ${d1},${d2},${d3}`);
    const dOutro = l.atacar(b, ctx);
    igual(dOutro, d1, 'novo alvo recomeça a sequência');
    l.aoFimDoTurno(ctx); // turno com ataque: mantém
    l.aoFimDoTurno(ctx); // turno sem ataque: quebra
    igual(l.atacar(b, ctx), d1);
  } finally { Aleatorio.restaurar(); }
});

teste('Ladino: Ataque Furtivo soma o bônus da passiva e a chance de sangramento cresce com o dano', () => {
  fixarMaximo(); // sem sangramento aleatório
  try {
    const l = Fabrica.criar('Ladino', 'lf1', 'Lia');
    const alvo = Fabrica.criar('Guerreiro', 'lf2', 'Gui');
    const ctx = ctxDe([l], [alvo]);
    l.usarHabilidade(ctx, alvo);
    const primeiro = alvo.vidaMax - alvo.vida;
    alvo.restaurar();
    l.atacar(alvo, ctx);
    alvo.restaurar();
    l.atacar(alvo, ctx);
    alvo.restaurar();
    l.usarHabilidade(ctx, alvo);
    verdade(alvo.vidaMax - alvo.vida > primeiro, 'furtivo deveria crescer com a sequência');
    verdade(alvo.vidaMax - alvo.vida < primeiro * 2, 'sem dano excessivo');
  } finally { Aleatorio.restaurar(); }
  verdade(chanceSangramento(10) < chanceSangramento(30) && chanceSangramento(500) <= 0.8 && chanceSangramento(0) === 0);
  fixarMinimo();
  try {
    const l = Fabrica.criar('Ladino', 'lf3', 'Lia');
    const alvo = Fabrica.criar('Guerreiro', 'lf4', 'Gui');
    l.usarHabilidade(ctxDe([l], [alvo]), alvo);
    verdade(alvo.efeitos.some((e) => e.nome === 'Sangramento'), 'deveria sangrar com chance fixa em 0');
  } finally { Aleatorio.restaurar(); }
});

// ---------- Berserker ----------
teste('Berserker: bônus de ataque cresce com a vida perdida', () => {
  const b = Fabrica.criar('Berserker', 'br1', 'Bruno');
  const ctx = ctxDe([b], [Fabrica.criar('Mago', 'br2', 'Mia')]);
  const cheio = b.forcaEfetiva;
  igual(cheio, b.forca);
  b.sofrerDanoDireto(Math.floor(b.vidaMax / 2), ctx);
  const metade = b.forcaEfetiva;
  b.sofrerDanoDireto(Math.floor(b.vidaMax / 4), ctx);
  verdade(metade > cheio && b.forcaEfetiva > metade);
});

teste('Berserker: Estado exige 10% da vida, reduz o bônus e segura golpes fatais por 2 turnos', () => {
  const b = Fabrica.criar('Berserker', 'be1', 'Bruno');
  const g = Fabrica.criar('Guerreiro', 'be2', 'Gui');
  const ctx = ctxDe([b], [g]);
  b.sofrerDanoDireto(b.vidaMax - 5, ctx); // < 10%
  lanca(() => b.usarHabilidade(ctx, undefined, { habilidade: 'estado' }), BatalhaInvalidaError);
  b.restaurar();
  b.sofrerDanoDireto(Math.floor(b.vidaMax * 0.7), ctx);
  const semEstado = b.forcaEfetiva;
  b.usarHabilidade(ctx, undefined, { habilidade: 'estado' });
  verdade(b.forcaEfetiva < semEstado, 'passiva reduzida no estado');
  lanca(() => b.usarHabilidade(ctx, undefined, { habilidade: 'estado' }), BatalhaInvalidaError);
  // janela 1: golpe fatal grande deixa 1 de vida (o limite de 30% só vale no 2º turno)
  b.sofrerDanoDireto(5000, ctx);
  igual(b.vida, 1);
  igual(b.vivo, true);
  b.iniciarTurno(ctx);
  // janela 2: golpe pequeno ainda é segurado
  b.sofrerDanoDireto(3, ctx);
  igual(b.vida, 1);
  // janela 2: golpe >= 30% da vida máxima quebra o estado e ele morre normalmente
  b.sofrerDanoDireto(Math.ceil(b.vidaMax * 0.3), ctx);
  igual(b.vivo, false);
  igual(b.efeitos.some((e) => e.nome === 'Estado Berserker'), false);
});

teste('Berserker: o estado termina depois de 2 turnos e deixa de proteger', () => {
  const b = Fabrica.criar('Berserker', 'be3', 'Bruno');
  const ctx = ctxDe([b], [Fabrica.criar('Guerreiro', 'be4', 'Gui')]);
  b.sofrerDanoDireto(Math.floor(b.vidaMax * 0.5), ctx);
  b.usarHabilidade(ctx, undefined, { habilidade: 'estado' });
  b.iniciarTurno(ctx);
  b.iniciarTurno(ctx);
  b.sofrerDanoDireto(9999, ctx);
  igual(b.vivo, false);
});

teste('Berserker: Fúria cura de 1,2x a 2x o bônus convertido e só vale uma vez por batalha', () => {
  [fixarMinimo, fixarMaximo].forEach((fixar, i) => {
    fixar();
    try {
      const b = Fabrica.criar('Berserker', `fu${i}`, 'Bruno');
      const ctx = ctxDe([b], [Fabrica.criar('Guerreiro', `fu${i}x`, 'Gui')]);
      b.sofrerDanoDireto(Math.floor(b.vidaMax * 0.7), ctx);
      const bonus = b.forcaEfetiva - b.forca;
      const convertido = Math.floor(bonus * 0.7);
      const vida = b.vida;
      b.usarHabilidade(ctx, undefined, { habilidade: 'furia' });
      const curado = b.vida - vida;
      verdade(curado >= Math.round(convertido * 1.2) && curado <= Math.round(convertido * 2), `cura=${curado} convertido=${convertido}`);
      verdade(b.forcaEfetiva - b.forca < bonus, 'parte do bônus foi gasta');
      lanca(() => b.usarHabilidade(ctx, undefined, { habilidade: 'furia' }), BatalhaInvalidaError);
      b.restaurar(); // nova batalha libera a Fúria
      b.sofrerDanoDireto(Math.floor(b.vidaMax * 0.7), ctx);
      b.usarHabilidade(ctx, undefined, { habilidade: 'furia' });
    } finally { Aleatorio.restaurar(); }
  });
});

teste('Berserker: sem bônus acumulado a Fúria é recusada sem gastar energia', () => {
  const b = Fabrica.criar('Berserker', 'fu9', 'Bruno');
  const ctx = ctxDe([b], [Fabrica.criar('Guerreiro', 'fu9x', 'Gui')]);
  const e = b.energia;
  lanca(() => b.usarHabilidade(ctx, undefined, { habilidade: 'furia' }), BatalhaInvalidaError);
  igual(b.energia, e);
});

// ---------- Bruxo ----------
teste('Bruxo: Arrebatar vida cura o Bruxo e pode derrotar o alvo', () => {
  fixarMinimo();
  try {
    const x = Fabrica.criar('Bruxo', 'bx1', 'Bruna');
    const alvo = Fabrica.criar('Guerreiro', 'bx2', 'Gui');
    const ctx = ctxDe([x], [alvo]);
    x.sofrerDanoDireto(40, ctx);
    const vida = x.vida;
    x.usarHabilidade(ctx, alvo, { habilidade: 'arrebatar', recurso: 'vida' });
    verdade(alvo.vida < alvo.vidaMax && x.vida > vida);
    igual(x.vida - vida, alvo.vidaMax - alvo.vida, 'cura = vida roubada');
    alvo.sofrerDanoDireto(alvo.vida - 3, ctx);
    x.usarHabilidade(ctx, alvo, { habilidade: 'arrebatar', recurso: 'vida' });
    igual(alvo.vivo, false);
  } finally { Aleatorio.restaurar(); }
});

teste('Bruxo: Arrebatar força rouba com multiplicador de 1 a 2 e dura 2 turnos', () => {
  [fixarMinimo, fixarMaximo].forEach((fixar, i) => {
    fixar();
    try {
      const x = Fabrica.criar('Bruxo', `bf${i}`, 'Bruna');
      const alvo = Fabrica.criar('Guerreiro', `bf${i}x`, 'Gui');
      const ctx = ctxDe([x], [alvo]);
      const fx = x.forcaEfetiva, fa = alvo.forcaEfetiva;
      x.usarHabilidade(ctx, alvo, { habilidade: 'arrebatar', recurso: 'forca' });
      const perdido = fa - alvo.forcaEfetiva;
      const ganho = x.forcaEfetiva - fx;
      verdade(perdido > 0 && ganho >= perdido && ganho <= perdido * 2, `perdido=${perdido} ganho=${ganho}`);
      x.iniciarTurno(ctx); alvo.iniciarTurno(ctx);
      verdade(x.forcaEfetiva > fx && alvo.forcaEfetiva < fa, '1ª ação');
      x.iniciarTurno(ctx); alvo.iniciarTurno(ctx);
      verdade(x.forcaEfetiva > fx && alvo.forcaEfetiva < fa, '2ª ação');
      x.iniciarTurno(ctx); alvo.iniciarTurno(ctx);
      igual(x.forcaEfetiva, fx);
      igual(alvo.forcaEfetiva, fa);
    } finally { Aleatorio.restaurar(); }
  });
});

teste('Bruxo: Arrebatar energia transfere energia e recusa alvo sem energia', () => {
  const x = Fabrica.criar('Bruxo', 'be10', 'Bruna');
  const alvo = Fabrica.criar('Mago', 'be11', 'Mia');
  const ctx = ctxDe([x], [alvo]);
  x.perderEnergia(60);
  const ex = x.energia, ea = alvo.energia;
  x.usarHabilidade(ctx, alvo, { habilidade: 'arrebatar', recurso: 'energia' });
  const roubada = ea - alvo.energia;
  verdade(roubada > 0);
  igual(x.energia, ex - 25 + roubada);
  alvo.perderEnergia(9999);
  lanca(() => x.usarHabilidade(ctx, alvo, { habilidade: 'arrebatar', recurso: 'energia' }), BatalhaInvalidaError);
});

teste('Bruxo: Mímico usa a habilidade do inimigo com seus atributos, custo 10 + custo copiado', () => {
  fixarMinimo();
  try {
    const x = Fabrica.criar('Bruxo', 'mi1', 'Bruna');
    const g = Fabrica.criar('Guerreiro', 'mi2', 'Gui');
    const ctx = ctxDe([x], [g]);
    const energia = x.energia;
    x.usarHabilidade(ctx, g, { habilidade: 'mimico', copiada: 'golpe-poderoso' });
    igual(energia - x.energia, 10 + 20);
    // 180% da força DO BRUXO (8) + d6(1), menos defesa do alvo
    igual(g.vidaMax - g.vida, Math.floor((8 + 1) * 1.8) - Math.floor(8 / 2));
    lanca(() => x.usarHabilidade(ctx, g, { habilidade: 'mimico', copiada: 'nao-existe' }), BatalhaInvalidaError);
    lanca(() => x.usarHabilidade(ctx, g, { habilidade: 'mimico' }), BatalhaInvalidaError);
  } finally { Aleatorio.restaurar(); }
});

teste('Bruxo: Mímico não copia passivas, mas recebe a passiva exigida só durante o uso', () => {
  fixarMinimo();
  try {
    const x = Fabrica.criar('Bruxo', 'mp1', 'Bruna');
    const l = Fabrica.criar('Ladino', 'mp2', 'Lia');
    const d = Fabrica.criar('Druida', 'mp3', 'Dru');
    const b = Fabrica.criar('Berserker', 'mp4', 'Bru');
    const ctx = ctxDe([x], [l, d, b]);
    igual(x.efeitos.length, 0);
    x.usarHabilidade(ctx, l, { habilidade: 'mimico', copiada: 'ataque-furtivo' });
    verdade(l.vida < l.vidaMax, 'furtivo causou dano');
    igual(x.efeitos.some((e) => e.permanente), false, 'passiva temporária removida');
    x.restaurar();
    x.usarHabilidade(ctx, d, { habilidade: 'mimico', copiada: 'espinhos', forma: 'ofensiva' });
    verdade(d.vida < d.vidaMax);
    lanca(() => x.usarHabilidade(ctx, d, { habilidade: 'mimico', copiada: 'espinhos' }), BatalhaInvalidaError); // falta a forma
    // Estado Berserker copiado vale para o Bruxo
    x.restaurar();
    x.usarHabilidade(ctx, b, { habilidade: 'mimico', copiada: 'estado' });
    verdade(x.efeitos.some((e) => e.nome === 'Estado Berserker'));
    // Fúria copiada exige bônus acumulado e só uma vez por batalha para o Bruxo
    x.restaurar();
    lanca(() => x.usarHabilidade(ctx, b, { habilidade: 'mimico', copiada: 'furia' }), BatalhaInvalidaError);
    x.sofrerDanoDireto(Math.floor(x.vidaMax * 0.7), ctx);
    x.usarHabilidade(ctx, b, { habilidade: 'mimico', copiada: 'furia' });
    lanca(() => x.usarHabilidade(ctx, b, { habilidade: 'mimico', copiada: 'furia' }), BatalhaInvalidaError);
    igual(b.jaUsou('furia'), false, 'a Fúria do inimigo não é consumida');
  } finally { Aleatorio.restaurar(); }
});

teste('Bruxo: Mímico copia habilidade de aliado do inimigo e não copia o próprio Mímico', () => {
  fixarMinimo();
  try {
    const x = Fabrica.criar('Bruxo', 'mq1', 'Bruna');
    const y = Fabrica.criar('Bruxo', 'mq2', 'Brenda');
    const ctx = ctxDe([x], [y]);
    lanca(() => x.usarHabilidade(ctx, y, { habilidade: 'mimico', copiada: 'mimico' }), BatalhaInvalidaError);
    x.usarHabilidade(ctx, y, { habilidade: 'mimico', copiada: 'arrebatar', recurso: 'vida' });
    verdade(y.vida < y.vidaMax);
    const c = Fabrica.criar('Curandeiro', 'mq3', 'Cris');
    const ferido = Fabrica.criar('Guerreiro', 'mq4', 'Gui');
    const ctx2 = ctxDe([x, ferido], [c]);
    ferido.sofrerDanoDireto(50, ctx2);
    const vida = ferido.vida;
    x.restaurar();
    x.usarHabilidade(ctx2, c, { habilidade: 'mimico', copiada: 'cura-divina' });
    verdade(ferido.vida > vida, 'cura vai para o aliado mais ferido do Bruxo');
  } finally { Aleatorio.restaurar(); }
});

teste('Bruxo: Ataque de Energia é o ataque comum, de dano moderado', () => {
  fixarMinimo();
  try {
    const x = Fabrica.criar('Bruxo', 'ae1', 'Bruna');
    const alvo = Fabrica.criar('Guerreiro', 'ae2', 'Gui');
    igual(x.nomeAtaque, 'Ataque de Energia');
    igual(x.atacar(alvo, ctxDe([x], [alvo])), 8 + 1 + 1 - Math.floor(8 / 2));
  } finally { Aleatorio.restaurar(); }
});

// ---------- Druida ----------
teste('Druida: Forma Natural cura valor fixo e exige escolher a forma', () => {
  fixarMinimo();
  try {
    const d = Fabrica.criar('Druida', 'dr1', 'Dru');
    const alvo = Fabrica.criar('Guerreiro', 'dr2', 'Gui');
    const ctx = ctxDe([d], [alvo]);
    lanca(() => d.usarHabilidade(ctx, alvo, { habilidade: 'espinhos' }), BatalhaInvalidaError);
    d.sofrerDanoDireto(30, ctx);
    const vida = d.vida;
    d.usarHabilidade(ctx, alvo, { habilidade: 'espinhos', forma: 'natural' });
    igual(d.vida - vida, 6);
    d.restaurar(); d.sofrerDanoDireto(30, ctx);
    const v2 = d.vida;
    d.usarHabilidade(ctx, alvo, { habilidade: 'raizes', forma: 'natural' });
    igual(d.vida - v2, 6, 'mesma cura em qualquer habilidade');
  } finally { Aleatorio.restaurar(); }
});

teste('Druida: Forma Ofensiva acumula em turnos seguidos, dá bônus extra no 3º e reinicia ao quebrar a sequência', () => {
  fixarMinimo();
  try {
    const d = Fabrica.criar('Druida', 'do1', 'Dru');
    const alvo = Fabrica.criar('Guerreiro', 'do2', 'Gui');
    const ctx = ctxDe([d], [alvo]);
    const dano = (forma: 'ofensiva' | 'natural'): number => {
      alvo.restaurar();
      d.recuperarEnergia(100);
      d.usarHabilidade(ctx, alvo, { habilidade: 'espinhos', forma });
      d.aoFimDoTurno(ctx);
      return alvo.vidaMax - alvo.vida;
    };
    const base = dano('natural');
    const d1 = dano('ofensiva');
    const d2 = dano('ofensiva');
    const d3 = dano('ofensiva');
    const d4 = dano('ofensiva');
    verdade(d1 > base && d2 > d1 && d3 - d2 > d2 - d1, `${base},${d1},${d2},${d3}: o 3º acúmulo traz bônus extra`);
    igual(d4, d3, 'limite de 3 acúmulos');
    d.aoFimDoTurno(ctx); // turno sem forma ofensiva
    igual(dano('ofensiva'), d1, 'sequência quebrada recomeça no 1º acúmulo');
  } finally { Aleatorio.restaurar(); }
});

teste('Druida: Raízes causam dano baixo e prendem o inimigo por 1 turno; Espinhos causam dano moderado', () => {
  fixarMinimo();
  try {
    const d = Fabrica.criar('Druida', 'dz1', 'Dru');
    const alvo = Fabrica.criar('Guerreiro', 'dz2', 'Gui');
    const ctx = ctxDe([d], [alvo]);
    d.usarHabilidade(ctx, alvo, { habilidade: 'raizes', forma: 'natural' });
    const danoRaizes = alvo.vidaMax - alvo.vida;
    verdade(alvo.efeitos.some((e) => e instanceof Enraizamento));
    igual(alvo.iniciarTurno(ctx), false, 'preso não age');
    igual(alvo.iniciarTurno(ctx), true, 'só por 1 turno');
    alvo.restaurar();
    d.usarHabilidade(ctx, alvo, { habilidade: 'espinhos', forma: 'natural' });
    verdade(alvo.vidaMax - alvo.vida > danoRaizes, 'Espinhos > Raízes');
  } finally { Aleatorio.restaurar(); }
});

// ---------- integração: todos os modos, todas as classes ----------
function semente(n: number): () => number {
  let a = n >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

teste('Duelo: todas as combinações de classes terminam sem erro (sorteios variados)', () => {
  const tipos = Fabrica.tipos();
  let n = 1;
  for (const ta of tipos) {
    for (const tb of tipos) {
      for (let rep = 0; rep < 3; rep++) {
        Aleatorio.fixar(semente(n++));
        const arena = new Arena(new RepositorioMemoria());
        arena.cadastrar(ta, 'a', 'Alfa');
        arena.cadastrar(tb, 'b', 'Beta');
        const r = arena.montarBatalha('duelo', ['a'], ['b'], ['neutro', 'floresta', 'fornalha', 'geleira'][rep % 4]).simular(300);
        verdade(['aliados', 'inimigos', 'empate'].includes(r.vencedor), `${ta} x ${tb}`);
      }
    }
  }
});

teste('Equipes e Sobrevivência: todas as classes funcionam, inclusive como inimigos de onda', () => {
  const tipos = Fabrica.tipos();
  for (let rep = 0; rep < 40; rep++) {
    Aleatorio.fixar(semente(1000 + rep));
    const arena = new Arena(new RepositorioMemoria());
    const heroi = (i: number): string => tipos[(rep + i * 2) % tipos.length];
    ['a1', 'a2', 'a3', 'a4'].forEach((id, i) => arena.cadastrar(heroi(i), id, `Heroi ${i}`));
    ['b1', 'b2', 'b3'].forEach((id, i) => arena.cadastrar(tipos[(rep + i * 3 + 1) % tipos.length], id, `Vilao ${i}`));
    const eq = arena.montarBatalha('equipes', ['a1', 'a2'], ['b1', 'b2', 'b3'], ['neutro', 'fornalha', 'geleira', 'floresta'][rep % 4]);
    eq.simular(300);
    verdade(eq.encerrada);
    const sv = arena.montarBatalha('sobrevivencia', ['a1', 'a2', 'a3', 'a4'], [], 'fornalha');
    sv.simular(600);
    verdade(sv.encerrada);
  }
});

teste('Turno humano: a mesma API usada pela interface funciona com opções (Bruxo, Druida, Berserker)', () => {
  Aleatorio.fixar(semente(7));
  const arena = new Arena(new RepositorioMemoria());
  arena.cadastrar('Bruxo', 'h1', 'Bruna');
  arena.cadastrar('Druida', 'h2', 'Dru');
  arena.cadastrar('Berserker', 'h3', 'Bru');
  arena.cadastrar('Guerreiro', 'h4', 'Gui');
  arena.cadastrar('Mago', 'h5', 'Mia');
  const b = arena.montarBatalha('equipes', ['h1', 'h2'], ['h4', 'h5'], 'neutro');
  b.iniciar();
  let jogadas = 0;
  while (!b.encerrada && jogadas++ < 200) {
    b.avancar();
    if (b.encerrada || !b.aguardandoJogador) { continue; }
    const ator = b.atorAtual as Jogador;
    const ctx = b.contextoAtual as Contexto;
    const alvo = ator.escolherAlvo(ctx);
    try {
      if (ator.tipo === 'Bruxo') {
        b.executar('habilidade', alvo, { habilidade: 'mimico', copiada: alvo.habilidades[0].id, forma: 'ofensiva' });
      } else {
        b.executar('habilidade', alvo, { habilidade: 'espinhos', forma: 'ofensiva' });
      }
    } catch (e) {
      if (!(e instanceof BatalhaInvalidaError || e instanceof EnergiaInsuficienteError)) { throw e; }
      b.executar('atacar', alvo);
    }
  }
  verdade(b.encerrada, 'a batalha deveria terminar');
});

teste('Cenário Floresta Sombria aumenta o dano do Arqueiro', () => {
  fixarMinimo();
  try {
    const a = Fabrica.criar('Arqueiro', 'a3', 'Ari');
    const alvo = Fabrica.criar('Guerreiro', 'g12', 'Gui');
    const neutro = a.atacar(alvo, ctxDe([a], [alvo], new CenarioNeutro()));
    alvo.restaurar();
    const floresta = a.atacar(alvo, ctxDe([a], [alvo], new FlorestaSombria()));
    verdade(floresta > neutro);
  } finally { Aleatorio.restaurar(); }
});

teste('Arena: cadastro, duplicado, busca e remoção', () => {
  const arena = new Arena(new RepositorioMemoria());
  arena.cadastrar('Mago', 'j1', 'Merlin');
  lanca(() => arena.cadastrar('Guerreiro', 'j1', 'Outro'), JogadorDuplicadoError);
  lanca(() => arena.buscar('nao-existe'), JogadorNaoEncontradoError);
  arena.remover('j1');
  igual(arena.listar().length, 0);
});

teste('Persistência: salvar e carregar mantém nível, XP e vitórias', () => {
  const repo = new RepositorioMemoria();
  const a1 = new Arena(repo);
  const j = a1.cadastrar('Guerreiro', 'j2', 'Gui');
  j.ganharXp(120);
  j.registrarVitoria();
  a1.salvar();
  const a2 = new Arena(repo);
  a2.carregar();
  const c = a2.buscar('j2');
  igual(c.nivel, j.nivel);
  igual(c.xp, j.xp);
  igual(c.vitorias, 1);
});

teste('Ranking ordena por vitórias', () => {
  const arena = new Arena(new RepositorioMemoria());
  arena.cadastrar('Mago', 'r1', 'Aaa');
  const b = arena.cadastrar('Mago', 'r2', 'Bbb');
  b.registrarVitoria();
  igual(arena.ranking()[0].id, 'r2');
});

teste('Duelo: valida composição e simula até o fim', () => {
  const arena = new Arena(new RepositorioMemoria());
  arena.cadastrar('Guerreiro', 'd1', 'Gui');
  arena.cadastrar('Mago', 'd2', 'Mia');
  arena.cadastrar('Arqueiro', 'd3', 'Ari');
  lanca(() => arena.montarBatalha('duelo', ['d1', 'd3'], ['d2']).iniciar(), BatalhaInvalidaError);
  lanca(() => arena.montarBatalha('duelo', ['d1'], ['d1']).iniciar(), BatalhaInvalidaError);
  const b = arena.montarBatalha('duelo', ['d1'], ['d2']);
  verdade(b instanceof Duelo);
  const r = b.simular();
  verdade(r.vencedor !== 'empate');
  lanca(() => b.executar('atacar'), BatalhaInvalidaError);
});

teste('Equipes: exige 2 a 4 por time', () => {
  const arena = new Arena(new RepositorioMemoria());
  ['e1', 'e2', 'e3', 'e4', 'e5'].forEach((id, i) => arena.cadastrar(Fabrica.tipos()[i], id, `Nome ${i}`));
  lanca(() => arena.montarBatalha('equipes', ['e1'], ['e2', 'e3']).iniciar(), BatalhaInvalidaError);
  const b = arena.montarBatalha('equipes', ['e1', 'e2'], ['e3', 'e4']);
  verdade(b instanceof Equipes);
  verdade(b.simular().vencedor !== 'empate' || b.encerrada);
});

teste('Sobrevivência: gera ondas e termina com vitória ou derrota', () => {
  const arena = new Arena(new RepositorioMemoria());
  ['s1', 's2', 's3', 's4'].forEach((id, i) => arena.cadastrar(['Guerreiro', 'Curandeiro', 'Mago', 'Arqueiro'][i], id, `Heroi ${i}`));
  const b = arena.montarBatalha('sobrevivencia', ['s1', 's2', 's3', 's4']);
  verdade(b instanceof Sobrevivencia);
  const r = b.simular(400);
  verdade(b.encerrada && (r.vencedor === 'aliados' || r.vencedor === 'inimigos'));
  verdade((b as Sobrevivencia).onda >= 1);
});

teste('Batalha não pode ser iniciada duas vezes', () => {
  const arena = new Arena(new RepositorioMemoria());
  arena.cadastrar('Guerreiro', 'i1', 'Gui');
  arena.cadastrar('Mago', 'i2', 'Mia');
  const b: Batalha = arena.montarBatalha('duelo', ['i1'], ['i2']);
  b.iniciar();
  lanca(() => b.iniciar(), BatalhaInvalidaError);
});

teste('Atacar um aliado é recusado e não altera a vida dele', () => {
  const arena = new Arena(new RepositorioMemoria());
  ['f1', 'f2', 'f3', 'f4'].forEach((id, i) => arena.cadastrar(Fabrica.tipos()[i], id, `Nome ${i}`));
  const b = arena.montarBatalha('equipes', ['f1', 'f2'], ['f3', 'f4']);
  b.iniciar();
  verdade(b.aguardandoJogador, 'o primeiro turno deveria ser humano');
  const colega = arena.buscar('f2');
  const vida = colega.vida;
  lanca(() => b.executar('atacar', colega), BatalhaInvalidaError);
  igual(colega.vida, vida);
});

// ---------- execução ----------
let falhas = 0;
for (const c of casos) {
  try {
    c.fn();
    console.log(`  ok   ${c.nome}`);
  } catch (e) {
    falhas++;
    console.log(`  FALHOU ${c.nome}\n         ${(e as Error).message}`);
  } finally {
    Aleatorio.restaurar();
  }
}
console.log(`\n${casos.length - falhas}/${casos.length} testes passaram.`);
if (falhas > 0) { process.exit(1); }
