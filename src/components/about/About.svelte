<script lang="ts">
  import { onMount } from 'svelte'
  import slider from '../../lib/ts/services/slider'
  import utils from '../../lib/ts/services/utils'
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  import { goToView } from '../../lib/ts/services/navigation'

  onMount(() => {
    slider.checkUsageButtons()
    cameraInterface(slider.params())
  })
  function cameraInterface (diapo: { firstSlide?: string, numberOfQuestions?: number, camera: any, mode?: string }) {
    if (diapo.camera === 'local') {
      utils.DOM.removeClass('videotest', 'is-hidden')
    }
  }
</script>

{#key $currentLocale}
<div class="tab">
  <div class="columns" style="margin: 6em;">
    <div class="column is-one-quarter">
      <img src="images/QCMCam-logobig.png" alt="Logo QCMCam">
    </div>
    <div class="column">
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      <p class="block">{@html t('about.intro1')}</p>
      <p class="block">{t('about.intro2')}</p>
        <h2>
          <i class="ri-copyleft-fill qm-rel-top1"></i> {t('about.license.title')}
        </h2>
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        <p>{@html t('about.license.text')}</p>
        <p class="block">
          <a href="?view=legal" on:click={(e) => goToView(e, 'legal')}>
            <i class="ri-scales-3-line qm-rel-top1"></i> {t('header.nav.legal')}
          </a>
        </p>
    </div>
  </div>
  <div class="columns" style="margin: 3em 6em;">
    <div class="column">
      <h2 class="title">
        <i class="ri-spy-line qm-rel-top1"></i> {t('about.author.title')}
      </h2>
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      <p>{@html t('about.author.text')}</p>
    </div>
    <div class="column is-one-quarter">
      <img src="images/undraw_teaching_re_g7e3.svg" alt="open source" style="max-width: 100%;">
    </div>
  </div>
  <div class="columns" style="margin: 3em 6em;">
    <div class="column is-one-quarter">
      <img src="images/undraw_open_source_-1-qxw.svg" alt="open source" style="max-width: 100%;">
    </div>
    <div class="column container">
      <h2 class="title">
        <i class="ri-git-repository-line qm-rel-top1"></i> {t('about.sources.title')}
      </h2>
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      <p class="block">{@html t('about.sources.text1')}</p>
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      <p class="block">{@html t('about.sources.text2')}</p>
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      <p class="block">{@html t('about.sources.text3')}</p>
    </div>
  </div>
  <div class="columns" style="margin: 3em 6em;">
    <div class="column">
      <h2 class="title">
        <i class="ri-translate-2 qm-rel-top1"></i> {t('about.translation.title')}
      </h2>
      <p class="block">{t('about.translation.text1')}</p>
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      <p class="block">{@html t('about.translation.text2')}</p>
    </div>
  </div>
  <div class="content columns" style="margin: 3em 6em;">
    <div class="column">
      <div class="">
        <div class="">
          <h2 class="title">
            <i class="ri-git-repository-line qm-rel-top1"></i> {t('about.libraries.title')}
          </h2>
          <header class="">
            <h2>openCV.js</h2>
          </header>
          <div class="">
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            <p>{@html t('about.libraries.opencv.text')}</p>
          </div>
          <footer class="">
            <a href="https://opensource.org/licenses/BSD-3-Clause">
              <h4>{t('about.libraries.opencv.license')}</h4>
            </a>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>Aruco.js</h2>
          </header>
          <div class="w3-container">
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            <p>{@html t('about.libraries.aruco.text')}</p>
          </div>
          <footer class="">
            <h4>
              <a href="https://www.freebsd.org/copyright/license/">{t('about.libraries.aruco.license')}</a>
            </h4>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>Download.js</h2>
          </header>
          <div class="">
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            <p>{@html t('about.libraries.downloadjs.text')}</p>
          </div>
          <footer class="">
            <a href="http://creativecommons.org/licenses/by/4.0/">
              <h4>{t('about.libraries.downloadjs.license')}</h4>
            </a>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>Images</h2>
          </header>
          <div class="">
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            <p>{@html t('about.libraries.images.text1')}</p>
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            <p>{@html t('about.libraries.images.text2')}</p>
          </div>
          <footer class="">
            <a href="https://undraw.co/license">
              <h4>{t('about.libraries.images.license')}</h4>
            </a>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>Icones</h2>
          </header>
          <div class="">
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            <p>{@html t('about.libraries.icons.text')}</p>
          </div>
          <footer class="">
            <a href="https://github.com/Remix-Design/RemixIcon/blob/master/License">
              <h4>{t('about.libraries.icons.license')}</h4>
            </a>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>CKEditor</h2>
          </header>
          <div class="">
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            <p>{@html t('about.libraries.ckeditor.text')}</p>
          </div>
          <footer class="">
            <a href="https://ckeditor.com/legal/ckeditor-oss-license/">
              <h4>{t('about.libraries.ckeditor.license')}</h4>
            </a>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>Katex</h2>
          </header>
          <div class="">
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            <p>{@html t('about.libraries.katex.text')}</p>
          </div>
          <footer class="">
            <a href="https://github.com/KaTeX/KaTeX/blob/main/LICENSE">
              <h4>{t('about.libraries.katex.license')}</h4>
            </a>
          </footer>
        </div>
      </div>
    </div>
    <div class="column is-one-quarter">
      <img src="images/undraw_scientist_ft0o.svg" alt="open source" style="max-width: 100%;">
    </div>
  </div>
</div>
{/key}
