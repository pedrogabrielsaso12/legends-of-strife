# Diagrama de classes — Legends of Strife

Renderiza automaticamente no GitHub (Mermaid).

```mermaid
classDiagram
  direction TB

  class Jogador {
    <<abstract>>
    -string _id
    -string _nome
    -number _vida
    -number _energia
    -number _forca
    -number _defesa
    -Efeito[] _efeitos
    +atacar(alvo, ctx) number
    +usarHabilidade(ctx, alvo) void
    +defender(ctx) void
    +receberDano(bruto, origem, ctx, perfurante) number
    +curar(valor) number
    +iniciarTurno(ctx) boolean
    +ganharXp(qtd) number
    +habilidades()* Habilidade[]
    +planejarHabilidade(ctx) PlanoHabilidade
  }
  Jogador <|-- Guerreiro
  Jogador <|-- Mago
  Jogador <|-- Arqueiro
  Jogador <|-- Curandeiro
  Jogador <|-- Bardo
  Jogador <|-- Ladino
  Jogador <|-- Berserker
  Jogador <|-- Bruxo
  Jogador <|-- Druida

  class Efeito {
    <<abstract>>
    +aplicar(portador, ctx) void
    #efeitoDoTurno(portador, ctx)* void
  }
  Efeito <|-- Queimadura
  Efeito <|-- Congelamento
  Efeito <|-- Enraizamento
  Efeito <|-- Sangramento
  Efeito <|-- Inspiracao
  Efeito <|-- ForcaAlterada
  Efeito <|-- PassivaBerserker
  Efeito <|-- EstadoBerserker
  Efeito <|-- PassivaEncadeada
  Efeito <|-- AfinidadeNatural
  Jogador "1" o-- "*" Efeito

  class Estrategia {
    <<abstract>>
    +escolher(ator, ctx)* Acao
  }
  Estrategia <|-- Agressiva
  Estrategia <|-- Equilibrada
  Estrategia <|-- Defensiva
  Jogador ..> Estrategia : estrategiaPadrao

  class Habilidade {
    <<interface>>
    +executar(ator, ctx, alvo, escolha) void
    +validar(ator, ctx, alvo, escolha) void
    +passivaNecessaria() Efeito
  }
  Jogador "1" o-- "*" Habilidade

  class Cenario {
    <<abstract>>
    +ajustarDano(origem, alvo, dano) number
    +aoIniciarRodada(participantes, registro) void
  }
  Cenario <|-- CenarioNeutro
  Cenario <|-- FlorestaSombria
  Cenario <|-- Fornalha
  Cenario <|-- GeleiraEterna

  class Batalha {
    <<abstract>>
    +iniciar() void
    +executar(acao, alvo) void
    +avancar() void
    +simular() Resultado
    #validar()* void
    #verificarFim() void
    #recompensar(resultado) void
  }
  Batalha <|-- Duelo
  Batalha <|-- Equipes
  Batalha <|-- Sobrevivencia
  Batalha "1" o-- "*" Jogador : aliados / inimigos
  Batalha --> Cenario
  Batalha --> Registro
  Batalha ..> Estrategia

  class Arena {
    +cadastrar(tipo, id, nome) Jogador
    +buscar(id) Jogador
    +remover(id) void
    +ranking() Jogador[]
    +montarBatalha(modo, aliados, inimigos, cenario) Batalha
    +salvar() void
    +carregar() void
  }
  Arena "1" o-- "*" Jogador
  Arena ..> Fabrica
  Arena --> Repositorio

  class Fabrica {
    +criar(tipo, id, nome)$ Jogador
  }
  Fabrica ..> Jogador

  class Repositorio {
    <<interface>>
    +carregar() DadosJogador[]
    +salvar(dados) void
  }
  Repositorio <|.. RepositorioMemoria
  Repositorio <|.. RepositorioLocalStorage

  class ArenaError {
    <<exceção>>
  }
  ArenaError <|-- JogadorDuplicadoError
  ArenaError <|-- JogadorNaoEncontradoError
  ArenaError <|-- JogadorDerrotadoError
  ArenaError <|-- EnergiaInsuficienteError
  ArenaError <|-- BatalhaInvalidaError
  ArenaError <|-- DadosInvalidosError
```

## Padrões usados

| Padrão | Onde | Para quê |
|---|---|---|
| Template Method | `Batalha`, `Efeito` | Fluxo fixo do turno; cada modo/efeito preenche só o que muda |
| Strategy | `Estrategia` | Comportamento automático dos inimigos, trocável |
| Factory | `Fabrica` | Único ponto que conhece as classes concretas |
| Repository (DIP) | `Repositorio` | A `Arena` não depende de `localStorage` |
| Injeção de aleatoriedade | `Aleatorio` | Testes determinísticos |
