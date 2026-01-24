<?php
// api/audit/audit_helper.php

function logAudit($conn, $userId, $userName, $userRole, $actionType, $entityType, $entityId, $entityName, $oldValues = null, $newValues = null) {
    try {
        $ipAddress = $_SERVER['REMOTE_ADDR'] ?? null;
        $userAgent = $_SERVER['HTTP_USER_AGENT'] ?? null;
        
        $stmt = $conn->prepare("
            INSERT INTO audit_logs 
            (user_id, user_name, user_role, action_type, entity_type, entity_id, entity_name, old_values, new_values, ip_address, user_agent) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        
        $stmt->execute([
            $userId,
            $userName,
            $userRole,
            $actionType,
            $entityType,
            $entityId,
            $entityName,
            $oldValues ? json_encode($oldValues) : null,
            $newValues ? json_encode($newValues) : null,
            $ipAddress,
            $userAgent
        ]);
        
        return true;
    } catch(PDOException $e) {
        error_log("Audit log failed: " . $e->getMessage());
        return false;
    }
}

function getAuditTrail($conn, $filters = []) {
    try {
        $query = "SELECT a.*, 
                  (SELECT name FROM users WHERE id = a.user_id) as actor_name
                  FROM audit_logs a WHERE 1=1";
        
        $params = [];
        
        if (!empty($filters['user_id'])) {
            $query .= " AND a.user_id = ?";
            $params[] = $filters['user_id'];
        }
        
        if (!empty($filters['action_type'])) {
            $query .= " AND a.action_type = ?";
            $params[] = $filters['action_type'];
        }
        
        if (!empty($filters['entity_type'])) {
            $query .= " AND a.entity_type = ?";
            $params[] = $filters['entity_type'];
        }
        
        if (!empty($filters['entity_id'])) {
            $query .= " AND a.entity_id = ?";
            $params[] = $filters['entity_id'];
        }
        
        if (!empty($filters['date_from'])) {
            $query .= " AND a.created_at >= ?";
            $params[] = $filters['date_from'];
        }
        
        if (!empty($filters['date_to'])) {
            $query .= " AND a.created_at <= ?";
            $params[] = $filters['date_to'];
        }
        
        if (!empty($filters['search'])) {
            $query .= " AND (a.user_name LIKE ? OR a.entity_name LIKE ?)";
            $search = '%' . $filters['search'] . '%';
            $params[] = $search;
            $params[] = $search;
        }
        
        $query .= " ORDER BY a.created_at DESC";
        
        if (!empty($filters['limit'])) {
            $query .= " LIMIT ?";
            $params[] = (int)$filters['limit'];
        }
        
        $stmt = $conn->prepare($query);
        $stmt->execute($params);
        
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
        
    } catch(PDOException $e) {
        error_log("Get audit trail failed: " . $e->getMessage());
        return [];
    }
}

function getEntityHistory($conn, $entityType, $entityId) {
    try {
        $stmt = $conn->prepare("
            SELECT * FROM audit_logs 
            WHERE entity_type = ? AND entity_id = ?
            ORDER BY created_at DESC
        ");
        
        $stmt->execute([$entityType, $entityId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
        
    } catch(PDOException $e) {
        error_log("Get entity history failed: " . $e->getMessage());
        return [];
    }
}

function getUserActivity($conn, $userId, $days = 30) {
    try {
        $stmt = $conn->prepare("
            SELECT 
                action_type,
                entity_type,
                COUNT(*) as count,
                MAX(created_at) as last_action
            FROM audit_logs 
            WHERE user_id = ?
            AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
            GROUP BY action_type, entity_type
            ORDER BY count DESC
        ");
        
        $stmt->execute([$userId, $days]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
        
    } catch(PDOException $e) {
        error_log("Get user activity failed: " . $e->getMessage());
        return [];
    }
}

function getRecentChanges($conn, $limit = 50) {
    try {
        $stmt = $conn->prepare("
            SELECT a.*, 
                   (SELECT name FROM users WHERE id = a.user_id) as actor_name
            FROM audit_logs a
            WHERE a.action_type IN ('CREATE', 'UPDATE', 'DELETE')
            ORDER BY a.created_at DESC
            LIMIT ?
        ");
        
        $stmt->execute([$limit]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
        
    } catch(PDOException $e) {
        error_log("Get recent changes failed: " . $e->getMessage());
        return [];
    }
}
?>