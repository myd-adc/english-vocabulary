export class ApiError extends Error {
  readonly status: number;
  /** Machine-readable reason from the server, e.g. "no_access" on a 403. */
  readonly detail: string;
  constructor(status: number, detail = "") {
    super(`HTTP ${status}`);
    this.status = status;
    this.detail = detail;
  }
}
