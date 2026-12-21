import { useEffect, useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowUpRight, Check, Layers3, Palette, Type, MousePointer2, Sparkles } from 'lucide-react'
import { Badge, Button, Card, Input, ThemeToggle, Tooltip } from '../components/ui'
import { enter } from '../components/motion'
import { useTheme } from '../store/theme'
import { Landing } from '../features/Landing'
import { AccountPreview, AuthEntry, ProtectedBoardDetail, JoinBoard } from '../features/AccountPreview'
import '../landing.css'

const colors = [
  ['Fresh Mist', '--mist', '#B7F3D0'], ['ICE Mint', '--paper', '#E7FFF2'], ['Carbon Black', '--ink', '#111418'],
  ['Steel Gray', '--steel', '#707981'], ['Signal Green', '--signal', '#25C77A'],
] as const

function Brand() {
  return <div className="brand"><span className="brand-mark" aria-hidden="true">
    <svg viewBox="0 0 40 40" fill="none"><path d="M8 12 20 5l12 7-12 7L8 12Z" fill="currentColor"/>
      <path d="m8 19 12 7 12-7M8 26l12 7 12-7" stroke="currentColor" strokeWidth="3" strokeLinejoin="round"/></svg>
  </span><span>CollabCanvas</span></div>
}

function Showcase() {
  const [variant, setVariant] = useState('Ready')
  const [sample, setSample] = useState('')
  return <>
    <header className="topbar"><Brand /><div className="top-actions"><span className="version">SYSTEM / 01</span><ThemeToggle /></div></header>
    <main className="page">
      <motion.section className="intro" {...enter}>
        <div className="eyebrow"><span className="live-dot" /> FOUNDATION STUDIES <span className="rule" /></div>
        <h1>Design system<span className="period">.</span></h1>
        <p>A visual language for shared ideas. Explore the foundations of the CollabCanvas workspace.</p>
      </motion.section>
      <section className="identity" aria-label="Brand identity">
        <div className="identity-copy"><div className="eyebrow">01 / IDENTITY</div>
          <h2>Made for<br />thinking together.</h2><p>Clear tools, expressive surfaces, and room for every idea.</p>
        </div>
        <div className="identity-art" aria-hidden="true">
          <div className="art-sheet sheet-back" /><div className="art-sheet sheet-front"><span>CC</span><i /><i /><i /></div>
          <div className="art-cursor"><MousePointer2 size={18} fill="currentColor" /> Studio</div>
        </div>
      </section>
      <div className="section-heading"><div><div className="eyebrow">02 / FOUNDATION</div><h2>Visual language</h2></div><Palette size={22} /></div>
      <div className="foundation-grid">
        <Card><div className="panel-heading"><h3>Color tokens</h3><span className="index">A</span></div>
          <div className="swatches">{colors.map(([name, token, hex]) => <div className="swatch" key={name}>
            <div className="color-chip" style={{ background: `var(${token})` }} /><span>{name}</span><small>{hex}</small>
          </div>)}</div>
        </Card>
        <Card><div className="panel-heading"><h3>Typography</h3><Type size={18} /></div>
          <div className="type-sample">Aa<span> / Display</span></div>
          <p className="type-heading">Workspace heading</p><p className="type-body">Body text for clear, focused communication.</p>
          <div className="eyebrow">LABEL / 12 PX</div>
        </Card>
      </div>
      <div className="section-heading"><div><div className="eyebrow">03 / INTERACTION</div><h2>Component library</h2></div><Layers3 size={22} /></div>
      <div className="foundation-grid">
        <Card><div className="panel-heading"><h3>Controls</h3><span className="index">B</span></div>
          <div className="control-row"><Button onClick={() => setVariant('Primary selected')}>Primary <ArrowUpRight size={16} /></Button>
            <Button variant="secondary" onClick={() => setVariant('Secondary selected')}>Secondary</Button>
            <Button variant="quiet" disabled>Disabled</Button></div>
          <div className="control-row"><Badge><Check size={13} /> Active</Badge><Tooltip label="Helpful context">Focus for tooltip</Tooltip></div>
          <div className="status" role="status">{variant}</div>
        </Card>
        <Card><div className="panel-heading"><h3>Fields</h3><Sparkles size={18} /></div>
          <Input label="Workspace name" placeholder="Enter a name" value={sample} onChange={(event) => setSample(event.target.value)} />
          <p className="type-body">Focus and type to explore the field state.</p>
        </Card>
      </div>
      <footer>CollabCanvas <span>Design system · Foundation</span></footer>
    </main>
  </>
}

export function App() {
  const theme = useTheme((state) => state.theme)
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  return <Routes><Route path="/" element={<Landing />} />
    <Route path="/login" element={<AuthEntry mode="login" />} />
    <Route path="/register" element={<AuthEntry mode="register" />} />
    <Route path="/dashboard" element={<AccountPreview />} />
    <Route path="/boards/:id" element={<ProtectedBoardDetail />} />
    <Route path="/join/:token" element={<JoinBoard />} />
    <Route path="/design-system" element={<Showcase />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes>
}
