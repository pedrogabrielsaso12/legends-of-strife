export class ArenaError extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ArenaError';
  }
}

export class JogadorDuplicadoError extends ArenaError {
  constructor(id: string) {
    super(`Já existe um personagem com o ID "${id}".`);
    this.name = 'JogadorDuplicadoError';
  }
}

export class JogadorNaoEncontradoError extends ArenaError {
  constructor(id: string) {
    super(`Nenhum personagem encontrado com o ID "${id}".`);
    this.name = 'JogadorNaoEncontradoError';
  }
}

export class JogadorDerrotadoError extends ArenaError {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'JogadorDerrotadoError';
  }
}

export class EnergiaInsuficienteError extends ArenaError {
  constructor(nome: string, custo: number, atual: number) {
    super(`${nome} precisa de ${custo} de energia, mas tem apenas ${atual}.`);
    this.name = 'EnergiaInsuficienteError';
  }
}

export class BatalhaInvalidaError extends ArenaError {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'BatalhaInvalidaError';
  }
}

export class DadosInvalidosError extends ArenaError {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'DadosInvalidosError';
  }
}
