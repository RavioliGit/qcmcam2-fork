<script lang="ts">
  import { createEventDispatcher } from 'svelte'
  import { t } from '../../lib/ts/services/i18n'
  import type { EleveAttempt } from '../../lib/ts/services/eleveStorage'
  import { deleteAttemptsForQcm } from '../../lib/ts/services/eleveStorage'
  import { reminderDisplay, type ReminderDisplay } from '../../lib/ts/services/eleveReminder'
  import EleveStars from './EleveStars.svelte'

  export let attempts: EleveAttempt[]

  const dispatch = createEventDispatcher<{ retry: EleveAttempt, back: void, deleted: void }>()

  interface HistoryGroup {
    qcmKey: string
    qcmName: string
    best: EleveAttempt
    all: EleveAttempt[] // triées par date décroissante (ordre de listAttempts()), best inclus
    reminder: ReminderDisplay | null
  }

  // Un seul meilleur score affiché par QCM ; le détail complet reste
  // accessible via "Voir tout" (état d'expansion géré séparément, voir
  // expandedKeys ci-dessous — pas dérivé de ce recalcul, pour ne pas se
  // réinitialiser à chaque rafraîchissement de attempts).
  //
  // Tri : QCM à refaire (rappel en retard) en tête, le reste dans l'ordre
  // chronologique par défaut (le plus récemment joué en premier, hérité de
  // l'ordre de listAttempts() puisque le Map garde l'ordre de première
  // rencontre dans la liste triée par date décroissante).
  function buildGroups (list: EleveAttempt[]): HistoryGroup[] {
    const byKey = new Map<string, EleveAttempt[]>()
    for (const attempt of list) {
      const group = byKey.get(attempt.qcmKey)
      if (group === undefined) byKey.set(attempt.qcmKey, [attempt])
      else group.push(attempt)
    }
    const groups = Array.from(byKey.entries()).map(([qcmKey, all]) => ({
      qcmKey,
      qcmName: all[0].qcmName,
      best: all.reduce((a, b) => (b.score / b.total > a.score / a.total ? b : a)),
      all,
      reminder: reminderDisplay(all)
    }))
    const due = groups.filter((g) => g.reminder?.overdue === true)
    const notDue = groups.filter((g) => g.reminder?.overdue !== true)
    return [...due, ...notDue]
  }

  let expandedKeys = new Set<string>()

  function toggle (qcmKey: string): void {
    const next = new Set(expandedKeys)
    if (next.has(qcmKey)) next.delete(qcmKey)
    else next.add(qcmKey)
    expandedKeys = next
  }

  async function onDelete (group: HistoryGroup): Promise<void> {
    if (!confirm(t('eleve.history.delete.confirm', { name: group.qcmName }))) return
    await deleteAttemptsForQcm(group.qcmKey)
    dispatch('deleted')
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
              {#if group.reminder !== null}
                <span class="eleve-history-reminder {group.reminder.overdue ? 'is-due' : ''}">
                  {#if group.reminder.overdue}
                    {t('eleve.history.reminder.overdue', { stage: t(`eleve.history.reminder.stage.${group.reminder.stageIndex}`) })}
                  {:else if group.reminder.daysLeft === 1}
                    {t('eleve.history.reminder.dueInOne')}
                  {:else}
                    {t('eleve.history.reminder.dueIn', { days: group.reminder.daysLeft })}
                  {/if}
                </span>
              {/if}
            </div>
            <div class="eleve-history-actions">
              {#if group.all.length > 1}
                <button
                  class="button is-small"
                  title={expandedKeys.has(group.qcmKey) ? t('eleve.history.collapse') : t('eleve.history.expand', { count: group.all.length })}
                  aria-label={expandedKeys.has(group.qcmKey) ? t('eleve.history.collapse') : t('eleve.history.expand', { count: group.all.length })}
                  on:click={() => toggle(group.qcmKey)}
                >
                  <i class={expandedKeys.has(group.qcmKey) ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line'}></i>{group.all.length}
                </button>
              {/if}
              <button class="button is-small is-link" title={t('eleve.history.retry')} aria-label={t('eleve.history.retry')} on:click={() => dispatch('retry', group.best)}>
                <i class="ri-refresh-line"></i>
              </button>
              <button class="button is-small is-danger" title={t('eleve.history.delete')} aria-label={t('eleve.history.delete')} on:click={() => onDelete(group)}>
                <i class="ri-delete-bin-line"></i>
              </button>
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
