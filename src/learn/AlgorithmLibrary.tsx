import { useMemo, useState } from 'react'
import { AlgorithmText, CubeLesson } from './CubeLesson'

type Group = 'Beginner' | 'F2L' | '2-look OLL' | '2-look PLL'
const ALGORITHMS: readonly { name: string; group: Group; algorithm: string; use: string }[] = [
  { name: 'Right corner insert', group: 'Beginner', algorithm: "R U R'", use: 'Insert a corner from the top-right' },
  { name: 'Left corner insert', group: 'Beginner', algorithm: "L' U' L", use: 'Mirror of the right corner insert' },
  { name: 'Middle edge right', group: 'Beginner', algorithm: "U R U' R' U' F' U F", use: 'Insert a top edge into the right slot' },
  { name: 'Middle edge left', group: 'Beginner', algorithm: "U' L' U L U F U' F'", use: 'Insert a top edge into the left slot' },
  { name: 'Yellow cross', group: 'Beginner', algorithm: "F R U R' U' F'", use: 'Turn last-layer edges upward' },
  { name: 'Swap yellow edges', group: 'Beginner', algorithm: "R U R' U R U2 R' U", use: 'Swap the front and left top edges' },
  { name: 'Place yellow corners', group: 'Beginner', algorithm: "U R U' L' U R' U' L", use: 'Cycle three top corners; front-right stays' },
  { name: 'Twist a corner', group: 'Beginner', algorithm: "R' D' R D", use: 'Repeat until the front-right corner shows yellow on top' },
  { name: 'Sune', group: '2-look OLL', algorithm: "R U R' U R U2 R'", use: 'Orient three last-layer corners' },
  { name: 'Anti-Sune', group: '2-look OLL', algorithm: "R U2 R' U' R U' R'", use: 'Mirror orientation for three corners' },
  { name: 'Headlights', group: '2-look PLL', algorithm: "R' F R' B2 R F' R' B2 R2", use: 'Cycle three last-layer corners' },
  { name: 'Ua permutation', group: '2-look PLL', algorithm: "R2 U' R' U' R U R U R U' R", use: 'Cycle three top edges clockwise' },
  { name: 'Ub permutation', group: '2-look PLL', algorithm: "R' U R' U' R' U' R' U R U R2", use: 'Cycle three top edges counter-clockwise' },
  { name: 'Basic F2L pair', group: 'F2L', algorithm: "U R U' R'", use: 'Pair and insert a simple right-side case' },
  { name: 'Sledgehammer', group: 'F2L', algorithm: "R' F R F'", use: 'A short F2L and OLL trigger' },
]
const GROUPS: readonly ('All' | Group)[] = ['All', 'Beginner', 'F2L', '2-look OLL', '2-look PLL']

export function AlgorithmLibrary() {
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('All')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(ALGORITHMS[0])
  const filtered = useMemo(() => ALGORITHMS.filter((entry) => (group === 'All' || entry.group === group) && `${entry.name} ${entry.algorithm} ${entry.use}`.toLowerCase().includes(query.toLowerCase())), [group, query])

  return (
    <div className="page-wrap">
      <section className="page-hero algorithm-hero"><p className="eyebrow lilac-text">Your move notebook</p><h1>Small set. <em>Deep memory.</em></h1><p>Search the algorithms worth learning now. Open any card to inspect the moves on a real 3D cube.</p></section>
      <section className="algorithm-workspace">
        <div className="library-tools"><label className="search-field"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or moves…" /></label><div className="filter-tabs" role="tablist">{GROUPS.map((item) => <button key={item} className={group === item ? 'active' : ''} onClick={() => setGroup(item)}>{item}</button>)}</div></div>
        <div className="algorithm-layout">
          <div className="algorithm-list">
            {filtered.map((entry) => <button key={entry.name} className={selected.name === entry.name ? 'selected' : ''} onClick={() => setSelected(entry)}><span><small>{entry.group}</small><b>{entry.name}</b><em>{entry.use}</em></span><AlgorithmText>{entry.algorithm}</AlgorithmText><i>→</i></button>)}
            {!filtered.length && <div className="empty-state">No algorithms match that search.</div>}
          </div>
          <aside className="algorithm-preview"><span className="roadmap-tag">{selected.group}</span><h2>{selected.name}</h2><p>{selected.use}</p><CubeLesson algorithm={selected.algorithm} label="Move by move" /></aside>
        </div>
      </section>
    </div>
  )
}
