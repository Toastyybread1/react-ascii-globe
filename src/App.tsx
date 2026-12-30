import { useState } from 'react'
import { AsciiGlobe } from './index'

const panel: React.CSSProperties = {
  position: 'fixed',
  top: 16,
  left: 16,
  display: 'grid',
  gap: 10,
  padding: '12px 14px',
  background: 'rgba(20, 20, 20, 0.85)',
  border: '1px solid #333',
  borderRadius: 8,
  color: '#ddd',
  font: '13px ui-monospace, Menlo, monospace',
  width: 'min(260px, calc(100vw - 32px))',
  boxSizing: 'border-box',
}

const row: React.CSSProperties = { display: 'grid', gap: 4 }

function App() {
  const [numCols, setNumCols] = useState(120)
  const [speed, setSpeed] = useState(0.2)
  const [chars, setChars] = useState(' .:-=+*#%@')
  const [cityLights, setCityLights] = useState(true)

  return (
    <main style={{ position: 'fixed', inset: 0, background: '#000' }}>
      <AsciiGlobe
        numCols={numCols}
        speed={speed}
        chars={chars}
        cityLights={cityLights}
        earthUrl={`${import.meta.env.BASE_URL}earth.jpg`}
        lightsUrl={`${import.meta.env.BASE_URL}earth-lights.png`}
      />

      <div style={panel}>
        <label style={row}>
          numCols: {numCols}
          <input type="range" min={20} max={300} value={numCols} onChange={(e) => setNumCols(Number(e.target.value))} />
        </label>
        <label style={row}>
          speed: {speed.toFixed(2)}
          <input
            type="range"
            min={-2}
            max={2}
            step={0.05}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          />
        </label>
        <label style={row}>
          chars (dark → bright)
          <input
            type="text"
            value={chars}
            onChange={(e) => setChars(e.target.value)}
            style={{ font: 'inherit', background: '#000', color: '#fff', border: '1px solid #444', padding: 4 }}
          />
        </label>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={cityLights} onChange={(e) => setCityLights(e.target.checked)} />
          city lights
        </label>
      </div>
    </main>
  )
}

export default App
