<script lang="ts">
  import { currentLocale } from '../../lib/ts/services/i18n'
  import { goToView } from '../../lib/ts/services/navigation'

  // Exception assumée à l'i18n du reste de l'appli (docs/specs/i18n.md) : ces
  // textes sont rédigés en droit français et une traduction non relue par un
  // juriste créerait plus de risque qu'elle n'en réglerait. Le contenu est donc
  // en français dans le gabarit, et les autres locales affichent l'encadré
  // ci-dessous rappelant que la version française est la seule faisant foi.
  // Si une traduction est un jour commandée, basculer ces blocs vers
  // src/lib/ts/locales/legal/<code>.ts comme les autres domaines.

  const LAST_UPDATE = '30 juillet 2026'
  const CONTACT_EMAIL = 'contact@qcmcam.net'
</script>

<div class="tab">
  <div class="columns" style="margin: 3em 6em;">
    <!-- « content » est nécessaire pour que Bulma rende les puces et les marges
         des <ul> : sans lui, les listes s'affichent comme des blocs collés
         (même raison qu'About.svelte pour sa liste de bibliothèques). -->
    <div class="column content">

      {#if $currentLocale !== 'fr'}
        <div class="notification is-warning">
          These legal notices are only available in French, the sole authoritative
          version. / Diese rechtlichen Hinweise liegen nur auf Französisch vor. /
          Queste note legali sono disponibili solo in francese. / Estas notas
          legales solo están disponibles en francés.
        </div>
      {/if}

      <h1 class="title">Informations légales</h1>
      <p class="block">
        <em>Dernière mise à jour : {LAST_UPDATE}.</em>
      </p>
      <ul class="block">
        <li><a href="#mentions">1. Mentions légales</a></li>
        <li><a href="#donnees">2. Données personnelles</a></li>
        <li><a href="#cgu">3. Conditions générales d'utilisation</a></li>
      </ul>

      <hr>

      <!-- ================= 1. MENTIONS LÉGALES ================= -->
      <h2 class="title" id="mentions">1. Mentions légales</h2>

      <h3 class="subtitle">Éditeur du site</h3>
      <p class="block">
        Le site <b>q2.qcmcam.net</b> est édité par <b>Sébastien COGEZ</b>, personne
        physique agissant à titre non professionnel.
      </p>
      <p class="block">
        Conformément à l'article 6-III-2 de la loi n° 2004-575 du 21 juin 2004 pour
        la confiance dans l'économie numérique, l'éditeur, en sa qualité de personne
        physique éditant un site à titre non professionnel, ne publie pas son adresse
        postale ; celle-ci est communiquée aux hébergeurs mentionnés ci-dessous, qui
        la tiennent à la disposition des autorités judiciaires.
      </p>
      <p class="block">
        Directeur de la publication : Sébastien COGEZ.<br>
        Contact : <a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a>
      </p>

      <h3 class="subtitle">Hébergement</h3>
      <p class="block">
        Le site et ses services PHP (<b>q2.qcmcam.net</b>) sont hébergés par :
      </p>
      <p class="block">
        <b>o2switch</b> — SAS au capital de 100 000 €<br>
        Chemin des Pardiaux, 63000 Clermont-Ferrand, France<br>
        RCS Clermont-Ferrand, SIREN 510 909 807<br>
        Téléphone : 04 44 44 60 40
      </p>
      <p class="block">
        Les services temps réel nécessaires au scan par smartphone
        (<b>peer.qcmcam.net</b>, serveur de signalement, et <b>turn.qcmcam.net</b>,
        serveur de relais média) sont hébergés sur un serveur privé virtuel loué chez :
      </p>
      <p class="block">
        <b>OVH</b> — SAS au capital de 10 174 560 €<br>
        2 rue Kellermann, 59100 Roubaix, France<br>
        RCS Lille Métropole 424 761 419
      </p>
      <p class="block">
        L'application est par ailleurs publiée en miroir à l'adresse
        <a href="https://qcmcam.forge.apps.education.fr/qcmcam2">qcmcam.forge.apps.education.fr/qcmcam2</a>,
        hébergée par la <b>Forge des communs numériques éducatifs</b>
        (<a href="https://forge.apps.education.fr">forge.apps.education.fr</a>), plateforme
        du ministère de l'Éducation nationale opérée par la direction du numérique pour
        l'éducation (DNE). Les conditions propres à cette plateforme s'appliquent à cette
        version, en complément du présent document.
      </p>
      <p class="block">
        L'ensemble de ces serveurs est situé en France, donc dans l'Union européenne.
      </p>

      <h3 class="subtitle">Propriété intellectuelle</h3>
      <p class="block">
        Le code source de QCMCam est un logiciel libre distribué sous licence
        <a href="https://www.apache.org/licenses/LICENSE-2.0">Apache 2.0</a>. Il peut
        être consulté, réutilisé et modifié dans les conditions de cette licence, à
        l'adresse
        <a href="https://forge.apps.education.fr/qcmcam/qcmcam2">forge.apps.education.fr/qcmcam/qcmcam2</a>.
      </p>
      <p class="block">
        Les bibliothèques tierces et les illustrations utilisées par l'application
        conservent leurs licences respectives, énumérées sur la page
        <a href="?view=about" on:click={(e) => goToView(e, 'about')}>À propos</a>.
      </p>
      <p class="block">
        Les contenus des questionnaires créés ou importés par les utilisateurs
        (textes, images, sons, vidéos) restent la propriété de leurs auteurs. L'éditeur
        du site n'en est ni l'auteur ni le dépositaire : ces contenus ne quittent pas
        l'appareil de l'utilisateur, sauf si celui-ci choisit de les publier lui-même
        ailleurs.
      </p>

      <hr>

      <!-- ================= 2. DONNÉES PERSONNELLES ================= -->
      <h2 class="title" id="donnees">2. Données personnelles</h2>

      <div class="notification is-info is-light">
        <b>En résumé :</b> QCMCam fonctionne entièrement dans votre navigateur. Les
        questionnaires, les listes d'élèves et les résultats ne sont envoyés à aucun
        serveur de QCMCam. L'éditeur du site n'y a jamais accès. Il n'y a ni cookie,
        ni mesure d'audience, ni traceur publicitaire.
      </div>

      <h3 class="subtitle">Données conservées dans votre navigateur</h3>
      <p class="block">
        L'application enregistre ses données dans les espaces de stockage locaux de
        votre navigateur, sur votre appareil uniquement :
      </p>
      <ul class="block">
        <li>
          <b>Base IndexedDB <code>db_qcmcam2</code></b> : questionnaires et questions,
          sections de classement, sessions de vote et statistiques, préférences de
          l'application, et — si vous les saisissez — <b>groupes d'élèves</b> avec pour
          chaque élève un nom, un prénom et un numéro de carte.
        </li>
        <li>
          <b>Stockage local (<code>localStorage</code>)</b> : le mot de passe d'un
          partage Nextcloud, uniquement si vous cochez « Retenir sur cet appareil » ;
          et un indicateur mémorisant que vous avez fermé le conseil d'installation
          affiché sur l'écran de scan.
        </li>
        <li>
          <b>Stockage de session (<code>sessionStorage</code>)</b> : par défaut, le mot
          de passe d'un partage Nextcloud le temps de l'onglet, et un cache temporaire
          des listes de fichiers distants.
        </li>
      </ul>
      <p class="block">
        Ces données subsistent jusqu'à ce que vous les supprimiez. Vous pouvez les
        effacer intégralement à tout moment : icône <i class="ri-settings-3-line"></i>
        dans la barre de navigation, section « Réinitialisation », puis « Vider la base
        de données ». Vider le cache ou les données de site de votre navigateur produit
        le même effet.
      </p>

      <h3 class="subtitle">Qui est responsable des données d'élèves</h3>
      <p class="block">
        Si vous saisissez des noms d'élèves, vous — et, en milieu scolaire,
        l'établissement dans lequel vous exercez — êtes <b>responsable de ce
        traitement</b> au sens du RGPD. QCMCam n'est qu'un outil exécuté sur votre
        poste : l'éditeur du site ne reçoit, ne stocke et ne consulte aucune de ces
        données, et n'est donc ni responsable de traitement ni sous-traitant à leur
        égard.
      </p>
      <p class="block">
        En pratique, l'application n'a <b>jamais besoin de l'identité réelle</b> d'un
        élève pour fonctionner : le vote est rattaché à un numéro de carte. Il est
        recommandé de n'utiliser que des initiales, un prénom seul ou un pseudonyme,
        et de limiter la conservation des listes à la durée utile. Pour un usage
        institutionnel, le délégué à la protection des données (DPO) de votre académie
        ou de votre établissement est l'interlocuteur compétent pour l'inscription au
        registre des traitements.
      </p>

      <h3 class="subtitle">Données transitant par les serveurs du service</h3>
      <p class="block">
        Certaines fonctions optionnelles nécessitent de faire passer des informations
        par un serveur. Dans tous les cas ci-dessous, <b>aucun nom d'élève ni contenu
        de questionnaire n'est concerné</b>.
      </p>
      <ul class="block">
        <li>
          <b>Scan des réponses par smartphone.</b> Le téléphone qui filme les cartes
          et le poste enseignant échangent, via un code de session à 6 caractères, des
          messages techniques : identifiants de cartes attendus, numéro de question et
          votes détectés (numéro de carte et orientation). Ces messages sont déposés
          dans une boîte aux lettres temporaire sur le serveur, ne sont pas
          journalisés, et sont supprimés automatiquement — 2 minutes pour un message
          non relevé, 1 heure pour une session entière restée inactive.
        </li>
        <li>
          <b>Mise en relation directe (WebRTC).</b> Le serveur de signalement
          (peer.qcmcam.net) traite les identifiants de session et les métadonnées de
          connexion, dont les <b>adresses IP</b> des deux appareils — donnée
          techniquement indispensable à toute connexion pair-à-pair. Si la liaison
          directe échoue, le flux passe par le serveur de relais (turn.qcmcam.net),
          protégé par des identifiants éphémères ; ce relais transporte les données
          sans les interpréter et n'en conserve aucune copie.
        </li>
        <li>
          <b>Import depuis un partage Nextcloud.</b> Le jeton et, le cas échéant, le
          mot de passe du partage que vous indiquez sont transmis par le serveur à
          l'instance Nextcloud <b>que vous avez choisie</b>, le temps de la requête.
          Ils ne sont ni enregistrés ni journalisés par QCMCam. L'usage de cette
          fonction vous soumet également à la politique de l'instance Nextcloud
          concernée, dont l'éditeur de QCMCam n'est pas responsable.
        </li>
      </ul>

      <h3 class="subtitle">Journaux des serveurs</h3>
      <p class="block">
        Comme tout serveur web, ceux qui hébergent le service enregistrent
        automatiquement les requêtes reçues : adresse IP, date et heure, page demandée,
        type de navigateur. Ces journaux servent exclusivement à assurer la sécurité et
        le bon fonctionnement technique du service (base légale : intérêt légitime,
        article 6.1.f du RGPD). Ils sont conservés au maximum 12 mois, puis supprimés.
        Ils ne sont ni exploités à des fins statistiques ou commerciales, ni transmis à
        des tiers.
      </p>

      <h3 class="subtitle">Cookies et traceurs</h3>
      <p class="block">
        Le site ne dépose <b>aucun cookie</b>. Il n'utilise aucun outil de mesure
        d'audience, aucun traceur publicitaire, aucun bouton de réseau social, et ne
        charge aucune ressource (police, script, image) depuis un serveur tiers. Aucun
        bandeau de consentement n'est donc nécessaire. Les seules données stockées sur
        votre appareil sont les données de fonctionnement décrites plus haut, que vous
        maîtrisez et pouvez effacer.
      </p>

      <h3 class="subtitle">Vos droits</h3>
      <p class="block">
        Le RGPD vous ouvre des droits d'accès, de rectification, d'effacement,
        d'opposition, de limitation et de portabilité. Concernant QCMCam, ils
        s'exercent de deux manières :
      </p>
      <ul class="block">
        <li>
          <b>Pour les données de l'application</b> (questionnaires, élèves, résultats) :
          directement, puisqu'elles sont sur votre appareil et sous votre seul contrôle.
          L'éditeur ne peut ni les fournir ni les supprimer à votre place, n'y ayant
          aucun accès.
        </li>
        <li>
          <b>Pour toute autre demande</b> (journaux serveur, question sur ce texte) :
          par courriel à <a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a>.
        </li>
      </ul>
      <p class="block">
        Si vous estimez, après nous avoir contactés, que vos droits ne sont pas
        respectés, vous pouvez adresser une réclamation à la Commission nationale de
        l'informatique et des libertés (<a href="https://www.cnil.fr">CNIL</a>),
        3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07.
      </p>

      <hr>

      <!-- ================= 3. CGU ================= -->
      <h2 class="title" id="cgu">3. Conditions générales d'utilisation</h2>

      <h3 class="subtitle">Objet</h3>
      <p class="block">
        Les présentes conditions régissent l'utilisation du service QCMCam, accessible à
        l'adresse q2.qcmcam.net comme à son miroir hébergé sur la Forge des communs
        numériques éducatifs. Utiliser le service vaut acceptation de ces conditions. Si
        vous ne les acceptez pas, n'utilisez pas le service.
      </p>

      <h3 class="subtitle">Accès au service</h3>
      <p class="block">
        Le service est gratuit, sans création de compte ni installation. Il nécessite
        un navigateur récent et, pour la lecture des cartes, l'autorisation d'accès à
        une caméra — autorisation que vous accordez à votre navigateur et pouvez
        révoquer à tout moment.
      </p>
      <p class="block">
        Le code source étant sous licence Apache 2.0, vous pouvez également installer
        et exploiter votre propre instance du logiciel ; les présentes conditions ne
        concernent alors que les instances officielles citées ci-dessus, et non la
        vôtre.
      </p>

      <h3 class="subtitle">Usage attendu</h3>
      <p class="block">
        Le service est destiné à un usage pédagogique. Vous vous engagez à ne pas :
      </p>
      <ul class="block">
        <li>
          détourner les services de mise en relation ou de relais pour transporter des
          données étrangères au fonctionnement de l'application ;
        </li>
        <li>
          chercher à perturber la disponibilité du service, notamment par un volume
          anormal de requêtes automatisées ;
        </li>
        <li>
          tenter d'accéder aux sessions de scan d'autres utilisateurs, ni contourner
          les mécanismes techniques qui les protègent ;
        </li>
        <li>
          diffuser au moyen du service des contenus illicites, diffamatoires ou portant
          atteinte aux droits de tiers.
        </li>
      </ul>

      <h3 class="subtitle">Vos responsabilités</h3>
      <p class="block">
        Vous êtes seul responsable des contenus que vous créez ou importez, y compris du
        respect du droit d'auteur des images, sons et vidéos que vous insérez dans vos
        questionnaires. Vous êtes également responsable du respect de la réglementation
        sur les données personnelles à l'égard de vos élèves, dans les conditions
        exposées au point 2.
      </p>
      <p class="block">
        <b>Sauvegardez votre travail.</b> Les données étant stockées dans votre
        navigateur, elles sont définitivement perdues en cas de vidage du cache, de
        réinitialisation du navigateur, de navigation privée ou de changement
        d'appareil. Exportez vos questionnaires importants et conservez-les hors de
        l'application.
      </p>

      <h3 class="subtitle">Disponibilité et garanties</h3>
      <p class="block">
        Le service est fourni « en l'état », sans garantie d'aucune sorte, conformément
        aux articles 7 et 8 de la licence Apache 2.0. Développé et maintenu à titre
        bénévole, il peut être interrompu, modifié ou arrêté à tout moment, notamment
        pour maintenance ou en cas de défaillance d'un hébergeur, sans préavis ni
        indemnité. Aucun engagement de niveau de service, de disponibilité ou de
        conservation des données n'est pris.
      </p>
      <p class="block">
        La responsabilité de l'éditeur ne saurait être engagée en cas de perte de
        données, d'indisponibilité du service, ou de dommage résultant de l'usage ou de
        l'impossibilité d'usage du service.
      </p>

      <h3 class="subtitle">Évolution des conditions</h3>
      <p class="block">
        Ces conditions peuvent être modifiées pour suivre les évolutions du service ou
        de la réglementation. La date de dernière mise à jour figure en tête de page ;
        la version en ligne est la seule applicable.
      </p>

      <h3 class="subtitle">Droit applicable</h3>
      <p class="block">
        Les présentes conditions sont soumises au droit français. En cas de litige, et
        après recherche d'une solution amiable, les tribunaux français sont compétents.
      </p>

      <p class="block">
        <a href="?view=home" on:click={(e) => goToView(e, 'home')}>Retour à l'accueil</a>
      </p>

    </div>
  </div>
</div>

<style>
  /* Liens en orange de marque. Le #FF6600 du logo ne donne que 2,94:1 sur fond
     blanc, sous le minimum WCAG AA de 4,5:1 pour du texte : le texte du lien
     utilise donc un orange plus profond (4,91:1), et le #FF6600 sert au
     soulignement et au survol. Le soulignement est conservé pour que le lien
     reste identifiable sans dépendre de la seule couleur. */
  .tab :global(a) {
    color: #c24a00;
    text-decoration: underline;
    text-decoration-color: #ff6600;
    text-underline-offset: 2px;
  }

  .tab :global(a:hover),
  .tab :global(a:focus) {
    color: #ff6600;
    text-decoration-color: #ff6600;
  }
</style>
