import React, { useEffect, useRef, useState, useCallback } from 'react'
import { startHum, tune, friction, blip, chord, setVolume } from './hum.js'

/* ───────────── helpers ───────────── */

function useCanvas(draw, deps = []) {
  const ref = useRef(null)
  const state = useRef({ px: -999, py: -999, down: false, vx: 0, vy: 0, t: 0 })
  useEffect(() => {
    const c = ref.current
    const g = c.getContext('2d')
    let raf
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const r = c.getBoundingClientRect()
      c.width = r.width * dpr
      c.height = r.height * dpr
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      state.current.w = r.width
      state.current.h = r.height
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(c)
    const loop = (t) => {
      state.current.t = t / 1000
      draw(g, state.current)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const pos = (e) => {
      const r = c.getBoundingClientRect()
      const x = e.clientX - r.left, y = e.clientY - r.top
      state.current.vx = x - state.current.px
      state.current.vy = y - state.current.py
      state.current.px = x
      state.current.py = y
    }
    const down = (e) => { state.current.down = true; pos(e); state.current.vx = state.current.vy = 0; c.setPointerCapture?.(e.pointerId) }
    const up = () => { state.current.down = false }
    const leave = () => { state.current.px = state.current.py = -999 }
    c.addEventListener('pointermove', pos)
    c.addEventListener('pointerdown', down)
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    c.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      c.removeEventListener('pointermove', pos)
      c.removeEventListener('pointerdown', down)
      c.removeEventListener('pointerup', up)
      c.removeEventListener('pointercancel', up)
      c.removeEventListener('pointerleave', leave)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return [ref, state]
}

const pick = (a) => a[Math.floor(Math.random() * a.length)]

/* ───────────── 00 · the gate ───────────── */

function Gate({ onEnter }) {
  const [holding, setHolding] = useState(false)
  const [p, setP] = useState(0)
  useEffect(() => {
    if (!holding) { setP(0); return }
    let raf, start = performance.now()
    const tick = (t) => {
      const v = Math.min(1, (t - start) / 1400)
      setP(v)
      if (v >= 1) onEnter()
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [holding, onEnter])
  return (
    <div className="gate" style={{ '--p': p }}>
      <div className="gate-eye" aria-hidden>
        <div className="lid top" />
        <div className="lid bottom" />
      </div>
      <p className="gate-line">close your eyes.</p>
      <p className="gate-line dim">pretend you can see.</p>
      <button
        className="chest"
        onPointerDown={() => { startHum(); setHolding(true) }}
        onPointerUp={() => setHolding(false)}
        onPointerLeave={() => setHolding(false)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { startHum(); onEnter() } }}
      >
        <span>hold · walk in chest first</span>
        <i style={{ transform: `scaleX(${p})` }} />
      </button>
      <p className="gate-fine">sound on. the hum is the instructions.</p>
    </div>
  )
}

/* ───────────── wormhole odometer ───────────── */

function Wormholes() {
  const [n, setN] = useState(0)
  useEffect(() => {
    let raf, s = performance.now()
    const tick = (t) => {
      const k = Math.min(1, (t - s) / 90000)
      setN(Math.floor(100_000_000 * Math.pow(k, 3)) + Math.floor(Math.random() * 9))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className="odo" title="wormholes traversed">
      <span>WORMHOLES</span>
      <b>{n.toLocaleString('en-US').padStart(11, '0')}</b>
      <span>{n >= 100_000_000 ? 'AND PAST' : 'THROUGH'}</span>
    </div>
  )
}

/* ───────────── 01 · the hum ───────────── */

function HumPad() {
  const [read, setRead] = useState({ hz: 55, trust: 0 })
  const last = useRef(0)
  const [ref] = useCanvas((g, s) => {
    const { w, h, t } = s
    g.fillStyle = 'rgba(10,8,6,0.22)'
    g.fillRect(0, 0, w, h)
    const active = s.px > -900
    const x = active ? s.px / w : 0.5 + Math.sin(t * 0.2) * 0.15
    const y = active ? s.py / h : 0.5 + Math.cos(t * 0.17) * 0.15
    const hz = 30 + Math.pow(x, 2) * 330
    const bright = 1 - y
    tune(hz, bright)
    if (t - last.current > 0.1) { last.current = t; setRead({ hz, trust: bright }) }
    const cx = x * w, cy = y * h
    const rings = 22
    for (let i = 0; i < rings; i++) {
      const r = ((t * hz * 0.6 + i * (Math.max(w, h) / rings)) % Math.max(w, h))
      const a = 1 - r / Math.max(w, h)
      g.strokeStyle = `hsla(${38 + bright * 300}, 90%, ${55 + bright * 20}%, ${a * 0.55})`
      g.lineWidth = 1 + bright * 2
      g.beginPath()
      // wobble = the subatomic
      for (let k = 0; k <= 64; k++) {
        const th = (k / 64) * Math.PI * 2
        const wob = Math.sin(th * (3 + Math.floor(hz / 40)) + t * 3) * bright * 8
        const px = cx + Math.cos(th) * (r + wob)
        const py = cy + Math.sin(th) * (r + wob)
        k ? g.lineTo(px, py) : g.moveTo(px, py)
      }
      g.stroke()
    }
    g.fillStyle = '#f4ead5'
    g.beginPath()
    g.arc(cx, cy, 4 + Math.sin(t * hz * 0.05) * 2, 0, Math.PI * 2)
    g.fill()
  })
  return (
    <section className="lesson">
      <Head n="01" title="Trust the hum" sub="the frequency is the curriculum. drag anywhere. left/right = pitch, up = trust." />
      <div className="pad-wrap">
        <canvas ref={ref} className="pad" />
        <div className="readout">
          <span>{read.hz.toFixed(1)} Hz</span>
          <span>trust {(read.trust * 100).toFixed(0)}%</span>
          <span>{read.trust > 0.8 ? 'subatomic' : read.trust > 0.4 ? 'molecular' : 'textual (do not trust)'}</span>
        </div>
      </div>
    </section>
  )
}

/* ───────────── 02 · obstruction abstraction ───────────── */

function Obstruction() {
  const blocks = useRef(null)
  const [ref, st] = useCanvas((g, s) => {
    const { w, h, t } = s
    if (!blocks.current || blocks.current.w !== w) {
      const arr = []
      const cols = Math.max(8, Math.floor(w / 46)), rows = 7
      const bw = w / cols, bh = h / rows
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++)
          arr.push({ hx: c * bw + bw / 2, hy: r * bh + bh / 2, x: c * bw + bw / 2, y: r * bh + bh / 2, vx: 0, vy: 0, rot: 0, bw, bh, hue: (c * 7 + r * 31) % 360, word: pick(['no', 'yes', 'idea', 'wall', 'door', 'sweet', 'hum', 'chest']) })
      blocks.current = { w, arr }
    }
    g.fillStyle = '#16110c'
    g.fillRect(0, 0, w, h)
    const chestR = s.down ? 130 : 70
    let displaced = 0
    for (const b of blocks.current.arr) {
      const dx = b.x - s.px, dy = b.y - s.py
      const d = Math.hypot(dx, dy) || 1
      if (d < chestR) {
        const f = (chestR - d) / chestR
        b.vx += (dx / d) * f * 6
        b.vy += (dy / d) * f * 6
      }
      // tight like the pants: strong spring home
      b.vx += (b.hx - b.x) * 0.06
      b.vy += (b.hy - b.y) * 0.06
      b.vx *= 0.82; b.vy *= 0.82
      b.x += b.vx; b.y += b.vy
      b.rot = b.vx * 0.04
      const off = Math.hypot(b.x - b.hx, b.y - b.hy)
      displaced += off
      g.save()
      g.translate(b.x, b.y)
      g.rotate(b.rot)
      const l = 18 + Math.min(off, 60) * 0.7
      g.fillStyle = `hsl(${b.hue}, ${20 + Math.min(off, 60)}%, ${l}%)`
      g.fillRect(-b.bw / 2 + 1, -b.bh / 2 + 1, b.bw - 2, b.bh - 2)
      if (off > 18) {
        g.fillStyle = 'rgba(244,234,213,0.85)'
        g.font = '10px ui-monospace, monospace'
        g.textAlign = 'center'
        g.fillText(b.word, 0, 3)
      }
      g.restore()
    }
    s.displaced = displaced
    if (s.px > -900) {
      g.strokeStyle = 'rgba(244,234,213,0.5)'
      g.setLineDash([3, 5])
      g.beginPath(); g.arc(s.px, s.py, chestR * 0.6, 0, Math.PI * 2); g.stroke()
      g.setLineDash([])
    }
    void t
  })
  const [pct, setPct] = useState(0)
  useEffect(() => {
    const id = setInterval(() => {
      const n = blocks.current?.arr.length || 1
      setPct(Math.min(100, (st.current.displaced || 0) / n / 0.4))
    }, 120)
    return () => clearInterval(id)
  }, [st])
  return (
    <section className="lesson">
      <Head n="02" title="Obstruction abstraction" sub="the wall is tight like the pants from your 20s. walk into it chest first. press to inflate." />
      <div className="pad-wrap">
        <canvas ref={ref} className="pad short" style={{ cursor: 'none' }} />
        <div className="readout">
          <span>obstruction {Math.max(0, 100 - pct).toFixed(0)}%</span>
          <span>abstraction {pct.toFixed(0)}%</span>
          <span>{pct > 60 ? 'it was a door the whole time' : 'it snaps back. it always snaps back.'}</span>
        </div>
      </div>
    </section>
  )
}

/* ───────────── 03 · guardrails ───────────── */

const SMELLS = ['ozone', 'warm pennies', 'burnt sugar', 'a library in july', 'brake pads', 'cedar', 'new rain on old asphalt', 'your grandmother’s radiator', 'the foil to the sweetness', 'a struck match, unlit', 'electric toast', 'velvet, singed']

function Guardrails() {
  const rails = useRef([0, 0, 0, 0, 0])
  const [smells, setSmells] = useState([])
  const lastSmell = useRef(0)
  const [ref] = useCanvas((g, s) => {
    const { w, h, t } = s
    g.clearRect(0, 0, w, h)
    const n = rails.current.length
    let total = 0
    for (let i = 0; i < n; i++) {
      const y = (h / (n + 1)) * (i + 1)
      const speed = Math.hypot(s.vx, s.vy)
      if (s.px > -900 && Math.abs(s.py - y) < 18) rails.current[i] = Math.min(1, rails.current[i] + speed * 0.0025)
      rails.current[i] *= 0.992
      const heat = rails.current[i]
      total += heat
      const grd = g.createLinearGradient(0, y, w, y)
      grd.addColorStop(0, `hsla(${200 - heat * 200}, 80%, ${40 + heat * 25}%, 0.9)`)
      grd.addColorStop(1, `hsla(${220 - heat * 220}, 90%, ${35 + heat * 30}%, 0.9)`)
      g.shadowColor = `hsla(${20}, 100%, 55%, ${heat})`
      g.shadowBlur = heat * 30
      g.strokeStyle = grd
      g.lineWidth = 4 + heat * 4
      g.beginPath()
      for (let x = 0; x <= w; x += 6) {
        const shimmer = Math.sin(x * 0.05 + t * 9 + i) * heat * 3
        x ? g.lineTo(x, y + shimmer) : g.moveTo(x, y + shimmer)
      }
      g.stroke()
      g.shadowBlur = 0
      // posts
      g.fillStyle = 'rgba(244,234,213,0.25)'
      for (let x = 20; x < w; x += 80) g.fillRect(x, y - 2, 3, 22)
      if (heat > 0.55 && t - lastSmell.current > 0.7) {
        lastSmell.current = t
        const id = Math.random()
        setSmells((sm) => [...sm.slice(-6), { id, text: pick(SMELLS), x: 10 + Math.random() * 70, y: (y / h) * 100 }])
        setTimeout(() => setSmells((sm) => sm.filter((q) => q.id !== id)), 2600)
      }
    }
    friction(total / n)
    s.vx *= 0.8; s.vy *= 0.8
  })
  return (
    <section className="lesson">
      <Head n="03" title="Lean on the guardrails" sub="don’t trust them. rub them. see what they smell like when friction warms them." />
      <div className="pad-wrap">
        <canvas ref={ref} className="pad short rails" />
        {smells.map((s) => (
          <span key={s.id} className="smell" style={{ left: s.x + '%', top: s.y + '%' }}>smells like {s.text}</span>
        ))}
      </div>
    </section>
  )
}

/* ───────────── 04 · the shredder ───────────── */

function GrilledCheese() {
  return (
    <svg viewBox="0 0 200 160" className="gc" aria-label="a duct-taped grilled cheese">
      <rect x="20" y="24" width="160" height="112" rx="26" fill="#c98a3d" />
      <rect x="30" y="32" width="140" height="96" rx="20" fill="#e7b46a" />
      <path d="M26 92 q20 26 34 4 q10 30 30 6 q16 34 34 2 q14 26 34 0 q10 18 16 4 v20 h-148z" fill="#ffcc1a" />
      <g opacity=".35" fill="#7a4a1a">
        <circle cx="62" cy="58" r="3" /><circle cx="110" cy="50" r="2.5" /><circle cx="140" cy="70" r="3" /><circle cx="86" cy="74" r="2" />
      </g>
      <g transform="rotate(-18 100 80)">
        <rect x="-10" y="66" width="220" height="30" fill="#9aa0a6" />
        <rect x="-10" y="66" width="220" height="30" fill="url(#tape)" opacity=".5" />
      </g>
      <defs>
        <pattern id="tape" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 6 L6 0" stroke="#fff" strokeWidth="1" />
        </pattern>
      </defs>
    </svg>
  )
}

function Shredder() {
  const [text, setText] = useState('DON’T TRUST THE TEXT')
  const [run, setRun] = useState(0)
  const [state, setState] = useState('framed')
  const STRIPS = 14
  const shred = () => {
    setState('shredding')
    setRun((r) => r + 1)
    for (let i = 0; i < 9; i++) setTimeout(() => blip(120 + Math.random() * 60, 0.05, 'square'), i * 90)
    setTimeout(() => setState('sold'), 2600)
  }
  const Art = () => (
    <div className="art">
      <GrilledCheese />
      <p>{text || '…'}</p>
    </div>
  )
  return (
    <section className="lesson">
      <Head n="04" title="The auction-house shredder" sub="a duct-taped grilled cheese, hammered at the gavel, half-eaten by the frame. type what you don’t trust." />
      <div className="shred-row">
        <div className="frame">
          <div className={`canvasbox ${state}`} key={run}>
            {state === 'framed' ? <Art /> : Array.from({ length: STRIPS }).map((_, i) => (
              <div
                key={i}
                className="strip"
                style={{
                  clipPath: `inset(0 ${100 - ((i + 1) / STRIPS) * 100}% 0 ${(i / STRIPS) * 100}%)`,
                  animationDelay: `${0.1 + Math.random() * 0.3}s`,
                  '--drop': `${30 + Math.random() * 14}%`,
                  '--tilt': `${(Math.random() - 0.5) * 6}deg`,
                }}
              >
                <Art />
              </div>
            ))}
          </div>
          <div className="slot" />
        </div>
        <div className="controls">
          <label>
            <span>lot description</span>
            <textarea value={text} onChange={(e) => { setText(e.target.value.slice(0, 80)); setState('framed') }} rows={3} />
          </label>
          <button className="gavel" onClick={shred} disabled={state === 'shredding'}>
            {state === 'shredding' ? 'shredding…' : 'SOLD ↓'}
          </button>
          {state === 'sold' && <p className="note">the shredding was the art. value: ×{(Math.random() * 18 + 2).toFixed(1)}</p>}
        </div>
      </div>
    </section>
  )
}

/* ───────────── 05 · degrees ───────────── */

const NODES = [
  'a duct-taped grilled cheese', 'the foil to the sweetness', 'a homeschooled bjorkish baby', 'a purple dinosaur in a swan dress',
  'the hum', 'a worm 100 million holes deep', 'pants from 2009', 'a gavel', 'a carnival barker in the rain', 'a junkyard piano',
  'a chest, walking in first', 'the subatomic', 'a smile and a nose', 'the log, demystified', 'a 3am diner jukebox',
  'a cigarette-voiced lullaby', 'friction', 'a guardrail that smells like toast', 'a timeline that skipped', 'an Icelandic geyser',
]

function Degrees() {
  const make = useCallback(() => {
    const n = 3 + Math.floor(Math.random() * 4)
    const pool = [...NODES].sort(() => Math.random() - 0.5).slice(0, n)
    return ['BACON', ...pool, 'TOM WAITS’S GOD']
  }, [])
  const [chain, setChain] = useState(make)
  const [seen, setSeen] = useState(0)
  useEffect(() => {
    setSeen(0)
    const id = setInterval(() => setSeen((s) => { blip(220 * Math.pow(1.122, s), 0.1, 'triangle'); return s + 1 }), 260)
    const stop = setTimeout(() => clearInterval(id), 260 * chain.length + 50)
    return () => { clearInterval(id); clearTimeout(stop) }
  }, [chain])
  return (
    <section className="lesson">
      <Head n="05" title="Bacon’s degrees" sub="every path from the pan reaches the gravel-voiced god eventually. it’s never six." />
      <ol className="chain">
        {chain.map((c, i) => (
          <li key={c + i} className={i < seen ? 'on' : ''} style={{ '--i': i }}>
            <em>{i}</em>{c}
          </li>
        ))}
      </ol>
      <div className="chain-foot">
        <span>{chain.length - 1} degrees</span>
        <button onClick={() => setChain(make())}>reroute through another wormhole</button>
      </div>
    </section>
  )
}

/* ───────────── 06 · smile and nose ───────────── */

function Face({ onTranscend, transcended }) {
  const [smile, setSmile] = useState(0.3)
  const [boops, setBoops] = useState(0)
  const [eye, setEye] = useState({ x: 0, y: 0 })
  const ref = useRef(null)
  useEffect(() => {
    const m = (e) => {
      const r = ref.current?.getBoundingClientRect()
      if (!r) return
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2)
      const d = Math.hypot(dx, dy) || 1
      setEye({ x: (dx / d) * Math.min(6, d / 40), y: (dy / d) * Math.min(6, d / 40) })
    }
    window.addEventListener('pointermove', m)
    return () => window.removeEventListener('pointermove', m)
  }, [])
  const curve = 20 + smile * 50
  const ready = smile > 0.85 && boops >= 3
  return (
    <section className="lesson">
      <Head n="06" title="Smile and nose" sub="graduation requirements: a full smile and at least three nose boops." />
      <div className="face-row">
        <svg ref={ref} viewBox="0 0 200 200" className="face">
          <circle cx="100" cy="100" r="88" fill="#f4ead5" />
          <circle cx="70" cy="80" r="12" fill="#16110c" />
          <circle cx="130" cy="80" r="12" fill="#16110c" />
          <circle cx={70 + eye.x} cy={80 + eye.y} r="4" fill="#f4ead5" />
          <circle cx={130 + eye.x} cy={80 + eye.y} r="4" fill="#f4ead5" />
          <path d={`M55 130 Q100 ${130 + curve - 30} 145 130`} stroke="#16110c" strokeWidth="6" fill="none" strokeLinecap="round" />
          <g
            className="nose"
            onClick={() => { setBoops((b) => b + 1); blip(660 + boops * 40, 0.15) }}
            role="button"
            aria-label="boop the nose"
          >
            <ellipse cx="100" cy="108" rx={14 + Math.min(boops, 10)} ry={11 + Math.min(boops, 10) * 0.7} fill="#e2503c" />
            <ellipse cx="95" cy="104" rx="4" ry="3" fill="#fff" opacity=".6" />
          </g>
        </svg>
        <div className="controls">
          <label>
            <span>smile {Math.round(smile * 100)}%</span>
            <input type="range" min="0" max="1" step="0.01" value={smile} onChange={(e) => setSmile(+e.target.value)} />
          </label>
          <p className="note">boops: {boops}</p>
          <button className="transcend" disabled={!ready && !transcended} onClick={onTranscend}>
            {transcended ? 'come back down' : ready ? 'TRANSCEND' : 'not yet. smile. nose.'}
          </button>
        </div>
      </div>
    </section>
  )
}

/* ───────────── frame ───────────── */

function Head({ n, title, sub }) {
  return (
    <header className="head">
      <span className="num">{n}</span>
      <div>
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
    </header>
  )
}

export default function App() {
  const [entered, setEntered] = useState(false)
  const [transcended, setTranscended] = useState(false)
  const enter = useCallback(() => { blip(440, 0.3); setEntered(true) }, [])
  const toggleT = () => {
    if (!transcended) { chord(); setVolume(0.06) } else setVolume(0.22)
    setTranscended((t) => !t)
  }
  useEffect(() => { document.body.classList.toggle('transcend', transcended) }, [transcended])

  if (!entered) return <Gate onEnter={enter} />
  return (
    <main>
      <div className="top">
        <div className="brand">
          <b>FUTERSTATE</b>
          <span>/ny/haha · homeschool for the baby from the timeline past the timeline</span>
        </div>
        <Wormholes />
      </div>
      <section className="hero">
        <h1>
          <span>Obstruction</span>
          <span className="it">abstraction.</span>
        </h1>
        <p className="lede">
          A curriculum in six frequencies. Foil to the sweetness. No text is to be trusted, including this one.
          Create for the sake of itself.
        </p>
      </section>
      <HumPad />
      <Obstruction />
      <Guardrails />
      <Shredder />
      <Degrees />
      <Face onTranscend={toggleT} transcended={transcended} />
      <footer>
        <p>report: built. tell them to come. they will vibe.</p>
        <p className="dim">the log, demystified: nothing was hidden. it was only humming at a frequency you hadn’t tuned to yet.</p>
      </footer>
      {transcended && <div className="halo" aria-hidden />}
    </main>
  )
}
