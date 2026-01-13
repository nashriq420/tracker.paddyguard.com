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

// Get validation rules from settings table
function getValidationRules($conn) {
    try {
        $stmt = $conn->query("SELECT setting_key, setting_value FROM validation_settings WHERE is_active = 1");
        $settings = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        $rules = [
            'min_yield' => 2000,
            'max_yield' => 12000,
            'max_increase_percent' => 100,
            'max_decrease_percent' => 50,
            'outlier_threshold' => 2.5
        ];
        
        foreach ($settings as $setting) {
            $rules[$setting['setting_key']] = floatval($setting['setting_value']);
        }
        
        return $rules;
    } catch (PDOException $e) {
        // Return defaults if table doesn't exist yet
        return [
            'min_yield' => 2000,
            'max_yield' => 12000,
            'max_increase_percent' => 100,
            'max_decrease_percent' => 50,
            'outlier_threshold' => 2.5
        ];
    }
}

// Validate yield value
function validateYield($conn, $plot_id, $year, $season, $yield_kg) {
    $rules = getValidationRules($conn);
    $warnings = [];
    $errors = [];
    
    // Rule 1: Minimum yield check
    if ($yield_kg < $rules['min_yield']) {
        $errors[] = [
            'type' => 'MIN_YIELD_VIOLATION',
            'message' => "Yield ({$yield_kg} kg) is below minimum threshold ({$rules['min_yield']} kg)",
            'severity' => 'high',
            'expected' => "{$rules['min_yield']}-{$rules['max_yield']} kg",
            'actual' => $yield_kg
        ];
    }
    
    // Rule 2: Maximum yield check
    if ($yield_kg > $rules['max_yield']) {
        $errors[] = [
            'type' => 'MAX_YIELD_VIOLATION',
            'message' => "Yield ({$yield_kg} kg) exceeds maximum threshold ({$rules['max_yield']} kg)",
            'severity' => 'high',
            'expected' => "{$rules['min_yield']}-{$rules['max_yield']} kg",
            'actual' => $yield_kg
        ];
    }
    
    // Rule 3: Season-to-season comparison
    $previousSeason = $season == '1' ? '2' : '1';
    $previousYear = $season == '1' ? $year - 1 : $year;
    
    $stmt = $conn->prepare("SELECT yield_kg FROM yields WHERE plot_id = ? AND year = ? AND season = ?");
    $stmt->execute([$plot_id, $previousYear, $previousSeason]);
    $previous = $stmt->fetch(PDO::FETCH_ASSOC);
    
    if ($previous && $previous['yield_kg'] > 0) {
        $prev_yield = floatval($previous['yield_kg']);
        $change_percent = (($yield_kg - $prev_yield) / $prev_yield) * 100;
        
        if ($change_percent > $rules['max_increase_percent']) {
            $warnings[] = [
                'type' => 'UNUSUAL_INCREASE',
                'message' => "Yield increased by " . number_format($change_percent, 1) . "% from previous season",
                'severity' => 'medium',
                'previous' => $prev_yield,
                'current' => $yield_kg,
                'change' => round($change_percent, 1)
            ];
        }
        
        if ($change_percent < -$rules['max_decrease_percent']) {
            $warnings[] = [
                'type' => 'SIGNIFICANT_DECREASE',
                'message' => "Yield decreased by " . number_format(abs($change_percent), 1) . "% from previous season",
                'severity' => 'medium',
                'previous' => $prev_yield,
                'current' => $yield_kg,
                'change' => round($change_percent, 1)
            ];
        }
    }
    
    // Rule 4: Outlier detection (compare to regional average)
    $stmt = $conn->prepare("
        SELECT AVG(y.yield_kg) as avg_yield, STDDEV(y.yield_kg) as std_dev
        FROM yields y
        JOIN plots p ON y.plot_id = p.id
        WHERE y.year = ? AND y.season = ?
        AND p.location_id IN (
            SELECT location_id FROM plots WHERE id = ?
        )
    ");
    $stmt->execute([$year, $season, $plot_id]);
    $stats = $stmt->fetch(PDO::FETCH_ASSOC);
    
    if ($stats && $stats['avg_yield'] && $stats['std_dev']) {
        $z_score = abs(($yield_kg - $stats['avg_yield']) / $stats['std_dev']);
        
        if ($z_score > $rules['outlier_threshold']) {
            $warnings[] = [
                'type' => 'STATISTICAL_OUTLIER',
                'message' => "Yield is significantly different from regional average",
                'severity' => 'low',
                'regional_avg' => round($stats['avg_yield'], 2),
                'z_score' => round($z_score, 2)
            ];
        }
    }
    
    return [
        'is_valid' => count($errors) === 0,
        'warnings' => $warnings,
        'errors' => $errors,
        'needs_review' => count($errors) > 0 || count($warnings) > 0
    ];
}

// Get input
$input = json_decode(file_get_contents("php://input"), true);

if (!isset($input['plot_id']) || !isset($input['year']) || !isset($input['season']) || !isset($input['yield_kg'])) {
    http_response_code(400);
    die(json_encode(["error" => "Missing required fields"]));
}

try {
    // Validate the yield
    $validation = validateYield(
        $conn,
        $input['plot_id'],
        $input['year'],
        $input['season'],
        $input['yield_kg']
    );
    
    // If there are errors and auto_reject is enabled, reject the submission
    if (!$validation['is_valid']) {
        $stmt = $conn->query("SELECT setting_value FROM validation_settings WHERE setting_key = 'auto_reject_errors'");
        $auto_reject = $stmt->fetch(PDO::FETCH_ASSOC);
        
        if ($auto_reject && $auto_reject['setting_value'] == '1') {
            http_response_code(422);
            echo json_encode([
                "success" => false,
                "error" => "Yield validation failed",
                "validation" => $validation
            ]);
            exit();
        }
    }
    
    // Log validation alerts
    if ($validation['needs_review']) {
        $alert_type = count($validation['errors']) > 0 ? 'error' : 'warning';
        $alert_data = json_encode([
            'errors' => $validation['errors'],
            'warnings' => $validation['warnings']
        ]);
        
        $stmt = $conn->prepare("
            INSERT INTO validation_alerts (plot_id, year, season, yield_kg, alert_type, alert_data, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $input['plot_id'],
            $input['year'],
            $input['season'],
            $input['yield_kg'],
            $alert_type,
            $alert_data,
            $decoded['user_id']
        ]);
    }
    
    // Return validation result
    echo json_encode([
        "success" => true,
        "validation" => $validation
    ]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}
?>