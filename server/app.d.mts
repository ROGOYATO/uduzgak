import type { IncomingMessage, ServerResponse } from 'node:http'

export function openApp(options?: { directory?: string; signupKey?: string; demo?: boolean }): {
  close(): void
  handle(req: IncomingMessage, res: ServerResponse): Promise<void>
}
