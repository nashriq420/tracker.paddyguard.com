<?php
header('Content-Type: application/json');
echo json_encode([
    "test" => "working",
    "phone" => "0123456789",
    "password_hash" => password_hash("admin123", PASSWORD_BCRYPT)
]);
?>