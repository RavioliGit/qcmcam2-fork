<script lang="ts">
  import { createEventDispatcher } from 'svelte'
  import { t } from '../../lib/ts/services/i18n'
  import type { EleveAttempt } from '../../lib/ts/services/eleveStorage'
  import EleveStars from './EleveStars.svelte'

  export let attempts: EleveAttempt[]

  const dispatch = createEventDispatcher<{ retry: EleveAttempt, back: void }>()

  interface HistoryGroup {
    qcmKey: string
    qcmName: string
    best: EleveAttempt
    all: EleveAttempt[] // triées par date décroissante (ordre de listAttempts()), best inclus
  }

  // Un seul meilleur score affiché par QCM ; le détail complet reste
  // accessible via "Voir tout" (état d'expansion géré séparément, voir
  // expandedKeys ci-dessous — pas dérivé de ce recalcul, pour ne pas se
  // réinitialiser à chaque rafraîchissement de attempts).
  function buildGroups (list: EleveAttempt[]): HistoryGroup[] {
    const byKey = new Map<string, EleveAttempt[]>()
    for (const attempt of list) {
      const group = byKey.get(attempt.qcmKey)
      if (group === undefined) byKey.set(attempt.qcmKey, [attempt])
      else group.push(attempt)
    }
    return Array.from(byKey.entries()).map(([qcmKey, all]) => ({
      qcmKey,
      qcmName: all[0].qcmName,
      best: all.reduce((a, b) => (b.score / b.total > a.score / a.total ? b : a)),
      all
    }))
  }

  let expandedKeys = new Set<string>()

  function toggle (qcmKey: string): void {
    const next = new Set(expandedKeys)
    if (next.has(qcmKey)) next.delete(qcmKey)
    else next.add(qcmKey)
    expandedKeys = next
  }

  $: groups = buildGroups(attempts)
</script>

<div class="eleve-history">
  <h1 class="title is-4">{t('eleve.history.title')}</h1>
  {#if groups.length === 0}
    <p>{t('eleve.history.empty')}</p>
  {:else}
    <ul class="eleve-history-list">
      {#each groups as group (group.qcmKey)}
        <li class="eleve-history-item">
          <div class="eleve-history-row">
            <div class="eleve-history-info">
              <span class="eleve-history-name">{group.qcmName}</span>
              <EleveStars score={group.best.score} total={group.best.total} />
            </div>
            <div class="eleve-history-actions">
              {#if group.all.length > 1}
                <button class="button is-small" on:click={() => toggle(group.qcmKey)}>
                  {expandedKeys.has(group.qcmKey) ? t('eleve.history.collapse') : t('eleve.history.expand', { count: group.all.length })}
                </button>
              {/if}
              <button class="button is-small is-link" on:click={() => dispatch('retry', group.best)}>{t('eleve.history.retry')}</button>
            </div>
          </div>
          {#if expandedKeys.has(group.qcmKey)}
            <ul class="eleve-history-sublist">
              {#each group.all as attempt (attempt.uid)}
                <li class="eleve-history-subitem">
                  <span class="eleve-history-date">{new Date(attempt.date).toLocaleString()}</span>
                  <EleveStars score={attempt.score} total={attempt.total} />
                </li>
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>
