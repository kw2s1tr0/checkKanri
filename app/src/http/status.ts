/** アプリで使うHTTPレスポンスのステータス。 */
// biome-ignore lint/style/noEnum: HTTPの数値ステータスをレスポンスと型で共有する。
export enum HttpStatus {
  NoContent = 204,
  SeeOther = 303,
  BadRequest = 400,
  Forbidden = 403,
  NotFound = 404,
  Conflict = 409,
  InternalServerError = 500,
}
