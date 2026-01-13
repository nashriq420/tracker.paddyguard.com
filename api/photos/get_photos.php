<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://localhost:8080');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

// Database connection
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

// Verify token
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

$user_id = $decoded['user_id'];
$role = $decoded['role'];

try {
    $query = "SELECT p.id, p.plot_id, p.farmer_id, p.filename, p.filepath, 
              p.latitude, p.longitude, p.uploaded_at
              FROM photos p";
    
    // Filter based on role
    if ($role === 'farmer') {
        $query .= " WHERE p.farmer_id = :user_id";
    } elseif ($role === 'region_manager') {
        // Get region manager's region
        $regionQuery = "SELECT region FROM users WHERE id = :user_id";
        $regionStmt = $conn->prepare($regionQuery);
        $regionStmt->execute(['user_id' => $user_id]);
        $regionData = $regionStmt->fetch(PDO::FETCH_ASSOC);
        
        $query .= " INNER JOIN plots pl ON p.plot_id = pl.id
                    WHERE pl.region = :region";
    }
    
    $query .= " ORDER BY p.uploaded_at DESC";
    
    $stmt = $conn->prepare($query);
    
    if ($role === 'farmer') {
        $stmt->execute(['user_id' => $user_id]);
    } elseif ($role === 'region_manager') {
        $stmt->execute(['region' => $regionData['region']]);
    } else {
        $stmt->execute();
    }
    
    $photos = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Convert file paths to URLs
    foreach ($photos as &$photo) {
        $photo['filepath'] = str_replace('../../uploads/', '/uploads/', $photo['filepath']);
    }
    
    echo json_encode(["success" => true, "photos" => $photos]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>