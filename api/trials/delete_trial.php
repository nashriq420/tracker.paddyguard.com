<?php
require_once __DIR__ . '/trial_auth.php';
require_once __DIR__ . '/../logs/log_activity.php';

trialSendCorsHeaders('POST, DELETE, OPTIONS');
if (!isset($conn)) {
    http_response_code(500);
    die(json_encode(['error' => 'Database connection failed']));
}

$user = trialRequireAuth($conn);
$data = json_decode(file_get_contents('php://input'), true);
$trialId = isset($data['id']) ? (int) $data['id'] : (isset($_GET['id']) ? (int) $_GET['id'] : 0);

if ($trialId <= 0) {
    http_response_code(400);
    die(json_encode(['error' => 'Valid trial id is required']));
}

try {
    $trial = trialFetchAndAuthorizeTrial($conn, $user, $trialId);

    // Fetch photo files so we can clean them from disk
    $photoStmt = $conn->prepare("SELECT filepath FROM trial_spray_photos WHERE trial_id = ?");
    $photoStmt->execute([$trialId]);
    $filepaths = $photoStmt->fetchAll(PDO::FETCH_COLUMN);

    $del = $conn->prepare("DELETE FROM trials WHERE id = ?");
    $del->execute([$trialId]);

    foreach ($filepaths as $fp) {
        trialDeletePhotoFile($fp);
    }

    logActivity(
        $conn,
        $user['id'],
        $user['name'],
        $user['role'],
        'delete_trial',
        "Deleted trial: {$trial['plot_number']} - {$trial['trial_name']}",
        [
            'trial_id' => $trialId,
            'plot_lot' => $trial['plot_number'],
            'region_name' => $trial['region_name'],
        ]
    );

    echo json_encode([
        'success' => true,
        'message' => 'Trial deleted successfully',
    ]);
} catch (PDOException $e) {
    error_log('delete_trial error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Database error while deleting trial']);
}
