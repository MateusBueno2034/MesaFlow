import { useEffect, useState } from 'react'
import { readJSON, writeJSON } from '@/services/storage'

/** Relógio que atualiza periodicamente, usado em tempos relativos ("há 5 min"). */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

/** Estado simples de interface persistido no armazenamento local, quando disponível. */
export function usePersistentState<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => readJSON<T>(key) ?? initial)
  const update = (next: T) => {
    setValue(next)
    writeJSON(key, next)
  }
  return [value, update]
}
