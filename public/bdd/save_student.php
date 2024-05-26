<?php
session_start();

require 'headers.php';

$_POST = json_decode(file_get_contents('php://input'), true);

