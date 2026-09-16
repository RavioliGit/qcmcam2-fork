<?php
/**
 * Modèle de configuration pour turncredentials.php.
 *
 * Copier ce fichier en `turnconfig.php` sur le serveur (et UNIQUEMENT là :
 * `turnconfig.php` est exclu du dépôt par le .gitignore de ce dossier), puis
 * y renseigner le secret réel.
 *
 * L'extension .php est délibérée : même déposé dans le dossier public, ce
 * fichier ne peut pas être lu en clair par un visiteur — le serveur
 * l'exécute, et il n'affiche rien (il se contente de retourner un tableau).
 *
 * `secret` doit être identique au `static-auth-secret` du fichier
 * /etc/turnserver.conf du serveur coturn. En générer un avec :
 *   openssl rand -hex 32
 */

return [
    'secret' => 'REMPLACER-PAR-LE-SECRET-DE-TURNSERVER-CONF',
    // Plusieurs URLs pour maximiser les chances d'aboutir selon le réseau :
    // UDP en premier (le plus efficace), puis TCP, puis TLS sur 5349 qui
    // passe là où les réseaux filtrés bloquent le reste, et enfin TLS sur 443
    // — dernier recours pour les réseaux d'établissement scolaire qui ne
    // laissent sortir que le port HTTPS standard. Cette dernière URL exige le
    // multiplexage nginx/coturn décrit dans docs/deploiement-vps.md, section
    // 5 bis : sans lui, rien n'écoute sur turn.example.net:443 et coturn ne
    // sert à rien de plus qu'avec les trois lignes précédentes.
    'urls' => [
        'turn:turn.example.net:3478?transport=udp',
        'turn:turn.example.net:3478?transport=tcp',
        'turns:turn.example.net:5349?transport=tcp',
        'turns:turn.example.net:443?transport=tcp',
    ],
];
