#!/usr/bin/env python3
"""Refait les captures d'écran du guide « Anonyme » (images 26 à 30).

Voir README.md à côté de ce fichier. En résumé :

    npm start                     # serveur Vite sur http://localhost:5173
    python3 docs/captures/captures-anonyme.py

Les PNG sont écrits directement dans public/docs/guide/images/ puis copiés à
l'identique dans les autres langues (l'interface capturée est en français dans
les cinq guides, cf. docs/captures-guide-eleve.md pour la même convention).

La caméra est simulée par Chromium à partir d'une vidéo y4m fabriquée à la volée
avec ffmpeg depuis planche-marqueurs.png : une planche de 30 cartes ArUco
orientées de façon à donner A:9 B:6 C:7 D:8. Aucune webcam réelle n'est requise
et le résultat est reproductible au pixel près.
"""
import pathlib
import shutil
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parent.parent
SHEET = HERE / "planche-marqueurs.png"
GUIDES = REPO / "public/docs"
LANGS = ["guide", "guide-en", "guide-de", "guide-es", "guide-it"]
BASE = "http://localhost:5173"

# Chrome n'accepte comme fausse caméra qu'un y4m brut : 1920x1080, 10 im/s,
# 3 secondes suffisent (l'image est fixe, seules quelques frames sont lues).
FFMPEG = ["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", str(SHEET),
          "-t", "3", "-r", "10", "-s", "1920x1080", "-pix_fmt", "yuv420p"]


def relabel(page):
    # Le nom du périphérique est ici le chemin du fichier y4m servant de fausse
    # caméra : on lui redonne un nom plausible pour la capture.
    page.evaluate("""
      const s = document.querySelectorAll('select')[1];
      if (s) for (const o of s.options) o.textContent = 'Webcam HD';
    """)


def shoot(out: pathlib.Path, y4m: pathlib.Path) -> None:
    args = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
            f"--use-file-for-fake-video-capture={y4m}"]
    with sync_playwright() as p:
        browser = p.chromium.launch(args=args)

        # --- poste enseignant -------------------------------------------------
        ctx = browser.new_context(viewport={"width": 1440, "height": 880},
                                  permissions=["camera"], locale="fr-FR")
        page = ctx.new_page()
        page.goto(f"{BASE}/anonyme.html")
        page.wait_for_timeout(1500)

        page.get_by_role("button", name="Statistiques").click()
        page.get_by_role("button", name="Démarrer").click()
        page.wait_for_timeout(3500)
        votes = page.evaluate("document.querySelectorAll('.anon-voter-on').length")
        print("26 : votes lus =", votes)
        assert votes == 30, "la fausse caméra n'a pas été lue correctement"
        relabel(page)
        page.screenshot(path=str(out / "26-anonyme-vue-ensemble.png"))

        # Vote anonyme : relancer un scan pour que le canvas soit redessiné sans
        # les numéros (ils ne sont effacés qu'à la frame suivante).
        page.wait_for_timeout(3500)
        page.get_by_role("checkbox").check()
        page.get_by_role("button", name="Démarrer").click()
        page.wait_for_timeout(2500)
        relabel(page)
        page.screenshot(path=str(out / "27-anonyme-mode-anonyme.png"))

        # QR d'appairage du téléphone.
        page.wait_for_timeout(3500)
        page.get_by_role("button", name="Scan par smartphone").click()
        page.wait_for_timeout(6000)
        assert page.evaluate("document.querySelector('.scan-pairing-status img') !== null"), \
            "QR d'appairage absent (serveur de signalement injoignable ?)"
        relabel(page)
        page.screenshot(path=str(out / "28-anonyme-qrcode.png"))
        ctx.close()

        # --- téléphone --------------------------------------------------------
        # UA Android : l'astuce « écran d'accueil » adapte son texte à la
        # plateforme (services/homeScreenShortcut.ts), un Chrome de bureau
        # afficherait le libellé générique.
        ctx2 = browser.new_context(
            viewport={"width": 390, "height": 844}, permissions=["camera"], locale="fr-FR",
            device_scale_factor=2, is_mobile=True, has_touch=True,
            user_agent="Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 "
                       "(KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36")
        page2 = ctx2.new_page()
        page2.goto(f"{BASE}/anonyme-scan.html")
        page2.wait_for_timeout(1200)
        assert page2.evaluate("document.querySelector('.anon-setup-hint') !== null"), \
            "bandeau d'astuce absent (localStorage non vierge ?)"
        page2.screenshot(path=str(out / "29-anonyme-scan-accueil.png"))

        # 34 participants pour 30 cartes filmées : il en manque 4, donc moins de
        # six, donc leurs NUMÉROS s'affichent au lieu du seul compte.
        participants = page2.locator(".anon-setup-fields input").first
        participants.fill("34")
        participants.blur()
        page2.get_by_role("button", name="Démarrer").click()
        page2.wait_for_timeout(5000)
        # Une question de plus : fait apparaître le bouton « question précédente ».
        page2.get_by_role("button", name="Question suivante").click()
        page2.wait_for_timeout(4500)
        missing = page2.evaluate("document.querySelector('.anon-scan-missing')?.textContent.trim()")
        print("30 : bandeau =", missing)
        assert missing is not None and ":" in missing, "les numéros manquants ne sont pas listés"
        page2.screenshot(path=str(out / "30-anonyme-scan-autonome.png"))
        ctx2.close()

        browser.close()


def main() -> int:
    if not SHEET.exists():
        print(f"planche introuvable : {SHEET}", file=sys.stderr)
        return 1
    with tempfile.TemporaryDirectory() as tmp:
        tmpdir = pathlib.Path(tmp)
        y4m = tmpdir / "markers.y4m"
        subprocess.run(FFMPEG + [str(y4m)], check=True)
        shoot(tmpdir, y4m)
        for png in sorted(tmpdir.glob("*.png")):
            for lang in LANGS:
                shutil.copyfile(png, GUIDES / lang / "images" / png.name)
            print("écrit :", png.name, f"({len(LANGS)} langues)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
