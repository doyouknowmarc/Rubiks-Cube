/**
 * Web Worker host for the two-phase solver.
 *
 * Building Kociemba's pruning tables takes about a second of solid computation.
 * On the main thread that is a second of frozen UI — no scroll, no animation,
 * no camera preview — right at the moment the user is waiting for an answer.
 * Off the main thread it is invisible, and the app can start warming the tables
 * the moment it loads.
 */

import { type CubeState } from '../types'
import { formatMoves } from '../moves'
import { initKociemba, solveKociemba } from './kociemba'

export type KociembaRequest =
  | { readonly id: number; readonly type: 'init' }
  | { readonly id: number; readonly type: 'solve'; readonly state: CubeState }

export type KociembaResponse =
  | { readonly id: number; readonly type: 'ready' }
  | { readonly id: number; readonly type: 'solution'; readonly algorithm: string }
  | { readonly id: number; readonly type: 'error'; readonly message: string }

self.addEventListener('message', async (event: MessageEvent<KociembaRequest>) => {
  const request = event.data
  try {
    switch (request.type) {
      case 'init': {
        await initKociemba()
        const response: KociembaResponse = { id: request.id, type: 'ready' }
        self.postMessage(response)
        break
      }
      case 'solve': {
        const moves = await solveKociemba(request.state)
        const response: KociembaResponse = {
          id: request.id,
          type: 'solution',
          algorithm: formatMoves(moves),
        }
        self.postMessage(response)
        break
      }
    }
  } catch (error) {
    const response: KociembaResponse = {
      id: request.id,
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    }
    self.postMessage(response)
  }
})
