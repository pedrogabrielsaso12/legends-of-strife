export class Aleatorio {
  private static _fonte: () => number = Math.random;

  static fixar(fonte: () => number): void {
    Aleatorio._fonte = fonte;
  }

  static restaurar(): void {
    Aleatorio._fonte = Math.random;
  }

 
  static proximo(): number {
    return Aleatorio._fonte();
  }

  
  static inteiro(min: number, max: number): number {
    return min + Math.floor(Aleatorio.proximo() * (max - min + 1));
  }

  static chance(probabilidade: number): boolean {
    return Aleatorio.proximo() < probabilidade;
  }

  static escolher<T>(lista: readonly T[]): T {
    return lista[Aleatorio.inteiro(0, lista.length - 1)];
  }
}
