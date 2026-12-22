/**
 * An error that maps to an HTTP response: { error: { code, message } }.
 * `code` values are stable and are translated to Hebrew in src/frontend/js/state.js (ERR).
 */
export class HttpError extends Error {
  constructor(status, code, message = code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (code, message) => new HttpError(400, code, message);
export const notFound = () => new HttpError(404, 'not-found');
export const forbidden = (code = 'permission-denied') => new HttpError(403, code);
