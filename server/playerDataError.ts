export class PlayerDataError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "PlayerDataError";
  }
}
