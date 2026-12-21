<?php
require_once __DIR__ . '/trial_auth.php';

trialSendCorsHeaders('GET, OPTIONS');
if (!isset($conn)) {
    http_response_code(500);
    die(json_encode(['error' => 'Database connection failed']));
}

$user = trialRequireAuth($conn);
$trialId = isset($_GET['id']) ? (int) $_GET['id'] : 0;

if ($trialId <= 0) {
    http_response_code(400);
    die(json_encode(['error' => 'Valid trial id is required']));
}

try {
    $trial = trialFetchAndAuthorizeTrial($conn, $user, $trialId);
    $trial['ppk_display'] = $trial['joined_ppk_name'] ?: $trial['ppk_name'] ?: null;
    $trial['region_display'] = $trial['authority'] ?: $trial['joined_region_name'] ?: $trial['region_name'] ?: null;
    $trial['location_display'] = $trial['location_text'] ?: $trial['joined_location_name'] ?: null;

    // Fetch seasons
    $seasonStmt = $conn->prepare("
        SELECT *
        FROM trial_seasons
        WHERE trial_id = ?
        ORDER BY year DESC, season DESC
    ");
    $seasonStmt->execute([$trialId]);
    $seasons = $seasonStmt->fetchAll(PDO::FETCH_ASSOC);

    // Fetch all sprays for this trial
    $sprayStmt = $conn->prepare("
        SELECT sp.*
        FROM trial_sprays sp
        JOIN trial_seasons ts ON sp.trial_season_id = ts.id
        WHERE ts.trial_id = ?
        ORDER BY sp.trial_season_id ASC, sp.spray_number ASC
    ");
    $sprayStmt->execute([$trialId]);
    $allSprays = $sprayStmt->fetchAll(PDO::FETCH_ASSOC);

    // Fetch all photos for this trial
    $photoStmt = $conn->prepare("
        SELECT p.*, u.name AS uploaded_by_name
        FROM trial_spray_photos p
        LEFT JOIN users u ON p.uploaded_by = u.id
        WHERE p.trial_id = ?
        ORDER BY p.trial_season_id ASC, p.spray_number ASC, p.taken_at ASC, p.id ASC
    ");
    $photoStmt->execute([$trialId]);
    $allPhotos = $photoStmt->fetchAll(PDO::FETCH_ASSOC);

    // Index photos by spray_id and season_id
    $photosBySpray = [];
    $photosBySeason = [];
    foreach ($allPhotos as $photo) {
        $sprayId = (int) $photo['trial_spray_id'];
        $seasonId = (int) $photo['trial_season_id'];
        $photo['spray_number'] = (int) $photo['spray_number'];
        $photosBySpray[$sprayId][] = $photo;
        $photosBySeason[$seasonId][] = $photo;
    }

    // Index sprays by season_id
    $spraysBySeason = [];
    foreach ($allSprays as $spray) {
        $seasonId = (int) $spray['trial_season_id'];
        $sprayId = (int) $spray['id'];
        $spray['spray_number'] = (int) $spray['spray_number'];
        $spray['photos'] = $photosBySpray[$sprayId] ?? [];
        $spraysBySeason[$seasonId][] = $spray;
    }

    foreach ($seasons as &$season) {
        $seasonId = (int) $season['id'];

        // Ensure all 6 scheduled sprays exist for every season
        if (count($spraysBySeason[$seasonId] ?? []) < 6) {
            trialEnsureSixSprays($conn, $seasonId);
            $reStmt = $conn->prepare("SELECT * FROM trial_sprays WHERE trial_season_id = ? ORDER BY spray_number ASC");
            $reStmt->execute([$seasonId]);
            $reSprays = $reStmt->fetchAll(PDO::FETCH_ASSOC);
            $spraysBySeason[$seasonId] = [];
            foreach ($reSprays as $rs) {
                $rs['spray_number'] = (int) $rs['spray_number'];
                $rs['photos'] = $photosBySpray[(int) $rs['id']] ?? [];
                $spraysBySeason[$seasonId][] = $rs;
            }
        }

        $season['total_yield_kg'] = $season['total_yield_kg'] !== null ? (float) $season['total_yield_kg'] : null;
        $season['yield_per_ha_kg'] = $season['yield_per_ha_kg'] !== null ? (float) $season['yield_per_ha_kg'] : null;
        $season['control_yield_kg'] = $season['control_yield_kg'] !== null ? (float) $season['control_yield_kg'] : null;
        $season['sprays'] = $spraysBySeason[$seasonId] ?? [];
        $season['full_gallery'] = $photosBySeason[$seasonId] ?? [];
        $season['photo_count'] = count($season['full_gallery']);
    }
    unset($season);

    $trial['seasons'] = $seasons;
    $trial['all_photos_count'] = count($allPhotos);

    // Fetch multiple plots / participants for this trial
    $plotStmt = $conn->prepare("
        SELECT id, plot_number, owner_name, owner_phone, area_ha, notes, sort_order
        FROM trial_plots
        WHERE trial_id = ?
        ORDER BY sort_order ASC, id ASC
    ");
    $plotStmt->execute([$trialId]);
    $plots = $plotStmt->fetchAll(PDO::FETCH_ASSOC);

    // Backward-compatibility fallback only for legacy plot_number (PIC stays separate from plot owner)
    if (empty($plots) && !empty($trial['plot_number'])) {
        $plots[] = [
            'id' => null,
            'plot_number' => $trial['plot_number'],
            'owner_name' => null,
            'owner_phone' => null,
            'area_ha' => $trial['area_ha'],
            'notes' => null,
            'sort_order' => 0,
        ];
    }
    $trial['plots'] = $plots;

    echo json_encode([
        'success' => true,
        'trial' => $trial,
    ]);
} catch (PDOException $e) {
    error_log('get_trial_detail error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Failed to load trial details']);
}
