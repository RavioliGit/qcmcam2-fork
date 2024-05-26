<?php
session_start();

require 'headers.php';

$_POST = json_decode(file_get_contents('php://input'), true);

if (!empty($_POST['login']) && !empty($_POST['mail']) && !empty($_POST['password'])) {
    require 'db.php';
    $login = $_POST['name'];
    $mail = $_POST['mail'];
    $password = password_hash($_POST['password'], PASSWORD_DEFAULT);
    $classement = 'date-asc';
    $date = date('Y-m-d H:i:s');
    $request = $con->prepare('SELECT mail FROM users WHERE mail= :mail');
    if ($request->execute(array('mail' => $mail))) {
        $result = $request->fetchAll();
        if ($result) {
            echo 'user_exists';
        } else {
            $request = $con->prepare('INSERT INTO users (name, mail, password, created_at) VALUES (:name, :mail, :password, :date)');
            if ($request->execute(array('name' => $name, 'mail' => $mail, 'password' => $password, 'date' => $date))) {
                $userId = $con->lastInsertId();
                $_SESSION['qcmcam'][$userId]['password'] = $password;
                echo 'user_created_success:'.$userId;
            }
        }
    }  else {
        echo 'user_checked_failed';
    }
} else {
    echo 'not_enough_data';
}
