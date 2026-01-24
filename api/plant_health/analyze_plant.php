<?php
ini_set('display_errors', 1);
ini_set('memory_limit', '256M');
error_reporting(E_ALL);

// Log everything for debugging
error_log("=== PLANT HEALTH ANALYSIS REQUEST ===");
error_log("REQUEST_METHOD: " . $_SERVER['REQUEST_METHOD']);
error_log("POST data: " . print_r($_POST, true));
error_log("FILES data: " . print_r($_FILES, true));
error_log("HEADERS: " . print_r(getallheaders(), true));

if (ob_get_level()) ob_end_clean();

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: http://tracker.paddyguard.com.test');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// ⚠️ IMPORTANT: Add your Gemini API key here
define('GEMINI_API_KEY', 'AIzaSyCtyzVaZwxG22zZka9oU3JkYH2ONTVavO0');

// Database connection
require_once '../auth/connection.php';

// Function to analyze plant with Gemini AI
function analyzeWithGemini($imagePath) {
    $apiKey = GEMINI_API_KEY;
    
    if ($apiKey === 'YOUR_GEMINI_API_KEY_HERE') {
        throw new Exception("Gemini API key not configured");
    }
    
    // Read and encode image
    $imageData = file_get_contents($imagePath);
    $base64Image = base64_encode($imageData);
    
    // Gemini API endpoint
    $url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" . $apiKey;
    
    $prompt = "You are an expert agricultural AI specializing in rice/paddy plant health diagnostics. 

Analyze this image of a rice plant and provide:

1. **Health Status**: (Healthy/Moderate/Diseased/Critical)
2. **Detected Issues**: List any diseases, pests, nutrient deficiencies, or other problems
3. **Severity**: Rate from 1-10
4. **Urgency Level**: (Low/Medium/High/Critical)
5. **Recommended Actions**: Specific steps the farmer should take
6. **Preventive Measures**: How to prevent this in the future

Be specific, practical, and use simple language that farmers can understand.";
    
    $payload = [
        'contents' => [
            [
                'parts' => [
                    ['text' => $prompt],
                    [
                        'inline_data' => [
                            'mime_type' => 'image/jpeg',
                            'data' => $base64Image
                        ]
                    ]
                ]
            ]
        ],
        'generationConfig' => [
            'temperature' => 0.4,
            'topK' => 32,
            'topP' => 1,
            'maxOutputTokens' => 2048
        ]
    ];
    
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
    curl_setopt($ch, CURLOPT_TIMEOUT, 30);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 10);
    
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);
    
    if ($curlError) {
        throw new Exception("Network error: " . $curlError);
    }
    
    if ($httpCode !== 200) {
        throw new Exception("Gemini API error (HTTP $httpCode): " . substr($response, 0, 200));
    }
    
    $result = json_decode($response, true);
    
    if (!isset($result['candidates'][0]['content']['parts'][0]['text'])) {
        throw new Exception("Invalid response from Gemini AI");
    }
    
    $analysisText = $result['candidates'][0]['content']['parts'][0]['text'];
    return parseGeminiResponse($analysisText);
}

function parseGeminiResponse($text) {
    $analysis = [
        'full_text' => $text,
        'health_status' => 'Unknown',
        'urgency_level' => 'Medium'
    ];
    
    if (preg_match('/Health Status[:\s]*([^\n]+)/i', $text, $matches)) {
        $status = trim($matches[1]);
        if (stripos($status, 'healthy') !== false) {
            $analysis['health_status'] = 'Healthy';
            $analysis['urgency_level'] = 'Low';
        } elseif (stripos($status, 'critical') !== false || stripos($status, 'severe') !== false) {
            $analysis['health_status'] = 'Critical';
            $analysis['urgency_level'] = 'Critical';
        } elseif (stripos($status, 'diseased') !== false || stripos($status, 'sick') !== false) {
            $analysis['health_status'] = 'Diseased';
            $analysis['urgency_level'] = 'High';
        } elseif (stripos($status, 'moderate') !== false) {
            $analysis['health_status'] = 'Moderate';
            $analysis['urgency_level'] = 'Medium';
        }
    }
    
    if (preg_match('/Urgency Level[:\s]*([^\n]+)/i', $text, $matches)) {
        $urgency = trim($matches[1]);
        if (stripos($urgency, 'critical') !== false) {
            $analysis['urgency_level'] = 'Critical';
        } elseif (stripos($urgency, 'high') !== false) {
            $analysis['urgency_level'] = 'High';
        } elseif (stripos($urgency, 'medium') !== false) {
            $analysis['urgency_level'] = 'Medium';
        } elseif (stripos($urgency, 'low') !== false) {
            $analysis['urgency_level'] = 'Low';
        }
    }
    
    return $analysis;
}

