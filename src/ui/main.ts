	import { Arena, MODOS } from '../dominio/Arena';
import type { ModoId } from '../dominio/Arena';
import type { Batalha } from '../dominio/Batalha';
import { CENARIOS } from '../dominio/Cenario';
import { ArenaError } from '../dominio/erros';
import { Fabrica } from '../dominio/Fabrica';
import type { Escolha, ChaveOpcao } from '../dominio/Habilidade';
import type { Jogador } from '../dominio/Jogador';
import { RepositorioLocalStorage } from '../dominio/Repositorio';
import { Sobrevivencia } from '../dominio/batalhas/Sobrevivencia';


const arena = new Arena(new RepositorioLocalStorage());
arena.carregar();

// ---------- imagens ----------
const IMAGEM_CLASSE: Record<string, string> = {
  Guerreiro: 'img/classes/guerreiro.jpg',
  Mago: 'img/classes/mago.jpg',
  Arqueiro: 'img/classes/arqueiro.jpg',
  Curandeiro: 'img/classes/curandeiro.jpg',
  Bardo: 'img/classes/bardo.jpg',
  Ladino: 'img/classes/ladino.jpg',
  Berserker: 'img/classes/berserker.jpg',
  Bruxo: 'img/classes/bruxo.jpg',
  Druida: 'img/classes/druida.jpg',
};

function imagemDe(tipo: string): string {
  return IMAGEM_CLASSE[tipo] ?? '';
}

function miniatura(tipo: string): string {
  const src = imagemDe(tipo);
  return src ? `<img class="miniatura" src="${src}" alt="">` : '';
}

function definirFundo(cenarioId?: string): void {
  if (cenarioId) { document.body.dataset.cenario = cenarioId; } else { delete document.body.dataset.cenario; }
}

let batalha: Batalha | undefined;
let alvoEscolhido: Jogador | undefined;

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) { throw new Error(`Elemento #${id} não encontrado`); }
  return el as T;
}

function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

let temporizadorAviso = 0;
function avisar(mensagem: string): void {
  const caixa = $('aviso');
  caixa.textContent = mensagem;
  caixa.hidden = false;
  window.clearTimeout(temporizadorAviso);
  temporizadorAviso = window.setTimeout(() => { caixa.hidden = true; }, 5000);
}

function proteger(acao: () => void): void {
  try {
    acao();
  } catch (e) {
    if (e instanceof ArenaError) {
      avisar(e.message);
    } else {
      avisar('Ocorreu um erro inesperado. Veja o console.');
      console.error(e);
    }
  }
  if (batalha) { desenharBatalha(); }
}

// ---------- abas ----------
function mostrarAba(nome: string): void {
  $('aba-personagens').hidden = nome !== 'personagens';
  $('aba-batalha').hidden = nome !== 'batalha';
  document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === nome));
  if (nome === 'batalha') { desenharSelecao(); }
  // fundo do cenário só enquanto houver luta na aba Batalha; senão volta ao inicial
  definirFundo(nome === 'batalha' && batalha ? batalha.cenario.id : undefined);
}

// ---------- personagens ----------
function modeloExemplo(tipo: string): Jogador {
  return Fabrica.criar(tipo, 'exemplo', 'Exemplo');
}

function cartaJogador(j: Jogador, extra = ''): string {
  const pv = Math.round((j.vida / j.vidaMax) * 100);
  const pe = Math.round((j.energia / j.energiaMax) * 100);
  const efeitos = j.efeitos.filter((e) => !e.permanente).map((e) => `${e.nome} (${e.turnos})`).join(', ');
  return `${miniatura(j.tipo)}<h4>${j.icone} ${escapar(j.nome)}</h4>
    <small>${escapar(j.tipo)} · nível ${j.nivel}${j.defendendo ? ' · 🛡 defendendo' : ''}</small>
    <div class="rotulo">Vida ${j.vida}/${j.vidaMax}</div><div class="barra vida"><i style="width:${pv}%"></i></div>
    <div class="rotulo">Energia ${j.energia}/${j.energiaMax}</div><div class="barra energia"><i style="width:${pe}%"></i></div>
    ${efeitos ? `<div class="efeitos">${escapar(efeitos)}</div>` : ''}${extra}`;
}

