<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://localhost:8080');
header('Access-Control-Allow-Methods: GET, OPTIONS');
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

$role = $decoded['role'];
$year = $_GET['year'] ?? date('Y');
$region = $_GET['region'] ?? 'all';

try {
    // Build base query with filters
    $whereClause = "WHERE 1=1";
    $params = [];
    
    if ($region !== 'all') {
        $whereClause .= " AND (r.region_name = ? OR r.authority = ? OR p.region = ?)";
        $params[] = $region;
        $params[] = $region;
        $params[] = $region;
    }
    
    if ($role === 'region_manager') {
        $userQuery = "SELECT region FROM users WHERE id = ?";
        $userStmt = $conn->prepare($userQuery);
        $userStmt->execute([$decoded['user_id']]);
        $userData = $userStmt->fetch(PDO::FETCH_ASSOC);
        
        $whereClause .= " AND (r.authority = ? OR p.region = ?)";
        $params[] = $userData['region'];
        $params[] = $userData['region'];
    } elseif ($role === 'farmer') {
        $whereClause .= " AND p.farmer_id = ?";
        $params[] = $decoded['user_id'];
    }
    
    // Get comprehensive plot data with yields
    $plotQuery = "SELECT 
        p.id, p.plot_lot, p.farmer_id,
        u.name as farmer_name, u.phone as farmer_phone,
        COALESCE(l.location_name, p.location) as location_name,
        COALESCE(c.cooperation_name, '') as cooperation_name,
        COALESCE(r.region_name, p.region) as region_name,
        COALESCE(r.authority, p.region) as authority,
        COALESCE(s.state_name, '') as state_name,
        y1.yield_kg as season1_2024, y2.yield_kg as season2_2024,
        y3.yield_kg as season1_2025, y4.yield_kg as season2_2025,
        y5.yield_kg as season1_2026, y6.yield_kg as season2_2026
        FROM plots p
        LEFT JOIN users u ON p.farmer_id = u.id
        LEFT JOIN locations l ON p.location_id = l.id
        LEFT JOIN cooperations c ON l.cooperation_id = c.id
        LEFT JOIN regions r ON c.region_id = r.id
        LEFT JOIN states s ON r.state_id = s.id
        LEFT JOIN yields y1 ON p.id = y1.plot_id AND y1.year = 2024 AND y1.season = '1'
        LEFT JOIN yields y2 ON p.id = y2.plot_id AND y2.year = 2024 AND y2.season = '2'
        LEFT JOIN yields y3 ON p.id = y3.plot_id AND y3.year = 2025 AND y3.season = '1'
        LEFT JOIN yields y4 ON p.id = y4.plot_id AND y4.year = 2025 AND y4.season = '2'
        LEFT JOIN yields y5 ON p.id = y5.plot_id AND y5.year = 2026 AND y5.season = '1'
        LEFT JOIN yields y6 ON p.id = y6.plot_id AND y6.year = 2026 AND y6.season = '2'
        $whereClause";
    
    $stmt = $conn->prepare($plotQuery);
    $stmt->execute($params);
    $plots = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Get user counts
    $userCountQuery = "SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN role = 'farmer' THEN 1 ELSE 0 END) as farmers,
        SUM(CASE WHEN role = 'region_manager' THEN 1 ELSE 0 END) as managers,
        SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) as admins
        FROM users";
    
    if ($role === 'region_manager') {
        $userCountQuery .= " WHERE region = ?";
        $stmt = $conn->prepare($userCountQuery);
        $stmt->execute([$userData['region']]);
    } else {
        $stmt = $conn->query($userCountQuery);
    }
    
    $userCounts = $stmt->fetch(PDO::FETCH_ASSOC);
    
    // Get photo counts
    $photoQuery = "SELECT COUNT(*) as total FROM photos";
    if ($role === 'farmer') {
        $photoQuery .= " WHERE farmer_id = ?";
        $stmt = $conn->prepare($photoQuery);
        $stmt->execute([$decoded['user_id']]);
    } else {
        $stmt = $conn->query($photoQuery);
    }
    $photoCount = $stmt->fetch(PDO::FETCH_ASSOC)['total'];
    
    // Process analytics
    $analytics = processAnalytics($plots, $year);
    
    // Add metadata
    $analytics['metadata'] = [
        'total_users' => $userCounts['total'],
        'total_farmers' => $userCounts['farmers'],
        'total_managers' => $userCounts['managers'],
        'total_photos' => $photoCount,
        'year' => $year,
        'region_filter' => $region,
        'user_role' => $role
    ];
    
    echo json_encode([
        "success" => true,
        "analytics" => $analytics
    ]);
    
} catch(PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database error: " . $e->getMessage()]);
}

