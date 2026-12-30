import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { ApiError } from './api'

/** Repeats while the page is visible, and right away when someone returns to it. */
export function usePolling(load: () => Promise<void>, seconds: number) {
  const latest = useEffectEvent(load)
  useEffect(() => {
    let timer = 0
    let stopped = false
    let running = false
    async function tick() {
      if (running) {return}
      clearTimeout(timer)
      running = true
      if (!document.hidden) {await latest()}
      running = false
      if (!stopped) {timer = window.setTimeout(() => {void tick()}, seconds * 1000)}
    }
    function wake() {
      if (!document.hidden) {void tick()}
    }
    void tick()
    document.addEventListener('visibilitychange', wake)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [seconds])
}

/** Keeps a server answer fresh. A change made meanwhile wins over an answer that was already on its way. */
export function useLive<T>(load: () => Promise<T>, seconds: number) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<string>()
  const version = useRef(0)
  const set = useCallback((value: T) => {
    version.current++
    setData(value)
    setError(undefined)
  }, [])
  async function reload() {
    const started = ++version.current
    try {
      const next = await load()
      if (started !== version.current) {return}
      setData(current => JSON.stringify(current) === JSON.stringify(next) ? current : next)
      setError(undefined)
    } catch (error_) {
      if (started === version.current) {setError(messageOf(error_))}
    }
  }
  usePolling(reload, seconds)
  return { data, error, set, reload }
}

export function messageOf(error: unknown) {
  if (error instanceof ApiError) {return error.message}
  reportError(error)
  return 'Something went wrong. Reload the page and try again.'
}

export function useStored(key: string) {
  const [value, setValue] = useState(() => localStorage.getItem(key) ?? '')
  return [value, (next: string) => {
    localStorage.setItem(key, next)
    setValue(next)
  }] as const
}
