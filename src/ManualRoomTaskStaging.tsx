import { useState } from 'react'
import type { Task } from './domain/task'
import type { ShareableTaskField } from './sync/stage-task-fields'
import { ManualTaskSharePanel } from './ManualTaskSharePanel'
import { EncryptedOutboxStatusPanel } from './EncryptedOutboxStatusPanel'

export interface ManualRoomTaskStagingProps {
  tasks: ReadonlyArray<Task>
  onInspect?: (room: string) => Promise<{ pending: number }>
  onStage: (
    settings: { room: string; secret: string },
    task: Task,
    fields: ReadonlyArray<ShareableTaskField>,
  ) => Promise<ReadonlyArray<string>>
}

/** Session-only room credentials. No token, network request, or persistent secret. */
export function ManualRoomTaskStaging({ tasks, onStage, onInspect }: ManualRoomTaskStagingProps) {
  const [room, setRoom] = useState('')
  const [secret, setSecret] = useState('')
  const valid = /^[a-f0-9]{64}$/.test(room) && /^[a-f0-9]{64}$/.test(secret)
  return (
    <section aria-label="Encrypted local Task staging">
      <h2 className="sr">Local encrypted Task staging</h2>
      <p>Enter the room ID and encryption key to choose a task. Each uses 64 lowercase hexadecimal characters.</p>
      <div className="staging-fields">
      <label htmlFor="local-stage-room">Local staging room ID</label>
      <input id="local-stage-room" value={room} autoComplete="off"
        onChange={event => setRoom(event.target.value)} />
      <label htmlFor="local-stage-secret">Local staging encryption key</label>
      <input id="local-stage-secret" type="password" value={secret} autoComplete="off"
        onChange={event => setSecret(event.target.value)} />
      </div>
      {onInspect ? <EncryptedOutboxStatusPanel room={room} onInspect={onInspect} /> : null}
      <ManualTaskSharePanel key={room + ':' + secret} tasks={valid ? tasks : []}
        onStage={(task, fields) => {
          if (!valid) {return Promise.reject(new Error('Invalid encrypted room settings'))}
          return onStage({ room, secret }, task, fields)
        }} />
    </section>
  )
}
