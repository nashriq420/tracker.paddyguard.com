<?php
require_once '../../config/database.php';

$database = new Database();
$db = $database->getConnection();
$auth = verifyToken();

if ($auth['role'] !== 'admin' && $auth['role'] !== 'region_manager') {
    http_response_code(403);
    echo json_encode(["error" => "Access denied"]);
    exit();
}

$data = json_decode(file_get_contents("php://input"));

if (!isset($data->plot_id)) {
    http_response_code(400);
    echo json_encode(["error" => "Plot ID required"]);
    exit();
}

try {
    $query = "DELETE FROM plots WHERE id = :plot_id";
    
    $stmt = $db->prepare($query);
    $stmt->bindParam(":plot_id", $data->plot_id);
    
    if ($stmt->execute()) {
        echo json_encode(["success" => true, "message" => "Plot deleted successfully"]);
    }
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => $e->getMessage()]);
}
?>