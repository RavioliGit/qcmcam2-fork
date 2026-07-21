<script lang="ts">
  import { createEventDispatcher, onMount } from 'svelte'
  import type { Library } from '../../lib/ts/services/nextcloudLibraries'
  import { listFolder, looksLikeQcmFile, NextcloudError, type NextcloudEntry } from '../../lib/ts/services/nextcloudClient'
  import storage from '../../lib/ts/services/storage'
  import LibraryPreview from './LibraryPreview.svelte'

  export let library: Library

  const dispatch = createEventDispatcher<{ back: void }>()
  const CACHE_TTL_MS = 5 * 60 * 1000

  let currentPath = ''
  let entries: NextcloudEntry[] = []
  let loading = false
  let errorMessage = ''
  let selectedFile: NextcloudEntry | null = null

  $: crumbs = breadcrumbSegments(currentPath)

  onMount(() => { void load('') })

  function cacheKey (path: string): string {
    return 'QCMCamNextcloudCache:' + library.instance + ':' + library.token + ':' + path
  }

  function sortEntries (list: NextcloudEntry[]): NextcloudEntry[] {
    return [...list].sort((a, b) => {
      if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1
      return a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' })
    })
  }

  function breadcrumbSegments (path: string): Array<{ label: string, path: string }> {
    const segments = path.split('/').filter((segment) => segment !== '')
    const crumbs: Array<{ label: string, path: string }> = [{ label: library.name, path: '' }]
    let accumulated = ''
    for (const segment of segments) {
      accumulated = accumulated === '' ? segment : accumulated + '/' + segment
      crumbs.push({ label: segment, path: accumulated })
    }
    return crumbs
  }

  async function load (path: string, forceRefresh = false): Promise<void> {
    loading = true
    errorMessage = ''
    selectedFile = null
    currentPath = path

    if (!forceRefresh) {
      const cached = storage.session.get(cacheKey(path))
      if (cached !== undefined) {
        try {
          const parsedCache = JSON.parse(cached) as { timestamp: number, entries: NextcloudEntry[] }
          if (Date.now() - parsedCache.timestamp < CACHE_TTL_MS) {
            entries = sortEntries(parsedCache.entries)
            loading = false
            return
          }
        } catch (e) {
          // cache corrompu : on ignore et on recharge depuis le proxy
        }
      }
    }

    try {
      const result = await listFolder({ instance: library.instance, token: library.token }, path)
      entries = sortEntries(result)
      storage.session.set(cacheKey(path), JSON.stringify({ timestamp: Date.now(), entries: result }))
    } catch (e) {
      entries = []
      errorMessage = e instanceof NextcloudError ? e.message : 'Le proxy est injoignable, réessayez plus tard.'
    }
    loading = false
  }

  function onEntryClick (entry: NextcloudEntry): void {
    if (entry.isFolder) {
      void load(entry.path)
    } else if (looksLikeQcmFile(entry.name)) {
      selectedFile = entry
    }
  }
</script>

<div class="library-browser-layout">
  <div class="library-browser-files">
    <button class="button is-small mb-3" on:click={() => dispatch('back')}>
      <i class="ri-arrow-left-line"></i>&nbsp;Bibliothèques
    </button>

    <nav class="breadcrumb mb-3" aria-label="fil d'ariane">
      <ul>
        {#each crumbs as crumb, index (crumb.path)}
          <li class={index === crumbs.length - 1 ? 'is-active' : ''}>
            {#if index === crumbs.length - 1}
              <span>{crumb.label}</span>
            {:else}
              <a href="#folder-{crumb.path}" on:click|preventDefault={() => { void load(crumb.path) }}>{crumb.label}</a>
            {/if}
          </li>
        {/each}
      </ul>
    </nav>

    <button class="button is-small mb-3" on:click={() => { void load(currentPath, true) }}>
      <i class="ri-refresh-line"></i>&nbsp;Rafraîchir
    </button>

    {#if loading}
      <p>Chargement…</p>
    {:else if errorMessage !== ''}
      <p class="has-text-danger">{errorMessage}</p>
    {:else if entries.length === 0}
      <p class="has-text-grey">Dossier vide.</p>
    {:else}
      <ul class="menu-list">
        {#each entries as entry (entry.path)}
          <li>
            <button
              class="button is-fullwidth is-justify-content-flex-start {selectedFile?.path === entry.path ? 'is-active' : ''}"
              disabled={!entry.isFolder && !looksLikeQcmFile(entry.name)}
              on:click={() => onEntryClick(entry)}
            >
              <i class={entry.isFolder ? 'ri-folder-line' : 'ri-file-text-line'}></i>&nbsp;{entry.name}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  <div class="library-browser-preview">
    {#if selectedFile !== null}
      {#key selectedFile.path}
        <LibraryPreview {library} file={selectedFile} />
      {/key}
    {:else}
      <p class="has-text-grey py-6 has-text-centered">
        <i class="ri-arrow-left-line"></i> Sélectionnez un fichier QCM à gauche pour le prévisualiser.
      </p>
    {/if}
  </div>
</div>

<style>
  /* Aperçu à droite du navigateur plutôt qu'en remplacement de la liste :
     cliquer un autre fichier change juste le contenu du volet de droite,
     sans avoir à revenir en arrière au préalable. Même technique que
     .qcm-edition-markdown-panes (QCMEditionMarkdown.svelte) pour des
     ascenseurs indépendants : une hauteur explicite sur la ligne (pas
     min-height, qui ne plafonne rien sans cascade height:100% depuis
     html/body dans cette appli) + overflow-y:auto sur chaque volet.
  */
  .library-browser-layout {
    display: flex;
    gap: 1.5em;
    height: calc(100vh - 140px);
  }
  .library-browser-files {
    flex: 0 0 34%;
    min-width: 18em;
    overflow-y: auto;
    overflow-x: hidden;
  }
  .library-browser-preview {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
    border-left: 1px solid #ddd;
    padding-left: 1.5em;
  }
  /* Fichier actuellement prévisualisé, repéré en bleu — is-active est déjà
     réattribué de façon réactive à chaque clic (selectedFile?.path ===
     entry.path), donc un seul fichier à la fois porte cette classe : changer
     de fichier retire automatiquement la couleur de l'ancien sans code
     supplémentaire, il ne manquait que le style visuel lui-même (Bulma seul
     ne colore pas .is-active sur un bouton nu). */
  .library-browser-files .button.is-active {
    color: #1a5cff;
    font-weight: bold;
  }
</style>
