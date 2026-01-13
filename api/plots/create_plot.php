<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://localhost:8080');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

$host = "localhost";
$db_name = "paddygua_tracker";
$username = "root";
$password = "";

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch(PDOException $e) {
    die(json_encode(["error" => "Connection failed"]));
}

$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;

if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    http_response_code(401);
    die(json_encode(["error" => "No token provided"]));
}

$token = $matches[1];
$decoded = json_decode(base64_decode($token), true);

if (!$decoded || !isset($decoded['user_id'])) {
    http_response_code(401);
    die(json_encode(["error" => "Invalid token"]));
}

$input = file_get_contents("php://input");
$data = json_decode($input);

if (!$data || !isset($data->plot_lot) || !isset($data->farmer_id) || !isset($data->location_id)) {
    die(json_encode(["error" => "Missing required fields: plot_lot, farmer_id, location_id"]));
}

try {
    $checkStmt = $conn->prepare("SELECT id FROM plots WHERE plot_lot = ?");
    $checkStmt->execute([$data->plot_lot]);
    
    if ($checkStmt->rowCount() > 0) {
        die(json_encode(["error" => "Plot lot number already exists"]));
    }
    
    $stmt = $conn->prepare("INSERT INTO plots (plot_lot, farmer_id, location_id) 
                           VALUES (?, ?, ?)");
    
    $result = $stmt->execute([
        $data->plot_lot,
        $data->farmer_id,
        $data->location_id
    ]);
    
    if ($result) {
        echo json_encode([
            "success" => true,
            "message" => "Plot created successfully",
            "plot_id" => $conn->lastInsertId()
        ]);
    } else {
        echo json_encode(["error" => "Failed to create plot"]);
    }
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>