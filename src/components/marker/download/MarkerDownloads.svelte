<script lang="ts">
  import { goToView } from '../../../lib/ts/services/navigation'
  import { t, currentLocale } from '../../../lib/ts/services/i18n'

</script>

{#key $currentLocale}
<div class="tab" style="margin: 3em;">
  <div class="columns">
    <div class="column is-one-third">
      <img src="images/markers.png" alt={t('marker.hero.alt')}>
    </div>
    <div class="column">
      <h2 class="title">{t('marker.title')}</h2>
      <div class="p-4">
        <p>{t('marker.intro.p1')}</p>
        <p>{t('marker.intro.p2')}</p>
        <p>{t('marker.intro.p3')}</p>
      </div>
    </div>
  </div>
  <div class="columns is-align-items-stretch">
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
            <h2 class="title card-header-title">{t('marker.cards.a5.title')}</h2>
        </header>
        <div class="card-content">
          <b>{t('marker.cards.a5.range')}</b>
          <div class="is-small">{t('marker.cards.a5.desc')}</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a href="docs/Cartes aruco 4 bits 1_30 A5.pdf" target="_blank">
              <i class="ri-file-download-line qm-rel-top1"></i> {t('marker.cards.download')}
          </a>
        </footer>
      </div>
    </div>
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
          <h2 class="title card-header-title">{t('marker.cards.a5plus.title')}</h2>
        </header>
        <div class="card-content">
          <b>{t('marker.cards.a5plus.range')}</b>
          <div class="is-small">{t('marker.cards.a5plus.desc')}</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a href="docs/Cartes aruco 4 bits 31_60 A5.pdf" target="_blank">
            <i class="ri-file-download-line qm-rel-top1"></i> {t('marker.cards.download')}
          </a>
        </footer>
      </div>
    </div>
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
          <h2 class="title card-header-title">{t('marker.cards.a4pp.title')}</h2>
        </header>
        <div class="card-content">
          <b>{t('marker.cards.a4pp.range')}</b>
          <div class="is-small">{t('marker.cards.a4pp.desc')}</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a href="docs/Cartes aruco 4 bits 61_90 A4.pdf" target="_blank">
            <i class="ri-file-download-line qm-rel-top1"></i> {t('marker.cards.download')}
          </a>
        </footer>
      </div>
    </div>
  </div>
  <div class="columns is-align-items-stretch">
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
          <h2 class="title card-header-title">{t('marker.cards.a4.title')}</h2>
        </header>
        <div class="card-content">
          <b>{t('marker.cards.a4.range')}</b>
          <div class="is-small">{t('marker.cards.a4.desc')}</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a href="docs/Cartes aruco 4 bits 1_30 A4.pdf" target="_blank">
            <i class="ri-file-download-line qm-rel-top1"></i> {t('marker.cards.download')}
          </a>
        </footer>
      </div>
    </div>
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
          <h2 class="card-header-title title">{t('marker.cards.a4plus.title')}</h2>
        </header>
        <div class="card-content">
          <b>{t('marker.cards.a4plus.range')}</b>
          <div class="is-small">{t('marker.cards.a4plus.desc')}</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a href="docs/Cartes aruco 4 bits 31_60 A4.pdf" target="_blank">
            <i class="ri-file-download-line qm-rel-top1"></i> {t('marker.cards.download')}
          </a>
        </footer>
      </div>
    </div>
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
          <h2 class="card-header-title title">{t('marker.cards.generator.title')}</h2>
        </header>
        <div class="card-content">
          <b>{t('marker.cards.generator.range')}</b>
          <div class="is-small">{t('marker.cards.generator.desc')}</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a
            href="?view=marker&action=generate"
            on:click={(mouseEvent) => goToView(mouseEvent, 'marker', 'generate')}
          >
            <i class="ri-external-link-line qm-rel-top1"></i> {t('marker.cards.open')}
          </a>
        </footer>
      </div>
    </div>
  </div>
</div>
{/key}
