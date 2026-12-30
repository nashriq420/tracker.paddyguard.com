<?php
require_once __DIR__ . '/trial_auth.php';

trialSendCorsHeaders('GET, OPTIONS');
if (!isset($conn)) {
    http_response_code(500);
    die(json_encode(['error' => 'Database connection failed']));
}

$user = trialRequireAuth($conn);

$search = trim((string) ($_GET['search'] ?? ''));
$status = trim((string) ($_GET['status'] ?? ''));
$regionId = isset($_GET['region_id']) && $_GET['region_id'] !== '' ? (int) $_GET['region_id'] : null;
$cooperationId = isset($_GET['cooperation_id']) && $_GET['cooperation_id'] !== '' ? (int) $_GET['cooperation_id'] : null;

try {
    $where = ['1=1'];
    $params = [];

    if ($user['role'] === 'region_manager') {
        if (!empty($user['cooperation_id'])) {
            $where[] = 't.cooperation_id = ?';
            $params[] = (int) $user['cooperation_id'];
        } elseif (!empty($user['region_id'])) {
            $where[] = 't.region_id = ?';
            $params[] = (int) $user['region_id'];
        } else {
            $userRegion = trim((string) ($user['authority'] ?: $user['region'] ?: ''));
            if ($userRegion === '') {
                echo json_encode([
                    'success' => true,
                    'trials' => [],
                    'summary' => [
                        'total_trials' => 0,
                        'active_trials' => 0,
                        'total_seasons' => 0,
                        'completed_sprays' => 0,
                        'total_photos' => 0,
                        'total_yield_kg' => null,
                    ],
                    'scope' => [
                        'role' => $user['role'],
                        'cooperation_id' => $user['cooperation_id'],
                        'cooperation_name' => $user['cooperation_name'],
                        'region_id' => $user['region_id'],
                        'region_name' => $user['region_name'] ?: $user['region'],
                    ],
                ]);
                exit();
            }
            $where[] = '(r.authority = ? OR t.region_name = ? OR t.ppk_name = ?)';
            $params[] = $userRegion;
            $params[] = $userRegion;
            $params[] = $userRegion;
        }
    } else {
        if ($regionId) {
            $where[] = 't.region_id = ?';
            $params[] = $regionId;
        }
        if ($cooperationId) {
            $where[] = 't.cooperation_id = ?';
            $params[] = $cooperationId;
        }
    }

    if ($search !== '') {
        $like = '%' . $search . '%';
        $where[] = '(t.plot_number LIKE ? OR t.trial_name LIKE ? OR t.person_in_charge LIKE ? OR t.location_text LIKE ? OR t.ppk_name LIKE ? OR l.location_name LIKE ? OR c.cooperation_name LIKE ? OR EXISTS (SELECT 1 FROM trial_plots tp_s WHERE tp_s.trial_id = t.id AND (tp_s.plot_number LIKE ? OR tp_s.owner_name LIKE ? OR tp_s.owner_phone LIKE ?)))';
        array_push($params, $like, $like, $like, $like, $like, $like, $like, $like, $like, $like);
    }

    if ($status !== '' && in_array($status, ['planned', 'active', 'completed', 'archived'], true)) {
        $where[] = 't.status = ?';
        $params[] = $status;
    }

    $whereSql = implode(' AND ', $where);

    $sql = "
        SELECT t.*,
               l.location_name AS joined_location_name,
               c.cooperation_name AS joined_ppk_name,
               r.region_name AS joined_region_name,
               r.authority,
               s.state_name,
               u.name AS created_by_name,
               (SELECT COUNT(*) FROM trial_seasons ts WHERE ts.trial_id = t.id) AS season_count,
               (SELECT COUNT(*) FROM trial_plots tpl WHERE tpl.trial_id = t.id) AS plot_count,
               (SELECT COUNT(*) FROM trial_spray_photos tp WHERE tp.trial_id = t.id) AS photo_count,
               (SELECT COUNT(*)
                FROM trial_sprays tsp
                JOIN trial_seasons ts2 ON tsp.trial_season_id = ts2.id
                WHERE ts2.trial_id = t.id AND tsp.spray_number <= 5 AND tsp.status = 'completed') AS completed_sprays,
               (SELECT COUNT(*)
                FROM trial_sprays tsp_opt
                JOIN trial_seasons ts_opt ON tsp_opt.trial_season_id = ts_opt.id
                WHERE ts_opt.trial_id = t.id AND tsp_opt.spray_number = 6 AND tsp_opt.status = 'completed') AS optional_completed_sprays,
               (SELECT COUNT(*)
                FROM trial_sprays tsp2
                JOIN trial_seasons ts3 ON tsp2.trial_season_id = ts3.id
                WHERE ts3.trial_id = t.id AND tsp2.spray_number <= 5) AS total_sprays,
               (SELECT SUM(ts4.total_yield_kg)
                FROM trial_seasons ts4
                WHERE ts4.trial_id = t.id AND ts4.total_yield_kg IS NOT NULL) AS total_yield_kg,
               (SELECT COUNT(*)
                FROM trial_seasons ts5
                WHERE ts5.trial_id = t.id AND ts5.total_yield_kg IS NOT NULL) AS recorded_yield_seasons
        FROM trials t
        LEFT JOIN locations l ON t.location_id = l.id
        LEFT JOIN cooperations c ON t.cooperation_id = c.id
        LEFT JOIN regions r ON t.region_id = r.id
        LEFT JOIN states s ON r.state_id = s.id
        LEFT JOIN users u ON t.created_by = u.id
        WHERE {$whereSql}
        ORDER BY t.updated_at DESC, t.id DESC
    ";

    $stmt = $conn->prepare($sql);
    $stmt->execute($params);
    $trials = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $summary = [
        'total_trials' => count($trials),
        'active_trials' => 0,
        'total_seasons' => 0,
        'completed_sprays' => 0,
        'total_sprays' => 0,
        'total_photos' => 0,
        'total_yield_kg' => null,
    ];
    $yieldSum = 0.0;
    $hasYield = false;

    foreach ($trials as &$t) {
        $t['ppk_display'] = $t['joined_ppk_name'] ?: $t['ppk_name'] ?: null;
        $t['region_display'] = $t['authority'] ?: $t['joined_region_name'] ?: $t['region_name'] ?: null;
        $t['location_display'] = $t['location_text'] ?: $t['joined_location_name'] ?: null;
        $t['season_count'] = (int) $t['season_count'];
        $t['plot_count'] = (int) $t['plot_count'];
        $t['photo_count'] = (int) $t['photo_count'];
        $t['completed_sprays'] = (int) $t['completed_sprays'];
        $t['optional_completed_sprays'] = (int) ($t['optional_completed_sprays'] ?? 0);
        $t['total_sprays'] = (int) $t['total_sprays'];
        $t['recorded_yield_seasons'] = (int) $t['recorded_yield_seasons'];
        $t['total_yield_kg'] = $t['total_yield_kg'] !== null ? (float) $t['total_yield_kg'] : null;

        if ($t['status'] === 'active') {
            $summary['active_trials']++;
        }
        $summary['total_seasons'] += $t['season_count'];
        $summary['completed_sprays'] += $t['completed_sprays'];
        $summary['total_sprays'] += $t['total_sprays'];
        $summary['total_photos'] += $t['photo_count'];
        if ($t['total_yield_kg'] !== null) {
            $yieldSum += $t['total_yield_kg'];
            $hasYield = true;
        }
    }
    unset($t);

    if ($hasYield) {
        $summary['total_yield_kg'] = round($yieldSum, 2);
    }

    echo json_encode([
        'success' => true,
        'trials' => $trials,
        'summary' => $summary,
        'scope' => [
            'role' => $user['role'],
            'cooperation_id' => $user['cooperation_id'] ? (int) $user['cooperation_id'] : null,
            'cooperation_name' => $user['cooperation_name'],
            'region_id' => $user['region_id'] ? (int) $user['region_id'] : null,
            'region_name' => $user['authority'] ?: $user['region_name'] ?: $user['region'],
        ],
    ]);
} catch (PDOException $e) {
    error_log('get_trials error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Failed to load trials. Ensure trials_schema.sql has been executed.']);
}
