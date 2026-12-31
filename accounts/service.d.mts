import type { IncomingMessage, ServerResponse } from 'node:http'

export function openService(options?: { directory?: string; demo?: boolean; embed?: boolean }): {
  close(): void
  handle(req: IncomingMessage, res: ServerResponse): Promise<void> | false
}
