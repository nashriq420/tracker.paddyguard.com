<?php
ini_set('display_errors', 0);
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit();
}

require_once '../auth/connection.php';

try {
    $conn = new PDO("mysql:host=$host;dbname=$db_name", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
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

$role = $decoded['role'];
$user_id = $decoded['user_id'];

try {
    // Get current year
    $year = isset($_GET['year']) ? intval($_GET['year']) : date('Y');

    // Build WHERE clause based on role
    $whereClause = "";
    $params = [$year];

    if ($role === 'region_manager') {
        $stmt = $conn->prepare("SELECT region FROM users WHERE id = ?");
        $stmt->execute([$user_id]);
        $userData = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$userData) {
            die(json_encode(["error" => "User region not found"]));
        }

        $whereClause = " AND (r.authority = ? OR p.region = ?)";
        $params[] = $userData['region'];
        $params[] = $userData['region'];
    }

    // Overall Statistics
    $query = "
        SELECT 
            COUNT(DISTINCT p.id) as total_plots,
            COUNT(DISTINCT CASE WHEN y.id IS NOT NULL THEN p.id END) as plots_with_data,
            COUNT(DISTINCT CASE WHEN va.id IS NULL THEN y.plot_id END) as valid_entries,
            COUNT(DISTINCT CASE WHEN va.alert_type = 'warning' THEN va.id END) as warnings,
            COUNT(DISTINCT CASE WHEN va.alert_type = 'error' THEN va.id END) as errors,
            AVG(y.yield_kg) as average_yield
        FROM plots p
        LEFT JOIN yields y ON p.id = y.plot_id AND y.year = ?
        LEFT JOIN validation_alerts va ON p.id = va.plot_id AND va.year = ? AND va.status = 'pending'
        LEFT JOIN locations l ON p.location_id = l.id
        LEFT JOIN cooperations c ON l.cooperation_id = c.id
        LEFT JOIN regions r ON c.region_id = r.id
        WHERE 1=1 $whereClause
    ";

    $stmt = $conn->prepare($query);
    $stmt->execute(array_merge([$year, $year], array_slice($params, 1)));
    $overview = $stmt->fetch(PDO::FETCH_ASSOC);

    // Calculate derived metrics
    $completion_rate = $overview['total_plots'] > 0
        ? ($overview['plots_with_data'] / $overview['total_plots']) * 100
        : 0;

    $quality_score = $overview['plots_with_data'] > 0
        ? ($overview['valid_entries'] / $overview['plots_with_data']) * 100
        : 100;

    // Active Alerts
    $alertQuery = "
        SELECT 
            va.id,
            va.plot_id,
            va.year,
            va.season,
            va.yield_kg,
            va.alert_type,
            va.alert_data,
            va.created_at,
            p.plot_lot,
            u.name as farmer_name,
            COALESCE(l.location_name, p.location) as location,
            COALESCE(r.region_name, p.region) as region
        FROM validation_alerts va
        JOIN plots p ON va.plot_id = p.id
        JOIN users u ON p.farmer_id = u.id
        LEFT JOIN locations l ON p.location_id = l.id
        LEFT JOIN cooperations c ON l.cooperation_id = c.id
        LEFT JOIN regions r ON c.region_id = r.id
        WHERE va.status = 'pending' AND va.year = ?
        $whereClause
        ORDER BY 
            CASE va.alert_type 
                WHEN 'error' THEN 1 
                WHEN 'warning' THEN 2 
                ELSE 3 
            END,
            va.created_at DESC
        LIMIT 50
    ";

    $stmt = $conn->prepare($alertQuery);
    $stmt->execute(array_merge([$year], array_slice($params, 1)));
    $alerts = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Parse alert data
    foreach ($alerts as &$alert) {
        $alert['alert_data'] = json_decode($alert['alert_data'], true);

        // Extract key info from alert data
        $firstError = !empty($alert['alert_data']['errors']) ? $alert['alert_data']['errors'][0] : null;
        $firstWarning = !empty($alert['alert_data']['warnings']) ? $alert['alert_data']['warnings'][0] : null;

        if ($firstError) {
            $alert['issue'] = $firstError['message'];
            $alert['severity'] = $firstError['severity'];
            $alert['expected'] = $firstError['expected'] ?? null;
        } elseif ($firstWarning) {
            $alert['issue'] = $firstWarning['message'];
            $alert['severity'] = $firstWarning['severity'];
            $alert['previous'] = $firstWarning['previous'] ?? null;
            $alert['change'] = isset($firstWarning['change']) ? $firstWarning['change'] . '%' : null;
        }
    }

    // Regional Statistics
    $regionalQuery = "
        SELECT 
            COALESCE(r.authority, p.region) as region,
            COUNT(DISTINCT p.id) as total_plots,
            COUNT(DISTINCT CASE WHEN va.id IS NULL THEN y.plot_id END) as valid_entries,
            COUNT(DISTINCT CASE WHEN va.alert_type = 'warning' THEN va.id END) as warnings,
            COUNT(DISTINCT CASE WHEN va.alert_type = 'error' THEN va.id END) as errors,
            AVG(y.yield_kg) as avg_yield,
            (COUNT(DISTINCT CASE WHEN y.id IS NOT NULL THEN p.id END) * 100.0 / COUNT(DISTINCT p.id)) as completion_rate
        FROM plots p
        LEFT JOIN yields y ON p.id = y.plot_id AND y.year = ?
        LEFT JOIN validation_alerts va ON p.id = va.plot_id AND va.year = ? AND va.status = 'pending'
        LEFT JOIN locations l ON p.location_id = l.id
        LEFT JOIN cooperations c ON l.cooperation_id = c.id
        LEFT JOIN regions r ON c.region_id = r.id
        WHERE 1=1 $whereClause
        GROUP BY COALESCE(r.authority, p.region)
        HAVING region IS NOT NULL
    ";

    $stmt = $conn->prepare($regionalQuery);
    $stmt->execute(array_merge([$year, $year], array_slice($params, 1)));
    $regional_stats = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Calculate quality score for each region
    foreach ($regional_stats as &$region) {
        $plots_with_data = $region['total_plots'] * ($region['completion_rate'] / 100);
        $region['quality_score'] = $plots_with_data > 0
            ? ($region['valid_entries'] / $plots_with_data) * 100
            : 100;

        $region['avg_yield'] = round($region['avg_yield'], 2);
        $region['completion_rate'] = round($region['completion_rate'], 1);
        $region['quality_score'] = round($region['quality_score'], 1);
    }

    // Get validation rules
    $validation_rules = [
        'minYield' => 2000,
        'maxYield' => 12000,
        'maxIncrease' => 100,
        'maxDecrease' => 50,
        'outlierThreshold' => 2.5
    ];

    try {
        $rulesQuery = "SELECT setting_key, setting_value FROM validation_settings WHERE is_active = 1";
        $stmt = $conn->query($rulesQuery);
        $rulesData = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rulesData as $rule) {
            $key = str_replace('_', '', ucwords($rule['setting_key'], '_'));
            $key = lcfirst(str_replace('_', '', $key));
            $validation_rules[$key] = floatval($rule['setting_value']);
        }
    } catch (PDOException $e) {
        // Table might not exist, ignore and use defaults
    }

    // Return all data
// Return all data
    echo json_encode([
        "success" => true,
        "data" => [
            "overview" => [
                "total_plots" => intval($overview['total_plots']),
                "plots_with_data" => intval($overview['plots_with_data']),
                "valid_entries" => intval($overview['valid_entries']),
                "warnings" => intval($overview['warnings']),
                "errors" => intval($overview['errors']),
                "completion_rate" => round($completion_rate, 1),
                "average_yield" => round($overview['average_yield'], 2),
                "quality_score" => round($quality_score, 1)
            ],
            "alerts" => $alerts,
            "regionalStats" => $regional_stats,  // <--- CHANGED THIS KEY (was regional_stats)
            "validationRules" => $validation_rules // <--- CHANGED THIS KEY (was validation_rules) to match JS too
        ]
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>