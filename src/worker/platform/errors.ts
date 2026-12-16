// The one error type the Worker throws on purpose. Its message is written for the person or
// the Claude session that reads it; the error handler (platform/http.ts) and the MCP server
// turn it into `{ error }` or a tool result.

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const fail = (status: number, message: string) => new AppError(status, message);
