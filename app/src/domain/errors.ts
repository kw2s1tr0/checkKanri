export class DomainError extends Error {
  /** エンティティなどの成立条件を満たさなかった理由を保持する。 */
  constructor(message: string) {
    super(message)
    this.name = 'DomainError'
  }
}
