# react-ascii-globe

A React component that renders a spinning ASCII globe using WebGL2.

## Installation

```bash
npm install react-ascii-globe
```

## Usage

```tsx
import { AsciiGlobe } from 'react-ascii-globe'

function Hero() {
  return (
    <div style={{ width: 500, height: 500 }}>
      <AsciiGlobe numCols={100} speed={0.3} color="#00ff88" />
    </div>
  )
}
```

The globe fills its parent, so the parent needs a height. In the Next.js App Router, use it from a file that starts with `'use client'`.

## Props

All props are optional.

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `numCols` | `number` | `120` | Character columns across the canvas (10 to 400). |
| `speed` | `number` | `0.2` | Rotation speed in radians per second (-10 to 10). Negative spins the other way. |
| `chars` | `string` | `' .:-=+*#%@'` | Characters ordered dark to bright. |
| `color` | `string` | `'#ffffff'` | Character color. |
| `bgColor` | `string` | `'#000000'` | Background color. |
| `tilt` | `number` | `23.5` | Axial tilt in degrees (-90 to 90). |
| `draggable` | `boolean` | `true` | Drag to spin the globe. |
| `cityLights` | `boolean` | `true` | Show glowing city lights on the night side. |
| `cityColor` | `string` | `'#ffb547'` | Color of the city lights. |
| `earthUrl` | `string` | Earth, from jsDelivr | Map image to wrap around the globe. |
| `lightsUrl` | `string` | City lights, from jsDelivr | Map image of the city lights. |
| `className` | `string` | | Class for the wrapper element. |

## Images

By default the two map images load from the jsDelivr CDN. To host them yourself, copy `earth.jpg` and `earth-lights.png` from `node_modules/react-ascii-globe/public/` into your site and pass their URLs:

```tsx
<AsciiGlobe earthUrl="/earth.jpg" lightsUrl="/earth-lights.png" />
```

You can also use your own map, such as another planet. It should be equirectangular (a flat map twice as wide as it is tall). Images on another domain must be served with CORS headers.

## Development

```bash
npm install
npm run dev         # demo page
npm run build       # library, into dist/
npm run build:demo  # demo page as a website, into dist-demo/
```

## License

MIT
