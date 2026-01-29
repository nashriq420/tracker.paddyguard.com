<?php
$host = "localhost";
$db_name = "paddygua_tracker";
$username = "root";
$password = "";

try {
    // Create a new PDO instance
    $conn = new PDO("mysql:host=$host;dbname=$db_name;charset=utf8", $username, $password);

    // Set error mode to exception to catch errors
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    // Best practice: Disable emulated prepared statements
    $conn->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);

} catch (PDOException $e) {
    // In production, don't echo $e->getMessage() as it might reveal details.
    // Use a generic message instead.
    die(json_encode(["error" => "Connection failed: Internal Server Error"]));
}
?>