function processAnalytics($plots, $year) {
    $s1Key = "season1_$year";
    $s2Key = "season2_$year";
    
    // Overview metrics
    $totalPlots = count($plots);
    $plotsWithYield = array_filter($plots, function($p) use ($s1Key, $s2Key) {
        return !empty($p[$s1Key]) || !empty($p[$s2Key]);
    });
    
    $totalYield = 0;
    foreach ($plotsWithYield as $plot) {
        $totalYield += floatval($plot[$s1Key] ?? 0) + floatval($plot[$s2Key] ?? 0);
    }
    
    $avgYield = count($plotsWithYield) > 0 ? $totalYield / count($plotsWithYield) : 0;
    
    // Calculate growth from previous year
    $prevYear = $year - 1;
    $prevS1Key = "season1_$prevYear";
    $prevS2Key = "season2_$prevYear";
    
    $prevYield = 0;
    foreach ($plotsWithYield as $plot) {
        $prevYield += floatval($plot[$prevS1Key] ?? 0) + floatval($plot[$prevS2Key] ?? 0);
    }
    
    $prevAvgYield = count($plotsWithYield) > 0 ? $prevYield / count($plotsWithYield) : 0;
    $yieldGrowth = $prevAvgYield > 0 ? (($avgYield - $prevAvgYield) / $prevAvgYield * 100) : 0;
    
    // Regional analysis
    $regionMap = [];
    foreach ($plots as $plot) {
        $region = $plot['region_name'] ?: $plot['authority'] ?: 'Unknown';
        
        if (!isset($regionMap[$region])) {
            $regionMap[$region] = [
                'plots' => [],
                's1' => [],
                's2' => []
            ];
        }
        
        $regionMap[$region]['plots'][] = $plot;
        
        if (!empty($plot[$s1Key])) {
            $regionMap[$region]['s1'][] = floatval($plot[$s1Key]);
        }
        if (!empty($plot[$s2Key])) {
            $regionMap[$region]['s2'][] = floatval($plot[$s2Key]);
        }
    }
    
    $regionPerformance = [];
    foreach ($regionMap as $region => $data) {
        $s1Avg = !empty($data['s1']) ? array_sum($data['s1']) / count($data['s1']) : 0;
        $s2Avg = !empty($data['s2']) ? array_sum($data['s2']) / count($data['s2']) : 0;
        $improvement = $s1Avg > 0 ? (($s2Avg - $s1Avg) / $s1Avg * 100) : 0;
        $efficiency = min(95, 75 + ($improvement > 0 ? $improvement / 2 : 0));
        
        $regionPerformance[] = [
            'region' => $region,
            's1' => round($s1Avg),
            's2' => round($s2Avg),
            'improvement' => round($improvement, 1),
            'efficiency' => round($efficiency),
            'plot_count' => count($data['plots'])
        ];
    }
    
    // Sort by season 2 average descending
    usort($regionPerformance, function($a, $b) {
        return $b['s2'] - $a['s2'];
    });
    
    // Distribution analysis
    $yieldRanges = [
        ['range' => '< 4000kg', 'min' => 0, 'max' => 4000, 'count' => 0],
        ['range' => '4000-5000kg', 'min' => 4000, 'max' => 5000, 'count' => 0],
        ['range' => '5000-6000kg', 'min' => 5000, 'max' => 6000, 'count' => 0],
        ['range' => '6000-7000kg', 'min' => 6000, 'max' => 7000, 'count' => 0],
        ['range' => '> 7000kg', 'min' => 7000, 'max' => 999999, 'count' => 0]
    ];
    
    foreach ($plots as $plot) {
        $totalPlotYield = floatval($plot[$s1Key] ?? 0) + floatval($plot[$s2Key] ?? 0);
        
        foreach ($yieldRanges as &$range) {
            if ($totalPlotYield >= $range['min'] && $totalPlotYield < $range['max']) {
                $range['count']++;
                break;
            }
        }
    }
    
    $totalCounted = array_sum(array_column($yieldRanges, 'count'));
    foreach ($yieldRanges as &$range) {
        $range['percentage'] = $totalCounted > 0 ? round($range['count'] / $totalCounted * 100, 1) : 0;
    }
    
    // Top performers
    $topPerformers = [];
    foreach ($plots as $plot) {
        $s1 = floatval($plot[$s1Key] ?? 0);
        $s2 = floatval($plot[$s2Key] ?? 0);
        
        if ($s1 > 0 && $s2 > 0) {
            $topPerformers[] = [
                'plot_lot' => $plot['plot_lot'],
                'farmer' => $plot['farmer_name'] ?: 'Unknown',
                'location' => ($plot['region_name'] ?: 'Unknown') . ' - ' . ($plot['location_name'] ?: 'Unknown'),
                'yield' => round($s2),
                'improvement' => round(($s2 - $s1) / $s1 * 100, 1)
            ];
        }
    }
    
    // Sort by yield descending
    usort($topPerformers, function($a, $b) {
        return $b['yield'] - $a['yield'];
    });
    
    $topPerformers = array_slice($topPerformers, 0, 10);
    
    // Add rankings
    foreach ($topPerformers as $idx => &$performer) {
        $performer['rank'] = $idx + 1;
    }
    
    $topRegion = !empty($regionPerformance) ? $regionPerformance[0]['region'] : 'N/A';
    $topEfficiency = !empty($regionPerformance) ? $regionPerformance[0]['efficiency'] : 0;
    
    return [
        'overview' => [
            'total_plots' => $totalPlots,
            'plots_with_yield' => count($plotsWithYield),
            'average_yield' => round($avgYield),
            'yield_growth' => round($yieldGrowth, 1),
            'top_region' => $topRegion,
            'efficiency' => $topEfficiency
        ],
        'region_performance' => $regionPerformance,
        'distribution' => $yieldRanges,
        'top_performers' => $topPerformers
    ];
}
?>