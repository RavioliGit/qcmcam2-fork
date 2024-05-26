<?php
try {
    $conn = new PDO('mysql:host='.SERVERNAME.';dbname='.BDD_NAME, USER_BDD, PASS_BDD);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    echo 'Connexion réussie';
} catch (PDOException $e) {
    echo 'Erreur : '. $e->getMessage();
}