function descricaoClasse(j: Jogador): string {
  const passiva = j.descricaoPassiva ? `<p class="dica"><b>Passiva:</b> ${escapar(j.descricaoPassiva)}</p>` : '';
  const habilidades = j.habilidades.map((h) => `<p class="dica"><b>${escapar(h.nome)}:</b> ${escapar(h.descricao)}</p>`).join('');
  return passiva + habilidades;
}

function desenharPersonagens(): void {
  const lista = $('lista');
  const todos = arena.listar();
  lista.innerHTML = todos.length === 0 ? '<p class="vazio">Nenhum personagem ainda. Cadastre o primeiro acima.</p>' : '';
  todos.forEach((j) => {
    const div = document.createElement('div');
    div.className = 'carta';
    div.innerHTML = cartaJogador(j, `<div class="rotulo">ID: ${escapar(j.id)} · ${j.vitorias}V / ${j.derrotas}D · XP ${j.xp}/${j.nivel * 50}</div>
      ${descricaoClasse(j)}
      <button data-remover="${escapar(j.id)}" class="secundario">Remover</button>`);
    lista.appendChild(div);
  });
  const ranking = $('ranking');
  ranking.innerHTML = todos.length === 0 ? '<li class="vazio">Sem dados.</li>' : '';
  arena.ranking().forEach((j) => {
    const li = document.createElement('li');
    li.textContent = `${j.nome} (${j.tipo}, nível ${j.nivel}) — ${j.vitorias} vitórias, ${j.derrotas} derrotas`;
    ranking.appendChild(li);
  });
}

// ---------- montagem da batalha ----------
function marcados(containerId: string): string[] {
  return Array.from($(containerId).querySelectorAll<HTMLInputElement>('input:checked')).map((i) => i.value);
}

function desenharSelecao(): void {
  const modo = $<HTMLSelectElement>('bat-modo').value as ModoId;
  const usaInimigos = modo === 'duelo' || modo === 'equipes';
  $('bloco-inimigos').hidden = !usaInimigos;
  const preencher = (id: string, nome: string): void => {
    const marcadosAntes = new Set(marcados(id));
    const alvo = $(id);
    alvo.innerHTML = '';
    arena.listar().forEach((j) => {
      const rotulo = document.createElement('label');
      const caixa = document.createElement('input');
      caixa.type = 'checkbox';
      caixa.name = nome;
      caixa.value = j.id;
      caixa.checked = marcadosAntes.has(j.id);
      rotulo.className = 'com-miniatura';
      rotulo.append(caixa, `${j.icone} ${j.nome} (${j.tipo})`);
      rotulo.insertAdjacentHTML('beforeend', miniatura(j.tipo));
      alvo.appendChild(rotulo);
    });
    if (arena.listar().length === 0) { alvo.innerHTML = '<p class="vazio">Cadastre personagens primeiro.</p>'; }
  };
  preencher('bat-aliados', 'aliado');
  preencher('bat-inimigos', 'inimigo');
  $('bat-cenario-desc').textContent = CENARIOS.find((c) => c.id === $<HTMLSelectElement>('bat-cenario').value)?.descricao ?? '';
}

function iniciarBatalha(): void {
  const modo = $<HTMLSelectElement>('bat-modo').value as ModoId;
  const nova = arena.montarBatalha(modo, marcados('bat-aliados'), marcados('bat-inimigos'), $<HTMLSelectElement>('bat-cenario').value);
  nova.iniciar();
  nova.avancar();
  batalha = nova;
  alvoEscolhido = undefined;
  definirFundo(nova.cenario.id);
  $('palco').hidden = false;
}

// ---------- palco ----------

