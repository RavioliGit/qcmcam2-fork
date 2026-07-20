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

<div>
  <button class="button is-small mb-3" on:click={() => dispatch('back')}>
    <i class="ri-arrow-left-line"></i>&nbsp;Bibliothèques
  </button>

  {#if selectedFile !== null}
    <LibraryPreview
      {library}
      file={selectedFile}
      on:back={() => { selectedFile = null }}
    />
  {:else}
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
              class="button is-fullwidth is-justify-content-flex-start"
              disabled={!entry.isFolder && !looksLikeQcmFile(entry.name)}
              on:click={() => onEntryClick(entry)}
            >
              <i class={entry.isFolder ? 'ri-folder-line' : 'ri-file-text-line'}></i>&nbsp;{entry.name}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>
