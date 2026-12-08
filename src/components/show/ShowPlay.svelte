<script lang="ts">
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  // Grille de l'écran de projection, partagée par les composants show/
  // (les sélecteurs traversent leurs frontières, cf. l'en-tête du fichier).
  import '../../styles/show.css'
  export let showNamesOfStudents: (id?: string) => void
  export let showGoodAnswersOfStudents: (id?: string) => void
  export let showAnswersOfStudents: (id?: string) => void
  export let displayStatsOfAnswers: (id?: string) => void
  export let slideAddCache: (id?: string) => void
  export let nextQuestion: (id?: string) => void
  export let previousQuestion: (id?: string) => void
  export let showGoodAnswer: (id?: string) => void
  export let stopDetection: (id?: string) => boolean
  export let stopTimer: (id?: string) => void
  export let cancelShow: () => Promise<void>
  export let selectOneUser: (id?: string) => void
  export let selectUserHasGood: (id?: string) => void
  export let selectUserHasBad: (id?: string) => void
  export let closeSelectedUser: () => void

  export function launchCommand (command: string): void {
    let zero = ''
    if (command.indexOf('0') > 0) zero = '0'
    if (command.indexOf('hide') > 0) {
      slideAddCache(zero)
    } else if (command.indexOf('next') > 0) {
      // l'icône démarrer/stop est désormais gérée par nextQuestion() lui-même
      // (via setPlayButtonState) : la forcer ici sur "stop" écrasait l'état
      // "inactif/play" qu'il pose en atteignant la diapo FIN
      nextQuestion(zero)
    } else if (command.indexOf('prev') > 0) {
      previousQuestion(zero)
    } else if (command.indexOf('stoptimer') > 0) {
      stopTimer(zero)
    } else if (command.indexOf('goodAnswer') > 0) {
      showGoodAnswer(zero)
    } else if (command.indexOf('stop') > 0) {
      document.querySelectorAll('btn-')
      if (stopDetection(zero)) {
        if (zero === '') {
          document.querySelectorAll('#qcm-commands .ri-stop-large-line, #qcm-commands1 .ri-stop-large-line').forEach(el => { el.classList.remove('ri-stop-large-line'); el.classList.add('ri-play-large-line') })
        } else {
          document.querySelectorAll('#qcm-commands0 .ri-stop-large-line').forEach(el => { el.classList.remove('ri-stop-large-line'); el.classList.add('ri-play-large-line') })
        }
      } else {
        if (zero === '') {
          document.querySelectorAll('#qcm-commands .ri-play-large-line, #qcm-commands1 .ri-play-large-line').forEach(el => { el.classList.remove('ri-play-large-line'); el.classList.add('ri-stop-large-line') })
        } else {
          document.querySelectorAll('#qcm-commands0 .ri-play-large-line').forEach(el => { el.classList.remove('ri-play-large-line'); el.classList.add('ri-stop-large-line') })
        }
      }
    } else if (command.indexOf('stats') > 0) {
      displayStatsOfAnswers(zero)
    }
  }

</script>

