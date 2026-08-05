/**
 * Main-thread client for the two-phase solver worker.
 *
 * Falls back to solving inline if Workers are unavailable, so the app still
 * functions in a test harness or an unusual browser — just with a stutter while
 * the tables build.
 */

import { type CubeState, type Move } from '../types'
import { parseMoves } from '../moves'
import { solveKociemba as solveInline, initKociemba as initInline } from './kociemba'
import type { KociembaRequest, KociembaResponse } from './kociemba.worker'

/** `Omit` that distributes over a union instead of flattening it. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

export class KociembaClient {
  private worker: Worker | null = null
  private nextId = 1
  private readonly pending = new Map<
    number,
    { resolve: (value: string) => void; reject: (error: Error) => void }
  >()

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker
    if (typeof Worker === 'undefined') return null

    try {
      this.worker = new Worker(new URL('./kociemba.worker.ts', import.meta.url), {
        type: 'module',
      })
      this.worker.addEventListener('message', (event: MessageEvent<KociembaResponse>) => {
        const response = event.data
        const entry = this.pending.get(response.id)
        if (!entry) return
        this.pending.delete(response.id)
        if (response.type === 'error') entry.reject(new Error(response.message))
        else if (response.type === 'solution') entry.resolve(response.algorithm)
        else entry.resolve('')
      })
      this.worker.addEventListener('error', (event) => {
        for (const [, entry] of this.pending) entry.reject(new Error(event.message))
        this.pending.clear()
      })
      return this.worker
    } catch {
      // Worker construction can fail under strict CSP; inline is still correct.
      return null
    }
  }

  /**
   * A plain `Omit` over a discriminated union collapses it to the keys common
   * to every member, losing the `state` field. Distributing over the union
   * first keeps each variant intact.
   */
  private send(request: DistributiveOmit<KociembaRequest, 'id'>): Promise<string> {
    const worker = this.ensureWorker()
    if (!worker) return Promise.reject(new Error('no-worker'))
    const id = this.nextId++
    return new Promise<string>((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      worker.postMessage({ ...request, id } as KociembaRequest)
    })
  }

  /**
   * Start building the pruning tables. Fire this as early as possible — during
   * the scan, ideally — so the tables are warm before a solution is asked for.
   */
  async warmUp(): Promise<void> {
    try {
      await this.send({ type: 'init' })
    } catch {
      await initInline()
    }
  }

  async solve(state: CubeState): Promise<Move[]> {
    try {
      const algorithm = await this.send({ type: 'solve', state })
      return algorithm.trim().length === 0 ? [] : parseMoves(algorithm)
    } catch (error) {
      if (error instanceof Error && error.message === 'no-worker') {
        return solveInline(state)
      }
      throw error
    }
  }

  dispose(): void {
    this.worker?.terminate()
    this.worker = null
    this.pending.clear()
  }
}
