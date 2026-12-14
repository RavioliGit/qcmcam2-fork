# QCMCam 2 — fork «Primaria»

> **Aviso de fork.** Este repositorio es una versión modificada (fork) de
> [QCMCam 2](https://forge.apps.education.fr/qcmcam/qcmcam2), obra de
> **Sébastien COGEZ** (y colaboradores, ver «Auteurs» más abajo), publicada bajo
> licencia **Apache 2.0**. Se conservan la licencia ([`LICENSE`](LICENSE)), los avisos
> de copyright y los créditos originales. Los cambios de este fork están pensados para
> el uso en aulas de **educación primaria** y se describen a continuación; no están
> respaldados por el autor original.

**Usar el fork en línea:** https://ravioligit.github.io/qcmcam2-fork/

## Cambios en este fork

Lista de modificaciones respecto al proyecto original (rama `fork-primaria`):

**Editor de preguntas (clásico)**
- Botón **Duplicar** en cada pregunta (se inserta justo debajo).
- **Plegar/desplegar** cada pregunta o todas, con un resumen del enunciado.
- **Avisos** en la cabecera: sin respuesta correcta, respuesta vacía, una sola respuesta.
- **Atajos de teclado** (botón «Atajos»): `Ctrl+Enter` nueva pregunta, `Ctrl+D` duplicar,
  `Alt+↑/↓` mover, `Alt+1…4` marcar la respuesta correcta, `Alt+C` plegar,
  `Alt+P` vista previa.
- **Vista previa como diapositiva** a pantalla completa (`Alt+P`), con el mismo aspecto
  que la presentación; `←/→` para navegar, `Espacio` para revelar la correcta.
- **Imágenes**: botón «Insertar imagen» y reducción automática (máx. 1600 px, WebP) de
  las imágenes pegadas o arrastradas, para que los cuestionarios pesen mucho menos.
- **Recortar al insertar**: el botón «Insertar imagen» abre la imagen elegida; se arrastra
  sobre ella para quedarse solo con una zona («Recortar e insertar») o se inserta entera.
  Se puede elegir dónde va: el enunciado o cualquiera de las respuestas.
- **Figuras de fracción** (botón de quesito ◔ o «Figura» en la barra de CKEditor):
  círculo (tipo *pie chart*), barra o cuadrícula, con el número de partes (o filas ×
  columnas); se hace clic en cada parte para colorearla. **Rellenos**: color liso, pizza,
  tarta o naranja (círculo); chocolate, bombones o huevos (barra y cuadrícula). La pizza
  lleva los ingredientes repartidos por igual (todas las porciones iguales), la tarta tiene
  nata, fideos de colores y fresa, y la huevera huevos con brillo y sombra. Se inserta
  como imagen PNG en el enunciado o en una respuesta, así que la web oficial la muestra igual.
  **Se puede volver a editar**: al seleccionarla, el botón «Editar fracción» de la barra de
  imagen abre el dibujo con sus partes, relleno y color. Cómo se dibujó se guarda en su
  texto alternativo (`Fracción 3/8 pizza · fig:…`), que se conserva al exportar; también
  en las figuras creadas con la IA. Las figuras insertadas antes de este cambio no lo
  tienen y no se pueden editar (hay que crearlas de nuevo).
- **Barra de CKEditor** más sencilla (solo lo útil en clase), redondeada y translúcida con
  desenfoque, oscura en modo oscuro, con botones **«Imagen»** y **«Figura»**.
- **Barra de imagen** (al seleccionar una imagen): botones de solo icono **Recortar**
  (recorta la imagen y la sustituye) y **Restablecer** (quita tamaño, posición y giro).
- **Guardado del editor**: además de al salir del texto, se guarda cuando el foco sale
  del editor y de sus barras flotantes (antes, los cambios hechos con la barra de imagen
  —Restablecer, alinear— no llegaban a guardarse).
- **Imágenes libres**: al seleccionar una imagen salen asas para **moverla** (se arrastra
  la propia imagen; deja de ocupar sitio en el texto y flota por encima), **estirarla** (asas de los lados: ancho y alto por separado),
  **cambiar su tamaño** (esquinas, manteniendo la proporción; con Mayús, libre) y
  **girarla** (asa de abajo; se ajusta sola a 0/90/180/270°, con Mayús de 15 en 15°).
  Se guarda en el propio `<img>` (`data-fork-free="s x y ancho alto giro"`, en % del
  ancho de la diapositiva); la web oficial muestra la imagen normal.
  La posición se mide desde el centro de arriba de la diapositiva (en una respuesta,
  desde la respuesta), no desde el texto: es la misma en el editor, la vista previa,
  las miniaturas y la presentación, aunque cambie el tamaño del texto (Ajustes), las
  fuentes o el navegador. La diapositiva del editor no reserva hueco para la barra de
  desplazamiento (se desplaza con la rueda) y aplica a las imágenes normales los mismos
  topes de tamaño que la presentación.
  Las imágenes guardadas con el formato anterior (en em y medidas desde el texto, que
  se descolocaban en otro navegador o con otro tamaño de texto) se convierten solas,
  tal como se ven en el editor, al abrir el cuestionario en el editor.
  Al exportar el cuestionario a Markdown para la IA («Añadir con IA») cada imagen
  conserva sus atributos (posición, tamaño, giro, ancho) y los recupera al volver.
- **Duración visible** en cada pregunta (⏱ 30 s; «∞» = sin límite). Antes el número no se
  veía y, al escribir rápido, a veces no se guardaba.
- **Cambiar todas**: aplica de una vez a todas las preguntas la duración, el tamaño del
  texto, la disposición o «Mezclar respuestas»; después cada pregunta se sigue
  ajustando por separado.
- **Interfaz más uniforme y redondeada**: mismos tamaños en los botones de cada pregunta,
  en los colores A–D y en la barra superior; vuelven los iconos que faltaban («Insertar
  imagen», «Ver como diapositiva», «Plegar», «Atajos»…).
- **«Imagen arriba»** e «Imágenes en las respuestas»: las respuestas ocupan todo el ancho
  (antes quedaban estrechas y muy separadas).
- **Tamaño de texto** en la barra de CKEditor (el plugin ya venía en el build).
- **Tamaño de las fórmulas**: clic en una fórmula → Pequeña / Normal / Grande / Muy
  grande. Se guarda dentro de la fórmula (`\small`, `\Large`, `\huge` de KaTeX), por lo
  que se conserva en todos los formatos y la web oficial la muestra igual. El cambio se
  ve al instante.
- **El editor se ve como la presentación**: las preguntas usan el mismo estilo que las
  diapositivas (título centrado, colores, insignias). Selector **«Estilo de
  diapositiva»** (Primaria / Clásico) y botón **«Diapositivas oscuras»** en la barra
  del editor.
- **Panel de diapositivas** a la derecha (desplegable, como en PowerPoint): miniaturas
  reales de todas las preguntas; clic para ir a una, Ctrl/Mayús+clic para elegir varias
  y arrastrar para moverlas juntas (la lista se desplaza sola al acercarse al borde).
- **Reordenar arrastrando**: asa ⠿ en la cabecera de cada pregunta; al arrastrar, todas
  se pliegan pero la pregunta se queda en el mismo sitio de la pantalla, y la página se
  desplaza sola al llevarla hacia arriba o hacia abajo. Si la pregunta forma parte de
  una selección del panel, se mueven todas.
- **Editor más rápido**: los editores de texto se crean solo para las preguntas cercanas
  a la pantalla y se liberan al reconstruir la lista; mover, duplicar o pegar ya no
  congela la página varios segundos en cuestionarios largos.
- **Fracción automática**: al escribir `4/16` y un espacio o signo de puntuación se
  convierte en la fórmula de fracción (Ctrl+Z lo deshace; las fechas no se tocan).
  Desactivable en Ajustes ⚙ → Diapositivas.
- **Crear con IA (sin conexión)**: botón «Crear con IA» en la lista de cuestionarios.
  Prepara unas instrucciones con el formato QCMCam-Markdown para copiarlas en
  cualquier IA (ChatGPT, Claude, Gemini…); al pegar su respuesta se crea un
  cuestionario normal. QCMCam no se conecta a ninguna IA ni envía nada.
  La IA puede poner **imágenes** con su enlace (`![descripción](https://…)`) y **figuras de
  fracción** con un marcador: `[[fraccion: pizza 3/8]]`, `[[fraccion: barra 2/5]]`,
  `[[fraccion: cuadricula 2x4 5]]`; la figura se dibuja al crear el cuestionario.
- **Añadir con IA** (en el editor de un cuestionario): las instrucciones incluyen las
  preguntas que ya hay para que la IA no las repita; al pegar su respuesta, las nuevas se
  añaden al final. Si alguna ya existe (o viene repetida), avisa y deja elegir para cada
  una entre dejar solo una o añadirla duplicada. Desde ahí también se puede **copiar el
  cuestionario en Markdown** para dárselo a una IA (las imágenes van como `imagen-N` y se
  recuperan al volver a pegarlo).
- **Modo oscuro del editor** (botón «Editor oscuro»), independiente del fondo de las
  diapositivas: con el editor oscuro y las diapositivas claras, las preguntas siguen claras.

**Cuestionarios**
- Cada tarjeta muestra la **primera diapositiva tal como se verá** en la presentación
  (mismo tema y colores), con el número de preguntas; clic en ella para editar. Las
  tarjetas se reparten en una rejilla que ocupa todo el ancho.

**Modo oscuro de toda la web**
- Botón 🌙/☀ en la cabecera: cuestionarios, grupos, estadísticas, ajustes, presentación…
  Las diapositivas conservan su propio tema. Bulma sigue este botón y no la preferencia
  del sistema (antes, con Windows en oscuro, algunas partes salían oscuras y otras claras).

**Presentación**
- Tema **«Primaria»** (por defecto; se cambia en la barra del editor, «Estilo de
  diapositiva», o en Ajustes ⚙ → Diapositivas): letra
  grande y redondeada, respuestas A/B/C/D en azul, naranja, magenta y amarillo con
  insignia de letra, buen contraste; al revelar, la correcta en verde con ✓ y el resto
  atenuado; las imágenes nunca desbordan la diapositiva.
- **Formas ▲●■◆** junto a las letras (opcional, desactivadas por defecto), útiles para
  alumnos daltónicos.
- **Respuestas coloreadas por defecto** en los cuestionarios nuevos, como tarjetas
  redondeadas con un trazo del mismo color.
- **Resultados estilo concurso** (activado por defecto; Ajustes ⚙ → Diapositivas):
  - al pulsar «Mostrar la respuesta correcta», la diapositiva muestra el porcentaje de la
    clase que ha acertado y un **gráfico de barras** con cuántos han elegido cada
    respuesta (la correcta marcada con ✓);
  - en la diapositiva FIN, un **podio** con los tres primeros puestos (nombre e inicial
    del apellido, aciertos) bajo «¡Enhorabuena!» y el porcentaje de aciertos de la clase. Solo se muestran los
    tres primeros, para no exponer a quien ha acertado menos. Modo normal; el modo duelo
    conserva su podio por equipos.
- **Temporizador visible**: la barra de tiempo ya no queda tapada por la pregunta, con
  el número de segundos al lado (naranja → rojo y latiendo en los 5 últimos). Al pasar
  rápido de una diapositiva a otra, el arranque pendiente del cronómetro anterior se
  cancela (antes se ponía en marcha encima del nuevo y lo rompía).
- **Música de cuenta atrás**, generada en el navegador (sin archivos ni servicios
  externos), que se acelera a los 15 s y otra vez a los 5 s, y un aviso al acabar. Cinco
  estilos suaves a elegir en Ajustes ⚙ → Diapositivas, con botón «Probar»: Tranquila
  (por defecto), Caja de música, Aventura, Reloj (tic-tac) y Concurso. Desactivable.
- **Al acabar el tiempo** (activado por defecto; Ajustes ⚙ → Diapositivas): se dejan de
  aceptar respuestas (el escaneo se pausa, igual que al volver a una pregunta ya votada)
  y se muestra la respuesta correcta con el gráfico. Antes, con el móvil, la
  presentación saltaba a la siguiente pregunta sin corregir.
- **Pantalla de presentación con más espacio** (modo normal): la diapositiva ocupa toda
  la altura; la columna derecha reúne la webcam en miniatura, los controles y los nombres
  en fichas grandes con el contador «Han respondido X / N». Los nombres se ajustan de tamaño
  para que se vean todos sin scroll, y si se juega solo con el móvil no se reserva el hueco
  de la webcam. Los modos doble y duelo no cambian.
- **Detener el tiempo** (botón en la presentación y en el móvil): la diapositiva actual se
  queda sin límite de tiempo, se siguen aceptando respuestas, hasta pasar a otra.
- **Sonido al registrar cada respuesta** (en el ordenador y en el móvil), desactivable en
  Ajustes ⚙ → Diapositivas.
- **Mando del móvil más sencillo**: muestra en grande cuántos han respondido y cuántos
  faltan (o «¡Han respondido todos!») y solo tres botones: Anterior, Comprobar y Siguiente.
- **Página «Iniciar» más clara y sin scroll** (en pantallas de 1366×700 o más): cuatro
  tarjetas numeradas (modo · grupo y cuestionario · opciones · cámara) en dos columnas, la
  ayuda solo de la opción elegida y el botón «Empezar» siempre visible arriba a la derecha.
  Grupos y cuestionarios se eligen en **fichas** (con el número de preguntas): clic = elegir
  ese; botón ＋ o Ctrl+clic = añadir otro para jugarlos seguidos. Mismas opciones que antes.
- **Fondo oscuro** opcional para las diapositivas.
- **Escala de texto** global (70 %–160 %).
- La vista previa del editor Markdown usa el mismo tema.

**Grupos**
- Una sola columna **«Nombre»** (si se quiere, se escribe también el apellido).
- **Alta rápida**: se escribe un nombre y se pulsa Intro, y el siguiente; cada alumno se
  guarda al momento con la primera tarjeta libre (1, 2, 3…). Pegar una lista añade un
  alumno por línea.
- El **número de tarjeta** va delante del nombre. Pulsar «N.º» ordena por número y
  «Nombre», por orden alfabético; también se puede **arrastrar** un alumno (por su número
  o su nombre) para ponerlo en otro sitio. Ese orden propio se guarda en este navegador.
- El menú «Acciones» se cierra al volver a pulsarlo, al pulsar fuera o con Escape (antes
  se quedaba abierto).
- Al abrir la página con un solo grupo, su lista ya no sale vacía (los alumnos se cargaban
  después de dibujarla).

- **Calibrado de tarjetas al empezar** (Ajustes → «Calibrado», activado por defecto): al
  pulsar Empezar se pasa lista leyendo todas las tarjetas, con la webcam o con el móvil
  emparejado. Las que no se leen no salen en la lista, no cuentan en «Han respondido X / N»
  ni en el reparto del modo relevo ni en la media del duelo. Si una de ellas responde a
  mitad de partida, se incorpora desde ese momento (sin contarle las preguntas
  anteriores). Se empieza con ▶ en el ordenador o con «Siguiente» en el móvil.
  Desactivado, todo funciona como antes. El detector de tarjetas no cambia.

**Correcciones de errores del original**
- Al pasar lista con dos grupos, la lista del segundo borraba la del primero.
- Los enlaces a los PDF de tarjetas (Tarjetas → descargas) daban error 404 en GitHub
  Pages: el nombre del archivo lleva «Aruco» con mayúscula y el enlace no.
- Los colores de respuesta cambiados en el editor no se usaban al presentar (el
  diaporama mostraba siempre los colores por defecto).
- «Por defecto» en los colores enlazaba el cuestionario con los colores globales:
  cambiar después un color del cuestionario cambiaba también los colores por defecto.
- Borrar la respuesta B, C o D en el editor clásico no se guardaba.
- Una pregunta recién añadida desaparecía de la lista al mover otra.
- El idioma detectado (p. ej. español) se perdía al guardar el primer ajuste y la
  interfaz volvía a francés.
- Escaneo con el móvil: fuera de la web oficial el teléfono se quedaba en «Unable to
  reach the station», porque pedía su identificador al servidor de qcmcam.net por una
  vía que solo admite la web oficial. Ahora el teléfono genera su identificador él mismo.

**Despliegue**
- Flujo de GitHub Actions (`.github/workflows/deploy-pages.yml`) que publica en
  GitHub Pages en cada push a `fork-primaria`.

Todos los textos nuevos están en `src/lib/ts/locales/fork/` (es, fr, en) y el código
añadido está marcado con `[fork Primaria]` o `[fork]` para facilitar la fusión con
el proyecto original. Los nuevos ajustes son campos opcionales de la configuración:
no afectan al formato de los cuestionarios.

### Compilar y desplegar

```
npm install
npm start          # desarrollo en http://localhost:5173
npm run build      # genera dist/ (estático)
```

GitHub Pages: sube el repositorio a GitHub, activa *Settings → Pages → Source: GitHub
Actions* y haz push a la rama `fork-primaria`. La dirección será
`https://<usuario>.github.io/<repositorio>/`. Los cuestionarios se guardan en el
navegador por dirección web: al cambiar de dirección (o desde la web oficial),
expórtalos e impórtalos.

### Lo que NO se ha modificado

- El detector de tarjetas (`aruco.js`, `cv.js`, `markerdetection.ts`, `arucoSet.ts`) y los
  cuatro juegos de tarjetas, incluido el compatible con Plickers (63 tarjetas).
- El formato de los cuestionarios: se siguen importando y exportando QCMCam v2, v1,
  Markdown y Aiken, intercambiables con la web oficial.
- No se añade analítica ni servicios externos: los datos de alumnos no salen del navegador.

### Dependencias de servidores de qcmcam.net

El emparejamiento del móvil (`peer.qcmcam.net`) y las bibliotecas Nextcloud/WebDAV
(relé `q2.qcmcam.net/proxy/nextcloud.php`) siguen apuntando a los servidores del
proyecto original, como en la versión oficial. Desde GitHub Pages el emparejamiento
funciona (comprobado), pero el TURN de `q2.qcmcam.net` rechaza los dominios ajenos, y sin
TURN el móvil no conecta cuando el ordenador y el móvil están en redes muy distintas
(p. ej. ordenador por cable del centro o escritorio remoto, y móvil con datos). Por eso
el fork usa **su propio TURN en Cloudflare**, con credenciales temporales: instalación
en [`turn-worker/README.md`](turn-worker/README.md). Worker desplegado en
`https://qcmcam-turn.pollofocus-amigos-usuario.workers.dev` (se puede cambiar con la
variable de GitHub `TURN_CREDENTIALS_ENDPOINT`); si falla, se intenta el TURN original. Las bibliotecas Nextcloud dependen
igualmente de que `q2.qcmcam.net` acepte el dominio del fork. Las bibliotecas de GitHub/GitLab y el resto
de la aplicación no dependen de ningún servidor.

---

QCMCam 2 est un projet de réécriture de https://qcmcam.net

QCMCam est un outil de sondage par QCM et carton de vote : les élèves répondent en montrant un carton imprimé (marqueur ArUco) orienté selon la réponse A/B/C/D, et la webcam de l'enseignant lit les votes en direct.

## Auteurs
- Sébastien COGEZ (développeur principal)
- Guillaume VALMONT (passage à Vite.js et conseil sur l'architecture)

Pour les bibliothèques de qcm partagés par défaut sur NextCloud, merci à :
- Laurent Crochet du site qcmweb.fr (QCM de physique et chimie en lycée)
- Olivier Fourrier et Catherine Lavie du site histographie.net (QCM d'histoire géo)

## Pourquoi une deuxième version ?
QCMCam en se voulant efficace n'est pas tout à fait ergonomique : toutes les commandes d'édition et d'utilisation sont visibles à l'usage et il est parfois compliqué de s'y retrouver dans les différents boutons.
Nous avons travaillé à scinder les usages en vues dédiées :
- édition des QCM
- édition des listes de participants
- génération des cartes de vote
- passation des QCM
- analyse des résultats

Nous avons également travaillé à permettre aux usagers d'enregistrer plus facilement leurs QCM (rangement par sections/dossiers, import/export, un second éditeur au format Markdown) et à ajouter des outils de gestion et de gamification de classe (mode duel entre deux groupes, en équipe ou en relais).

De plus, nous travaillons à améliorer la documentation des fichiers pour aider les éventuels co-auteurs de cet outil.

## Fonctionnalités

- **QCM** : éditeur classique (mise en forme riche, images, mise en page par question, minutage, mélange des réponses, réponses colorées) et éditeur alternatif au format **Markdown** (texte à gauche, aperçu fidèle au diaporama à droite, avec aide-mémoire de syntaxe intégré), import/export (format propre à l'appli et anciens QCM v1), rangement des QCM dans des **sections** (dossiers), copier/couper/coller des questions.
- **Groupes** : création/import de listes d'élèves (fichier ou copier-coller, avec assistant de correspondance de colonnes), attribution des numéros de carte, sous-groupes (aléatoires ou manuels) pour les modes duel/double.
- **Cartes de vote** : génération à l'unité ou en lot, anonymes ou nominatives, et feuilles prêtes à imprimer (A4/A5) téléchargeables directement.
- **Passation (diaporama)** : détection par webcam en direct, mode normal, **mode double** (deux QCM/deux groupes en parallèle) et **mode duel** (deux groupes sur le même QCM, en équipe ou en relais avec podium final), appel, sélection aléatoire d'un participant, affichage des bonnes réponses/statistiques en direct, réglage de la résolution/fréquence d'image de la caméra, **scan par smartphone en complément de la webcam** (appairage par QR code, WebRTC — en cours de test, voir `CLAUDE.md`).
- **Statistiques** : historique des sessions jouées, filtre par groupe, export des scores, actions groupées (export/suppression combinés), création de notes adaptées sur plusieurs sessions, accès direct aux scores depuis la diapo de fin de QCM.
- **Bibliothèques** : parcours en lecture seule de QCM partagés sur des dossiers Nextcloud publics (par exemple le « nuage » Apps Éducation), prévisualisation fidèle avant import, ajout direct à la bibliothèque personnelle.
- **Lecteur de QCM** : pour s'entrainer en autonomie, avec affichage des réponses et statistiques, sur un QCM partagé depuis une bibliothèque Nextcloud.
- **Sondage anonyme** ([`anonyme.html`](anonyme.html), page à part) : passation seule, sans QCM à préparer ni liste d'élèves. La question est posée à l'oral, la classe lève les cartes, la page affiche les votes reçus et la répartition A/B/C/D. Vote anonyme (les numéros de cartes ne sont affichés nulle part, pas même sur l'image projetée) ou nominatif, arrêt automatique du scan une fois tous les votes reçus, enchaînement de questions avec retour en arrière. Lecture par webcam ou par smartphone ([`anonyme-scan.html`](anonyme-scan.html)), ce dernier pouvant aussi fonctionner seul, avec ses statistiques en surimpression et sa propre navigation dans les questions déjà posées ; il s'installe en raccourci sur l'écran d'accueil du téléphone, où il s'ouvre alors plein écran. Aucun compte, aucun historique, aucun résultat enregistré : seuls les réglages sont conservés sur l'appareil.

Une documentation détaillée, avec captures d'écran, est disponible dans [`public/docs/guide/`](public/docs/guide/index.html) (accessible aussi depuis l'application déployée à `/docs/guide/`).

## Licence
QCMCam 2 est sous licence Apache 2.0 — texte complet dans [`LICENSE`](LICENSE).
Copyright 2023-2026 Sébastien COGEZ.

# Développement
Pour le tester :
- se rendre sur https://q2.qcmcam.net

Pour développer :
- cloner le dépôt
- `npm install` pour installer les dépendances
- `npm start` pour démarrer le serveur local
- `npm run check` pour vérifier les types (doit rapporter 0 erreur)

Pour le déploiement :
- `npm run build` va créer les fichiers dans le dossier dist/
- uploader les fichiers du dossier `dist/` sur le serveur de production
- uploader également le dossier `proxy/` (relais PHP requis par la fonctionnalité Bibliothèques, non généré par `npm run build` — voir `CLAUDE.md`)
- pour le scan par smartphone : déployer séparément le broker `peer-server/` (application Node.js autonome, voir `peer-server/README.md`)

### Todo list

# Généralités
~~- [ ] Schémas explicatifs~~
- [ ] ~~Base de données (qui permet d'avoir accès aux QCM de tout le monde, ou pas ?)~~
~~- [ ] Interface de connexion - pas dans un avenir proche~~
~~- [ ] Interface de création de compte - pas dans un avenir proche~~
- [x] Internationalisation en 5 langues (français, anglais, espagnol, allemand, italien)
- [ ] Toutes les anciennes fonctionnalités (voir plus bas)
- [x] Documentation
- [ ] Vidéos tuto et présentation (gros chantier)

# Anciennes fonctionnalités
- [x] Éditeur de question
- [x] Éditeur de groupes
- [x] Import/export de groupes
- [x] Import/export de QCM
- [x] Scan avec une webcam
- [ ] Scan avec un smartphone (implémenté, voir section "Scan des cartes par smartphone" — bloqué en attente de la résolution du souci WebSocket o2switch pour le broker auto-hébergé, utilise `0.peerjs.com` en attendant)
- [x] Réponse multiple possible
- [x] Cacher la question pour discuter
- [x] Afficher la bonne réponse
- [x] Afficher les statistiques de réponses
- [x] Afficher qui a bon ou pas
- [x] Alterner noms des participants / numéros de cartes
- [x] Faire l'appel
- [x] Arrêt automatique du scan (après le dernier vote)
- [x] Minutage des questions
- [ ] outil de création de groupes hétérogènes ou homogènes suite au QCM
- [x] Interroger au hasard un participant
- [ ] Pouvoir indiquer la réponse a posteriori (utile ?)
- [x] Historique des QCM
- [x] ouverture de QCM hébergé à distance
- [x] Afficher les réponses des participants
- [x] Affichage des scores au QCM
- [x] Générateur de cartes de vote
- [x] Export des scores
- [x] Bibliothèque générale tous les QCM partagés sur nextcloud (lecture seule)

# Nouveaux développements
- [x] Affichage des QCM sous forme de vignettes représentant la première question
- [x] Import des QCM v1
- [ ] ~~Import des QCM v1 en mémoire (dans localstorage de qcmcam.net)~~ impossible tant que pas même domaine.
- [x] Possibilité de copier/couper/coller des questions entre les QCM
- [x] Import des anciens groupes
- [x] Colorer les réponses
- [x] Proposer plusieurs mise en forme de QCM
- [x] Mise en page unique quelque soit la résolution de l'écran, format 4:3
- [x] Configuration de la possibilité de changer de vote ou pas
- [x] Éditeur Markdown
- [x] Référencer des QCM non stockés sur QCMCam (bibliothèque Nextcloud en lecture seule, voir section "Bibliothèque Nextcloud")
- [x] Proposer un extrait de questions d'un ou plusieurs QCM
- [x] Proposer un affichage de deux QCM en parallèle
- [x] Proposer un mode duel (fonctionnement décrit plus bas) - modes "en équipe" et "en relais"
- [x] Historique des scores
- [x] Pouvoir classer les QCM dans des dossiers
- [x] Filtrer l'historique des sessions par groupe
- [x] Mélange des réponses
- [x] Possibilité de mixer plusieurs QCM
- [x] Lecteur de QCM pour entrainement en autonomie rendu possible avec nextcloud.
- [x] Stockage des données sur nuage.apps.education.fr ~~(instance nextcloud, utiliser un proxy de l'incubateur education pour y accéder)~~ via le proxy de qcmcam.net (voir `proxy/` dans le dépôt) 

## Mode duel :
Le(s) mode(s) duel serviront par exemple à :
- émuler la classe :
   - deux groupes sont créés (au hasard ou pas) parmi les présents (qui ont leur carte de vote), tout le monde répond en même temps et les plus rapides font gagner plus de point à leur équipe.
   - deux groupes sont créés (au hasard ou pas) parmi les présents. Une question est affichée et un numéro est affiché indiquant qui doit répondre
- différencier ou éviter la triche :
   - deux QCM sont affichés en parallèle, les questions et les réponses sont mélangées, l'un pour le groupe de gauche, l'autre pour le groupe de droite.
   - deux QCM complètement différents sont affichés, l'un sur un sujet, l'autre sur un autre. Tout le monde répond au rythme de son QCM.
