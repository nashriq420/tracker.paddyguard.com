<?php
/**
 * Shared authentication, authorization, and PPK scoping helpers for Trial endpoints.
 * Only 'admin' and respective 'region_manager' (PPK) users are allowed.
 */

require_once __DIR__ . '/../auth/connection.php';

function trialSendCorsHeaders(string $methods = 'GET, POST, PUT, DELETE, OPTIONS'): void
{
    header('Content-Type: application/json');
    header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
    header('Access-Control-Allow-Methods: ' . $methods);
    header('Access-Control-Allow-Headers: Content-Type, Authorization');

    if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
        http_response_code(200);
        exit();
    }
}

function trialRequireAuth(PDO $conn): array
{
    $decoded = verifyToken();
    if (!$decoded || !isset($decoded['user_id']) || !isset($decoded['role'])) {
        http_response_code(401);
        echo json_encode(['error' => 'Invalid token']);
        exit();
    }

    $role = $decoded['role'];
    if ($role !== 'admin' && $role !== 'region_manager') {
        http_response_code(403);
        echo json_encode(['error' => 'Access denied. Only Admin and PPK managers can access Trials.']);
        exit();
    }

    $userId = (int) $decoded['user_id'];
    $stmt = $conn->prepare("
        SELECT u.id, u.name, u.role, u.region, u.location, u.location_id,
               l.location_name,
               c.id AS cooperation_id, c.cooperation_name,
               r.id AS region_id, r.region_name, r.authority,
               s.id AS state_id, s.state_name
        FROM users u
        LEFT JOIN locations l ON u.location_id = l.id
        LEFT JOIN cooperations c ON l.cooperation_id = c.id
        LEFT JOIN regions r ON c.region_id = r.id
        LEFT JOIN states s ON r.state_id = s.id
        WHERE u.id = ?
    ");
    $stmt->execute([$userId]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$user) {
        http_response_code(401);
        echo json_encode(['error' => 'User not found']);
        exit();
    }

    return $user;
}

/**
 * Checks whether the authenticated user can access/manage the given trial row.
 */
function trialUserCanAccess(array $user, array $trial): bool
{
    if ($user['role'] === 'admin') {
        return true;
    }

    if ($user['role'] !== 'region_manager') {
        return false;
    }

    // Primary check: matching PPK (cooperation_id) if user has one assigned
    if (!empty($user['cooperation_id']) && !empty($trial['cooperation_id'])) {
        return (int) $user['cooperation_id'] === (int) $trial['cooperation_id'];
    }

    // Secondary check: matching region_id if user is mapped at region level
    if (!empty($user['region_id']) && !empty($trial['region_id'])) {
        return (int) $user['region_id'] === (int) $trial['region_id'];
    }

    // Fallback check: legacy text region/authority matching
    $userRegion = trim((string) ($user['authority'] ?: $user['region'] ?: ''));
    if ($userRegion !== '') {
        $trialRegion = trim((string) ($trial['authority'] ?? $trial['region_name'] ?? ''));
        $trialPpk = trim((string) ($trial['ppk_name'] ?? ''));
        if ($trialRegion !== '' && strcasecmp($userRegion, $trialRegion) === 0) {
            return true;
        }
        if ($trialPpk !== '' && strcasecmp($userRegion, $trialPpk) === 0) {
            return true;
        }
    }

    return false;
}

function trialResolveLocationMetadata(PDO $conn, ?int $locationId, ?int $cooperationId, ?int $regionId): array
{
    $meta = [
        'location_id' => $locationId ?: null,
        'cooperation_id' => $cooperationId ?: null,
        'region_id' => $regionId ?: null,
        'region_name' => null,
        'ppk_name' => null,
        'location_name' => null,
    ];

    if ($locationId) {
        $stmt = $conn->prepare("
            SELECT l.id AS location_id, l.location_name,
                   c.id AS cooperation_id, c.cooperation_name,
                   r.id AS region_id, r.region_name, r.authority
            FROM locations l
            JOIN cooperations c ON l.cooperation_id = c.id
            JOIN regions r ON c.region_id = r.id
            WHERE l.id = ?
        ");
        $stmt->execute([$locationId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row) {
            $meta['location_id'] = (int) $row['location_id'];
            $meta['cooperation_id'] = (int) $row['cooperation_id'];
            $meta['region_id'] = (int) $row['region_id'];
            $meta['region_name'] = $row['authority'] ?: $row['region_name'];
            $meta['ppk_name'] = $row['cooperation_name'];
            $meta['location_name'] = $row['location_name'];
        }
    } elseif ($cooperationId) {
        $stmt = $conn->prepare("
            SELECT c.id AS cooperation_id, c.cooperation_name,
                   r.id AS region_id, r.region_name, r.authority
            FROM cooperations c
            JOIN regions r ON c.region_id = r.id
            WHERE c.id = ?
        ");
        $stmt->execute([$cooperationId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row) {
            $meta['cooperation_id'] = (int) $row['cooperation_id'];
            $meta['region_id'] = (int) $row['region_id'];
            $meta['region_name'] = $row['authority'] ?: $row['region_name'];
            $meta['ppk_name'] = $row['cooperation_name'];
        }
    } elseif ($regionId) {
        $stmt = $conn->prepare("
            SELECT id AS region_id, region_name, authority
            FROM regions
            WHERE id = ?
        ");
        $stmt->execute([$regionId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row) {
            $meta['region_id'] = (int) $row['region_id'];
            $meta['region_name'] = $row['authority'] ?: $row['region_name'];
        }
    }

    return $meta;
}

function trialNormalizeNullableDate($value): ?string
{
    $v = trim((string) ($value ?? ''));
    if ($v === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) {
        return null;
    }
    return $v;
}

function trialNormalizeNullableFloat($value): ?float
{
    if ($value === null || $value === '') {
        return null;
    }
    if (!is_numeric($value)) {
        return null;
    }
    return (float) $value;
}

function trialNormalizeNullableInt($value): ?int
{
    if ($value === null || $value === '') {
        return null;
    }
    if (!is_numeric($value)) {
        return null;
    }
    return (int) $value;
}

function trialNormalizeNullableText($value): ?string
{
    $v = trim((string) ($value ?? ''));
    return $v === '' ? null : $v;
}

function trialDeletePhotoFile(?string $dbFilepath): void
{
    if (!$dbFilepath) {
        return;
    }
    $clean = ltrim(str_replace('\\', '/', $dbFilepath), '/');
    if (strpos($clean, 'uploads/trials/') !== 0) {
        return;
    }
    $fullPath = realpath(__DIR__ . '/../../' . $clean);
    $allowedDir = realpath(__DIR__ . '/../../uploads/trials');
    if ($fullPath && $allowedDir && strpos($fullPath, $allowedDir) === 0 && is_file($fullPath)) {
        @unlink($fullPath);
    }
}

function trialFetchAndAuthorizeTrial(PDO $conn, array $user, int $trialId): array
{
    $stmt = $conn->prepare("
        SELECT t.*,
               l.location_name AS joined_location_name,
               c.cooperation_name AS joined_ppk_name,
               r.region_name AS joined_region_name,
               r.authority,
               s.state_name,
               u.name AS created_by_name
        FROM trials t
        LEFT JOIN locations l ON t.location_id = l.id
        LEFT JOIN cooperations c ON t.cooperation_id = c.id
        LEFT JOIN regions r ON t.region_id = r.id
        LEFT JOIN states s ON r.state_id = s.id
        LEFT JOIN users u ON t.created_by = u.id
        WHERE t.id = ?
    ");
    $stmt->execute([$trialId]);
    $trial = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$trial) {
        http_response_code(404);
        echo json_encode(['error' => 'Trial not found']);
        exit();
    }

    if (!trialUserCanAccess($user, $trial)) {
        http_response_code(403);
        echo json_encode(['error' => 'You do not have permission to manage this trial']);
        exit();
    }

    return $trial;
}

function trialEnsureSixSprays(PDO $conn, int $seasonId): void
{
    $insert = $conn->prepare("
        INSERT IGNORE INTO trial_sprays (trial_season_id, spray_number, status)
        VALUES (?, ?, 'pending')
    ");
    for ($i = 1; $i <= 6; $i++) {
        $insert->execute([$seasonId, $i]);
    }
}