// ============ MAIN EXECUTION ============

try {
    // ✅ STEP 1: Check PHP upload settings
    error_log("PHP upload_max_filesize: " . ini_get('upload_max_filesize'));
    error_log("PHP post_max_size: " . ini_get('post_max_size'));
    error_log("PHP max_file_uploads: " . ini_get('max_file_uploads'));
    
    // ✅ STEP 2: Verify authentication token
    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? null;
    
    if (!$authHeader || !preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
        throw new Exception("No token provided");
    }

    $token = $matches[1];
    $decoded = json_decode(base64_decode($token), true);

    if (!$decoded || !isset($decoded['user_id'])) {
        throw new Exception("Invalid token");
    }
    
    $user_id = $decoded['user_id'];
    error_log("Authenticated User ID: " . $user_id);

    // ✅ STEP 3: Check if $_FILES is empty
    if (empty($_FILES)) {
        throw new Exception("No files received by server. Check PHP upload settings or file size limit.");
    }
    
    // ✅ STEP 4: Validate input with detailed error messages
    if (!isset($_FILES['photo'])) {
        $available = array_keys($_FILES);
        throw new Exception("No 'photo' field found. Available fields: " . implode(', ', $available));
    }
    
    if (!isset($_POST['plot_id'])) {
        $available = array_keys($_POST);
        throw new Exception("No 'plot_id' field found. Available POST fields: " . implode(', ', $available));
    }

    $plot_id = intval($_POST['plot_id']);
    $file = $_FILES['photo'];
    
    error_log("Plot ID: " . $plot_id);
    error_log("File details: " . print_r($file, true));
    
    // ✅ Check file upload errors
    if ($file['error'] !== UPLOAD_ERR_OK) {
        $errorMessages = [
            UPLOAD_ERR_INI_SIZE => 'File exceeds upload_max_filesize (' . ini_get('upload_max_filesize') . ')',
            UPLOAD_ERR_FORM_SIZE => 'File exceeds MAX_FILE_SIZE in form',
            UPLOAD_ERR_PARTIAL => 'File was only partially uploaded',
            UPLOAD_ERR_NO_FILE => 'No file was uploaded',
            UPLOAD_ERR_NO_TMP_DIR => 'Missing temporary folder',
            UPLOAD_ERR_CANT_WRITE => 'Failed to write file to disk',
            UPLOAD_ERR_EXTENSION => 'Upload stopped by extension'
        ];
        throw new Exception($errorMessages[$file['error']] ?? "Upload error code: " . $file['error']);
    }

    $allowed = ['jpg', 'jpeg', 'png'];
    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    
    if (!in_array($ext, $allowed)) {
        throw new Exception("Invalid file type '$ext'. Only JPG and PNG allowed.");
    }

    if ($file['size'] > 5 * 1024 * 1024) {
        throw new Exception("File too large (" . round($file['size']/1024/1024, 2) . "MB). Maximum 5MB.");
    }
    
    if ($file['size'] === 0) {
        throw new Exception("File is empty (0 bytes)");
    }

    // ✅ Rate limiting
    $rateLimitStmt = $conn->prepare("
        SELECT COUNT(*) as count 
        FROM plant_health_analyses 
        WHERE farmer_id = ? 
        AND analyzed_at > DATE_SUB(NOW(), INTERVAL 1 MINUTE)
    ");
    $rateLimitStmt->execute([$user_id]);
    $rateCheck = $rateLimitStmt->fetch(PDO::FETCH_ASSOC);
    
    if ($rateCheck && $rateCheck['count'] >= 3) {
        throw new Exception("Please wait a moment before analyzing another plant. Limit: 3 analyses per minute.");
    }

    // ✅ Save file
    $upload_dir = __DIR__ . '/../../uploads/health/';
    if (!file_exists($upload_dir)) {
        if (!mkdir($upload_dir, 0755, true)) {
            throw new Exception("Failed to create upload directory");
        }
    }

    $new_filename = uniqid() . '_' . time() . '.' . $ext;
    $filepath = $upload_dir . $new_filename;

    if (!move_uploaded_file($file['tmp_name'], $filepath)) {
        throw new Exception("Failed to save file. Check directory permissions.");
    }

    $db_filepath = 'uploads/health/' . $new_filename;
    error_log("File saved: " . $db_filepath);

    // ✅ Call Gemini AI
    try {
        $aiResult = analyzeWithGemini($filepath);
        $status = $aiResult['health_status'];
        $analysis_text = $aiResult['full_text'];
        $urgency = $aiResult['urgency_level'];
        error_log("AI Analysis Success: " . $status);
    } catch (Exception $aiError) {
        error_log("Gemini AI Error: " . $aiError->getMessage());
        $status = "Pending Review";
        $analysis_text = "AI analysis temporarily unavailable: " . $aiError->getMessage() . "\n\nImage has been saved for manual review.";
        $urgency = "Medium";
    }

    // ✅ Create table if not exists
    $conn->exec("CREATE TABLE IF NOT EXISTS plant_health_analyses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        plot_id INT NOT NULL,
        farmer_id INT NOT NULL,
        image_path VARCHAR(255) NOT NULL,
        health_status VARCHAR(100),
        analysis_result TEXT,
        urgency_level VARCHAR(50),
        analyzed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_plot (plot_id),
        INDEX idx_farmer (farmer_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    // ✅ Insert into database
    $stmt = $conn->prepare("INSERT INTO plant_health_analyses 
        (plot_id, farmer_id, image_path, health_status, analysis_result, urgency_level) 
        VALUES (?, ?, ?, ?, ?, ?)");
    
    $insertResult = $stmt->execute([
        $plot_id, 
        $user_id, 
        $db_filepath, 
        $status, 
        $analysis_text, 
        $urgency
    ]);
    
    if (!$insertResult) {
        throw new Exception("Failed to save analysis to database");
    }
    
    $analysis_id = $conn->lastInsertId();
    error_log("Saved to DB with ID: " . $analysis_id);

    // ✅ Log activity
    try {
        $conn->exec("CREATE TABLE IF NOT EXISTS activity_logs (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            plot_id INT,
            activity_type VARCHAR(100),
            description TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_user (user_id),
            INDEX idx_plot (plot_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        
        $logStmt = $conn->prepare("INSERT INTO activity_logs 
            (user_id, plot_id, activity_type, description) 
            VALUES (?, ?, ?, ?)");
        
        $logStmt->execute([
            $user_id,
            $plot_id,
            'Health Analysis',
            "Plant health analyzed: " . $status
        ]);
    } catch (Exception $e) {
        error_log("Activity log failed: " . $e->getMessage());
    }

    // ✅ Return success
    echo json_encode([
        "success" => true,
        "analysis_id" => $analysis_id,
        "health_status" => $status,
        "analysis_result" => $analysis_text,
        "urgency_level" => $urgency,
        "image_path" => '/' . $db_filepath,
        "message" => "Analysis complete!"
    ]);

} catch (Exception $e) {
    error_log("ERROR: " . $e->getMessage());
    error_log("Stack trace: " . $e->getTraceAsString());
    
    http_response_code(400);
    echo json_encode([
        "success" => false, 
        "error" => $e->getMessage(),
        "debug" => [
            "files_received" => !empty($_FILES),
            "post_received" => !empty($_POST),
            "photo_field_exists" => isset($_FILES['photo']),
            "plot_id_exists" => isset($_POST['plot_id'])
        ]
    ]);
}
?>