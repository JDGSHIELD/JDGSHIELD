// The hum. One shared drone, tuned by whoever is touching the pad.
let ctx = null
let master, filter, oscs = [], noiseGain

export function startHum() {
  if (ctx) { ctx.resume(); return }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = 0
  filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 600
  filter.Q.value = 6
  filter.connect(master)
  master.connect(ctx.destination)

  // root, fifth, sub, and a slightly sour beating partner
  const ratios = [1, 1.5, 0.5, 1.007]
  const types = ['sawtooth', 'triangle', 'sine', 'sawtooth']
  oscs = ratios.map((r, i) => {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = types[i]
    o.frequency.value = 55 * r
    g.gain.value = [0.18, 0.1, 0.35, 0.12][i]
    o.connect(g).connect(filter)
    o.start()
    return { o, r }
  })

  // subatomic hiss
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const n = ctx.createBufferSource()
  n.buffer = buf
  n.loop = true
  const nf = ctx.createBiquadFilter()
  nf.type = 'bandpass'
  nf.frequency.value = 3200
  nf.Q.value = 0.7
  noiseGain = ctx.createGain()
  noiseGain.gain.value = 0.015
  n.connect(nf).connect(noiseGain).connect(master)
  n.start()

  master.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 3)
}

export function tune(freq, brightness) {
  if (!ctx) return
  const t = ctx.currentTime
  oscs.forEach(({ o, r }) => o.frequency.setTargetAtTime(freq * r, t, 0.08))
  filter.frequency.setTargetAtTime(200 + brightness * 4200, t, 0.1)
}

export function setVolume(v) {
  if (!ctx) return
  master.gain.setTargetAtTime(v, ctx.currentTime, 0.3)
}

export function friction(heat) {
  if (!ctx) return
  noiseGain.gain.setTargetAtTime(0.015 + heat * 0.12, ctx.currentTime, 0.05)
}

export function blip(freq = 880, dur = 0.12, type = 'sine') {
  if (!ctx) return
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.value = freq
  o.frequency.exponentialRampToValueAtTime(freq * 0.5, ctx.currentTime + dur)
  g.gain.value = 0.25
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur)
  o.connect(g).connect(ctx.destination)
  o.start()
  o.stop(ctx.currentTime + dur + 0.02)
}

export function chord() {
  if (!ctx) return
  const base = 110
  ;[1, 5 / 4, 3 / 2, 15 / 8, 2, 9 / 4].forEach((r, i) => {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'sine'
    o.frequency.value = base * r
    const t = ctx.currentTime + i * 0.18
    g.gain.setValueAtTime(0.0001, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.8)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 7)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(t + 7.2)
  })
}
