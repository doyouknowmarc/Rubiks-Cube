import Cube from 'cubejs'

let ready = false

self.onmessage = (event: MessageEvent<{ id: number; facelets: string }>) => {
  const { id, facelets } = event.data

  try {
    if (!ready) {
      Cube.initSolver()
      ready = true
    }

    const algorithm = Cube.fromString(facelets).solve()
    self.postMessage({ id, algorithm })
  } catch (error) {
    self.postMessage({
      id,
      error: error instanceof Error ? error.message : 'This cube could not be solved.',
    })
  }
}
