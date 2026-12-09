# Legends of Strife

Jogo de batalha por turnos feito em **TypeScript**, com interface web em **HTML e CSS**.
Projeto da disciplina de Programação Orientada a Objetos, IFPI.

---

## Identificação

* **Jogo:** Legends of Strife
* **Integrante:** Pedro Gabriel Sambraz Soares
* **GitHub:** [@pedrogabrielsaso12](https://github.com/pedrogabrielsaso12)

---

## Descrição

Legends of Strife é um jogo de batalha por turnos no navegador. O jogador monta um time de heróis, escolhe o modo de batalha e o cenário e, a cada turno, decide se o personagem ataca, usa uma habilidade ou se defende. Os inimigos são controlados pelo computador, com estratégias diferentes: agressiva, equilibrada e defensiva.

Cada um dos nove heróis tem um papel próprio no grupo: há quem cause dano, quem cure, quem fortaleça os aliados e quem roube ou imite o poder dos inimigos. Passivas, habilidades, energia, defesa e efeitos de status se combinam no mesmo sistema de turnos, de modo que montar o time certo para cada cenário faz diferença.

Tecnicamente, o projeto aplica programação orientada a objetos: classes abstratas, herança, polimorfismo, encapsulamento com *getters* e *setters*, exceções próprias e padrões de projeto (Template Method, Strategy, Factory e Repository). As regras do jogo ficam em `src/dominio` e **não conhecem a interface**. A tela (`src/ui`) apenas chama a classe `Arena` e mostra o resultado.

---

## Funcionalidades

### Personagens (9 classes jogáveis)

* **Guerreiro**
  * Passiva: nenhuma.
  * Golpe Poderoso: ataque com 180% da força.

* **Mago**
  * Passiva: o cajado devolve 5 de energia a cada ataque.
  * Bola de Fogo: dano mágico alto, com 50% de chance de queimar o alvo.

* **Arqueiro**
  * Passiva: ataques comuns têm 30% de chance de crítico (dano dobrado).
  * Chuva de Flechas: atinge todos os inimigos.

* **Curandeiro**
  * Passiva: nenhuma.
  * Cura Divina: recupera vida de um aliado (30 + 1d10), limitada à vida máxima.

* **Bardo**
  * Passiva, Melodia Constante: a cada rodada, todos os aliados vivos recuperam 5 de energia.
  * Hino de Guerra: todos os aliados ganham +5 de força e +4 de defesa por 2 turnos.

* **Ladino**
  * Passiva, Golpes Encadeados: cada ataque seguido contra o mesmo alvo aumenta o dano em 8% (até +32%). Passar o turno sem atacar quebra a sequência.
  * Ataque Furtivo: golpe forte com bônus de 15%, somado ao bônus da passiva. A chance de causar sangramento cresce com o dano causado (limite de 80%).

* **Berserker**
  * Passiva, Sangue Fervente: quanto menos vida, maior o dano, até +100% da força base.
  * Estado Berserker: só pode ser usado com 10% da vida máxima ou menos. Por 2 turnos, golpes que seriam fatais deixam 1 ponto de vida. Se um único golpe de 30% ou mais da vida máxima o atingir no segundo turno, o estado termina e o dano é aplicado normalmente. Durante o estado, o bônus da passiva cai pela metade.
  * Fúria: converte parte do bônus de ataque em cura (de 1,2 a 2 vezes o valor convertido). Uma única vez por batalha, em qualquer modo.

* **Bruxo**
  * Ataque de Energia: seu ataque comum, de dano moderado.
  * Mímico: escolhe uma habilidade ativa de um inimigo e a usa na hora, com os próprios atributos. Passivas não são copiadas, mas, se a habilidade depender de uma, o Bruxo a recebe temporariamente.
  * Arrebatar: rouba vida (cura o Bruxo e pode derrotar o alvo), força (o inimigo perde parte dela e o Bruxo ganha o valor roubado multiplicado por 1 a 2, durante 2 turnos) ou energia.

* **Druida**
  * Passiva, Afinidade Natural: antes de usar uma habilidade, escolhe uma forma. Na **Forma Ofensiva**, o dano aumenta e o bônus acumula em turnos seguidos (no terceiro acúmulo há um bônus extra). Na **Forma Natural**, recupera uma quantidade fixa de vida.
  * Raízes: prende o inimigo por 1 turno e causa dano baixo.
  * Espinhos: dano moderado.

### Modos de batalha (3)

* **Duelo:** 1 contra 1.
* **Equipes:** times de 2 a 4 combatentes; vence o último time de pé.
* **Sobrevivência:** 5 ondas de inimigos cada vez mais fortes. Entre as ondas, o grupo recupera parte da vida e da energia.

### Cenários (4)

* **Arena Neutra:** sem modificadores.
* **Floresta Sombria:** Arqueiros causam +25% de dano.
* **Fornalha de Vharen:** a cada rodada, cada combatente tem 25% de chance de se queimar.
* **Geleira Eterna:** a cada rodada, um combatente pode ficar congelado por 1 turno (20%).

### Efeitos de status

* Que causam dano ou impedem a ação: **Queimadura**, **Congelamento**, **Enraizado** e **Sangramento**.
* Bônus temporários: **Inspiração**, **Força alterada** (roubada ou drenada) e **Estado Berserker**.

### Outros recursos

* XP, níveis e ranking de personagens.
* Persistência dos personagens no navegador (`localStorage`).
* Estratégias de IA para os inimigos e simulação automática do restante da batalha.
* Interface com imagem de cada classe e fundo diferente para cada cenário.
* Exceções próprias: `JogadorDuplicadoError`, `JogadorNaoEncontradoError`, `JogadorDerrotadoError`, `EnergiaInsuficienteError`, `BatalhaInvalidaError` e `DadosInvalidosError` (todas herdam de `ArenaError`; a interface as transforma em avisos).
* 42 testes automatizados das regras do jogo.
* Diagrama de classes: [`docs/DIAGRAMA-DE-CLASSES.md`](docs/DIAGRAMA-DE-CLASSES.md)

---

## Diferenciais criativos

* **Habilidades como objetos independentes.** Cada habilidade é um objeto com nome, custo, alvo e a função que a executa, e essa função recebe *quem está usando* como parâmetro. Por isso o **Bruxo** consegue executar a habilidade de um inimigo com os próprios atributos, sem código especial para cada classe.
* **Passivas tratadas como efeitos permanentes.** Bônus temporários (Hino do Bardo), estados (Berserker) e passivas (combo do Ladino, Sangue Fervente, Afinidade Natural) usam o mesmo sistema de `Efeito`, com ganchos para alterar força, defesa e dano recebido. Ao copiar uma habilidade, o Bruxo recebe a passiva de que ela precisa apenas pelo tempo necessário.
* **Escolhas extras descritas por dados.** Quando uma habilidade exige uma decisão (a forma do Druida, o recurso que o Bruxo rouba, a habilidade que ele copia), ela só declara essa opção, e a tela monta sozinha o seletor correspondente.
* **Cenários que mudam a partida.** Cada cenário altera o dano ou provoca efeitos a cada rodada, e muda o visual da tela.
* **Sobrevivência progressiva.** As ondas escalam a força dos inimigos e dão ao grupo um respiro entre elas.
* **Aleatoriedade injetável.** Todo sorteio passa por uma única classe (`Aleatorio`) que pode ser fixada nos testes, o que torna os resultados previsíveis.
* **Domínio separado da interface.** As regras rodam e são testadas sem navegador.

---

## Contribuições

Projeto individual, desenvolvido por Pedro Gabriel Sambraz Soares ([@pedrogabrielsaso12](https://github.com/pedrogabrielsaso12)). O uso de ferramentas de IA está descrito na seção seguinte.

---

## Utilização de IA

Ferramentas de IA foram usadas como apoio no desenvolvimento. Dois exemplos:

**Exemplo 1: interface web (HTML e CSS)**

* **Prompt:** Me ensine com exemplos como mexer em HTML e CSS, assuma que não sei de nada e sou completamente inciante, o objetivo é fazer uma base web para um jogo em Typescript.
* **Resultado:** Entregou uma ''aula'' de como utilizar e 'codar' em HTML e CSS.

**Exemplo 2: Implementação em HTML e CSS**

* **Prompt:** Faça uma Base HTML para esses seguintes arquivos:(arquivos .ts e arquivos .js além de arquivos .txt).
* **Resultado:** Entregou uma base completa de HTML e CSS.
.
Validações verificáveis que você pode executar e citar se de fato fizer:
* rodar `npm test` e conferir "42/42 testes passaram";
* rodar `npm run typecheck` e conferir que não há erros;
* abrir a página, cadastrar um personagem de cada classe e jogar um Duelo;
* testar uma habilidade com escolha (Forma do Druida, Mímico ou Arrebatar do Bruxo);
* trocar de cenário e ver o fundo e o efeito mudarem.
-->

---

## Execução

Requisitos: Node.js 18 ou superior e npm.

```bash
npm install          # instala o TypeScript
npm test             # compila e roda os 42 testes
npm run build        # compila e gera docs/app.js
npm start            # build + servidor em http://localhost:8080
```

Sem servidor: após `npm run build`, abra `docs/index.html` direto no navegador (o `app.js` já está pronto no repositório).

**Como jogar:** na aba *Personagens*, cadastre alguns heróis. Na aba *Batalha*, escolha o modo, o cenário e os times e clique em *Iniciar*. Clique em um card para escolher o alvo e use **Atacar**, **Habilidade** ou **Defender**.

---

## Publicação

* **Aplicação publicada:** https://pedrogabrielsaso12.github.io/legends-of-strife/
* **Repositório:** https://github.com/pedrogabrielsaso12/legends-of-strife
