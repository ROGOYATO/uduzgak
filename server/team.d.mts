import type { IncomingMessage, ServerResponse } from 'node:http'

export function openTeam(): {
  handle(req: IncomingMessage, res: ServerResponse): void
  close(): void
}
