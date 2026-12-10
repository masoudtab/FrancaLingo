Françalingo — comment ouvrir le cours
=====================================

L'option la plus simple
-----------------------
Ouvrez Francalingo-offline.html dans un navigateur récent.
C'est un seul fichier : les styles, l'application et les 45 niveaux sont intégrés.
Vous pouvez l'envoyer tel quel à quelqu'un d'autre.

La version en dossier
---------------------
Ouvrez index.html dans Chrome, Edge ou Firefox.
Gardez tout le dossier ensemble. index.html a besoin de :

  styles.css
  app.js
  data/manifest.js
  data/level-01.js ... level-45.js

Ne déplacez pas index.html hors du dossier data, et ne l'ouvrez pas depuis
l'aperçu d'une archive zip. Extrayez d'abord le dossier.

Safari sur macOS
----------------
Safari peut bloquer les scripts locaux ouverts depuis file://.
Utilisez Francalingo-offline.html : il ne charge aucun fichier local séparé.

Si la page reste vide
---------------------
- Vérifiez que JavaScript est activé.
- Extrayez complètement l'archive zip avant d'ouvrir.
- Essayez Chrome, Edge ou Firefox.
- Essayez Francalingo-offline.html, qui n'a aucune dépendance externe.
- Si le problème persiste, servez le dossier avec un serveur web statique et
  ouvrez-le via http://localhost.

Aucun compte, aucune connexion réseau et aucune installation ne sont nécessaires.
