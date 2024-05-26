<?php
session_start();

require 'headers.php';

$_POST = json_decode(file_get_contents('php://input'), true);

if (!empty($_POST['userId']) && !empty($_POST['qestionId']) && !empty($_POST['content']) && !empty($_POST['qcmId'])) {
    require 'db.php';
    // protection : vérification de la personne connectée
    $password = '';
    $userid = $_POST['userId'];
    if (isset($_SESSION['qcmcam'][$userid]['password'])) {
		$motdepasse = $_SESSION['qcmcam'][$userid]['password'];
	}
    // vérification de présence dans la base
    $request = $conn->prepare('SELECT password FROM users WHERE id = :id');
    if ($request->execute(array('id' => $userid))) {
        $result = $request->fetchAll();
        if (!$result) {
            echo 'user_doesnt_exists';
        } else if ($result[0]['password'] === $password) {
            // requete d'insertion
            $request = $conn->prepare('INSERT INTO questions (content) VALUES (:content)');
            if ($request->execute(array('content'=> json_encode($_POST['content'])))) {
                $questionId = $conn->lastInsertId();
                $request = $conn->prepare('INSET INTO qcm_question_links (qcm_id, question_id) VALUES (:qcmId, :questionId)');
                if($request->execute(array('qcmId' => $questionId,'questionId' => $_POST['qcmId']))) {
                    echo 'question_created:'.$questionId;
                }
            } else {
                echo 'error_insert_question';
            }
        } else {
            echo 'unauthorized';
        }
    } else {
        echo 'error';
    }
}