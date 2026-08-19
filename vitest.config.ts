import { defineConfig } from 'vitest/config'

// Tests de modules purs uniquement (voir docs/superpowers/specs/…-design.md) :
// pas de composant Svelte, pas de DOM. environment 'node' est donc suffisant,
// et impose en retour de ne rien tester qui dépende de DOMParser.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node'
  }
})
