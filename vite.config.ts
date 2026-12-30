import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'
import glsl from 'vite-plugin-glsl'

const { version } = JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string }

// `npm run dev`        → demo page (index.html + src/App.tsx)
// `npm run build`      → the npm library, from src/index.ts, into dist/
// `npm run build:demo` → the demo page as a website, into dist-demo/
export default defineConfig(({ mode }) => {
  const isDemo = mode === 'demo'
  return {
    // Replaced with the real version at build time (used for the default image URLs).
    define: { __PKG_VERSION__: JSON.stringify(version) },
    plugins: [
      react(),
      glsl({ minify: !isDemo }),
      !isDemo &&
        dts({
          outDirs: 'dist',
          tsconfigPath: './tsconfig.app.json',
          entryRoot: 'src',
          exclude: ['src/App.tsx', 'src/main.tsx'],
        }),
    ],
    build: isDemo
      ? { outDir: 'dist-demo' }
      : {
          copyPublicDir: false,
          lib: {
            entry: 'src/index.ts',
            name: 'ReactAsciiGlobe',
            fileName: 'react-ascii-globe',
            formats: ['es', 'umd'],
          },
          rollupOptions: {
            // Use the React already in the user's app instead of bundling a second copy.
            external: ['react', 'react-dom', 'react/jsx-runtime'],
            output: {
              globals: {
                react: 'React',
                'react-dom': 'ReactDOM',
                'react/jsx-runtime': 'ReactJSXRuntime',
              },
            },
          },
        },
  }
})
