import { AlgorithmText, CubeLesson } from './CubeLesson'

const STAGES = [
  { n: '01', title: 'Cross on the bottom', tag: 'Intuitive', text: 'Plan the full cross during inspection and solve it without rotating the cube. First target: eight moves or fewer.' },
  { n: '02', title: 'Intuitive F2L', tag: '4 pairs', text: 'Pair each white corner with its matching middle edge, then insert both together. Go slowly enough to see the next pair.' },
  { n: '03', title: '2-look OLL', tag: '10 algs', text: 'Orient the last layer in two passes: edges first, corners second. Your beginner triggers already do much of the work.' },
  { n: '04', title: '2-look PLL', tag: '6 algs', text: 'Place last-layer corners, then edges. This is the best next upgrade before learning full OLL or PLL.' },
]

export function SpeedGuide() {
  return (
    <div className="page-wrap">
      <section className="page-hero split-hero">
        <div><p className="eyebrow mint-text">After your first ten solves</p><h1>Turn a method into <em>flow.</em></h1><p>The quickest path is not a giant algorithm sheet. Keep your beginner method, then replace one stage at a time with a better habit.</p><a className="button primary large" href="#speed-roadmap">See your upgrade path</a></div>
        <div className="quote-card"><span>Practice principle</span><blockquote>“Smooth is fast. A solve without pauses beats a frantic solve full of stops.”</blockquote><div className="tempo-line">{Array.from({ length: 8 }, (_, i) => <i key={i} />)}</div></div>
      </section>

      <section className="content-section" id="speed-roadmap">
        <div className="section-heading"><div><p className="eyebrow">The CFOP bridge</p><h2>Upgrade in four stages</h2></div><p className="section-intro">Do not wait to master one stage before trying the next. Add one idea, keep solving, and let it settle.</p></div>
        <div className="speed-roadmap">{STAGES.map((stage) => <article key={stage.n}><span className="roadmap-number">{stage.n}</span><span className="roadmap-tag">{stage.tag}</span><h3>{stage.title}</h3><p>{stage.text}</p></article>)}</div>
      </section>

      <section className="content-section feature-lesson">
        <div className="feature-copy"><p className="eyebrow coral">First speedcubing trigger</p><h2>The sexy move</h2><AlgorithmText>R U R' U'</AlgorithmText><p>This four-move rhythm appears everywhere in F2L and last-layer algorithms. Practise it slowly with your right hand until each turn is even.</p><ul className="check-list"><li>Keep your right thumb on the front face</li><li>Use your index finger for both U turns</li><li>Aim for rhythm before speed</li></ul></div>
        <CubeLesson algorithm="R U R' U'" label="Practise the rhythm" />
      </section>

      <section className="practice-plan">
        <div><p className="eyebrow">A better 20-minute session</p><h2>Short, deliberate, repeatable.</h2></div>
        <ol><li><b>5 min</b><span>Untimed cross practice</span></li><li><b>5 min</b><span>Slow F2L with no pauses</span></li><li><b>5 min</b><span>One new last-layer case</span></li><li><b>5 min</b><span>Three full timed solves</span></li></ol>
        <a className="button dark large" href="#/timer">Open practice timer →</a>
      </section>
    </div>
  )
}
