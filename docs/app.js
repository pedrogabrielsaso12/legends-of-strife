(function(){
"use strict";
var defs={};
var cache={};
defs["dominio/Aleatorio"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Aleatorio = void 0;
class Aleatorio {
    static fixar(fonte) {
        Aleatorio._fonte = fonte;
    }
    static restaurar() {
        Aleatorio._fonte = Math.random;
    }
    static proximo() {
        return Aleatorio._fonte();
    }
    static inteiro(min, max) {
        return min + Math.floor(Aleatorio.proximo() * (max - min + 1));
    }
    static chance(probabilidade) {
        return Aleatorio.proximo() < probabilidade;
    }
    static escolher(lista) {
        return lista[Aleatorio.inteiro(0, lista.length - 1)];
    }
}
exports.Aleatorio = Aleatorio;
Aleatorio._fonte = Math.random;

};
defs["dominio/Arena"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Arena = exports.MODOS = void 0;
const Duelo_1 = require("./batalhas/Duelo");
const Equipes_1 = require("./batalhas/Equipes");
const Sobrevivencia_1 = require("./batalhas/Sobrevivencia");
const Cenario_1 = require("./Cenario");
const erros_1 = require("./erros");
const Fabrica_1 = require("./Fabrica");
exports.MODOS = [
    { id: 'duelo', nome: 'Duelo (1x1)' },
    { id: 'equipes', nome: 'Equipes (2 a 4 por time)' },
    { id: 'sobrevivencia', nome: 'Sobrevivência (5 ondas)' },
];
/** Cadastro de personagens + montagem de batalhas. */
class Arena {
    constructor(_repositorio) {
        this._repositorio = _repositorio;
        this._jogadores = new Map();
    }
    cadastrar(tipo, id, nome) {
        const chave = (id ?? '').trim();
        if (this._jogadores.has(chave)) {
            throw new erros_1.JogadorDuplicadoError(chave);
        }
        const jogador = Fabrica_1.Fabrica.criar(tipo, chave, nome);
        this._jogadores.set(jogador.id, jogador);
        this.salvar();
        return jogador;
    }
    buscar(id) {
        const jogador = this._jogadores.get(id);
        if (!jogador) {
            throw new erros_1.JogadorNaoEncontradoError(id);
        }
        return jogador;
    }
    remover(id) {
        this.buscar(id);
        this._jogadores.delete(id);
        this.salvar();
    }
    listar() {
        return [...this._jogadores.values()];
    }
    /** Mais vitórias primeiro; desempate por nível e depois por nome. */
    ranking() {
        return this.listar().sort((a, b) => b.vitorias - a.vitorias || b.nivel - a.nivel || a.nome.localeCompare(b.nome));
    }
    salvar() {
        this._repositorio.salvar(this.listar().map((j) => j.dados()));
    }
    carregar() {
        this._jogadores.clear();
        for (const d of this._repositorio.carregar()) {
            try {
                const jogador = Fabrica_1.Fabrica.criar(d.tipo, d.id, d.nome);
                jogador.aplicarDados(d);
                this._jogadores.set(jogador.id, jogador);
            }
            catch {
                /* registro corrompido: ignorado */
            }
        }
    }
    montarBatalha(modo, idsAliados, idsInimigos = [], cenarioId) {
        const cenario = (0, Cenario_1.buscarCenario)(cenarioId);
        const aliados = idsAliados.map((id) => this.buscar(id));
        switch (modo) {
            case 'duelo':
                return new Duelo_1.Duelo(aliados, idsInimigos.map((id) => this.buscar(id)), cenario);
            case 'equipes':
                return new Equipes_1.Equipes(aliados, idsInimigos.map((id) => this.buscar(id)), cenario);
            case 'sobrevivencia':
                return new Sobrevivencia_1.Sobrevivencia(aliados, cenario);
            default:
                throw new erros_1.BatalhaInvalidaError('Modo de batalha desconhecido.');
        }
    }
}
exports.Arena = Arena;

};
defs["dominio/Batalha"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Batalha = void 0;
const erros_1 = require("./erros");
const Registro_1 = require("./Registro");
const XP_VITORIA = 40;
class Batalha {
    constructor(aliados, inimigos, _cenario) {
        this._cenario = _cenario;
        this.registro = new Registro_1.Registro();
        this._fila = [];
        this._rodada = 0;
        this._iniciada = false;
        this._estrategias = new Map();
        this._aliados = [...aliados];
        this._inimigos = [...inimigos];
    }
    get cenario() { return this._cenario; }
    get aliados() { return this._aliados; }
    get inimigos() { return this._inimigos; }
    get rodada() { return this._rodada; }
    get iniciada() { return this._iniciada; }
    get encerrada() { return this._resultado !== undefined; }
    get resultado() { return this._resultado; }
    get atorAtual() { return this._atual; }
    get aguardandoJogador() {
        return !!this._atual && this._aliados.includes(this._atual) && !this.encerrada;
    }
    definirEstrategia(jogador, estrategia) {
        this._estrategias.set(jogador, estrategia);
    }
    contextoDe(ator) {
        const doTime = this._aliados.includes(ator);
        return {
            aliados: doTime ? this._aliados : this._inimigos,
            inimigos: doTime ? this._inimigos : this._aliados,
            registro: this.registro,
            cenario: this._cenario,
        };
    }
    get contextoAtual() {
        return this._atual ? this.contextoDe(this._atual) : undefined;
    }
    iniciar() {
        if (this._iniciada) {
            throw new erros_1.BatalhaInvalidaError('A batalha já foi iniciada.');
        }
        if (this._aliados.length === 0 || this._inimigos.length === 0) {
            throw new erros_1.BatalhaInvalidaError('Os dois lados precisam de pelo menos um combatente.');
        }
        const todos = [...this._aliados, ...this._inimigos];
        if (new Set(todos).size !== todos.length) {
            throw new erros_1.BatalhaInvalidaError('O mesmo personagem não pode lutar nos dois lados.');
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
    executar(acao, alvo, escolha) {
        this.exigirAndamento();
        const ator = this._atual;
        const ctx = this.contextoDe(ator);
        switch (acao) {
            case 'atacar':
                if (alvo && !ctx.inimigos.includes(alvo)) {
                    throw new erros_1.BatalhaInvalidaError('Só é possível atacar um inimigo.');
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
    jogarAutomatico() {
        this.exigirAndamento();
        const ator = this._atual;
        const ctx = this.contextoDe(ator);
        const estrategia = this._estrategias.get(ator) ?? ator.estrategiaPadrao;
        this.executar(estrategia.escolher(ator, ctx));
    }
    avancar() {
        while (this._iniciada && !this.encerrada && !this.aguardandoJogador) {
            this.jogarAutomatico();
        }
    }
    simular(limiteRodadas = 150) {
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
        return this._resultado;
    }
    // ---------- internos ----------
    exigirAndamento() {
        if (!this._iniciada) {
            throw new erros_1.BatalhaInvalidaError('A batalha ainda não foi iniciada.');
        }
        if (this.encerrada || !this._atual) {
            throw new erros_1.BatalhaInvalidaError('A batalha já terminou.');
        }
    }
    concluirTurno(ator) {
        ator.aoFimDoTurno(this.contextoDe(ator));
        this._atual = undefined;
        this.verificarFim();
        if (!this.encerrada) {
            this.prepararProximo();
        }
    }
    prepararProximo() {
        while (!this.encerrada) {
            if (this._fila.length === 0) {
                this.novaRodada();
                if (this.encerrada) {
                    return;
                }
            }
            const proximo = this._fila.shift();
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
    novaRodada() {
        this._rodada++;
        this.registro.adicionar('info', `— Rodada ${this._rodada} —`);
        const todos = [...this._aliados, ...this._inimigos];
        this._cenario.aoIniciarRodada(todos, this.registro);
        this._fila = todos.filter((p) => p.vivo);
        this.verificarFim();
    }
    verificarFim() {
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
    encerrar(resultado) {
        this._resultado = resultado;
        this._atual = undefined;
        this._fila = [];
        if (resultado.vencedor === 'aliados') {
            this.registro.adicionar('vitoria', `Vitória dos aliados em ${resultado.rodadas} rodadas!`);
        }
        else if (resultado.vencedor === 'inimigos') {
            this.registro.adicionar('vitoria', `Derrota dos aliados em ${resultado.rodadas} rodadas.`);
        }
        else {
            this.registro.adicionar('vitoria', 'A batalha terminou empatada.');
        }
        this.recompensar(resultado);
    }
    recompensar(resultado) {
        if (resultado.vencedor === 'aliados') {
            this._aliados.forEach((p) => {
                p.registrarVitoria();
                const bonus = this.bonusXp();
                const niveis = p.ganharXp(XP_VITORIA + bonus);
                if (niveis > 0) {
                    this.registro.adicionar('info', `${p.nome} subiu para o nível ${p.nivel}!`);
                }
            });
        }
        else if (resultado.vencedor === 'inimigos') {
            this._aliados.forEach((p) => p.registrarDerrota());
        }
    }
    bonusXp() {
        return 0;
    }
}
exports.Batalha = Batalha;

};
defs["dominio/batalhas/Duelo"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Duelo = void 0;
const Batalha_1 = require("../Batalha");
const erros_1 = require("../erros");
/** Modo 1: um contra um. */
class Duelo extends Batalha_1.Batalha {
    get modo() { return 'Duelo'; }
    get descricaoModo() { return '1 contra 1, vence quem derrubar o adversário.'; }
    validar() {
        if (this._aliados.length !== 1 || this._inimigos.length !== 1) {
            throw new erros_1.BatalhaInvalidaError('O Duelo exige exatamente 1 combatente de cada lado.');
        }
    }
}
exports.Duelo = Duelo;

};
defs["dominio/batalhas/Equipes"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Equipes = void 0;
const Batalha_1 = require("../Batalha");
const erros_1 = require("../erros");
/** Modo 2: times de 2 a 4 combatentes. */
class Equipes extends Batalha_1.Batalha {
    get modo() { return 'Equipes'; }
    get descricaoModo() { return 'times de 2 a 4 combatentes; vence o último time de pé.'; }
    validar() {
        const ok = (n) => n >= 2 && n <= 4;
        if (!ok(this._aliados.length) || !ok(this._inimigos.length)) {
            throw new erros_1.BatalhaInvalidaError('Cada time precisa ter de 2 a 4 combatentes.');
        }
    }
}
exports.Equipes = Equipes;

};
defs["dominio/batalhas/Sobrevivencia"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Sobrevivencia = void 0;
const Batalha_1 = require("../Batalha");
const erros_1 = require("../erros");
const Fabrica_1 = require("../Fabrica");
/** Modo 3: ondas de inimigos cada vez mais fortes. */
class Sobrevivencia extends Batalha_1.Batalha {
    constructor(aliados, cenario) {
        super(aliados, [], cenario);
        this._onda = 0;
    }
    get modo() { return 'Sobrevivência'; }
    get descricaoModo() { return `resista a ${Sobrevivencia.ONDAS} ondas de inimigos cada vez mais fortes.`; }
    get onda() { return this._onda; }
    validar() {
        if (this._aliados.length < 1 || this._aliados.length > 4) {
            throw new erros_1.BatalhaInvalidaError('A Sobrevivência aceita de 1 a 4 combatentes.');
        }
    }
    iniciar() {
        if (this.iniciada) {
            throw new erros_1.BatalhaInvalidaError('A batalha já foi iniciada.');
        }
        // a primeira onda é gerada antes da validação comum
        this.gerarOnda();
        super.iniciar();
    }
    gerarOnda() {
        this._onda++;
        const quantidade = Math.min(1 + Math.ceil(this._onda / 2), 4);
        const tipos = Fabrica_1.Fabrica.tipos().filter((t) => t !== 'Curandeiro');
        const nova = [];
        for (let i = 0; i < quantidade; i++) {
            const tipo = tipos[(this._onda * 3 + i * 2) % tipos.length];
            const inimigo = Fabrica_1.Fabrica.criar(tipo, `onda${this._onda}-${i + 1}`, `${tipo} ${this._onda}.${i + 1}`);
            inimigo.escalar(1 + 0.12 * (this._onda - 1));
            nova.push(inimigo);
        }
        this._inimigos.splice(0, this._inimigos.length, ...nova);
    }
    verificarFim() {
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
    bonusXp() {
        return 40;
    }
}
exports.Sobrevivencia = Sobrevivencia;
Sobrevivencia.ONDAS = 5;

};
defs["dominio/Cenario"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CENARIOS = exports.GeleiraEterna = exports.Fornalha = exports.FlorestaSombria = exports.CenarioNeutro = exports.Cenario = void 0;
exports.buscarCenario = buscarCenario;
const Aleatorio_1 = require("./Aleatorio");
const Efeito_1 = require("./Efeito");
class Cenario {
    constructor(_id, _nome, _descricao) {
        this._id = _id;
        this._nome = _nome;
        this._descricao = _descricao;
    }
    get id() {
        return this._id;
    }
    get nome() {
        return this._nome;
    }
    get descricao() {
        return this._descricao;
    }
    ajustarDano(_origem, _alvo, dano) {
        return dano;
    }
    aoIniciarRodada(_participantes, _registro) { }
}
exports.Cenario = Cenario;
class CenarioNeutro extends Cenario {
    constructor() {
        super('neutro', 'Arena Neutra', 'Sem modificadores.');
    }
}
exports.CenarioNeutro = CenarioNeutro;
class FlorestaSombria extends Cenario {
    constructor() {
        super('floresta', 'Floresta Sombria', 'Copas fechadas ajudam a mira: Arqueiros causam +25% de dano.');
    }
    ajustarDano(origem, _alvo, dano) {
        return origem.tipo === 'Arqueiro' ? Math.floor(dano * 1.25) : dano;
    }
}
exports.FlorestaSombria = FlorestaSombria;
class Fornalha extends Cenario {
    constructor() {
        super('fornalha', 'Fornalha de Vharen', 'Brasas no ar: a cada rodada, cada combatente tem 25% de chance de se queimar.');
    }
    aoIniciarRodada(participantes, registro) {
        participantes
            .filter((p) => p.vivo)
            .forEach((p) => {
            if (Aleatorio_1.Aleatorio.chance(0.25)) {
                p.adicionarEfeito(new Efeito_1.Queimadura(2), registro);
            }
        });
    }
}
exports.Fornalha = Fornalha;
class GeleiraEterna extends Cenario {
    constructor() {
        super('geleira', 'Geleira Eterna', 'Frio mortal: a cada rodada, um combatente pode ficar congelado por 1 turno (20%).');
    }
    aoIniciarRodada(participantes, registro) {
        const vivos = participantes.filter((p) => p.vivo);
        if (vivos.length > 0 && Aleatorio_1.Aleatorio.chance(0.2)) {
            Aleatorio_1.Aleatorio.escolher(vivos).adicionarEfeito(new Efeito_1.Congelamento(1), registro);
        }
    }
}
exports.GeleiraEterna = GeleiraEterna;
exports.CENARIOS = [
    new CenarioNeutro(),
    new FlorestaSombria(),
    new Fornalha(),
    new GeleiraEterna(),
];
function buscarCenario(id) {
    return exports.CENARIOS.find((c) => c.id === id) ?? exports.CENARIOS[0];
}

};
defs["dominio/Contexto"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

};
defs["dominio/Efeito"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ForcaAlterada = exports.Inspiracao = exports.Sangramento = exports.Enraizamento = exports.Congelamento = exports.Queimadura = exports.Efeito = void 0;
class Efeito {
    constructor(_nome, turnos) {
        this._nome = _nome;
        this._turnos = turnos;
    }
    get nome() {
        return this._nome;
    }
    get turnos() {
        return this._turnos;
    }
    get ativo() {
        return this._turnos > 0;
    }
    get permanente() {
        return this._turnos === Infinity;
    }
    get impedeAgir() {
        return false;
    }
    // ---------- ganchos (cada efeito sobrescreve o que precisar) ----------
    bonusForca(_portador) {
        return 0;
    }
    bonusDefesa(_portador) {
        return 0;
    }
    aoReceberDano(_portador, dano, _ctx) {
        return dano;
    }
    aoFimDoTurno(_portador) { }
    reiniciar() { }
    descricaoAplicacao(portador) {
        return `${portador.nome} sofre ${this._nome}.`;
    }
    renovar(turnos) {
        this._turnos = Math.max(this._turnos, turnos);
    }
    mesclar(outro) {
        this.renovar(outro.turnos);
    }
    aplicar(portador, ctx) {
        this.efeitoDoTurno(portador, ctx);
        this._turnos--;
    }
}
exports.Efeito = Efeito;
class Queimadura extends Efeito {
    constructor(turnos = 2, _dano = 8) {
        super('Queimadura', turnos);
        this._dano = _dano;
    }
    efeitoDoTurno(portador, ctx) {
        ctx.registro.adicionar('efeito', `${portador.nome} queima e perde ${this._dano} de vida.`);
        portador.sofrerDanoDireto(this._dano, ctx);
    }
}
exports.Queimadura = Queimadura;
class Congelamento extends Efeito {
    constructor(turnos = 1) {
        super('Congelamento', turnos);
    }
    get impedeAgir() {
        return true;
    }
    efeitoDoTurno(portador, ctx) {
        ctx.registro.adicionar('efeito', `${portador.nome} está congelado e não consegue agir.`);
    }
}
exports.Congelamento = Congelamento;
class Enraizamento extends Efeito {
    constructor(turnos = 1) {
        super('Enraizado', turnos);
    }
    get impedeAgir() {
        return true;
    }
    descricaoAplicacao(portador) {
        return `${portador.nome} é preso por raízes.`;
    }
    efeitoDoTurno(portador, ctx) {
        ctx.registro.adicionar('efeito', `${portador.nome} está preso pelas raízes e não consegue agir.`);
    }
}
exports.Enraizamento = Enraizamento;
class Sangramento extends Efeito {
    constructor(turnos = 3, _dano = 4) {
        super('Sangramento', turnos);
        this._dano = _dano;
    }
    efeitoDoTurno(portador, ctx) {
        ctx.registro.adicionar('efeito', `${portador.nome} sangra e perde ${this._dano} de vida.`);
        portador.sofrerDanoDireto(this._dano, ctx);
    }
}
exports.Sangramento = Sangramento;
class Inspiracao extends Efeito {
    constructor(_forca, _defesa, acoes = 2) {
        super('Inspiração', acoes + 1);
        this._forca = _forca;
        this._defesa = _defesa;
    }
    bonusForca() {
        return this._forca;
    }
    bonusDefesa() {
        return this._defesa;
    }
    descricaoAplicacao(portador) {
        return `${portador.nome} é inspirado (+${this._forca} de força, +${this._defesa} de defesa).`;
    }
    efeitoDoTurno() { }
}
exports.Inspiracao = Inspiracao;
class ForcaAlterada extends Efeito {
    constructor(nome, _delta, acoes = 2) {
        super(nome, acoes + 1);
        this._delta = _delta;
    }
    get delta() {
        return this._delta;
    }
    bonusForca() {
        return this._delta;
    }
    mesclar(outro) {
        if (outro instanceof ForcaAlterada) {
            this._delta += outro._delta;
        }
        super.mesclar(outro);
    }
    descricaoAplicacao(portador) {
        return this._delta >= 0
            ? `${portador.nome} absorve força (+${this._delta}).`
            : `${portador.nome} tem a força drenada (${this._delta}).`;
    }
    efeitoDoTurno() { }
}
exports.ForcaAlterada = ForcaAlterada;

};
defs["dominio/erros"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DadosInvalidosError = exports.BatalhaInvalidaError = exports.EnergiaInsuficienteError = exports.JogadorDerrotadoError = exports.JogadorNaoEncontradoError = exports.JogadorDuplicadoError = exports.ArenaError = void 0;
class ArenaError extends Error {
    constructor(mensagem) {
        super(mensagem);
        this.name = 'ArenaError';
    }
}
exports.ArenaError = ArenaError;
class JogadorDuplicadoError extends ArenaError {
    constructor(id) {
        super(`Já existe um personagem com o ID "${id}".`);
        this.name = 'JogadorDuplicadoError';
    }
}
exports.JogadorDuplicadoError = JogadorDuplicadoError;
class JogadorNaoEncontradoError extends ArenaError {
    constructor(id) {
        super(`Nenhum personagem encontrado com o ID "${id}".`);
        this.name = 'JogadorNaoEncontradoError';
    }
}
exports.JogadorNaoEncontradoError = JogadorNaoEncontradoError;
class JogadorDerrotadoError extends ArenaError {
    constructor(mensagem) {
        super(mensagem);
        this.name = 'JogadorDerrotadoError';
    }
}
exports.JogadorDerrotadoError = JogadorDerrotadoError;
class EnergiaInsuficienteError extends ArenaError {
    constructor(nome, custo, atual) {
        super(`${nome} precisa de ${custo} de energia, mas tem apenas ${atual}.`);
        this.name = 'EnergiaInsuficienteError';
    }
}
exports.EnergiaInsuficienteError = EnergiaInsuficienteError;
class BatalhaInvalidaError extends ArenaError {
    constructor(mensagem) {
        super(mensagem);
        this.name = 'BatalhaInvalidaError';
    }
}
exports.BatalhaInvalidaError = BatalhaInvalidaError;
class DadosInvalidosError extends ArenaError {
    constructor(mensagem) {
        super(mensagem);
        this.name = 'DadosInvalidosError';
    }
}
exports.DadosInvalidosError = DadosInvalidosError;

};
defs["dominio/Estrategia"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Defensiva = exports.Equilibrada = exports.Agressiva = exports.Estrategia = void 0;
const Aleatorio_1 = require("./Aleatorio");
class Estrategia {
    podeUsarHabilidade(ator, ctx) {
        return ator.planejarHabilidade(ctx) !== undefined;
    }
}
exports.Estrategia = Estrategia;
class Agressiva extends Estrategia {
    escolher(ator, ctx) {
        return this.podeUsarHabilidade(ator, ctx) ? 'habilidade' : 'atacar';
    }
}
exports.Agressiva = Agressiva;
class Equilibrada extends Estrategia {
    escolher(ator, ctx) {
        if (ator.vida < ator.vidaMax * 0.3 && Aleatorio_1.Aleatorio.chance(0.35)) {
            return 'defender';
        }
        if (this.podeUsarHabilidade(ator, ctx) && Aleatorio_1.Aleatorio.chance(0.55)) {
            return 'habilidade';
        }
        return 'atacar';
    }
}
exports.Equilibrada = Equilibrada;
class Defensiva extends Estrategia {
    escolher(ator, ctx) {
        if (ator.vida < ator.vidaMax * 0.5 && Aleatorio_1.Aleatorio.chance(0.5)) {
            return 'defender';
        }
        return this.podeUsarHabilidade(ator, ctx) ? 'habilidade' : 'atacar';
    }
}
exports.Defensiva = Defensiva;

};
defs["dominio/Fabrica"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Fabrica = void 0;
const erros_1 = require("./erros");
const Arqueiro_1 = require("./personagens/Arqueiro");
const Bardo_1 = require("./personagens/Bardo");
const Berserker_1 = require("./personagens/Berserker");
const Bruxo_1 = require("./personagens/Bruxo");
const Curandeiro_1 = require("./personagens/Curandeiro");
const Druida_1 = require("./personagens/Druida");
const Guerreiro_1 = require("./personagens/Guerreiro");
const Ladino_1 = require("./personagens/Ladino");
const Mago_1 = require("./personagens/Mago");
const CLASSES = {
    Guerreiro: Guerreiro_1.Guerreiro,
    Mago: Mago_1.Mago,
    Arqueiro: Arqueiro_1.Arqueiro,
    Curandeiro: Curandeiro_1.Curandeiro,
    Bardo: Bardo_1.Bardo,
    Ladino: Ladino_1.Ladino,
    Berserker: Berserker_1.Berserker,
    Bruxo: Bruxo_1.Bruxo,
    Druida: Druida_1.Druida,
};
/** Factory: único lugar que conhece as classes concretas. */
class Fabrica {
    static tipos() {
        return Object.keys(CLASSES);
    }
    static criar(tipo, id, nome) {
        const Classe = CLASSES[tipo];
        if (!Classe) {
            throw new erros_1.DadosInvalidosError(`Tipo de personagem desconhecido: "${tipo}".`);
        }
        return new Classe(id, nome);
    }
}
exports.Fabrica = Fabrica;

};
defs["dominio/Habilidade"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

};
defs["dominio/Jogador"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Jogador = void 0;
const Aleatorio_1 = require("./Aleatorio");
const erros_1 = require("./erros");
const Estrategia_1 = require("./Estrategia");
class Jogador {
    constructor(id, nome, vida, energia, forca, defesa) {
        this._nome = '';
        this._defendendo = false;
        this._efeitos = [];
        /** Habilidades "únicas" já usadas na batalha atual. */
        this._usadas = new Set();
        this._nivel = 1;
        this._xp = 0;
        this._vitorias = 0;
        this._derrotas = 0;
        if (!id || !id.trim()) {
            throw new erros_1.DadosInvalidosError('O ID do personagem é obrigatório.');
        }
        this._id = id.trim();
        this.nome = nome;
        this._vidaMax = this._vida = vida;
        this._energiaMax = this._energia = energia;
        this._forca = forca;
        this._defesa = defesa;
    }
    get descricaoPassiva() {
        return '';
    }
    get nomeAtaque() {
        return 'Atacar';
    }
    // ---------- acesso (get/set) ----------
    get id() {
        return this._id;
    }
    get nome() {
        return this._nome;
    }
    set nome(valor) {
        const limpo = (valor ?? '').trim();
        if (limpo.length < 2 || limpo.length > 20) {
            throw new erros_1.DadosInvalidosError('O nome deve ter entre 2 e 20 caracteres.');
        }
        this._nome = limpo;
    }
    get vida() {
        return this._vida;
    }
    get vidaMax() {
        return this._vidaMax;
    }
    get energia() {
        return this._energia;
    }
    get energiaMax() {
        return this._energiaMax;
    }
    get forca() {
        return this._forca;
    }
    get defesa() {
        return this._defesa;
    }
    get nivel() {
        return this._nivel;
    }
    get xp() {
        return this._xp;
    }
    get vitorias() {
        return this._vitorias;
    }
    get derrotas() {
        return this._derrotas;
    }
    get defendendo() {
        return this._defendendo;
    }
    get efeitos() {
        return this._efeitos;
    }
    get vivo() {
        return this._vida > 0;
    }
    get forcaEfetiva() {
        return Math.max(0, this._forca + this._efeitos.reduce((t, e) => t + e.bonusForca(this), 0));
    }
    get defesaEfetiva() {
        return Math.max(0, this._defesa + this._efeitos.reduce((t, e) => t + e.bonusDefesa(this), 0));
    }
    get estrategiaPadrao() {
        return new Estrategia_1.Equilibrada();
    }
    // ---------- ações ----------
    exigirVivo() {
        if (!this.vivo) {
            throw new erros_1.JogadorDerrotadoError(`${this._nome} está derrotado e não pode agir.`);
        }
    }
    gastarEnergia(custo) {
        if (custo > this._energia) {
            throw new erros_1.EnergiaInsuficienteError(this._nome, custo, this._energia);
        }
        this._energia -= custo;
    }
    recuperarEnergia(valor) {
        this._energia = Math.min(this._energiaMax, this._energia + valor);
    }
    perderEnergia(valor) {
        const retirada = Math.min(this._energia, Math.max(0, valor));
        this._energia -= retirada;
        return retirada;
    }
    calcularDano(_alvo) {
        return { valor: this.forcaEfetiva + Aleatorio_1.Aleatorio.inteiro(1, 6), critico: false };
    }
    escolherAlvo(ctx) {
        const vivos = ctx.inimigos.filter((i) => i.vivo);
        if (vivos.length === 0) {
            throw new erros_1.JogadorDerrotadoError('Não há inimigos vivos para atacar.');
        }
        return vivos.reduce((a, b) => (b.vida < a.vida ? b : a));
    }
    atacar(alvo, ctx) {
        this.exigirVivo();
        if (!alvo.vivo) {
            throw new erros_1.JogadorDerrotadoError(`${alvo.nome} já foi derrotado.`);
        }
        const golpe = this.calcularDano(alvo);
        const bruto = ctx.cenario.ajustarDano(this, alvo, golpe.valor);
        const real = alvo.receberDano(bruto, this, ctx);
        if (real > 0) {
            ctx.registro.adicionar('dano', `${this.textoAtaque(alvo)}${golpe.critico ? ' (CRÍTICO!)' : ''} e causa ${real} de dano.`);
        }
        return real;
    }
    textoAtaque(alvo) {
        return `${this._nome} ataca ${alvo.nome}`;
    }
    usarHabilidade(ctx, alvo, escolha) {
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
            throw new erros_1.BatalhaInvalidaError(`${h.nome} só pode ser usada uma vez por batalha.`);
        }
        h.validar?.(this, ctx, alvoFinal, esc);
        this.gastarEnergia(h.custoDinamico ? h.custoDinamico(this, ctx, alvoFinal, esc) : h.custo);
        h.executar(this, ctx, alvoFinal, esc);
        if (h.unica) {
            this._usadas.add(h.id);
        }
    }
    buscarHabilidade(id) {
        const lista = this.habilidades;
        const h = id ? lista.find((x) => x.id === id) : lista[0];
        if (!h) {
            throw new erros_1.BatalhaInvalidaError(`${this._nome} não possui a habilidade "${id}".`);
        }
        return h;
    }
    planejarHabilidade(ctx) {
        const h = this.habilidades[0];
        return this._energia >= h.custo && (h.util ? h.util(this, ctx) : true) ? { escolha: { habilidade: h.id } } : undefined;
    }
    jaUsou(idHabilidade) {
        return this._usadas.has(idHabilidade);
    }
    registrarUso(idHabilidade) {
        this._usadas.add(idHabilidade);
    }
    comPassivaTemporaria(h, acao) {
        const passiva = h.passivaNecessaria?.();
        if (!passiva) {
            return acao();
        }
        this._efeitos.push(passiva);
        try {
            return acao();
        }
        finally {
            this._efeitos = this._efeitos.filter((e) => e !== passiva);
        }
    }
    defender(ctx) {
        this.exigirVivo();
        this._defendendo = true;
        this.recuperarEnergia(10);
        ctx.registro.adicionar('info', `${this._nome} assume postura defensiva (metade do dano até o próximo turno, +10 de energia).`);
    }
    receberDano(bruto, _origem, ctx, perfurante = false) {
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
    sofrerDanoDireto(valor, ctx) {
        this.perderVida(Math.max(0, valor), ctx);
    }
    perderVida(valor, ctx) {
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
    curar(valor) {
        if (!this.vivo) {
            throw new erros_1.JogadorDerrotadoError(`${this._nome} está derrotado e não pode ser curado.`);
        }
        const antes = this._vida;
        this._vida = Math.min(this._vidaMax, this._vida + Math.max(0, valor));
        return this._vida - antes;
    }
    golpeEspecial(alvo, bruto, ctx, rotulo, perfurante = false) {
        if (!alvo.vivo) {
            return 0;
        }
        const ajustado = ctx.cenario.ajustarDano(this, alvo, bruto);
        const real = alvo.receberDano(ajustado, this, ctx, perfurante);
        ctx.registro.adicionar('dano', `${this._nome} usa ${rotulo} em ${alvo.nome}: ${real} de dano.`);
        return real;
    }
    alvoOuPadrao(ctx, alvo) {
        if (alvo) {
            if (!alvo.vivo) {
                throw new erros_1.JogadorDerrotadoError(`${alvo.nome} já foi derrotado.`);
            }
            if (ctx.aliados.includes(alvo)) {
                throw new erros_1.BatalhaInvalidaError('Esta ação deve ter um inimigo como alvo.');
            }
            return alvo;
        }
        return this.escolherAlvo(ctx);
    }
    // ---------- ciclo de turno ----------
    adicionarEfeito(efeito, registro) {
        const existente = this._efeitos.find((e) => e.nome === efeito.nome);
        if (existente) {
            existente.mesclar(efeito);
        }
        else {
            this._efeitos.push(efeito);
        }
        registro.adicionar('efeito', efeito.descricaoAplicacao(this));
    }
    instalarPassiva(efeito) {
        this._efeitos.push(efeito);
    }
    efeitoDoTipo(Tipo) {
        return this._efeitos.find((e) => e instanceof Tipo);
    }
    iniciarTurno(ctx) {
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
    aoFimDoTurno(_ctx) {
        this._efeitos.forEach((e) => e.aoFimDoTurno(this));
    }
    restaurar() {
        this._vida = this._vidaMax;
        this._energia = this._energiaMax;
        this._defendendo = false;
        this._efeitos = this._efeitos.filter((e) => e.permanente);
        this._efeitos.forEach((e) => e.reiniciar());
        this._usadas.clear();
    }
    // ---------- evolução ----------
    subirNivel() {
        this._nivel++;
        this._vidaMax += 8;
        this._forca += 1;
    }
    ganharXp(quantidade) {
        this._xp += Math.max(0, quantidade);
        let niveis = 0;
        while (this._xp >= this._nivel * 50) {
            this._xp -= this._nivel * 50;
            this.subirNivel();
            niveis++;
        }
        return niveis;
    }
    registrarVitoria() {
        this._vitorias++;
    }
    registrarDerrota() {
        this._derrotas++;
    }
    escalar(fator) {
        this._vidaMax = Math.round(this._vidaMax * fator);
        this._vida = this._vidaMax;
        this._forca = Math.round(this._forca * fator);
        this._defesa = Math.round(this._defesa * fator);
    }
    // ---------- persistência ----------
    dados() {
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
    aplicarDados(d) {
        while (this._nivel < d.nivel) {
            this.subirNivel();
        }
        this._xp = d.xp;
        this._vitorias = d.vitorias;
        this._derrotas = d.derrotas;
        this.restaurar();
    }
}
exports.Jogador = Jogador;

};
defs["dominio/personagens/Arqueiro"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Arqueiro = void 0;
const Aleatorio_1 = require("../Aleatorio");
const Jogador_1 = require("../Jogador");
class Arqueiro extends Jogador_1.Jogador {
    constructor(id, nome) {
        super(id, nome, 90, 60, 11, 4);
    }
    get tipo() { return 'Arqueiro'; }
    get icone() { return '🏹'; }
    calcularDano(alvo) {
        const base = super.calcularDano(alvo);
        return Aleatorio_1.Aleatorio.chance(0.3) ? { valor: base.valor * 2, critico: true } : base;
    }
    get habilidades() {
        return [{
                id: 'chuva-de-flechas',
                nome: 'Chuva de Flechas',
                descricao: 'Atinge todos os inimigos. Ataques comuns têm 30% de chance de crítico (dano dobrado). Custa 25.',
                custo: 25,
                alvo: 'nenhum',
                executar: (ator, ctx) => {
                    const alvos = ctx.inimigos.filter((i) => i.vivo);
                    ctx.registro.adicionar('info', `${ator.nome} dispara uma chuva de flechas!`);
                    alvos.forEach((a) => ator.golpeEspecial(a, ator.forcaEfetiva + Aleatorio_1.Aleatorio.inteiro(1, 6), ctx, 'Chuva de Flechas'));
                },
            }];
    }
}
exports.Arqueiro = Arqueiro;

};
defs["dominio/personagens/Bardo"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Bardo = void 0;
const Efeito_1 = require("../Efeito");
const Jogador_1 = require("../Jogador");
const ENERGIA_POR_RODADA = 5;
const BONUS_FORCA = 5;
const BONUS_DEFESA = 4;
class Bardo extends Jogador_1.Jogador {
    constructor(id, nome) {
        super(id, nome, 105, 80, 10, 6);
    }
    get tipo() { return 'Bardo'; }
    get icone() { return '🎵'; }
    get descricaoPassiva() {
        return `Melodia Constante: a cada rodada, todos os aliados vivos (ele incluído) recuperam ${ENERGIA_POR_RODADA} de energia.`;
    }
    iniciarTurno(ctx) {
        const podeAgir = super.iniciarTurno(ctx);
        if (this.vivo) {
            let total = 0;
            ctx.aliados.filter((a) => a.vivo).forEach((a) => {
                const antes = a.energia;
                a.recuperarEnergia(ENERGIA_POR_RODADA);
                total += a.energia - antes;
            });
            if (total > 0) {
                ctx.registro.adicionar('info', `${this.nome} toca uma melodia e o grupo recupera energia.`);
            }
        }
        return podeAgir;
    }
    get habilidades() {
        return [{
                id: 'hino-de-guerra',
                nome: 'Hino de Guerra',
                descricao: `Todos os aliados ganham +${BONUS_FORCA} de força e +${BONUS_DEFESA} de defesa por 2 turnos. Custa 30.`,
                custo: 30,
                alvo: 'nenhum',
                util: (_ator, ctx) => ctx.aliados.some((a) => a.vivo && !a.efeitoDoTipo(Efeito_1.Inspiracao)),
                executar: (ator, ctx) => {
                    ctx.registro.adicionar('info', `${ator.nome} entoa o Hino de Guerra!`);
                    ctx.aliados
                        .filter((a) => a.vivo)
                        .forEach((a) => a.adicionarEfeito(new Efeito_1.Inspiracao(BONUS_FORCA, BONUS_DEFESA, 2), ctx.registro));
                },
            }];
    }
}
exports.Bardo = Bardo;

};
defs["dominio/personagens/Berserker"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Berserker = exports.PassivaBerserker = exports.EstadoBerserker = void 0;
const Aleatorio_1 = require("../Aleatorio");
const Efeito_1 = require("../Efeito");
const erros_1 = require("../erros");
const Jogador_1 = require("../Jogador");
const COEF_PASSIVA = 1.0;
const REDUCAO_NO_ESTADO = 0.5;
const VIDA_MINIMA_ESTADO = 0.1;
const LIMITE_GOLPE_DEVASTADOR = 0.3;
const FRACAO_CONVERTIDA = 0.7;
const CUSTO_ESTADO = 25;
const CUSTO_FURIA = 15;
class EstadoBerserker extends Efeito_1.Efeito {
    constructor() {
        super('Estado Berserker', 2);
    }
    descricaoAplicacao(portador) {
        return `${portador.nome} entra em Estado Berserker!`;
    }
    get segundoTurno() {
        return this._turnos === 1;
    }
    aoReceberDano(portador, dano, ctx) {
        if (!this.ativo) {
            return dano;
        }
        if (this.segundoTurno && dano >= portador.vidaMax * LIMITE_GOLPE_DEVASTADOR) {
            this._turnos = 0;
            ctx.registro.adicionar('efeito', `O golpe devastador quebra o Estado Berserker de ${portador.nome}!`);
            return dano;
        }
        if (dano >= portador.vida) {
            ctx.registro.adicionar('efeito', `${portador.nome} resiste ao golpe fatal e fica com 1 de vida!`);
            return portador.vida - 1;
        }
        return dano;
    }
    efeitoDoTurno() { }
}
exports.EstadoBerserker = EstadoBerserker;
class PassivaBerserker extends Efeito_1.Efeito {
    constructor(permanente = true) {
        super('Sangue Fervente', permanente ? Infinity : 1);
        this._gasto = 0;
        this._turnosGasto = 0;
    }
    bonusForca(portador) {
        const perdida = 1 - portador.vida / portador.vidaMax;
        let bonus = Math.floor(portador.forca * COEF_PASSIVA * perdida);
        if (portador.efeitoDoTipo(EstadoBerserker)?.ativo) {
            bonus = Math.floor(bonus * REDUCAO_NO_ESTADO);
        }
        return Math.max(0, bonus - this._gasto);
    }
    previaConversao(portador) {
        return Math.floor(this.bonusForca(portador) * FRACAO_CONVERTIDA);
    }
    converter(portador) {
        const convertido = this.previaConversao(portador);
        this._gasto += convertido;
        this._turnosGasto = 2;
        return convertido;
    }
    aplicar(portador, ctx) {
        super.aplicar(portador, ctx);
        if (this._turnosGasto > 0 && --this._turnosGasto === 0) {
            this._gasto = 0;
        }
    }
    reiniciar() {
        this._gasto = 0;
        this._turnosGasto = 0;
    }
    efeitoDoTurno() { }
}
exports.PassivaBerserker = PassivaBerserker;
class Berserker extends Jogador_1.Jogador {
    constructor(id, nome) {
        super(id, nome, 130, 40, 12, 5);
        this.instalarPassiva(new PassivaBerserker(true));
    }
    get tipo() { return 'Berserker'; }
    get icone() { return '🪓'; }
    get descricaoPassiva() {
        return 'Sangue Fervente: ganha até +100% da força base conforme perde vida (pela metade durante o Estado Berserker).';
    }
    planejarHabilidade(ctx) {
        const razao = this.vida / this.vidaMax;
        const estado = this.buscarHabilidade('estado');
        const furia = this.buscarHabilidade('furia');
        if (razao <= 0.45 && this.energia >= CUSTO_ESTADO && this.podeUsar(estado, ctx)) {
            return { escolha: { habilidade: 'estado' } };
        }
        if (razao <= 0.6 && this.energia >= CUSTO_FURIA && this.podeUsar(furia, ctx)) {
            return { escolha: { habilidade: 'furia' } };
        }
        return undefined;
    }
    podeUsar(h, ctx) {
        if (h.unica && this.jaUsou(h.id)) {
            return false;
        }
        try {
            h.validar?.(this, ctx, undefined, {});
            return true;
        }
        catch {
            return false;
        }
    }
    get habilidades() {
        return [
            {
                id: 'estado',
                nome: 'Estado Berserker',
                descricao: `Exige pelo menos 10% da vida máxima. Por 2 turnos, golpes fatais deixam 1 de vida, mas um golpe de 30% ou mais da vida máxima no 2º turno quebra o estado. O bônus da passiva cai pela metade. Custa ${CUSTO_ESTADO}.`,
                custo: CUSTO_ESTADO,
                alvo: 'nenhum',
                validar: (ator) => {
                    if (ator.vida < ator.vidaMax * VIDA_MINIMA_ESTADO) {
                        throw new erros_1.BatalhaInvalidaError(`${ator.nome} precisa de pelo menos 10% da vida máxima para entrar em Estado Berserker.`);
                    }
                    if (ator.efeitoDoTipo(EstadoBerserker)?.ativo) {
                        throw new erros_1.BatalhaInvalidaError(`${ator.nome} já está em Estado Berserker.`);
                    }
                },
                executar: (ator, ctx) => {
                    ator.adicionarEfeito(new EstadoBerserker(), ctx.registro);
                },
            },
            {
                id: 'furia',
                nome: 'Fúria',
                descricao: `Converte ${FRACAO_CONVERTIDA * 100}% do bônus de ataque da passiva em cura (de 1,2 a 2 vezes o bônus convertido). Uma vez por batalha. Custa ${CUSTO_FURIA}.`,
                custo: CUSTO_FURIA,
                alvo: 'nenhum',
                unica: true,
                passivaNecessaria: () => new PassivaBerserker(false),
                validar: (ator) => {
                    const passiva = ator.efeitoDoTipo(PassivaBerserker);
                    if (!passiva || passiva.previaConversao(ator) < 1) {
                        throw new erros_1.BatalhaInvalidaError(`${ator.nome} ainda não acumulou bônus de ataque suficiente para a Fúria.`);
                    }
                },
                executar: (ator, ctx) => {
                    const passiva = ator.efeitoDoTipo(PassivaBerserker);
                    const convertido = passiva.converter(ator);
                    const multiplicador = 1.2 + 0.8 * Aleatorio_1.Aleatorio.proximo();
                    const curado = ator.curar(Math.round(convertido * multiplicador));
                    ctx.registro.adicionar('cura', `${ator.nome} converte ${convertido} de bônus de ataque em ${curado} de vida (Fúria).`);
                },
            },
        ];
    }
}
exports.Berserker = Berserker;

};
defs["dominio/personagens/Bruxo"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Bruxo = void 0;
const Aleatorio_1 = require("../Aleatorio");
const Efeito_1 = require("../Efeito");
const erros_1 = require("../erros");
const Jogador_1 = require("../Jogador");
const TAXA_MIMICO = 10;
const CUSTO_ARREBATAR = 25;
const ROUBO_ENERGIA = 25;
const FRACAO_FORCA = 0.3;
function resolverCopia(ator, ctx, alvo, escolha) {
    const inimigo = ator.alvoOuPadrao(ctx, alvo);
    const habilidade = inimigo.habilidades.find((h) => h.id === escolha.copiada);
    if (!habilidade) {
        throw new erros_1.BatalhaInvalidaError('Escolha uma habilidade do inimigo para copiar.');
    }
    if (habilidade.copiavel === false) {
        throw new erros_1.BatalhaInvalidaError(`${habilidade.nome} não pode ser copiada.`);
    }
    let alvoCopia;
    if (habilidade.alvo === 'inimigo') {
        alvoCopia = inimigo;
    }
    else if (habilidade.alvo === 'aliado') {
        alvoCopia = ctx.aliados
            .filter((a) => a.vivo)
            .reduce((a, b) => (b.vida / b.vidaMax < a.vida / a.vidaMax ? b : a));
    }
    return { inimigo, habilidade, alvoCopia };
}
function copiaveis(inimigo) {
    return inimigo.habilidades.filter((h) => h.copiavel !== false);
}
const OPCAO_RECURSO = {
    chave: 'recurso',
    rotulo: 'Roubar',
    valores: [
        { valor: 'vida', rotulo: 'Vida' },
        { valor: 'forca', rotulo: 'Força de ataque' },
        { valor: 'energia', rotulo: 'Energia' },
    ],
};
function exigirRecurso(escolha) {
    if (!escolha.recurso) {
        throw new erros_1.BatalhaInvalidaError('Escolha o que roubar: vida, força ou energia.');
    }
    return escolha.recurso;
}
class Bruxo extends Jogador_1.Jogador {
    constructor(id, nome) {
        super(id, nome, 85, 90, 8, 3);
    }
    get tipo() { return 'Bruxo'; }
    get icone() { return '🧙'; }
    get nomeAtaque() { return 'Ataque de Energia'; }
    get descricaoPassiva() {
        return 'Ataque de Energia: seu ataque comum é uma rajada de energia de dano moderado.';
    }
    textoAtaque(alvo) {
        return `${this.nome} dispara um Ataque de Energia em ${alvo.nome}`;
    }
    calcularDano(_alvo) {
        return { valor: this.forcaEfetiva + 1 + Aleatorio_1.Aleatorio.inteiro(1, 6), critico: false };
    }
    planejarHabilidade(ctx) {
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
            const recurso = alvo.forcaEfetiva >= 6 ? 'forca' : alvo.energia > 0 ? 'energia' : 'vida';
            return { alvo, escolha: { habilidade: 'arrebatar', recurso } };
        }
        return undefined;
    }
    melhorCopia(ctx, inimigos) {
        const forma = this.vida < this.vidaMax * 0.55 ? 'natural' : 'ofensiva';
        let melhor;
        for (const inimigo of [...inimigos].sort((a, b) => a.vida - b.vida)) {
            for (const h of copiaveis(inimigo)) {
                const escolha = { habilidade: 'mimico', copiada: h.id, forma };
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
                }
                catch {
                }
            }
        }
        return melhor?.plano;
    }
    get habilidades() {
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
                    let inimigo;
                    try {
                        inimigo = ator.alvoOuPadrao(ctx, alvo);
                    }
                    catch {
                        return [];
                    }
                    const lista = copiaveis(inimigo);
                    const opcoes = [{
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
                        throw new erros_1.BatalhaInvalidaError(`${habilidade.nome} só pode ser usada uma vez por batalha.`);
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
                        throw new erros_1.BatalhaInvalidaError(`${inimigo.nome} não tem energia para ser roubada.`);
                    }
                    if (recurso === 'forca' && inimigo.forcaEfetiva < 1) {
                        throw new erros_1.BatalhaInvalidaError(`${inimigo.nome} não tem força para ser roubada.`);
                    }
                },
                executar: (ator, ctx, alvo, escolha) => {
                    const inimigo = ator.alvoOuPadrao(ctx, alvo);
                    const recurso = exigirRecurso(escolha);
                    if (recurso === 'vida') {
                        const antes = inimigo.vida;
                        inimigo.sofrerDanoDireto(10 + ator.forcaEfetiva + Aleatorio_1.Aleatorio.inteiro(1, 6), ctx);
                        const roubado = antes - inimigo.vida;
                        ctx.registro.adicionar('dano', `${ator.nome} arrebata ${roubado} de vida de ${inimigo.nome}.`);
                        const curado = ator.curar(roubado);
                        if (curado > 0) {
                            ctx.registro.adicionar('cura', `${ator.nome} recupera ${curado} de vida.`);
                        }
                    }
                    else if (recurso === 'forca') {
                        const drenado = Math.max(1, Math.min(inimigo.forcaEfetiva, Math.floor(inimigo.forcaEfetiva * FRACAO_FORCA)));
                        const ganho = Math.round(drenado * (1 + Aleatorio_1.Aleatorio.proximo()));
                        inimigo.adicionarEfeito(new Efeito_1.ForcaAlterada('Força Drenada', -drenado, 2), ctx.registro);
                        ator.adicionarEfeito(new Efeito_1.ForcaAlterada('Força Roubada', ganho, 2), ctx.registro);
                    }
                    else {
                        const roubada = inimigo.perderEnergia(ROUBO_ENERGIA);
                        ator.recuperarEnergia(roubada);
                        ctx.registro.adicionar('efeito', `${ator.nome} arrebata ${roubada} de energia de ${inimigo.nome}.`);
                    }
                },
            },
        ];
    }
}
exports.Bruxo = Bruxo;

};
defs["dominio/personagens/Curandeiro"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Curandeiro = void 0;
const Aleatorio_1 = require("../Aleatorio");
const erros_1 = require("../erros");
const Jogador_1 = require("../Jogador");
function alvoDeCura(ctx, alvo) {
    if (alvo) {
        if (!ctx.aliados.includes(alvo)) {
            throw new erros_1.BatalhaInvalidaError('A Cura Divina só pode ser usada em aliados.');
        }
        if (!alvo.vivo) {
            throw new erros_1.JogadorDerrotadoError(`${alvo.nome} está derrotado e não pode ser curado.`);
        }
        return alvo;
    }
    return ctx.aliados
        .filter((a) => a.vivo)
        .reduce((a, b) => (b.vida / b.vidaMax < a.vida / a.vidaMax ? b : a));
}
class Curandeiro extends Jogador_1.Jogador {
    constructor(id, nome) {
        super(id, nome, 85, 100, 5, 4);
    }
    get tipo() { return 'Curandeiro'; }
    get icone() { return '✨'; }
    get habilidades() {
        return [{
                id: 'cura-divina',
                nome: 'Cura Divina',
                descricao: 'Recupera 30 + 1d10 de vida de um aliado (o mais ferido, se nenhum for escolhido). Custa 25.',
                custo: 25,
                alvo: 'aliado',
                util: (_ator, ctx) => ctx.aliados.some((a) => a.vivo && a.vida < a.vidaMax * 0.7),
                validar: (_ator, ctx, alvo) => { alvoDeCura(ctx, alvo); },
                executar: (ator, ctx, alvo) => {
                    const destino = alvoDeCura(ctx, alvo);
                    const curado = destino.curar(30 + Aleatorio_1.Aleatorio.inteiro(1, 10));
                    ctx.registro.adicionar('cura', `${ator.nome} cura ${destino.nome} em ${curado} de vida.`);
                },
            }];
    }
}
exports.Curandeiro = Curandeiro;

};
defs["dominio/personagens/Druida"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Druida = exports.AfinidadeNatural = void 0;
const Aleatorio_1 = require("../Aleatorio");
const Efeito_1 = require("../Efeito");
const erros_1 = require("../erros");
const Jogador_1 = require("../Jogador");
const CURA_NATURAL = 6;
const MAX_ACUMULOS = 3;
const BONUS_POR_ACUMULO = 2;
const BONUS_EXTRA = 3;
const OPCAO_FORMA = {
    chave: 'forma',
    rotulo: 'Forma',
    valores: [
        { valor: 'ofensiva', rotulo: 'Ofensiva (+dano, acumula)' },
        { valor: 'natural', rotulo: `Natural (cura ${CURA_NATURAL})` },
    ],
};
class AfinidadeNatural extends Efeito_1.Efeito {
    constructor(permanente = true) {
        super('Afinidade Natural', permanente ? Infinity : 1);
        this._acumulos = 0;
        this._ofensivaNoTurno = false;
    }
    get acumulos() {
        return this._acumulos;
    }
    aplicarForma(forma, portador, ctx) {
        if (forma === 'natural') {
            this._acumulos = 0;
            const curado = portador.curar(CURA_NATURAL);
            if (curado > 0) {
                ctx.registro.adicionar('cura', `${portador.nome} assume a Forma Natural e recupera ${curado} de vida.`);
            }
            return 0;
        }
        this._acumulos = Math.min(MAX_ACUMULOS, this._acumulos + 1);
        this._ofensivaNoTurno = true;
        const bonus = BONUS_POR_ACUMULO * this._acumulos + (this._acumulos >= MAX_ACUMULOS ? BONUS_EXTRA : 0);
        ctx.registro.adicionar('info', `${portador.nome} assume a Forma Ofensiva (${this._acumulos}/${MAX_ACUMULOS}): +${bonus} de dano.`);
        return bonus;
    }
    aoFimDoTurno() {
        if (!this._ofensivaNoTurno) {
            this._acumulos = 0;
        }
        this._ofensivaNoTurno = false;
    }
    reiniciar() {
        this._acumulos = 0;
        this._ofensivaNoTurno = false;
    }
    efeitoDoTurno() { }
}
exports.AfinidadeNatural = AfinidadeNatural;
function exigirForma(escolha) {
    if (escolha.forma !== 'ofensiva' && escolha.forma !== 'natural') {
        throw new erros_1.BatalhaInvalidaError('Escolha uma forma (Ofensiva ou Natural) antes de usar a habilidade.');
    }
    return escolha.forma;
}
function aplicarForma(ator, ctx, escolha) {
    const afinidade = ator.efeitoDoTipo(AfinidadeNatural);
    return afinidade.aplicarForma(exigirForma(escolha), ator, ctx);
}
class Druida extends Jogador_1.Jogador {
    constructor(id, nome) {
        super(id, nome, 100, 70, 9, 5);
        this.instalarPassiva(new AfinidadeNatural(true));
    }
    get tipo() { return 'Druida'; }
    get icone() { return '🌿'; }
    get descricaoPassiva() {
        return `Afinidade Natural: antes de usar uma habilidade, escolha a forma. Ofensiva: +${BONUS_POR_ACUMULO} de dano por acúmulo em turnos seguidos (máx. ${MAX_ACUMULOS}; no máximo, +${BONUS_EXTRA} extra). Natural: recupera ${CURA_NATURAL} de vida.`;
    }
    planejarHabilidade(ctx) {
        const forma = this.vida < this.vidaMax * 0.55 ? 'natural' : 'ofensiva';
        const livres = ctx.inimigos.filter((i) => i.vivo && !i.efeitoDoTipo(Efeito_1.Enraizamento));
        if (this.energia >= 45 && livres.length > 0) {
            const maisForte = livres.reduce((a, b) => (b.forcaEfetiva > a.forcaEfetiva ? b : a));
            return { alvo: maisForte, escolha: { habilidade: 'raizes', forma } };
        }
        if (this.energia >= 15) {
            return { escolha: { habilidade: 'espinhos', forma } };
        }
        return undefined;
    }
    get habilidades() {
        return [
            {
                id: 'raizes',
                nome: 'Raízes',
                descricao: 'Prende o inimigo (ele não age por 1 turno) e causa dano baixo. Recebe o bônus da Forma Ofensiva. Custa 30.',
                custo: 30,
                alvo: 'inimigo',
                usaForma: true,
                passivaNecessaria: () => new AfinidadeNatural(false),
                opcoes: () => [OPCAO_FORMA],
                validar: (ator, ctx, alvo, escolha) => {
                    ator.alvoOuPadrao(ctx, alvo);
                    exigirForma(escolha);
                },
                executar: (ator, ctx, alvo, escolha) => {
                    const inimigo = ator.alvoOuPadrao(ctx, alvo);
                    const bonus = aplicarForma(ator, ctx, escolha);
                    const dano = Math.floor(ator.forcaEfetiva / 2) + Aleatorio_1.Aleatorio.inteiro(1, 4) + 2 + bonus;
                    ator.golpeEspecial(inimigo, dano, ctx, 'Raízes');
                    if (inimigo.vivo) {
                        inimigo.adicionarEfeito(new Efeito_1.Enraizamento(1), ctx.registro);
                    }
                },
            },
            {
                id: 'espinhos',
                nome: 'Espinhos',
                descricao: 'Dano moderado. Recebe o bônus da Forma Ofensiva. Custa 15.',
                custo: 15,
                alvo: 'inimigo',
                usaForma: true,
                passivaNecessaria: () => new AfinidadeNatural(false),
                opcoes: () => [OPCAO_FORMA],
                validar: (ator, ctx, alvo, escolha) => {
                    ator.alvoOuPadrao(ctx, alvo);
                    exigirForma(escolha);
                },
                executar: (ator, ctx, alvo, escolha) => {
                    const inimigo = ator.alvoOuPadrao(ctx, alvo);
                    const bonus = aplicarForma(ator, ctx, escolha);
                    ator.golpeEspecial(inimigo, ator.forcaEfetiva + Aleatorio_1.Aleatorio.inteiro(1, 6) + 5 + bonus, ctx, 'Espinhos');
                },
            },
        ];
    }
}
exports.Druida = Druida;

};
defs["dominio/personagens/Guerreiro"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Guerreiro = void 0;
const Aleatorio_1 = require("../Aleatorio");
const Jogador_1 = require("../Jogador");
class Guerreiro extends Jogador_1.Jogador {
    constructor(id, nome) {
        super(id, nome, 120, 50, 14, 8);
    }
    get tipo() { return 'Guerreiro'; }
    get icone() { return '🛡️'; }
    get habilidades() {
        return [{
                id: 'golpe-poderoso',
                nome: 'Golpe Poderoso',
                descricao: 'Ataque com 180% da força. Custa 20 de energia.',
                custo: 20,
                alvo: 'inimigo',
                executar: (ator, ctx, alvo) => {
                    const inimigo = ator.alvoOuPadrao(ctx, alvo);
                    ator.golpeEspecial(inimigo, Math.floor((ator.forcaEfetiva + Aleatorio_1.Aleatorio.inteiro(1, 6)) * 1.8), ctx, 'Golpe Poderoso');
                },
            }];
    }
}
exports.Guerreiro = Guerreiro;

};
defs["dominio/personagens/Ladino"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Ladino = exports.PassivaEncadeada = void 0;
exports.chanceSangramento = chanceSangramento;
const Aleatorio_1 = require("../Aleatorio");
const Efeito_1 = require("../Efeito");
const Jogador_1 = require("../Jogador");
const BONUS_POR_GOLPE = 0.08;
const MAX_GOLPES = 4;
const BONUS_FURTIVO = 0.15;
const MULT_FURTIVO = 1.4;
function chanceSangramento(dano) {
    return Math.min(0.8, Math.max(0, dano) / 50);
}
class PassivaEncadeada extends Efeito_1.Efeito {
    constructor(permanente = true) {
        super('Golpes Encadeados', permanente ? Infinity : 1);
        this._cadeia = 0;
        this._atacou = false;
    }
    bonusPara(alvo) {
        return this._alvo === alvo ? Math.min(this._cadeia, MAX_GOLPES) * BONUS_POR_GOLPE : 0;
    }
    registrar(alvo) {
        this._cadeia = this._alvo === alvo ? this._cadeia + 1 : 1;
        this._alvo = alvo;
        this._atacou = true;
    }
    aoFimDoTurno() {
        if (!this._atacou) {
            this.reiniciar();
        }
        this._atacou = false;
    }
    reiniciar() {
        this._alvo = undefined;
        this._cadeia = 0;
        this._atacou = false;
    }
    efeitoDoTurno() { }
}
exports.PassivaEncadeada = PassivaEncadeada;
class Ladino extends Jogador_1.Jogador {
    constructor(id, nome) {
        super(id, nome, 85, 60, 11, 4);
        this._passiva = new PassivaEncadeada(true);
        this.instalarPassiva(this._passiva);
    }
    get tipo() { return 'Ladino'; }
    get icone() { return '🗡️'; }
    get descricaoPassiva() {
        return `Golpes Encadeados: cada ataque seguido no mesmo alvo causa +${BONUS_POR_GOLPE * 100}% de dano (até +${BONUS_POR_GOLPE * MAX_GOLPES * 100}%). Passar o turno sem atacar quebra a sequência.`;
    }
    calcularDano(alvo) {
        const base = super.calcularDano(alvo);
        const bonus = alvo ? this._passiva.bonusPara(alvo) : 0;
        return { valor: Math.round(base.valor * (1 + bonus)), critico: false };
    }
    atacar(alvo, ctx) {
        const dano = super.atacar(alvo, ctx);
        this._passiva.registrar(alvo);
        return dano;
    }
    get habilidades() {
        return [{
                id: 'ataque-furtivo',
                nome: 'Ataque Furtivo',
                descricao: `Golpe de ${MULT_FURTIVO * 100}% da força com +${BONUS_FURTIVO * 100}% de bônus, somado ao bônus da passiva. A chance de sangramento cresce com o dano causado. Custa 25.`,
                custo: 25,
                alvo: 'inimigo',
                passivaNecessaria: () => new PassivaEncadeada(false),
                validar: (ator, ctx, alvo) => { ator.alvoOuPadrao(ctx, alvo); },
                executar: (ator, ctx, alvo) => {
                    const inimigo = ator.alvoOuPadrao(ctx, alvo);
                    const passiva = ator.efeitoDoTipo(PassivaEncadeada);
                    const bonusPassiva = passiva ? passiva.bonusPara(inimigo) : 0;
                    const bruto = Math.floor((ator.forcaEfetiva + Aleatorio_1.Aleatorio.inteiro(1, 6)) * MULT_FURTIVO * (1 + BONUS_FURTIVO + bonusPassiva));
                    const dano = ator.golpeEspecial(inimigo, bruto, ctx, 'Ataque Furtivo');
                    passiva?.registrar(inimigo);
                    if (inimigo.vivo && dano > 0 && Aleatorio_1.Aleatorio.chance(chanceSangramento(dano))) {
                        inimigo.adicionarEfeito(new Efeito_1.Sangramento(3, 4), ctx.registro);
                    }
                },
            }];
    }
}
exports.Ladino = Ladino;

};
defs["dominio/personagens/Mago"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Mago = void 0;
const Aleatorio_1 = require("../Aleatorio");
const Efeito_1 = require("../Efeito");
const Jogador_1 = require("../Jogador");
class Mago extends Jogador_1.Jogador {
    constructor(id, nome) {
        super(id, nome, 80, 100, 6, 3);
    }
    get tipo() { return 'Mago'; }
    get icone() { return '🔮'; }
    atacar(alvo, ctx) {
        const dano = super.atacar(alvo, ctx);
        this.recuperarEnergia(5);
        return dano;
    }
    get habilidades() {
        return [{
                id: 'bola-de-fogo',
                nome: 'Bola de Fogo',
                descricao: 'Dano mágico alto e 50% de chance de queimar o alvo. Custa 30 de energia.',
                custo: 30,
                alvo: 'inimigo',
                executar: (ator, ctx, alvo) => {
                    const inimigo = ator.alvoOuPadrao(ctx, alvo);
                    ator.golpeEspecial(inimigo, 18 + ator.forca + Aleatorio_1.Aleatorio.inteiro(1, 8), ctx, 'Bola de Fogo');
                    if (inimigo.vivo && Aleatorio_1.Aleatorio.chance(0.5)) {
                        inimigo.adicionarEfeito(new Efeito_1.Queimadura(2), ctx.registro);
                    }
                },
            }];
    }
}
exports.Mago = Mago;

};
defs["dominio/Registro"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Registro = void 0;
class Registro {
    constructor() {
        this._eventos = [];
    }
    adicionar(tipo, texto) {
        this._eventos.push({ tipo, texto });
    }
    get eventos() {
        return this._eventos;
    }
    get total() {
        return this._eventos.length;
    }
}
exports.Registro = Registro;

};
defs["dominio/Repositorio"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RepositorioLocalStorage = exports.RepositorioMemoria = void 0;
class RepositorioMemoria {
    constructor() {
        this._dados = [];
    }
    carregar() {
        return this._dados.map((d) => ({ ...d }));
    }
    salvar(dados) {
        this._dados = dados.map((d) => ({ ...d }));
    }
}
exports.RepositorioMemoria = RepositorioMemoria;
class RepositorioLocalStorage {
    constructor(_chave = 'legends-of-strife') {
        this._chave = _chave;
    }
    carregar() {
        try {
            const bruto = localStorage.getItem(this._chave) ?? localStorage.getItem(RepositorioLocalStorage.CHAVE_ANTIGA);
            const lista = bruto ? JSON.parse(bruto) : [];
            return Array.isArray(lista) ? lista : [];
        }
        catch {
            return [];
        }
    }
    salvar(dados) {
        try {
            localStorage.setItem(this._chave, JSON.stringify(dados));
        }
        catch {
            /* armazenamento indisponível: o jogo segue sem persistir */
        }
    }
}
exports.RepositorioLocalStorage = RepositorioLocalStorage;
RepositorioLocalStorage.CHAVE_ANTIGA = 'arena-de-batalha-2';

};
defs["ui/main"]=function(module,exports,require){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const Arena_1 = require("../dominio/Arena");
const Cenario_1 = require("../dominio/Cenario");
const erros_1 = require("../dominio/erros");
const Fabrica_1 = require("../dominio/Fabrica");
const Repositorio_1 = require("../dominio/Repositorio");
const Sobrevivencia_1 = require("../dominio/batalhas/Sobrevivencia");
const arena = new Arena_1.Arena(new Repositorio_1.RepositorioLocalStorage());
arena.carregar();
// ---------- imagens ----------
const IMAGEM_CLASSE = {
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
function imagemDe(tipo) {
    return IMAGEM_CLASSE[tipo] ?? '';
}
function miniatura(tipo) {
    const src = imagemDe(tipo);
    return src ? `<img class="miniatura" src="${src}" alt="">` : '';
}
function definirFundo(cenarioId) {
    if (cenarioId) {
        document.body.dataset.cenario = cenarioId;
    }
    else {
        delete document.body.dataset.cenario;
    }
}
let batalha;
let alvoEscolhido;
function $(id) {
    const el = document.getElementById(id);
    if (!el) {
        throw new Error(`Elemento #${id} não encontrado`);
    }
    return el;
}
function escapar(texto) {
    return texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
let temporizadorAviso = 0;
function avisar(mensagem) {
    const caixa = $('aviso');
    caixa.textContent = mensagem;
    caixa.hidden = false;
    window.clearTimeout(temporizadorAviso);
    temporizadorAviso = window.setTimeout(() => { caixa.hidden = true; }, 5000);
}
function proteger(acao) {
    try {
        acao();
    }
    catch (e) {
        if (e instanceof erros_1.ArenaError) {
            avisar(e.message);
        }
        else {
            avisar('Ocorreu um erro inesperado. Veja o console.');
            console.error(e);
        }
    }
    if (batalha) {
        desenharBatalha();
    }
}
// ---------- abas ----------
function mostrarAba(nome) {
    $('aba-personagens').hidden = nome !== 'personagens';
    $('aba-batalha').hidden = nome !== 'batalha';
    document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === nome));
    if (nome === 'batalha') {
        desenharSelecao();
    }
    // fundo do cenário só enquanto houver luta na aba Batalha; senão volta ao inicial
    definirFundo(nome === 'batalha' && batalha ? batalha.cenario.id : undefined);
}
// ---------- personagens ----------
function modeloExemplo(tipo) {
    return Fabrica_1.Fabrica.criar(tipo, 'exemplo', 'Exemplo');
}
function cartaJogador(j, extra = '') {
    const pv = Math.round((j.vida / j.vidaMax) * 100);
    const pe = Math.round((j.energia / j.energiaMax) * 100);
    const efeitos = j.efeitos.filter((e) => !e.permanente).map((e) => `${e.nome} (${e.turnos})`).join(', ');
    return `${miniatura(j.tipo)}<h4>${j.icone} ${escapar(j.nome)}</h4>
    <small>${escapar(j.tipo)} · nível ${j.nivel}${j.defendendo ? ' · 🛡 defendendo' : ''}</small>
    <div class="rotulo">Vida ${j.vida}/${j.vidaMax}</div><div class="barra vida"><i style="width:${pv}%"></i></div>
    <div class="rotulo">Energia ${j.energia}/${j.energiaMax}</div><div class="barra energia"><i style="width:${pe}%"></i></div>
    ${efeitos ? `<div class="efeitos">${escapar(efeitos)}</div>` : ''}${extra}`;
}
function descricaoClasse(j) {
    const passiva = j.descricaoPassiva ? `<p class="dica"><b>Passiva:</b> ${escapar(j.descricaoPassiva)}</p>` : '';
    const habilidades = j.habilidades.map((h) => `<p class="dica"><b>${escapar(h.nome)}:</b> ${escapar(h.descricao)}</p>`).join('');
    return passiva + habilidades;
}
function desenharPersonagens() {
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
function marcados(containerId) {
    return Array.from($(containerId).querySelectorAll('input:checked')).map((i) => i.value);
}
function desenharSelecao() {
    const modo = $('bat-modo').value;
    const usaInimigos = modo === 'duelo' || modo === 'equipes';
    $('bloco-inimigos').hidden = !usaInimigos;
    const preencher = (id, nome) => {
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
        if (arena.listar().length === 0) {
            alvo.innerHTML = '<p class="vazio">Cadastre personagens primeiro.</p>';
        }
    };
    preencher('bat-aliados', 'aliado');
    preencher('bat-inimigos', 'inimigo');
    $('bat-cenario-desc').textContent = Cenario_1.CENARIOS.find((c) => c.id === $('bat-cenario').value)?.descricao ?? '';
}
function iniciarBatalha() {
    const modo = $('bat-modo').value;
    const nova = arena.montarBatalha(modo, marcados('bat-aliados'), marcados('bat-inimigos'), $('bat-cenario').value);
    nova.iniciar();
    nova.avancar();
    batalha = nova;
    alvoEscolhido = undefined;
    definirFundo(nova.cenario.id);
    $('palco').hidden = false;
}
// ---------- palco ----------
function desenharBatalha() {
    const b = batalha;
    if (!b) {
        return;
    }
    const atual = b.atorAtual;
    // Perfil fixo no canto: retrato de quem age agora; some quando a luta acaba
    const perfilSrc = atual ? imagemDe(atual.tipo) : '';
    $('perfil').hidden = b.encerrada || !atual;
    $('perfil-img').hidden = !perfilSrc;
    if (atual) {
        if (perfilSrc) {
            $('perfil-img').src = perfilSrc;
        }
        $('perfil-nome').textContent = `${atual.icone} ${atual.nome}`;
        $('perfil-tipo').textContent = atual.tipo;
    }
    const modoExtra = b instanceof Sobrevivencia_1.Sobrevivencia ? ` · onda ${b.onda}/${Sobrevivencia_1.Sobrevivencia.ONDAS}` : '';
    $('info-batalha').innerHTML = `<b>${escapar(b.modo)}</b> em ${escapar(b.cenario.nome)} · rodada ${b.rodada}${modoExtra}`;
    const desenharLado = (id, lista, clicavel) => {
        const alvo = $(id);
        alvo.innerHTML = '';
        lista.forEach((j) => {
            const div = document.createElement('div');
            div.className = `carta${j.vivo ? '' : ' morto'}${j === atual ? ' atual' : ''}${j === alvoEscolhido ? ' alvo' : ''}`;
            div.innerHTML = cartaJogador(j);
            if (clicavel) {
                div.addEventListener('click', () => { alvoEscolhido = j; desenharBatalha(); });
            }
            alvo.appendChild(div);
        });
    };
    desenharLado('campo-aliados', b.aliados, true);
    desenharLado('campo-inimigos', b.inimigos, true);
    const vezHumana = b.aguardandoJogador && !!atual;
    $('vez').textContent = b.encerrada
        ? (b.resultado?.vencedor === 'aliados' ? '🏆 Vitória!' : b.resultado?.vencedor === 'inimigos' ? '☠️ Derrota.' : 'Empate.')
        : vezHumana ? `Vez de ${atual?.nome}` : 'Aguardando...';
    ['btn-atacar', 'btn-habilidade', 'btn-defender'].forEach((id) => { $(id).disabled = !vezHumana; });
    $('btn-auto').disabled = b.encerrada;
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
const selecao = { valores: {} };
/** Alvo que a interface considera para as opções: o card clicado ou o alvo automático. */
function alvoParaOpcoes(b, ator) {
    if (alvoEscolhido && b.inimigos.includes(alvoEscolhido)) {
        return alvoEscolhido;
    }
    try {
        return b.contextoAtual ? ator.escolherAlvo(b.contextoAtual) : undefined;
    }
    catch {
        return undefined;
    }
}
function escolhaAtual() {
    return { habilidade: selecao.habilidade, ...selecao.valores };
}
function desenharControlesHabilidade(b, ator) {
    const bloco = $('bloco-habilidade');
    bloco.hidden = !ator;
    const ctx = b.contextoAtual;
    if (!ator || !ctx) {
        return;
    }
    if (selecao.ator !== ator) {
        selecao.ator = ator;
        selecao.habilidade = undefined;
        selecao.valores = {};
    }
    const lista = ator.habilidades;
    if (!lista.some((h) => h.id === selecao.habilidade)) {
        selecao.habilidade = lista[0].id;
        selecao.valores = {};
    }
    const h = lista.find((x) => x.id === selecao.habilidade) ?? lista[0];
    const sel = $('sel-habilidade');
    sel.innerHTML = '';
    lista.forEach((x) => sel.add(new Option(`${x.nome} (${x.custo}${x.custoVariavel ? '+' : ''})`, x.id)));
    sel.value = h.id;
    $('desc-habilidade').textContent = h.descricao;
    $('btn-habilidade').textContent = `Usar ${h.nome}`;
    const alvo = h.alvo === 'nenhum' ? undefined : alvoParaOpcoes(b, ator);
    let opcoes = h.opcoes?.(ator, ctx, alvo, escolhaAtual()) ?? [];
    for (let i = 0; i < 3; i++) {
        let mudou = false;
        const validas = new Set(opcoes.map((o) => o.chave));
        Object.keys(selecao.valores).forEach((k) => { if (!validas.has(k)) {
            delete selecao.valores[k];
            mudou = true;
        } });
        opcoes.forEach((o) => {
            if (!o.valores.some((v) => v.valor === selecao.valores[o.chave]) && o.valores.length > 0) {
                selecao.valores[o.chave] = o.valores[0].valor;
                mudou = true;
            }
        });
        if (!mudou) {
            break;
        }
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
function acaoHumana(acao) {
    if (!batalha) {
        return;
    }
    const alvo = alvoEscolhido;
    if (acao === 'habilidade') {
        const h = batalha.atorAtual?.buscarHabilidade(selecao.habilidade);
        batalha.executar('habilidade', h?.alvo === 'nenhum' ? undefined : alvo, escolhaAtual());
    }
    else {
        batalha.executar(acao, acao === 'defender' ? undefined : alvo);
    }
    alvoEscolhido = undefined;
    batalha.avancar();
    if (batalha.encerrada) {
        arena.salvar();
        desenharPersonagens();
    }
}
// ---------- eventos ----------
function iniciar() {
    const tipo = $('cad-tipo');
    Fabrica_1.Fabrica.tipos().forEach((t) => tipo.add(new Option(`${modeloExemplo(t).icone} ${t}`, t)));
    const mostrarDescricao = () => {
        const m = modeloExemplo(tipo.value);
        // retrato grande da classe escolhida no select
        const retrato = $('cad-imagem');
        const src = imagemDe(tipo.value);
        retrato.hidden = !src;
        if (src) {
            retrato.src = src;
        }
        $('cad-descricao').innerHTML = `<small>Vida ${m.vidaMax} · Energia ${m.energiaMax} · Força ${m.forca} · Defesa ${m.defesa}</small>${descricaoClasse(m)}`;
    };
    tipo.addEventListener('change', mostrarDescricao);
    mostrarDescricao();
    const modo = $('bat-modo');
    Arena_1.MODOS.forEach((m) => modo.add(new Option(m.nome, m.id)));
    const cenario = $('bat-cenario');
    Cenario_1.CENARIOS.forEach((c) => cenario.add(new Option(c.nome, c.id)));
    modo.addEventListener('change', desenharSelecao);
    cenario.addEventListener('change', desenharSelecao);
    document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => mostrarAba(b.dataset.aba ?? 'personagens')));
    $('form-cadastro').addEventListener('submit', (ev) => {
        ev.preventDefault();
        proteger(() => {
            arena.cadastrar(tipo.value, $('cad-id').value, $('cad-nome').value);
            $('cad-id').value = '';
            $('cad-nome').value = '';
            desenharPersonagens();
        });
    });
    $('lista').addEventListener('click', (ev) => {
        const id = ev.target.dataset.remover;
        if (id) {
            proteger(() => { arena.remover(id); desenharPersonagens(); });
        }
    });
    $('form-batalha').addEventListener('submit', (ev) => { ev.preventDefault(); proteger(iniciarBatalha); });
    $('btn-atacar').addEventListener('click', () => proteger(() => acaoHumana('atacar')));
    $('sel-habilidade').addEventListener('change', (ev) => {
        selecao.habilidade = ev.target.value;
        selecao.valores = {};
        if (batalha) {
            desenharBatalha();
        }
    });
    $('btn-habilidade').addEventListener('click', () => proteger(() => acaoHumana('habilidade')));
    $('btn-defender').addEventListener('click', () => proteger(() => acaoHumana('defender')));
    $('btn-auto').addEventListener('click', () => proteger(() => {
        if (!batalha) {
            return;
        }
        batalha.simular();
        arena.salvar();
        desenharPersonagens();
    }));
    desenharPersonagens();
}
iniciar();

};
function resolver(de,pedido){
  var partes=de.split('/');partes.pop();
  pedido.split('/').forEach(function(p){
    if(p==='.'||p==='')return;
    if(p==='..')partes.pop();else partes.push(p);
  });
  return partes.join('/');
}
function carregar(id){
  if(cache[id])return cache[id].exports;
  if(!defs[id])throw new Error('Módulo não encontrado: '+id);
  var m=cache[id]={exports:{}};
  defs[id](m,m.exports,function(p){return carregar(resolver(id,p));});
  return m.exports;
}
carregar('ui/main');
})();
