import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { resolve } from 'node:path'

// https://vitejs.dev/config/
export default defineConfig({
  base: './',
  plugins: [svelte()],
  build: {
    target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
    sourcemap: true,
    rollupOptions: {
      // Pages secondaires : chacune est un point d'entrée séparé de l'appli
      // enseignant (pas une vue de ?view=, voir CLAUDE.md) — bundle JS/CSS
      // distinct, sans dépendance à store.ts/storage.ts/navigation.ts.
      //   eleve.html        : lecteur QCM autonome pour élèves
      //   anonyme.html      : sondage anonyme (poste enseignant)
      //   anonyme-scan.html : scan smartphone du sondage anonyme
      input: {
        main: resolve(__dirname, 'index.html'),
        eleve: resolve(__dirname, 'eleve.html'),
        anonyme: resolve(__dirname, 'anonyme.html'),
        anonymeScan: resolve(__dirname, 'anonyme-scan.html')
      }
    }
  }
})