function desenharBatalha(): void {
  const b = batalha;
  if (!b) { return; }
  const atual = b.atorAtual;
  // Perfil fixo no canto: retrato de quem age agora; some quando a luta acaba
  const perfilSrc = atual ? imagemDe(atual.tipo) : '';
  $('perfil').hidden = b.encerrada || !atual;
  $<HTMLImageElement>('perfil-img').hidden = !perfilSrc;
  if (atual) {
    if (perfilSrc) { $<HTMLImageElement>('perfil-img').src = perfilSrc; }
    $('perfil-nome').textContent = `${atual.icone} ${atual.nome}`;
    $('perfil-tipo').textContent = atual.tipo;
  }
  const modoExtra = b instanceof Sobrevivencia ? ` · onda ${b.onda}/${Sobrevivencia.ONDAS}` : '';
  $('info-batalha').innerHTML = `<b>${escapar(b.modo)}</b> em ${escapar(b.cenario.nome)} · rodada ${b.rodada}${modoExtra}`;
  const desenharLado = (id: string, lista: readonly Jogador[], clicavel: boolean): void => {
    const alvo = $(id);
    alvo.innerHTML = '';
    lista.forEach((j) => {
      const div = document.createElement('div');
      div.className = `carta${j.vivo ? '' : ' morto'}${j === atual ? ' atual' : ''}${j === alvoEscolhido ? ' alvo' : ''}`;
      div.innerHTML = cartaJogador(j);
      if (clicavel) { div.addEventListener('click', () => { alvoEscolhido = j; desenharBatalha(); }); }
      alvo.appendChild(div);
    });
  };
  desenharLado('campo-aliados', b.aliados, true);
  desenharLado('campo-inimigos', b.inimigos, true);

  const vezHumana = b.aguardandoJogador && !!atual;
  $('vez').textContent = b.encerrada
    ? (b.resultado?.vencedor === 'aliados' ? '🏆 Vitória!' : b.resultado?.vencedor === 'inimigos' ? '☠️ Derrota.' : 'Empate.')
    : vezHumana ? `Vez de ${atual?.nome}` : 'Aguardando...';
  ['btn-atacar', 'btn-habilidade', 'btn-defender'].forEach((id) => { $<HTMLButtonElement>(id).disabled = !vezHumana; });
  $<HTMLButtonElement>('btn-auto').disabled = b.encerrada;
  if (atual && vezHumana) {
    $('btn-atacar').textContent = atual.nomeAtaque;
  }
  desenharControlesHabilidade(b, vezHumana ? atual : undefined);

  const diario = $('diario');
  diario.innerHTML = '';
  b.registro.eventos.forEach((ev) => {
    const li = document.createElement('li');
    li.className = ev.tipo;
    li.textContent = ev.texto;
    diario.appendChild(li);
  });
  diario.scrollTop = diario.scrollHeight;
}

// ---------- habilidades (seleção + opções específicas da classe) ----------
const selecao: { ator?: Jogador; habilidade?: string; valores: Partial<Record<ChaveOpcao, string>> } = { valores: {} };

/** Alvo que a interface considera para as opções: o card clicado ou o alvo automático. */
function alvoParaOpcoes(b: Batalha, ator: Jogador): Jogador | undefined {
  if (alvoEscolhido && b.inimigos.includes(alvoEscolhido)) { return alvoEscolhido; }
  try { return b.contextoAtual ? ator.escolherAlvo(b.contextoAtual) : undefined; } catch { return undefined; }
}

function escolhaAtual(): Escolha {
  return { habilidade: selecao.habilidade, ...selecao.valores } as Escolha;
}

function desenharControlesHabilidade(b: Batalha, ator: Jogador | undefined): void {
  const bloco = $('bloco-habilidade');
  bloco.hidden = !ator;
  const ctx = b.contextoAtual;
  if (!ator || !ctx) { return; }
  if (selecao.ator !== ator) { selecao.ator = ator; selecao.habilidade = undefined; selecao.valores = {}; }

  const lista = ator.habilidades;
  if (!lista.some((h) => h.id === selecao.habilidade)) { selecao.habilidade = lista[0].id; selecao.valores = {}; }
  const h = lista.find((x) => x.id === selecao.habilidade) ?? lista[0];

  const sel = $<HTMLSelectElement>('sel-habilidade');
  sel.innerHTML = '';
  lista.forEach((x) => sel.add(new Option(`${x.nome} (${x.custo}${x.custoVariavel ? '+' : ''})`, x.id)));
  sel.value = h.id;
  $('desc-habilidade').textContent = h.descricao;
  $('btn-habilidade').textContent = `Usar ${h.nome}`;

  const alvo = h.alvo === 'nenhum' ? undefined : alvoParaOpcoes(b, ator);
  let opcoes = h.opcoes?.(ator, ctx, alvo, escolhaAtual()) ?? [];
  for (let i = 0; i < 3; i++) {
    let mudou = false;
    const validas = new Set<string>(opcoes.map((o) => o.chave));
    (Object.keys(selecao.valores) as ChaveOpcao[]).forEach((k) => { if (!validas.has(k)) { delete selecao.valores[k]; mudou = true; } });
    opcoes.forEach((o) => {
      if (!o.valores.some((v) => v.valor === selecao.valores[o.chave]) && o.valores.length > 0) {
        selecao.valores[o.chave] = o.valores[0].valor;
        mudou = true;
      }
    });
    if (!mudou) { break; }
    opcoes = h.opcoes?.(ator, ctx, alvo, escolhaAtual()) ?? [];
  }

  const area = $('opcoes-habilidade');
  area.innerHTML = '';
  opcoes.forEach((o) => {
    const rotulo = document.createElement('label');
    const caixa = document.createElement('select');
    o.valores.forEach((v) => caixa.add(new Option(v.rotulo, v.valor)));
    caixa.value = selecao.valores[o.chave] ?? '';
    caixa.addEventListener('change', () => { selecao.valores[o.chave] = caixa.value; desenharBatalha(); });
    rotulo.append(o.rotulo, caixa);
    area.appendChild(rotulo);
  });
}