{#key $currentLocale}
<div id="QCMCamShow" class="is-hidden">
  <header class="closeShowButton"><button class="delete closebutton" aria-label="close" on:click={() => { cancelShow().catch(err => { console.error(err) }) }}></button>
  </header>
  <div id="participant-container0" class="box">
    <button class="button" title={t('show.play.toggleNames')} on:click={() => { showNamesOfStudents('0') }}><i class="ri-list-ordered-2"></i></button>
    <button class="button" id="btn-showGoodAnswers0" title={t('show.play.showGoodAnswers')} on:click={() => { showGoodAnswersOfStudents('0') }}><i class="ri-check-line"></i></button>
    <button class="button" id="btn-showAnswers0" title={t('show.play.showAnswers0')} on:click={() => { showAnswersOfStudents('0') }}><i class="ri-mail-open-line"></i></button>
    <button class="button" id="btn-selectOneUser0" title={t('show.play.selectOneUser')} on:click={() => { selectOneUser('0') }}><i class="ri-user-search-line"></i></button>
    <button class="button" id="btn-selectUserHasGood0" title={t('show.play.selectUserHasGood')} on:click={() => { selectUserHasGood('0') }}><i class="ri-user-follow-line"></i></button>
    <button class="button" id="btn-selectUserHasBad0" title={t('show.play.selectUserHasBad')} on:click={() => { selectUserHasBad('0') }}><i class="ri-user-unfollow-line"></i></button>
    <div id="participant-list0"></div>
  </div>
  <article id="commands-container" class="box has-text-centered">
    <span id="qcm-commands">
    <button class="button" id="btn-slide-hide" title={t('show.play.hideQuestion')} on:click={() => launchCommand('btn-slide-hide')}><i class="ri-prohibited-2-line"></i></button> <button class="button" id="btn-slide-prev" title={t('show.play.previousQuestion')} on:click={() => launchCommand('btn-slide-prev')}><i class="ri-skip-left-line"></i></button> <button class="has-text-weight-bold button qcm-numero" id="qcm-numero"> 1 / 5 </button> <button class="button"
    id="btn-slide-next" on:click={() => launchCommand('btn-slide-next')}><i class="ri-skip-right-line"></i></button> <button class="button" id="btn-slide-goodAnswer" on:click={() => launchCommand('btn-slide-goodAnswer')}><i class="ri-check-line"></i></button>
    <button class="button" id="btn-slide-stats" on:click={() => launchCommand('btn-slide-stats')}><i class="ri-bar-chart-2-line"></i></button>
      <button class="button" id="btn-slide-stop" on:click={() => launchCommand('btn-slide-stop')}><i class="ri-stop-large-line"></i></button>
      <button class="button fork-stoptimer" id="btn-slide-stoptimer" title={t('fork.show.stopTimer')} on:click={() => launchCommand('btn-slide-stoptimer')}><i class="ri-timer-flash-line"></i><span>{t('fork.show.stopTimerShort')}</span></button></span>
  </article>
  <article id="camera-container" class="box">
    <img id="show-logo" title={t('show.play.logoTitle')} src="images/QCMCam-logo.png" alt={t('show.play.logoAlt')} class="is-pulled-left">
    <canvas id="cameraCopy"></canvas>
  </article>
  <div id="qcm-commands0"><button class="button" id="btn-slide-hide0" title={t('show.play.hideQuestion')} on:click={() => launchCommand('btn-slide-hide0')}><i class="ri-prohibited-2-line"></i></button> <button class="button" id="btn-slide-prev0" title={t('show.play.previousQuestion')} on:click={() => launchCommand('btn-slide-prev0')}><i class="ri-skip-left-line"></i></button> <button class="has-text-weight-bold button qcm-numero" id="qcm-numero0"> 1 / 5 </button> <button class="button"
    id="btn-slide-next0" on:click={() => launchCommand('btn-slide-next0')}><i class="ri-skip-right-line"></i></button> <button class="button" id="btn-slide-goodAnswer0" on:click={() => launchCommand('btn-slide-goodAnswer0')}><i class="ri-check-line"></i></button>
    <button class="button" id="btn-slide-stats0" on:click={() => launchCommand('btn-slide-stats0')}><i class="ri-bar-chart-2-line"></i></button>
    <button class="button" id="btn-slide-stop0" on:click={() => launchCommand('btn-slide-stop0')}><i class="ri-stop-large-line"></i></button>
    <button class="button fork-stoptimer" id="btn-slide-stoptimer0" title={t('fork.show.stopTimer')} on:click={() => launchCommand('btn-slide-stoptimer0')}><i class="ri-timer-flash-line"></i></button></div>
  <div id="qcm-container0" class="box qcm-container">
  </div>
  <div id="qcm-commands1"><button class="button" id="btn-slide-hide1" title={t('show.play.hideQuestion')} on:click={() => launchCommand('btn-slide-hide')}><i class="ri-prohibited-2-line"></i></button> <button class="button" id="btn-slide-prev1" title={t('show.play.previousQuestion')} on:click={() => launchCommand('btn-slide-prev')}><i class="ri-skip-left-line"></i></button> <button class="has-text-weight-bold button qcm-numero" id="qcm-numero1"> 1 / 5 </button> <button class="button"
    id="btn-slide-next1" on:click={() => launchCommand('btn-slide-next1')}><i class="ri-skip-right-line"></i></button> <button class="button" id="btn-slide-goodAnswer1" on:click={() => launchCommand('btn-slide-goodAnswer')}><i class="ri-question-mark"></i></button>
    <button class="button" id="btn-slide-stats1" on:click={() => launchCommand('btn-slide-stats')}><i class="ri-bar-chart-2-line"></i></button>
    <button class="button" id="btn-slide-stop1" on:click={() => launchCommand('btn-slide-stop')}><i class="ri-stop-large-line"></i></button>
    <button class="button fork-stoptimer" id="btn-slide-stoptimer1" title={t('fork.show.stopTimer')} on:click={() => launchCommand('btn-slide-stoptimer')}><i class="ri-timer-flash-line"></i></button></div>
  <div id="qcm-container" class="box qcm-container">
  </div>
  <div id="participant-container" class="box">
    <button class="button" title={t('show.play.toggleNames')} on:click={() => { showNamesOfStudents() }}><i class="ri-list-ordered-2"></i></button>
    <button class="button" id="btn-showGoodAnswers" title={t('show.play.showGoodAnswers')} on:click={() => { showGoodAnswersOfStudents() }}><i class="ri-check-line"></i></button>
    <button class="button" id="btn-showAnswers" title={t('show.play.showAnswers')} on:click={() => { showAnswersOfStudents() }}><i class="ri-mail-open-line"></i></button>
    <button class="button" id="btn-selectOneUser" title={t('show.play.selectOneUser')} on:click={() => { selectOneUser() }}><i class="ri-user-search-line"></i></button>
    <button class="button" id="btn-selectUserHasGood" title={t('show.play.selectUserHasGood')} on:click={() => { selectUserHasGood() }}><i class="ri-user-follow-line"></i></button>
    <button class="button" id="btn-selectUserHasBad" title={t('show.play.selectUserHasBad')} on:click={() => { selectUserHasBad() }}><i class="ri-user-unfollow-line"></i></button>
    <p id="fork-answered-count" class="fork-answered-count"></p>
    <div id="participant-list"></div>
  </div>
  <div id="selected-user-modal" class="modal selected-user-modal">
    <div class="modal-background" on:click|self={() => { closeSelectedUser() }}></div>
    <div class="modal-content">
      <button class="delete is-large selected-user-modal-close" aria-label="close" on:click={() => { closeSelectedUser() }}></button>
      <p id="selected-user-name"></p>
    </div>
  </div>
</div>
{/key}
