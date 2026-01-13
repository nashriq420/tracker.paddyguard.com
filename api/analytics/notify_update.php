<?php
/**
 * Trigger real-time notifications when data changes
 * Call this after yield updates, new plots, etc.
 * 
 * Usage:
 * require_once('notify_update.php');
 * notifyAnalyticsUpdate('yield_updated', ['plot_id' => 123]);
 */

function notifyAnalyticsUpdate($type, $data = []) {
    // Check if WebSocket server is running
    $wsHost = 'localhost';
    $wsPort = 8080;
    
    try {
        // Simple HTTP notification to WebSocket server
        // In production, use a queue system like Redis
        
        $ch = curl_init("http://{$wsHost}:{$wsPort}/notify");
        curl_setopt($ch, CURLOPT_POST, 1);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
            'type' => $type,
            'data' => $data,
            'timestamp' => time()
        ]));
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 1);
        
        $result = curl_exec($ch);
        curl_close($ch);
        
        return $result !== false;
    } catch (Exception $e) {
        // Fail silently - WebSocket is optional
        error_log("WebSocket notification failed: " . $e->getMessage());
        return false;
    }
}

/**
 * Alternative: Redis-based pub/sub (recommended for production)
 */
function notifyViaRedis($type, $data = []) {
    try {
        $redis = new Redis();
        $redis->connect('127.0.0.1', 6379);
        
        $message = json_encode([
            'type' => $type,
            'data' => $data,
            'timestamp' => time()
        ]);
        
        $redis->publish('analytics:updates', $message);
        $redis->close();
        
        return true;
    } catch (Exception $e) {
        error_log("Redis notification failed: " . $e->getMessage());
        return false;
    }
}

// Usage examples:

// After yield update
// notifyAnalyticsUpdate('yield_updated', [
//     'plot_id' => 123,
//     'year' => 2025,
//     'season' => 1,
//     'yield_kg' => 5000
// ]);

// After new plot created
// notifyAnalyticsUpdate('plot_created', [
//     'plot_id' => 456,
//     'farmer_id' => 789,
//     'region' => 'MADA'
// ]);

// After photo upload
// notifyAnalyticsUpdate('photo_uploaded', [
//     'plot_id' => 123,
//     'photo_count' => 5
// ]);
?>