function acaoHumana(acao: 'atacar' | 'habilidade' | 'defender'): void {
  if (!batalha) { return; }
  const alvo = alvoEscolhido;
  if (acao === 'habilidade') {
    const h = batalha.atorAtual?.buscarHabilidade(selecao.habilidade);
    batalha.executar('habilidade', h?.alvo === 'nenhum' ? undefined : alvo, escolhaAtual());
  } else {
    batalha.executar(acao, acao === 'defender' ? undefined : alvo);
  }
  alvoEscolhido = undefined;
  batalha.avancar();
  if (batalha.encerrada) { arena.salvar(); desenharPersonagens(); }
}

// ---------- eventos ----------
function iniciar(): void {
  const tipo = $<HTMLSelectElement>('cad-tipo');
  Fabrica.tipos().forEach((t) => tipo.add(new Option(`${modeloExemplo(t).icone} ${t}`, t)));
  const mostrarDescricao = (): void => {
    const m = modeloExemplo(tipo.value);
    // retrato grande da classe escolhida no select
    const retrato = $<HTMLImageElement>('cad-imagem');
    const src = imagemDe(tipo.value);
    retrato.hidden = !src;
    if (src) { retrato.src = src; }
    $('cad-descricao').innerHTML = `<small>Vida ${m.vidaMax} · Energia ${m.energiaMax} · Força ${m.forca} · Defesa ${m.defesa}</small>${descricaoClasse(m)}`;
  };
  tipo.addEventListener('change', mostrarDescricao);
  mostrarDescricao();

  const modo = $<HTMLSelectElement>('bat-modo');
  MODOS.forEach((m) => modo.add(new Option(m.nome, m.id)));
  const cenario = $<HTMLSelectElement>('bat-cenario');
  CENARIOS.forEach((c) => cenario.add(new Option(c.nome, c.id)));
  modo.addEventListener('change', desenharSelecao);
  cenario.addEventListener('change', desenharSelecao);

  document.querySelectorAll<HTMLButtonElement>('nav button').forEach((b) => b.addEventListener('click', () => mostrarAba(b.dataset.aba ?? 'personagens')));

  $('form-cadastro').addEventListener('submit', (ev) => {
    ev.preventDefault();
    proteger(() => {
      arena.cadastrar(tipo.value, $<HTMLInputElement>('cad-id').value, $<HTMLInputElement>('cad-nome').value);
      $<HTMLInputElement>('cad-id').value = '';
      $<HTMLInputElement>('cad-nome').value = '';
      desenharPersonagens();
    });
  });
  $('lista').addEventListener('click', (ev) => {
    const id = (ev.target as HTMLElement).dataset.remover;
    if (id) { proteger(() => { arena.remover(id); desenharPersonagens(); }); }
  });
  $('form-batalha').addEventListener('submit', (ev) => { ev.preventDefault(); proteger(iniciarBatalha); });
  $('btn-atacar').addEventListener('click', () => proteger(() => acaoHumana('atacar')));
  $<HTMLSelectElement>('sel-habilidade').addEventListener('change', (ev) => {
    selecao.habilidade = (ev.target as HTMLSelectElement).value;
    selecao.valores = {};
    if (batalha) { desenharBatalha(); }
  });
  $('btn-habilidade').addEventListener('click', () => proteger(() => acaoHumana('habilidade')));
  $('btn-defender').addEventListener('click', () => proteger(() => acaoHumana('defender')));
  $('btn-auto').addEventListener('click', () => proteger(() => {
    if (!batalha) { return; }
    batalha.simular();
    arena.salvar();
    desenharPersonagens();
  }));
  desenharPersonagens();
}

iniciar();
