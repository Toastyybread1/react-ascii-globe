// Lets TypeScript accept `import source from './shader.glsl'`.
// vite-plugin-glsl turns the file into a default-exported string at build time.
declare module '*.glsl' {
  const source: string
  export default source
}
