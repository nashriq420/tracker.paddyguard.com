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
$seasonId = isset($data['id']) ? (int) $data['id'] : 0;

if ($seasonId <= 0) {
    http_response_code(400);
    die(json_encode(['error' => 'Valid season id is required']));
}

try {
    $stmt = $conn->prepare("SELECT * FROM trial_seasons WHERE id = ?");
    $stmt->execute([$seasonId]);
    $season = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$season) {
        http_response_code(404);
        die(json_encode(['error' => 'Season not found']));
    }

    $trial = trialFetchAndAuthorizeTrial($conn, $user, (int) $season['trial_id']);

    $photoStmt = $conn->prepare("SELECT filepath FROM trial_spray_photos WHERE trial_season_id = ?");
    $photoStmt->execute([$seasonId]);
    $filepaths = $photoStmt->fetchAll(PDO::FETCH_COLUMN);

    $del = $conn->prepare("DELETE FROM trial_seasons WHERE id = ?");
    $del->execute([$seasonId]);

    foreach ($filepaths as $fp) {
        trialDeletePhotoFile($fp);
    }

    logActivity(
        $conn,
        $user['id'],
        $user['name'],
        $user['role'],
        'delete_trial_season',
        "Deleted {$season['year']} Season {$season['season']} from trial {$trial['plot_number']}",
        [
            'trial_id' => $trial['id'],
            'season_id' => $seasonId,
            'plot_lot' => $trial['plot_number'],
        ]
    );

    echo json_encode([
        'success' => true,
        'message' => 'Season deleted successfully',
    ]);
} catch (PDOException $e) {
    error_log('delete_season error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Database error while deleting season']);
}
