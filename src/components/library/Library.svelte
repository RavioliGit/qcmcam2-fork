<script lang="ts">
  import { onMount } from 'svelte'
  import { loadLibraries, addLibraryByLink, removeLibrary, type Library } from '../../lib/ts/services/nextcloudLibraries'
  import LibraryBrowser from './LibraryBrowser.svelte'

  let libraries: Library[] = []
  let selectedLibrary: Library | null = null
  let showAddForm = false
  let newLibraryUrl = ''
  let newLibraryName = ''
  let addError = ''

  onMount(() => { void refreshLibraries() })

  async function refreshLibraries (): Promise<void> {
    libraries = await loadLibraries()
  }

  async function onAddLibrary (): Promise<void> {
    addError = ''
    try {
      await addLibraryByLink(newLibraryUrl, newLibraryName)
      newLibraryUrl = ''
      newLibraryName = ''
      showAddForm = false
      await refreshLibraries()
    } catch (e) {
      addError = e instanceof Error ? e.message : "Impossible d'ajouter cette bibliothèque."
    }
  }

  async function onRemoveLibrary (library: Library): Promise<void> {
    if (!confirm('Retirer la bibliothèque "' + library.name + '" ?')) return
    await removeLibrary(library.id)
    await refreshLibraries()
  }
</script>

<div class="tab">
  {#if selectedLibrary !== null}
    <div class="p-3">
      <LibraryBrowser
        library={selectedLibrary}
        on:back={() => { selectedLibrary = null }}
      />
    </div>
  {:else}
    <div class="p-3">
      <h2 class="title">Bibliothèques de QCM</h2>
      <p class="mb-4">
        Parcourez des QCM partagés par d'autres enseignants sur des partages Nextcloud publics
        (par exemple sur le « nuage » Apps Éducation) et importez-les dans votre bibliothèque
        personnelle.
      </p>

      {#if libraries.length === 0}
        <p class="has-text-grey mb-4">Aucune bibliothèque configurée pour l'instant.</p>
      {:else}
        <ul class="menu-list mb-4">
          {#each libraries as library (library.id)}
            <li class="is-flex is-align-items-center is-justify-content-space-between mb-2">
              <span>
                <i class="ri-folder-cloud-line mr-1"></i>
                {library.name}
                <span class="has-text-grey is-size-7">({library.instance})</span>
              </span>
              <span>
                <button class="button is-small" on:click={() => { selectedLibrary = library }}>
                  <i class="ri-folder-open-line"></i>&nbsp;Parcourir
                </button>
                {#if !library.builtin}
                  <button
                    class="button is-small is-danger is-outlined"
                    title="Retirer cette bibliothèque"
                    on:click={() => { void onRemoveLibrary(library) }}
                  >
                    <i class="ri-delete-bin-line"></i>
                  </button>
                {/if}
              </span>
            </li>
          {/each}
        </ul>
      {/if}

      {#if showAddForm}
        <div class="box" style="max-width: 32em;">
          <div class="field">
            <label class="label" for="library-share-url">Lien de partage Nextcloud</label>
            <input
              id="library-share-url"
              class="input"
              type="text"
              placeholder="https://<instance>/s/<jeton>"
              bind:value={newLibraryUrl}
            >
          </div>
          <div class="field">
            <label class="label" for="library-name">Nom affiché (optionnel)</label>
            <input
              id="library-name"
              class="input"
              type="text"
              placeholder="Nom de la bibliothèque"
              bind:value={newLibraryName}
            >
          </div>
          {#if addError !== ''}
            <p class="has-text-danger mb-2">{addError}</p>
          {/if}
          <div class="field is-grouped">
            <button class="button is-link" on:click={() => { void onAddLibrary() }}>Ajouter</button>
            <button class="button" on:click={() => { showAddForm = false; addError = '' }}>Annuler</button>
          </div>
        </div>
      {:else}
        <button class="button" on:click={() => { showAddForm = true }}>
          <i class="ri-add-line"></i>&nbsp;Ajouter une bibliothèque
        </button>
      {/if}
    </div>
  {/if}
</div>
