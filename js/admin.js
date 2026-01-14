const API_BASE = '/api';
let currentUser = null;
let allUsers = [];
let allPlots = [];
let currentEditPlotId = null;
let yieldTrendsChart = null;
let regionPerformanceChart = null;
let improvementChart = null;
let photoMap = null;
let mapMarkers = [];
let mapVisible = false;
let allHealthAnalyses = [];

// Location hierarchy data
let locationHierarchy = {
    states: [],
    regions: [],
    cooperations: [],
    locations: []
};

// Quality Dashboard Data
let qualityData = {
    overview: {},
    alerts: [],
    regionalStats: [],
    validationRules: {}
};

// Check authentication
function checkAuth() {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    
    if (!token || user.role !== 'admin') {
        window.location.href = 'index.html';
        return;
    }
    
    currentUser = user;
    document.getElementById('user-name').textContent = user.name;
}



// Initialize
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    loadLocationHierarchy();
    loadUsers();
    loadPlots();
    loadQuickStats();
    loadPhotos();
    loadHealthAnalyses();
    
    // Existing listeners - with null checks
    const userSearch = document.getElementById('user-search');
    const roleFilter = document.getElementById('role-filter');
    const plotSearch = document.getElementById('plot-search');
    const yearFilter = document.getElementById('year-filter');
    const regionFilter = document.getElementById('region-filter');
    
    if (userSearch) userSearch.addEventListener('input', filterUsers);
    if (roleFilter) roleFilter.addEventListener('change', filterUsers);
    if (plotSearch) plotSearch.addEventListener('input', filterPlots);
    if (yearFilter) yearFilter.addEventListener('change', filterPlots);
    if (regionFilter) regionFilter.addEventListener('change', filterPlots);
    
    // Analytics listener - with null check
    const analyticsYear = document.getElementById('analytics-year');
    if (analyticsYear) analyticsYear.addEventListener('change', renderAnalytics);
    
    // Map listener - with null check
    const mapRegionFilter = document.getElementById('map-region-filter');
    if (mapRegionFilter) mapRegionFilter.addEventListener('change', updatePhotoMap);
    
    // Photo region filter - with null check
    const photoRegionFilter = document.getElementById('photo-region-filter');
    if (photoRegionFilter) {
        photoRegionFilter.addEventListener('change', () => {
            updatePhotoLocationFilter();
            renderPhotosByRegion();
        });
    }
    
    const photoLocationFilter = document.getElementById('photo-location-filter');
    if (photoLocationFilter) {
        photoLocationFilter.addEventListener('change', renderPhotosByRegion);
    }
    

    // Bulk operations listeners - with null checks
    const bulkFarmerFile = document.getElementById('bulk-farmer-file');
    const bulkYieldFile = document.getElementById('bulk-yield-file');
    const bulkPhotoFiles = document.getElementById('bulk-photo-files');
    
    if (bulkFarmerFile) bulkFarmerFile.addEventListener('change', handleFarmerImport);
    if (bulkYieldFile) bulkYieldFile.addEventListener('change', handleYieldImport);
    if (bulkPhotoFiles) bulkPhotoFiles.addEventListener('change', handleBulkPhotoUpload);
    
    // Populate bulk photo plots
    populateBulkPhotoPlots();
    
    // Health analysis filters
const healthRegionFilter = document.getElementById('health-region-filter');
const healthStatusFilter = document.getElementById('health-status-filter');
const healthUrgencyFilter = document.getElementById('health-urgency-filter');

if (healthRegionFilter) healthRegionFilter.addEventListener('change', renderHealthAnalyses);
if (healthStatusFilter) healthStatusFilter.addEventListener('change', renderHealthAnalyses);
if (healthUrgencyFilter) healthUrgencyFilter.addEventListener('change', renderHealthAnalyses);
});

// Logout
function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = 'index.html';
}

function generatePlaceholderIcons() {
    const sizes = [72, 96, 128, 144, 152, 192, 384, 512];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    sizes.forEach(size => {
        canvas.width = size;
        canvas.height = size;
        
        // Create gradient background
        const gradient = ctx.createLinearGradient(0, 0, size, size);
        gradient.addColorStop(0, '#10b981');
        gradient.addColorStop(1, '#059669');
        
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);
        
        // Add icon text
        ctx.fillStyle = 'white';
        ctx.font = `bold ${size / 3}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🌾', size / 2, size / 2);
        
        // You can download these or use them as data URLs
        console.log(`Generated ${size}x${size} icon`);
        // canvas.toBlob(blob => {
        //     const url = URL.createObjectURL(blob);
        //     const a = document.createElement('a');
        //     a.href = url;
        //     a.download = `icon-${size}x${size}.png`;
        //     a.click();
        // });
    });
}

// API Helper
async function apiCall(endpoint, options = {}) {
    const token = localStorage.getItem('token');
    options.headers = {
        ...options.headers,
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    };
    
    const response = await fetch(`${API_BASE}${endpoint}`, options);
    return await response.json();
}

// ========================================
// TAB SWITCHING SYSTEM
// ========================================

function switchTab(tabName) {
    // Hide all tab contents
    const allContents = document.querySelectorAll('.tab-content');
    allContents.forEach(content => content.classList.remove('active'));
    
    // Remove active class from all buttons
    const allButtons = document.querySelectorAll('.tab-nav-button');
    allButtons.forEach(btn => btn.classList.remove('active'));
    
    // Show selected tab content
    const selectedContent = document.getElementById(`content-${tabName}`);
    if (selectedContent) {
        selectedContent.classList.add('active');
    }
    
    // Activate selected button
    const selectedButton = document.getElementById(`tab-${tabName}`);
    if (selectedButton) {
        selectedButton.classList.add('active');
    }
    
    // Load tab-specific data
    switch(tabName) {
        case 'quality':
            loadQualityDashboard();
            break;
        case 'analytics':
            renderAnalytics();
            break;
        case 'photos':
            renderPhotosByRegion();
            break;
        case 'locations':
            renderLocationHierarchy();
            break;
    }
    
    // Save current tab to localStorage
    localStorage.setItem('currentTab', tabName);
}

// ========================================
// VALIDATION SYSTEM
// ========================================

// Modified saveYield with validation
async function saveYield() {
    const plot_id = currentEditPlotId;
    const year = document.getElementById('edit-year').value;
    const season = document.getElementById('edit-season').value.includes('1') ? '1' : '2';
    const yield_kg = document.getElementById('edit-yield-kg').value;
    const notes = document.getElementById('edit-notes').value;
    
    if (!yield_kg) {
        alert('Please enter yield value');
        return;
    }
    
    // Show validating indicator
    const saveBtn = event.target;
    const originalText = saveBtn.textContent;
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<span class="spinner"></span> Validating...';
    
    try {
        // Step 1: Validate the yield data
        const validationData = await apiCall('/validation/validate_yield.php', {
            method: 'POST',
            body: JSON.stringify({ 
                plot_id, 
                year: parseInt(year), 
                season, 
                yield_kg: parseFloat(yield_kg) 
            })
        });
        
        console.log('Validation result:', validationData);
        
        // Step 2: Check validation results
        if (validationData.validation && !validationData.validation.is_valid) {
            const errors = validationData.validation.errors || [];
            const warnings = validationData.validation.warnings || [];
            
            // Build alert message
            let message = '⚠️ DATA VALIDATION ALERTS\n\n';
            
            if (errors.length > 0) {
                message += '❌ ERRORS (Data outside acceptable range):\n';
                errors.forEach(e => {
                    message += `  • ${e.message}\n`;
                    if (e.expected) message += `    Expected: ${e.expected}\n`;
                });
                message += '\n';
            }
            
            if (warnings.length > 0) {
                message += '⚠️ WARNINGS (Unusual but may be valid):\n';
                warnings.forEach(w => {
                    message += `  • ${w.message}\n`;
                    if (w.previous && w.current) {
                        message += `    Previous: ${w.previous} kg → Current: ${w.current} kg\n`;
                    }
                });
                message += '\n';
            }
            
            message += 'This data has been flagged for review.\n\n';
            message += 'Do you want to save it anyway?\n';
            message += '(It will appear in Data Quality alerts)';
            
            if (!confirm(message)) {
                saveBtn.disabled = false;
                saveBtn.textContent = originalText;
                return;
            }
        } else if (validationData.validation && validationData.validation.warnings && validationData.validation.warnings.length > 0) {
            // Show warnings even if no errors
            const warnings = validationData.validation.warnings;
            let message = 'ℹ️ NOTICE:\n\n';
            warnings.forEach(w => message += `  • ${w.message}\n`);
            message += '\nContinue saving?';
            
            if (!confirm(message)) {
                saveBtn.disabled = false;
                saveBtn.textContent = originalText;
                return;
            }
        }
        
        // Step 3: Save the yield data
        saveBtn.textContent = 'Saving...';
        
        const data = await apiCall('/plots/update_yield.php', {
            method: 'POST',
            body: JSON.stringify({ plot_id, year, season, yield_kg, notes })
        });
        
        if (data.success) {
            closeEditYieldModal();
            loadPlots();
            
            // Show success with validation info
            let successMsg = 'Yield updated successfully!';
            if (validationData.validation && validationData.validation.needs_review) {
                successMsg += '\n\nNote: This entry has been flagged for quality review.';
                successMsg += '\nCheck the Data Quality tab for details.';
            }
            alert(successMsg);
            
            // Update quick stats on overview
            loadQuickStats();
        } else {
            alert(data.error);
        }
        
    } catch (error) {
        console.error('Error:', error);
        alert('Error updating yield: ' + error.message);
    } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = originalText;
    }
}
// ========================================
// QUALITY DASHBOARD FUNCTIONS
// ========================================

async function loadQualityDashboard() {
    const container = document.getElementById('quality-dashboard-root');
    
    try {
        const year = new Date().getFullYear();
        const data = await apiCall(`/validation/get_quality_dashboard.php?year=${year}`);
        
        if (data.success) {
            qualityData = data.data;
            renderQualityDashboard();
        } else {
            container.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #dc2626;">
                    <p style="font-size: 1.25rem; font-weight: 600;">Error loading dashboard</p>
                    <p>${data.error || 'Unknown error'}</p>
                </div>
            `;
        }
    } catch (error) {
        console.error('Error loading quality dashboard:', error);
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #dc2626;">
                <p style="font-size: 1.25rem; font-weight: 600;">Error loading dashboard</p>
                <p>${error.message}</p>
                <p style="margin-top: 16px; font-size: 0.875rem; color: #6b7280;">
                    Make sure validation tables are created and API endpoint exists.
                </p>
            </div>
        `;
    }
}

function renderQualityDashboard() {
    const container = document.getElementById('quality-dashboard-root');
    
    // FIX: Add default values (= {}) to prevent "undefined" errors
    const { 
        overview = {}, 
        alerts = [], 
        regionalStats = [], 
        validationRules = {} 
    } = qualityData || {}; 
    
    container.innerHTML = `
        <div class="quality-stat-grid">
            <div class="quality-stat-card" style="background: linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%);">
                <div style="font-size: 0.875rem; color: #1e40af; margin-bottom: 8px;">Total Plots</div>
                <div style="font-size: 2rem; font-weight: 700; color: #1e40af;">${overview.total_plots || 0}</div>
                <div style="font-size: 0.75rem; color: #1e40af; margin-top: 4px;">${overview.plots_with_data || 0} with data</div>
            </div>
            
            <div class="quality-stat-card" style="background: linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%);">
                <div style="font-size: 0.875rem; color: #065f46; margin-bottom: 8px;">Valid Entries</div>
                <div style="font-size: 2rem; font-weight: 700; color: #065f46;">${overview.valid_entries || 0}</div>
                <div style="font-size: 0.75rem; color: #065f46; margin-top: 4px;">
                    ✓ ${overview.plots_with_data > 0 ? ((overview.valid_entries / overview.plots_with_data) * 100).toFixed(1) : 0}% valid
                </div>
            </div>
            
            <div class="quality-stat-card" style="background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);">
                <div style="font-size: 0.875rem; color: #92400e; margin-bottom: 8px;">Warnings</div>
                <div style="font-size: 2rem; font-weight: 700; color: #92400e;">${overview.warnings || 0}</div>
                <div style="font-size: 0.75rem; color: #92400e; margin-top: 4px;">⚠️ Needs review</div>
            </div>
            
            <div class="quality-stat-card" style="background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);">
                <div style="font-size: 0.875rem; color: #dc2626; margin-bottom: 8px;">Errors</div>
                <div style="font-size: 2rem; font-weight: 700; color: #dc2626;">${overview.errors || 0}</div>
                <div style="font-size: 0.75rem; color: #dc2626; margin-top: 4px;">❌ Action required</div>
            </div>
            
            <div class="quality-stat-card" style="background: linear-gradient(135deg, #e9d5ff 0%, #d8b4fe 100%);">
                <div style="font-size: 0.875rem; color: #7e22ce; margin-bottom: 8px;">Quality Score</div>
                <div style="font-size: 2rem; font-weight: 700; color: #7e22ce;">${overview.quality_score || 0}%</div>
                <div style="font-size: 0.75rem; color: #7e22ce; margin-top: 4px;">
                    ${overview.quality_score >= 90 ? 'Excellent' : overview.quality_score >= 75 ? 'Good' : 'Needs Improvement'}
                </div>
            </div>
            
            <div class="quality-stat-card" style="background: linear-gradient(135deg, #fed7aa 0%, #fdba74 100%);">
                <div style="font-size: 0.875rem; color: #9a3412; margin-bottom: 8px;">Completion Rate</div>
                <div style="font-size: 2rem; font-weight: 700; color: #9a3412;">${overview.completion_rate || 0}%</div>
                <div style="font-size: 0.75rem; color: #9a3412; margin-top: 4px;">
                    ${(overview.total_plots || 0) - (overview.plots_with_data || 0)} plots missing
                </div>
            </div>
        </div>

        <div class="card" style="margin-bottom: 24px;">
            <div class="card-header">
                <h3 class="card-title">⚙️ Validation Rules</h3>
            </div>
            
            <div class="validation-rules-grid">
                <div class="rule-card">
                    <label>Minimum Yield (kg)</label>
                    <input type="number" value="${validationRules.minYield || 2000}" 
                           onchange="updateValidationRule('min_yield', this.value)">
                    <p>Plots below this will be flagged as errors</p>
                </div>
                
                <div class="rule-card">
                    <label>Maximum Yield (kg)</label>
                    <input type="number" value="${validationRules.maxYield || 12000}" 
                           onchange="updateValidationRule('max_yield', this.value)">
                    <p>Plots above this will be flagged as errors</p>
                </div>
                
                <div class="rule-card">
                    <label>Max Increase (%)</label>
                    <input type="number" value="${validationRules.maxIncrease || 100}" 
                           onchange="updateValidationRule('max_increase_percent', this.value)">
                    <p>Season-to-season increase threshold</p>
                </div>
                
                <div class="rule-card">
                    <label>Max Decrease (%)</label>
                    <input type="number" value="${validationRules.maxDecrease || 50}" 
                           onchange="updateValidationRule('max_decrease_percent', this.value)">
                    <p>Season-to-season decrease threshold</p>
                </div>
            </div>
        </div>

        <div class="card">
            <div class="card-header">
                <h3 class="card-title">🚨 Active Alerts (${alerts.length})</h3>
            </div>
            
            ${alerts.length === 0 ? `
                <div style="text-align: center; padding: 40px; color: #6b7280;">
                    <div style="font-size: 4rem; margin-bottom: 16px;">✅</div>
                    <p style="font-size: 1.125rem; font-weight: 600;">No active alerts</p>
                    <p style="font-size: 0.875rem; margin-top: 8px;">All yield data is within acceptable ranges</p>
                </div>
            ` : `
                <div style="max-height: 600px; overflow-y: auto; padding: 16px;">
                    ${alerts.map(alert => `
                        <div class="alert-item alert-${alert.severity || 'medium'}">
                            <div style="flex: 1;">
                                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
                                    <strong style="font-size: 1rem;">${alert.plot_lot || 'Unknown'}</strong>
                                    <span style="padding: 2px 8px; border-radius: 12px; font-size: 0.75rem; background: rgba(0,0,0,0.1);">
                                        ${(alert.severity || 'medium').toUpperCase()}
                                    </span>
                                    <span style="padding: 2px 8px; border-radius: 12px; font-size: 0.75rem; background: rgba(0,0,0,0.1);">
                                        ${(alert.alert_type || 'warning').toUpperCase()}
                                    </span>
                                </div>
                                
                                <div style="font-size: 0.875rem; margin-bottom: 4px;">
                                    <strong>Farmer:</strong> ${alert.farmer_name || 'N/A'}
                                </div>
                                
                                <div style="font-size: 0.875rem; margin-bottom: 4px;">
                                    <strong>Location:</strong> ${alert.region || 'N/A'} - ${alert.location || 'N/A'}
                                </div>
                                
                                <div style="font-size: 0.875rem; margin-bottom: 4px;">
                                    <strong>Issue:</strong> ${alert.issue || 'See details below'}
                                </div>
                                
                                ${alert.expected ? `
                                    <div style="font-size: 0.875rem; margin-bottom: 4px;">
                                        <strong>Value:</strong> ${alert.yield_kg} kg (Expected: ${alert.expected})
                                    </div>
                                ` : ''}
                                
                                ${alert.previous && alert.change ? `
                                    <div style="font-size: 0.875rem; margin-bottom: 4px;">
                                        <strong>Change:</strong> ${alert.previous} kg → ${alert.yield_kg} kg (${alert.change})
                                    </div>
                                ` : ''}
                                
                                <div style="font-size: 0.75rem; color: rgba(0,0,0,0.6); margin-top: 8px;">
                                    Season ${alert.season || '?'} ${alert.year || '?'} • ${alert.created_at ? new Date(alert.created_at).toLocaleString() : 'Unknown date'}
                                </div>
                            </div>
                            
                            <div class="alert-actions">
                                <button onclick="resolveAlert(${alert.id})" 
                                        class="btn btn-sm btn-success" style="white-space: nowrap;">
                                    ✓ Valid
                                </button>
                                <button onclick="flagAlert(${alert.id})" 
                                        class="btn btn-sm btn-secondary" style="white-space: nowrap;">
                                    🚩 Flag
                                </button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `}
        </div>

        <div class="card" style="margin-top: 24px;">
            <div class="card-header">
                <h3 class="card-title">📊 Regional Data Quality</h3>
            </div>
            
            ${regionalStats.length === 0 ? `
                <div style="text-align: center; padding: 40px; color: #6b7280;">
                    <p>No regional data available</p>
                </div>
            ` : `
                <div class="table-container">
                    <table>
                        <thead style="background: #f9fafb;">
                            <tr>
                                <th>Region</th>
                                <th style="text-align: center;">Total Plots</th>
                                <th style="text-align: center;">Valid</th>
                                <th style="text-align: center;">Warnings</th>
                                <th style="text-align: center;">Errors</th>
                                <th style="text-align: center;">Avg Yield</th>
                                <th style="text-align: center;">Completion</th>
                                <th style="text-align: center;">Quality Score</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${regionalStats.map(region => `
                                <tr>
                                    <td><strong>${region.region || 'Unknown'}</strong></td>
                                    <td style="text-align: center;">${region.total_plots || 0}</td>
                                    <td style="text-align: center;">
                                        <span class="badge badge-success">${region.valid_entries || 0}</span>
                                    </td>
                                    <td style="text-align: center;">
                                        <span class="badge badge-warning">${region.warnings || 0}</span>
                                    </td>
                                    <td style="text-align: center;">
                                        <span class="badge" style="background: #fee2e2; color: #dc2626;">${region.errors || 0}</span>
                                    </td>
                                    <td style="text-align: center;">${region.avg_yield || 0} kg</td>
                                    <td style="text-align: center;">
                                        <div style="display: flex; align-items: center; gap: 8px; justify-content: center;">
                                            <div style="width: 80px; height: 8px; background: #e5e7eb; border-radius: 4px; overflow: hidden;">
                                                <div style="height: 100%; background: #10b981; width: ${region.completion_rate || 0}%;"></div>
                                            </div>
                                            <span style="font-size: 0.875rem; font-weight: 600;">${region.completion_rate || 0}%</span>
                                        </div>
                                    </td>
                                    <td style="text-align: center;">
                                        <span style="font-size: 1.125rem; font-weight: 700; color: ${(region.quality_score || 0) >= 90 ? '#10b981' : (region.quality_score || 0) >= 75 ? '#f59e0b' : '#dc2626'};">
                                            ${region.quality_score || 0}%
                                        </span>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </div>
    `;
}

// ==========================================
// ALERT ACTION FUNCTIONS (Updated to match manage_alerts.php)
// ==========================================

async function resolveAlert(alertId) {
    if (!confirm('Are you sure you want to mark this alert as VALID/RESOLVED?')) return;
    
    // Show loading state
    const btn = event.target; // Get the button that was clicked
    const originalText = btn.innerHTML;
    btn.innerHTML = '...';
    btn.disabled = true;

    try {
        // FIX: Point to manage_alerts.php and use 'action' instead of 'status'
        const data = await apiCall('/validation/manage_alerts.php', {
            method: 'POST',
            body: JSON.stringify({ 
                action: 'resolve',   // Changed from status: 'resolved'
                alert_id: alertId 
            })
        });
        
        if (data.success) {
            // Refresh the dashboard to remove the item
            loadQualityDashboard();
            
            // Also refresh quick stats if they exist
            if (typeof loadQuickStats === 'function') loadQuickStats();
        } else {
            alert(data.error || 'Error resolving alert');
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Failed to resolve alert');
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}

async function flagAlert(alertId) {
    const note = prompt("Enter a note about why this is being flagged:");
    if (note === null) return; // User cancelled
    
    const btn = event.target;
    const originalText = btn.innerHTML;
    btn.innerHTML = '...';
    btn.disabled = true;

    try {
        // FIX: Point to manage_alerts.php and use 'action' instead of 'status'
        const data = await apiCall('/validation/manage_alerts.php', {
            method: 'POST',
            body: JSON.stringify({ 
                action: 'flag',      // Changed from status: 'flagged'
                alert_id: alertId,
                notes: note          // Changed from note: note (PHP expects 'notes')
            })
        });
        
        if (data.success) {
            loadQualityDashboard();
        } else {
            alert(data.error || 'Error flagging alert');
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Failed to flag alert');
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}

// Load Users
async function loadUsers() {
    try {
        const data = await apiCall('/admin/get_users.php');
        
        if (data.success) {
            allUsers = data.users;
            updateStats();
            renderUsers();
            populateFarmerDropdown();
        }
    } catch (error) {
        console.error('Error loading users:', error);
    }
}

// Load Plots
async function loadPlots() {
    try {
        const data = await apiCall('/plots/get_plots.php');
        
        if (data.success) {
            allPlots = data.plots;
            updateStats();
            renderPlots();
            renderAnalytics();
            populateBulkPhotoPlots(); 
        }
    } catch (error) {
        console.error('Error loading plots:', error);
    }
}

// ========================================
// SYSTEM STATUS / QUICK STATS
// ========================================

async function loadQuickStats() {
    console.log("Loading System Status...");
    try {
        const year = new Date().getFullYear();
        
        // 1. Fetch Quality Data (Score & Alerts)
        // We reuse the existing endpoint for the quality dashboard
        const qualResponse = await apiCall(`/validation/get_quality_dashboard.php?year=${year}`);
        
        if (qualResponse.success && qualResponse.data) {
            const overview = qualResponse.data.overview || {};
            const alerts = qualResponse.data.alerts || [];
            
            // Update the HTML elements
            const scoreEl = document.getElementById('quick-quality-score');
            const alertsEl = document.getElementById('quick-pending-alerts');
            
            if (scoreEl) {
                scoreEl.textContent = (overview.quality_score || 0) + '%';
                // Color code the score
                scoreEl.style.color = (overview.quality_score >= 90) ? '#059669' : 
                                      (overview.quality_score >= 75) ? '#d97706' : '#dc2626';
            }
            
            if (alertsEl) {
                alertsEl.textContent = alerts.length;
            }
        }

        // 2. Update Photo Count 
        // We use the global 'allPhotos' array. If it's empty, we might need to fetch it, 
        // but loadPhotos() usually handles that on startup.
        const photoEl = document.getElementById('quick-total-photos');
        if (photoEl) {
            // If allPhotos is populated, use it. Otherwise, fetch.
            if (allPhotos.length > 0) {
                 photoEl.textContent = allPhotos.length;
            } else {
                 // Fallback fetch if photos aren't loaded yet
                 const photoRes = await apiCall('/photos/get_photos.php');
                 if (photoRes.success) {
                     photoEl.textContent = photoRes.photos.length;
                 }
            }
        }

    } catch (error) {
        console.error("Error loading quick stats:", error);
    }
}
// Update Statistics
function updateStats() {
    document.getElementById('stat-users').textContent = allUsers.length;
    document.getElementById('stat-plots').textContent = allPlots.length;
    document.getElementById('stat-managers').textContent = 
        allUsers.filter(u => u.role === 'region_manager').length;
    document.getElementById('stat-farmers').textContent = 
        allUsers.filter(u => u.role === 'farmer').length;
        
        const quickPhotoEl = document.getElementById('quick-total-photos');
    if (quickPhotoEl) quickPhotoEl.textContent = allPhotos.length;
}

// Render Users Table
function renderUsers() {
    const tbody = document.getElementById('users-table-body');
    const searchInput = document.getElementById('user-search');
    const roleFilter = document.getElementById('role-filter');
    
    // Check if elements exist
    if (!tbody || !searchInput || !roleFilter) {
        return;
    }
    
    const search = searchInput.value.toLowerCase();
    const roleFilterValue = roleFilter.value;
    
    let filtered = allUsers.filter(user => {
        const matchSearch = user.name.toLowerCase().includes(search) || 
                          user.phone.includes(search);
        const matchRole = !roleFilterValue || user.role === roleFilterValue;
        return matchSearch && matchRole;
    });
    
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center">No users found</td></tr>';
        return;
    }
    
    tbody.innerHTML = filtered.map((user, index) => {
        const roleClass = user.role === 'admin' ? 'admin' : user.role === 'region_manager' ? 'region' : 'farmer';
        const roleName = user.role.replace('_', ' ');
        
        return `
            <tr>
                <td>${user.name}</td>
                <td>${user.phone}</td>
                <td><span class="badge badge-${roleClass}">${roleName}</span></td>
                <td>${user.region || '-'}</td>
                <td>${user.location || '-'}</td>
                <td>${new Date(user.created_at).toLocaleDateString()}</td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="viewUserDetails(${user.id})">View</button>
                </td>
            </tr>
        `;
    }).join('');
}
//Edit farmers
function viewUserDetails(userId) {
    const user = allUsers.find(u => u.id == userId);
    
    console.log('Looking for user ID:', userId);
    console.log('All users:', allUsers);
    console.log('Found user:', user);
    
    if (!user) {
        alert('User not found. Total users: ' + allUsers.length);
        return;
    }
    
    const roleDisplay = user.role.replace('_', ' ').toUpperCase();
    let message = `USER DETAILS\n\n`;
    message += `Name: ${user.name}\n`;
    message += `Phone: ${user.phone}\n`;
    message += `Role: ${roleDisplay}\n`;
    message += `Region: ${user.region || 'N/A'}\n`;
    message += `Location: ${user.location || 'N/A'}\n`;
    message += `Joined: ${new Date(user.created_at).toLocaleDateString()}\n`;
    
    alert(message);
}
// Render Plots Table
function renderPlots() {
    const tbody = document.getElementById('plots-table-body');
    const searchInput = document.getElementById('plot-search');
    const yearFilter = document.getElementById('year-filter');
    const regionFilter = document.getElementById('region-filter');
    
    if (!tbody || !searchInput || !yearFilter || !regionFilter) {
        return;
    }
    
    const search = searchInput.value.toLowerCase();
    const year = yearFilter.value;
    const regionFilterValue = regionFilter.value;
    
    let filtered = allPlots.filter(plot => {
        const matchSearch = (plot.plot_lot && plot.plot_lot.toLowerCase().includes(search)) || 
                          (plot.farmer_name && plot.farmer_name.toLowerCase().includes(search));
        const matchRegion = !regionFilterValue || 
                          plot.region === regionFilterValue || 
                          plot.region_name === regionFilterValue ||
                          plot.authority === regionFilterValue;
        return matchSearch && matchRegion;
    });
    
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center">No plots found</td></tr>';
        return;
    }
    
    tbody.innerHTML = filtered.map(plot => {
        const s1Key = `season1_${year}`;
        const s2Key = `season2_${year}`;
        const s1 = plot[s1Key];
        const s2 = plot[s2Key];
        let change = '-';
        
        if (s1 && s2) {
            const diff = s2 - s1;
            const percent = ((diff / s1) * 100).toFixed(1);
            const badge = diff > 0 ? 'success' : 'warning';
            change = `<span class="badge badge-${badge}">${percent > 0 ? '+' : ''}${percent}%</span>`;
        }
        
        // Use location_name/region_name from joins, fallback to old fields
        const regionDisplay = plot.region_name || plot.region || '-';
        const locationDisplay = plot.location_name || plot.location || '-';
        
        const safePlotLot = (plot.plot_lot || '').replace(/'/g, "\\'").replace(/"/g, "&quot;");
        
        return `
            <tr>
                <td><strong>${plot.plot_lot}</strong></td>
                <td>${plot.farmer_name || 'N/A'}</td>
                <td>${regionDisplay}</td>
                <td>${locationDisplay}</td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick='editYield(${plot.id}, ${year}, 1, ${s1 || 0}, "${safePlotLot}")'>
                        ${s1 ? s1 + ' kg' : 'Add'}
                    </button>
                </td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick='editYield(${plot.id}, ${year}, 2, ${s2 || 0}, "${safePlotLot}")'>
                        ${s2 ? s2 + ' kg' : 'Add'}
                    </button>
                </td>
                <td>${change}</td>
                <td>
                    <button class="btn btn-sm btn-danger" onclick='deletePlot(${plot.id}, "${safePlotLot}")'>Delete</button>
                </td>
            </tr>
        `;
    }).join('');
}
// Filter functions
function filterUsers() {
    renderUsers();
}

function filterPlots() {
    renderPlots();
}

// Add User Modal
function openAddUserModal() {
    document.getElementById('add-user-modal').classList.add('active');
}

function closeAddUserModal() {
    document.getElementById('add-user-modal').classList.remove('active');
    clearUserForm();
}

function clearUserForm() {
    document.getElementById('new-user-name').value = '';
    document.getElementById('new-user-phone').value = '';
    document.getElementById('new-user-password').value = '';
    document.getElementById('new-user-role').value = 'farmer';
    document.getElementById('new-user-region').value = '';
    document.getElementById('new-user-location').value = '';
}

function toggleRegionFields() {
    const role = document.getElementById('new-user-role').value;
    const regionFields = document.getElementById('region-fields');
    regionFields.style.display = role === 'admin' ? 'none' : 'block';
}

function updateLocationOptions() {
    const region = document.getElementById('new-user-region').value;
    const locationSelect = document.getElementById('new-user-location');
    
    locationSelect.innerHTML = '<option value="">Select Location</option>';
    
    if (region && regions[region]) {
        regions[region].forEach(loc => {
            locationSelect.innerHTML += `<option value="${loc}">${loc}</option>`;
        });
    }
}

async function addUser() {
    const name = document.getElementById('new-user-name').value.trim();
    const phone = document.getElementById('new-user-phone').value.trim();
    const password = document.getElementById('new-user-password').value;
    const role = document.getElementById('new-user-role').value;
    const locationId = document.getElementById('new-user-location').value;
    
    if (!name || !phone || !password) {
        showUserError('Please fill in all required fields');
        return;
    }
    
    if (role !== 'admin' && !locationId) {
        showUserError('Please select a location');
        return;
    }
    
    try {
        const data = await apiCall('/admin/create_user.php', {
            method: 'POST',
            body: JSON.stringify({ 
                name, 
                phone, 
                password, 
                role, 
                location_id: locationId 
            })
        });
        
        if (data.success) {
            closeAddUserModal();
            loadUsers();
            alert('User created successfully!');
        } else {
            showUserError(data.error);
        }
    } catch (error) {
        showUserError('Error creating user');
    }
}
function showUserError(message) {
    const errorDiv = document.getElementById('user-error');
    errorDiv.textContent = message;
    errorDiv.style.display = 'block';
}

// Add Plot Modal
function openAddPlotModal() {
    document.getElementById('add-plot-modal').classList.add('active');
}

function closeAddPlotModal() {
    document.getElementById('add-plot-modal').classList.remove('active');
}

function populateFarmerDropdown() {
    const select = document.getElementById('new-plot-farmer');
    
    // Safety check: Stop if the element doesn't exist
    if (!select) return;

    const farmers = allUsers.filter(u => u.role === 'farmer');
    
    select.innerHTML = '<option value="">Select Farmer</option>';
    farmers.forEach(farmer => {
        select.innerHTML += `<option value="${farmer.id}">${farmer.name} (${farmer.phone})</option>`;
    });
}

function updatePlotLocationOptions() {
    const region = document.getElementById('new-plot-region').value;
    const locationSelect = document.getElementById('new-plot-location');
    
    locationSelect.innerHTML = '<option value="">Select Location</option>';
    
    if (region && regions[region]) {
        regions[region].forEach(loc => {
            locationSelect.innerHTML += `<option value="${loc}">${loc}</option>`;
        });
    }
}

// Add Plot Modal

async function addPlot() {
    console.log("addPlot called");
    
    const plot_lot = document.getElementById('new-plot-lot').value.trim();
    const farmer_id = document.getElementById('new-plot-farmer').value;
    
    // Note: We get the IDs from the dropdowns
    const region_id = document.getElementById('new-plot-region').value;
    const location_id = document.getElementById('new-plot-location').value;
    
    if (!plot_lot || !farmer_id || !location_id) {
        alert('Please fill in all required fields (Lot, Farmer, Location)');
        return;
    }
    
    // Construct the payload matching what the error requested
    const payload = {
        plot_lot: plot_lot,
        farmer_id: farmer_id,
        location_id: location_id, // FIX: backend expects 'location_id', not 'location'
        region: region_id         // Sending region ID just in case
    };

    try {
        const data = await apiCall('/plots/create_plot.php', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        
        if (data.success) {
            closeAddPlotModal();
            loadPlots();
            alert('Plot created successfully!');
        } else {
            alert('Failed: ' + (data.error || 'Unknown error'));
        }
    } catch (error) {
        console.error("Add plot error:", error);
        alert('Error creating plot: ' + error.message);
    }
}


// Edit Yield Modal
function editYield(plotId, year, season, currentKg, plotLot) {
    currentEditPlotId = plotId;
    
    document.getElementById('edit-plot-lot').textContent = plotLot;
    document.getElementById('edit-year').value = year;
    document.getElementById('edit-season').value = `Season ${season}`;
    document.getElementById('edit-yield-kg').value = currentKg || '';
    document.getElementById('edit-notes').value = '';
    
    document.getElementById('edit-yield-modal').classList.add('active');
}

function closeEditYieldModal() {
    document.getElementById('edit-yield-modal').classList.remove('active');
    currentEditPlotId = null;
}


// MODIFIED: saveYield with validation
async function saveYield() {
    const plot_id = currentEditPlotId;
    const year = document.getElementById('edit-year').value;
    const season = document.getElementById('edit-season').value.includes('1') ? '1' : '2';
    const yield_kg = document.getElementById('edit-yield-kg').value;
    const notes = document.getElementById('edit-notes').value;
    
    if (!yield_kg) {
        alert('Please enter yield value');
        return;
    }
    
    try {
        // Step 1: Validate the yield data
        const validationData = await apiCall('/validation/validate_yield.php', {
            method: 'POST',
            body: JSON.stringify({ 
                plot_id, 
                year: parseInt(year), 
                season, 
                yield_kg: parseFloat(yield_kg) 
            })
        });
        
        console.log('Validation result:', validationData);
        
        // Step 2: Check validation results
        if (validationData.validation && !validationData.validation.is_valid) {
            const errors = validationData.validation.errors || [];
            const warnings = validationData.validation.warnings || [];
            
            // Build alert message
            let message = '⚠️ DATA VALIDATION ALERTS\n\n';
            
            if (errors.length > 0) {
                message += '❌ ERRORS (Data outside acceptable range):\n';
                errors.forEach(e => {
                    message += `  • ${e.message}\n`;
                    if (e.expected) message += `    Expected: ${e.expected}\n`;
                });
                message += '\n';
            }
            
            if (warnings.length > 0) {
                message += '⚠️ WARNINGS (Unusual but may be valid):\n';
                warnings.forEach(w => {
                    message += `  • ${w.message}\n`;
                    if (w.previous && w.current) {
                        message += `    Previous: ${w.previous} kg → Current: ${w.current} kg\n`;
                    }
                });
                message += '\n';
            }
            
            message += 'This data has been flagged for review.\n\n';
            message += 'Do you want to save it anyway?\n';
            message += '(It will appear in Data Quality alerts)';
            
            if (!confirm(message)) {
                return;
            }
        } else if (validationData.validation && validationData.validation.warnings && validationData.validation.warnings.length > 0) {
            // Show warnings even if no errors
            const warnings = validationData.validation.warnings;
            let message = 'ℹ️ NOTICE:\n\n';
            warnings.forEach(w => message += `  • ${w.message}\n`);
            message += '\nContinue saving?';
            
            if (!confirm(message)) {
                return;
            }
        }
        
        // Step 3: Save the yield data
        const data = await apiCall('/plots/update_yield.php', {
            method: 'POST',
            body: JSON.stringify({ plot_id, year, season, yield_kg, notes })
        });
        
        if (data.success) {
            closeEditYieldModal();
            loadPlots();
            
            // Show success with validation info
            let successMsg = 'Yield updated successfully!';
            if (validationData.validation && validationData.validation.needs_review) {
                successMsg += '\n\nNote: This entry has been flagged for quality review.';
                successMsg += '\nCheck the Data Quality tab for details.';
            }
            alert(successMsg);
        } else {
            alert(data.error);
        }
        
    } catch (error) {
        console.error('Error:', error);
        alert('Error updating yield: ' + error.message);
    }
}

async function deletePlot(plotId, plotLot) {
    if (!confirm(`Are you sure you want to delete plot ${plotLot}? \n\nThis action cannot be undone.`)) return;
    
    // UI Experience: Find the button that was clicked to show loading state
    const btn = document.activeElement; 
    const originalText = btn ? btn.innerText : 'Delete';
    
    if (btn && btn.tagName === 'BUTTON') {
        btn.disabled = true;
        btn.innerText = 'Deleting...';
    }

    try {
        const data = await apiCall('/plots/delete_plot.php', {
            method: 'POST',
            body: JSON.stringify({ plot_id: plotId })
        });
        
        if (data.success) {
            loadPlots();
            // Update dashboard numbers if the function exists
            if (typeof loadQuickStats === 'function') loadQuickStats();
            alert('Plot deleted successfully!');
        } else {
            alert(data.error || 'Error deleting plot');
        }
    } catch (error) {
        console.error('Delete error:', error);
        alert('Error deleting plot');
    } finally {
        // Always restore the button state
        if (btn && btn.tagName === 'BUTTON') {
            btn.disabled = false;
            btn.innerText = originalText;
        }
    }
}

let allPhotos = [];

// Add to initialize section
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    loadUsers();
    loadPlots();
    loadPhotos();
    
    document.getElementById('photo-region-filter').addEventListener('change', () => {
        updatePhotoLocationFilter();
        renderPhotosByRegion();
    });
    document.getElementById('photo-location-filter').addEventListener('change', renderPhotosByRegion);
});

// Load Photos
async function loadPhotos() {
    try {
        const data = await apiCall('/photos/get_photos.php');
        
        if (data.success) {
            allPhotos = data.photos;
            updateStats();
            renderPhotosByRegion();
        }
    } catch (error) {
        console.error('Error loading photos:', error);
    }
}

// Update renderUsers to add Edit button
function renderUsers() {
    const tbody = document.getElementById('users-table-body');
    const searchInput = document.getElementById('user-search');
    const roleFilter = document.getElementById('role-filter');
    
    if (!tbody || !searchInput || !roleFilter) {
        return;
    }
    
    const search = searchInput.value.toLowerCase();
    const roleFilterValue = roleFilter.value;
    
    let filtered = allUsers.filter(user => {
        const matchSearch = user.name.toLowerCase().includes(search) || 
                          user.phone.includes(search);
        const matchRole = !roleFilterValue || user.role === roleFilterValue;
        return matchSearch && matchRole;
    });
    
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center">No users found</td></tr>';
        return;
    }
    
    tbody.innerHTML = filtered.map(user => {
        const roleClass = user.role === 'admin' ? 'admin' : user.role === 'region_manager' ? 'region' : 'farmer';
        const roleName = user.role.replace('_', ' ');
        
        // Show Edit button only for non-admin users
        const actionBtn = user.role === 'admin' 
            ? '<span style="color: #999;">-</span>' 
            : `<button class="btn btn-sm btn-secondary" onclick="openEditUserModal(${user.id})">Edit</button>`;
        
        return `
            <tr>
                <td>${user.name}</td>
                <td>${user.phone}</td>
                <td><span class="badge badge-${roleClass}">${roleName}</span></td>
                <td>${user.region || '-'}</td>
                <td>${user.location || '-'}</td>
                <td>${new Date(user.created_at).toLocaleDateString()}</td>
                <td>${actionBtn}</td>
            </tr>
        `;
    }).join('');
}

function openEditUserModal(userId) {
    const user = allUsers.find(u => u.id == userId);
    
    console.log('Edit user:', user);
    
    if (!user) {
        alert('User not found');
        return;
    }
    
    // Populate location dropdowns first
    populateLocationDropdowns();
    

    
    // Set basic fields
    document.getElementById('edit-user-id').value = user.id;
    document.getElementById('edit-user-name').value = user.name;
    document.getElementById('edit-user-phone').value = user.phone;
    document.getElementById('edit-user-password').value = '';
    document.getElementById('edit-user-role').value = user.role;
    
    // Show/hide region fields based on role
    toggleEditUserRegionFields();
    
    // If user has location_id, populate the cascading dropdowns
    if (user.location_id) {
        // Find the location in hierarchy
        const location = locationHierarchy.locations.find(l => l.id == user.location_id);
        
        if (location) {
            const cooperation = locationHierarchy.cooperations.find(c => c.id == location.cooperation_id);
            
            if (cooperation) {
                const region = locationHierarchy.regions.find(r => r.id == cooperation.region_id);
                
                if (region) {
                    // Set state
                    document.getElementById('edit-user-state').value = region.state_id;
                    
                    // Populate and set region
                    updateEditUserRegions();
                    document.getElementById('edit-user-region').value = cooperation.region_id;
                    
                    // Populate and set cooperation
                    updateEditUserCooperations();
                    document.getElementById('edit-user-cooperation').value = location.cooperation_id;
                    
                    // Populate and set location
                    updateEditUserLocations();
                    document.getElementById('edit-user-location').value = user.location_id;
                }
            }
        }
    }
    
    document.getElementById('edit-user-modal').classList.add('active');
}

function closeEditUserModal() {
    document.getElementById('edit-user-modal').classList.remove('active');
}
// Toggle region fields for edit user
function toggleEditUserRegionFields() {
    const role = document.getElementById('edit-user-role').value;
    const regionFields = document.getElementById('edit-user-region-fields');
    regionFields.style.display = role === 'admin' ? 'none' : 'block';
}

// Update regions dropdown for edit user
function updateEditUserRegions() {
    const stateId = document.getElementById('edit-user-state').value;
    const regionSelect = document.getElementById('edit-user-region');
    const coopSelect = document.getElementById('edit-user-cooperation');
    const locationSelect = document.getElementById('edit-user-location');
    
    regionSelect.innerHTML = '<option value="">Select Region</option>';
    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    locationSelect.innerHTML = '<option value="">Select Location</option>';
    
    if (stateId) {
        const filtered = locationHierarchy.regions.filter(r => r.state_id == stateId);
        filtered.forEach(region => {
            regionSelect.innerHTML += `<option value="${region.id}">${region.region_name} (${region.authority})</option>`;
        });
    }
}
    // Function 1: When State is selected, load Regions
    
    function updatePlotRegions() {
    const stateId = document.getElementById('new-plot-state').value;
    const regionSelect = document.getElementById('new-plot-region');
    const locationSelect = document.getElementById('new-plot-location');

    // Reset dropdowns
    regionSelect.innerHTML = '<option value="">Select Region</option>';
    locationSelect.innerHTML = '<option value="">Select Location</option>';

    if (stateId && locationHierarchy.regions) {
        // Filter regions matching the state
        const filteredRegions = locationHierarchy.regions.filter(r => r.state_id == stateId);
        
        filteredRegions.forEach(region => {
            regionSelect.innerHTML += `<option value="${region.id}">${region.region_name} (${region.authority})</option>`;
        });
    }
}

// Function 2: When Region is selected, load Locations (automatically finding Cooperations)
function updatePlotLocations() {
    const regionId = document.getElementById('new-plot-region').value;
    const locationSelect = document.getElementById('new-plot-location');

    // Reset location dropdown
    locationSelect.innerHTML = '<option value="">Select Location</option>';

    if (regionId && locationHierarchy.cooperations && locationHierarchy.locations) {
        // 1. Find all Cooperations in this Region
        const coopIds = locationHierarchy.cooperations
            .filter(c => c.region_id == regionId)
            .map(c => c.id);

        // 2. Find all Locations belonging to those Cooperations
        const filteredLocations = locationHierarchy.locations.filter(loc => 
            coopIds.includes(loc.cooperation_id) || coopIds.includes(String(loc.cooperation_id))
        );

        filteredLocations.forEach(loc => {
            locationSelect.innerHTML += `<option value="${loc.id}">${loc.location_name}</option>`;
        });
    }
}

// Update cooperations dropdown for edit user
function updateEditUserCooperations() {
    const regionId = document.getElementById('edit-user-region').value;
    const coopSelect = document.getElementById('edit-user-cooperation');
    const locationSelect = document.getElementById('edit-user-location');
    
    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    locationSelect.innerHTML = '<option value="">Select Location</option>';
    
    if (regionId) {
        const filtered = locationHierarchy.cooperations.filter(c => c.region_id == regionId);
        filtered.forEach(coop => {
            coopSelect.innerHTML += `<option value="${coop.id}">${coop.cooperation_name}</option>`;
        });
    }
}

// Update locations dropdown for edit user
function updateEditUserLocations() {
    const coopId = document.getElementById('edit-user-cooperation').value;
    const locationSelect = document.getElementById('edit-user-location');
    
    locationSelect.innerHTML = '<option value="">Select Location</option>';
    
    if (coopId) {
        const filtered = locationHierarchy.locations.filter(l => l.cooperation_id == coopId);
        filtered.forEach(loc => {
            locationSelect.innerHTML += `<option value="${loc.id}">${loc.location_name}</option>`;
        });
    }
}
function toggleEditRegionFields() {
    const role = document.getElementById('edit-user-role').value;
    const regionFields = document.getElementById('edit-region-fields');
    regionFields.style.display = role === 'admin' ? 'none' : 'block';
}

function updateEditLocationOptions() {
    const regionSelect = document.getElementById('edit-user-region');
    const locationSelect = document.getElementById('edit-user-location');
    
    // 1. Get the selected Region Name
    const selectedRegionName = (regionSelect.value || '').trim();
    
    locationSelect.innerHTML = '<option value="">Select Location</option>';
    
    if (!locationHierarchy.locations || !locationHierarchy.cooperations || !locationHierarchy.regions) {
        console.warn("Hierarchy data missing");
        return;
    }

    // 2. Find the Region Object (to get the Region ID)
    const regionObj = locationHierarchy.regions.find(r => r.region_name.trim() === selectedRegionName);
    
    if (!regionObj) {
        console.log("Region ID not found for name:", selectedRegionName);
        return;
    }

    // 3. Find all Cooperations belonging to this Region ID
    const regionCoops = locationHierarchy.cooperations.filter(c => c.region_id == regionObj.id);
    const coopIds = regionCoops.map(c => c.id);

    // 4. Filter Locations that belong to these Cooperation IDs
    const availableLocations = locationHierarchy.locations.filter(loc => {
        return coopIds.includes(parseInt(loc.cooperation_id));
    });

    if (availableLocations.length > 0) {
        availableLocations.forEach(loc => {
            locationSelect.innerHTML += `<option value="${loc.id}">${loc.location_name}</option>`;
        });
    } else {
        console.log("No locations found. Debug Info:", {
            region: selectedRegionName,
            regionId: regionObj.id,
            coopIds: coopIds
        });
    }
}
async function updateUser() {
    const userId = document.getElementById('edit-user-id').value;
    const name = document.getElementById('edit-user-name').value.trim();
    const phone = document.getElementById('edit-user-phone').value.trim();
    const password = document.getElementById('edit-user-password').value;
    const role = document.getElementById('edit-user-role').value;
    const locationId = document.getElementById('edit-user-location').value;
    
    if (!name || !phone) {
        alert('Name and phone are required');
        return;
    }
    
    if (role !== 'admin' && !locationId) {
        alert('Location is required for non-admin users');
        return;
    }
    
    try {
        const payload = {
            user_id: userId,
            name,
            phone,
            role,
            location_id: locationId
        };
        
        if (password) {
            payload.password = password;
        }
        
        const data = await apiCall('/admin/update_user.php', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        
        if (data.success) {
            closeEditUserModal();
            loadUsers();
            alert('User updated successfully!');
        } else {
            alert(data.error || 'Error updating user');
        }
    } catch (error) {
        alert('Error updating user');
    }
}

async function deleteUser() {
    // 1. Get ID from the hidden input in the modal
    const userId = document.getElementById('edit-user-id').value;
    const user = allUsers.find(u => u.id == userId);
    
    if (!user) {
        alert('User not found');
        return;
    }

    // 2. Confirm deletion
    const confirmed = confirm(`Are you sure you want to delete ${user.name}?\n\nWARNING: This will also delete all their plots, photos, and harvest data.`);
    if (!confirmed) return;

    // 3. Add Loading State (Improvement)
    // Find the delete button to disable it while processing
    const deleteBtn = document.querySelector('#edit-user-modal .btn-danger') || document.activeElement;
    const originalText = deleteBtn ? deleteBtn.innerText : 'Delete';
    
    if (deleteBtn) {
        deleteBtn.disabled = true;
        deleteBtn.innerText = 'Deleting...';
    }

    try {
        const data = await apiCall('/admin/delete_user.php', {
            method: 'POST',
            body: JSON.stringify({ user_id: userId })
        });
        
        if (data.success) {
            closeEditUserModal();
            loadUsers(); // Refresh user list
            loadPlots(); // Refresh plots (since user's plots are gone)
            
            // Also refresh quick stats if the function exists
            if (typeof loadQuickStats === 'function') loadQuickStats();
            
            alert('User deleted successfully!');
        } else {
            alert(data.error || 'Error deleting user');
        }
    } catch (error) {
        console.error('Delete error:', error);
        alert('Error deleting user: ' + error.message);
    } finally {
        // 4. Restore Button State
        if (deleteBtn) {
            deleteBtn.disabled = false;
            deleteBtn.innerText = originalText;
        }
    }
}

// Photo Gallery Functions
function updatePhotoLocationFilter() {
    const region = document.getElementById('photo-region-filter').value;
    const locationSelect = document.getElementById('photo-location-filter');
    
    locationSelect.innerHTML = '<option value="">All Locations</option>';
    
    if (region && regions[region]) {
        regions[region].forEach(loc => {
            locationSelect.innerHTML += `<option value="${loc}">${loc}</option>`;
        });
    }
}

function renderPhotosByRegion() {
    const container = document.getElementById('photos-by-region');
    const regionFilter = document.getElementById('photo-region-filter').value;
    const locationFilter = document.getElementById('photo-location-filter').value;
    
    // Filter photos
    let filtered = allPhotos.filter(photo => {
        const plot = allPlots.find(p => p.id == photo.plot_id);
        if (!plot) return false;
        
        const matchRegion = !regionFilter || plot.region === regionFilter;
        const matchLocation = !locationFilter || plot.location === locationFilter;
        return matchRegion && matchLocation;
    });
    
    if (filtered.length === 0) {
        container.innerHTML = '<p class="text-center" style="padding: 20px; color: #999;">No photos uploaded yet</p>';
        return;
    }
    
    // Group by region, then location
    const grouped = {};
    
    filtered.forEach(photo => {
        const plot = allPlots.find(p => p.id == photo.plot_id);
        if (!plot) return;
        
        if (!grouped[plot.region]) {
            grouped[plot.region] = {};
        }
        if (!grouped[plot.region][plot.location]) {
            grouped[plot.region][plot.location] = [];
        }
        grouped[plot.region][plot.location].push({...photo, plot});
    });
    
    // Render
    let html = '';
    
    Object.keys(grouped).sort().forEach(region => {
        html += `<div style="margin-bottom: 30px;">`;
        html += `<h3 style="color: #10b981; margin-bottom: 15px;">📍 ${region}</h3>`;
        
        Object.keys(grouped[region]).sort().forEach(location => {
            const photos = grouped[region][location];
            
            html += `<div style="margin-bottom: 25px; padding-left: 20px;">`;
            html += `<h4 style="color: #6b7280; margin-bottom: 10px;">📌 ${location} (${photos.length} photos)</h4>`;
            html += `<div class="photo-grid">`;
            
            photos.forEach(photo => {
                const date = new Date(photo.uploaded_at).toLocaleDateString();
                const time = new Date(photo.uploaded_at).toLocaleTimeString();
                
                // FIX: Convert strings to numbers safely
                const lat = parseFloat(photo.latitude);
                const lng = parseFloat(photo.longitude);
                const hasGPS = !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0;

                html += `
                    <div class="photo-item">
                        <img src="${photo.filepath}" alt="Plot ${photo.plot.plot_lot}" onclick="window.open('${photo.filepath}', '_blank')">
                        <div class="photo-info">
                            <strong>${photo.plot.plot_lot}</strong><br>
                            ${photo.plot.farmer_name}<br>
                            ${date} ${time}<br>
                            ${hasGPS ? 
                                `📍 ${lat.toFixed(4)}, ${lng.toFixed(4)}` : 
                                '📍 No GPS'}
                        </div>
                    </div>
                `;
            });
            
            html += `</div></div>`;
        });
        
        html += `</div>`;
    });
    
    container.innerHTML = html;
}

// Call renderAnalytics after loadPlots completes
async function loadPlots() {
    try {
        const data = await apiCall('/plots/get_plots.php');
        
        if (data.success) {
            allPlots = data.plots;
            updateStats();
            renderPlots();
            renderAnalytics(); 
            
            // FIX: Update the bulk photo dropdown now that we have data
            populateBulkPhotoPlots(); 
        }
    } catch (error) {
        console.error('Error loading plots:', error);
    }
}

// Analytics Functions
function renderAnalytics() {
    const year = document.getElementById('analytics-year').value;
    
    renderYieldTrendsChart(year);
    renderRegionPerformanceChart(year);
    renderImprovementChart(year);
    renderTopPlotsTable(year);
}

function renderYieldTrendsChart(year) {
    const ctx = document.getElementById('yieldTrendsChart');
    if (!ctx) return;
    
    // Aggregate data by region
    const regionData = {};
    
    allPlots.forEach(plot => {
        if (!regionData[plot.region]) {
            regionData[plot.region] = { season1: [], season2: [] };
        }
        
        const s1 = plot[`season1_${year}`];
        const s2 = plot[`season2_${year}`];
        
        if (s1) regionData[plot.region].season1.push(parseFloat(s1));
        if (s2) regionData[plot.region].season2.push(parseFloat(s2));
    });
    
    // Calculate averages
    const regions = Object.keys(regionData);
    const season1Avg = regions.map(region => {
        const values = regionData[region].season1;
        return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    });
    const season2Avg = regions.map(region => {
        const values = regionData[region].season2;
        return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    });
    
    // Destroy existing chart
    if (yieldTrendsChart) {
        yieldTrendsChart.destroy();
    }
    
    // Create new chart
    yieldTrendsChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: regions,
            datasets: [
                {
                    label: 'Season 1 Average (kg)',
                    data: season1Avg,
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    tension: 0.4,
                    fill: true
                },
                {
                    label: 'Season 2 Average (kg)',
                    data: season2Avg,
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    tension: 0.4,
                    fill: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'top',
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.dataset.label + ': ' + context.parsed.y.toFixed(2) + ' kg';
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Average Yield (kg)'
                    }
                }
            }
        }
    });
}

function renderRegionPerformanceChart(year) {
    const ctx = document.getElementById('regionPerformanceChart');
    if (!ctx) return;
    
    // Aggregate total yield by region
    const regionTotals = {};
    
    allPlots.forEach(plot => {
        if (!regionTotals[plot.region]) {
            regionTotals[plot.region] = { total: 0, count: 0 };
        }
        
        const s1 = plot[`season1_${year}`] || 0;
        const s2 = plot[`season2_${year}`] || 0;
        const totalYield = parseFloat(s1) + parseFloat(s2);
        
        if (totalYield > 0) {
            regionTotals[plot.region].total += totalYield;
            regionTotals[plot.region].count += 1;
        }
    });
    
    const regions = Object.keys(regionTotals);
    const averages = regions.map(region => 
        regionTotals[region].count > 0 
            ? regionTotals[region].total / regionTotals[region].count 
            : 0
    );
    
    // Destroy existing chart
    if (regionPerformanceChart) {
        regionPerformanceChart.destroy();
    }
    
    // Create new chart
    regionPerformanceChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: regions,
            datasets: [{
                label: 'Average Total Yield (kg)',
                data: averages,
                backgroundColor: [
                    'rgba(59, 130, 246, 0.8)',
                    'rgba(16, 185, 129, 0.8)',
                    'rgba(245, 158, 11, 0.8)',
                    'rgba(139, 92, 246, 0.8)'
                ],
                borderColor: [
                    'rgb(59, 130, 246)',
                    'rgb(16, 185, 129)',
                    'rgb(245, 158, 11)',
                    'rgb(139, 92, 246)'
                ],
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return 'Avg: ' + context.parsed.y.toFixed(2) + ' kg';
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Average Yield (kg)'
                    }
                }
            }
        }
    });
}

function renderImprovementChart(year) {
    const ctx = document.getElementById('improvementChart');
    if (!ctx) return;
    
    // Calculate improvement rates by region
    const regionImprovements = {};
    
    allPlots.forEach(plot => {
        const s1 = plot[`season1_${year}`];
        const s2 = plot[`season2_${year}`];
        
        if (s1 && s2 && s1 > 0) {
            if (!regionImprovements[plot.region]) {
                regionImprovements[plot.region] = [];
            }
            
            const improvement = ((s2 - s1) / s1) * 100;
            regionImprovements[plot.region].push(improvement);
        }
    });
    
    const regions = Object.keys(regionImprovements);
    const avgImprovements = regions.map(region => {
        const improvements = regionImprovements[region];
        return improvements.reduce((a, b) => a + b, 0) / improvements.length;
    });
    
    // Destroy existing chart
    if (improvementChart) {
        improvementChart.destroy();
    }
    
    // Create new chart
    improvementChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: regions,
            datasets: [{
                label: 'Average Improvement (%)',
                data: avgImprovements,
                backgroundColor: avgImprovements.map(val => 
                    val >= 0 ? 'rgba(16, 185, 129, 0.8)' : 'rgba(239, 68, 68, 0.8)'
                ),
                borderColor: avgImprovements.map(val => 
                    val >= 0 ? 'rgb(16, 185, 129)' : 'rgb(239, 68, 68)'
                ),
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return 'Improvement: ' + context.parsed.y.toFixed(1) + '%';
                        }
                    }
                }
            },
            scales: {
                y: {
                    title: {
                        display: true,
                        text: 'Improvement Rate (%)'
                    },
                    grid: {
                        color: function(context) {
                            if (context.tick.value === 0) {
                                return 'rgba(0, 0, 0, 0.5)';
                            }
                            return 'rgba(0, 0, 0, 0.1)';
                        }
                    }
                }
            }
        }
    });
}

function renderTopPlotsTable(year) {
    const tbody = document.getElementById('top-plots-table');
    if (!tbody) return;
    
    // Calculate improvements for all plots
    const plotsWithImprovement = allPlots
        .map(plot => {
            const s1 = plot[`season1_${year}`];
            const s2 = plot[`season2_${year}`];
            
            if (s1 && s2 && s1 > 0) {
                const improvement = ((s2 - s1) / s1) * 100;
                return { ...plot, s1, s2, improvement };
            }
            return null;
        })
        .filter(p => p !== null)
        .sort((a, b) => b.improvement - a.improvement)
        .slice(0, 10);
    
    if (plotsWithImprovement.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center" style="color: #999;">No data available for comparison</td></tr>';
        return;
    }
    
    tbody.innerHTML = plotsWithImprovement.map((plot, index) => {
        const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '';
        const badgeClass = plot.improvement >= 15 ? 'success' : plot.improvement >= 5 ? 'warning' : '';
        
        // Use location_name/region_name from joins, fallback to old fields
        const regionDisplay = plot.region_name || plot.region || '-';
        const locationDisplay = plot.location_name || plot.location || '-';
        
        return `
            <tr>
                <td><strong>${medal} ${index + 1}</strong></td>
                <td><strong>${plot.plot_lot}</strong></td>
                <td>${plot.farmer_name || 'N/A'}</td>
                <td>${regionDisplay}</td>
                <td>${locationDisplay}</td>
                <td>${plot.s1} kg</td>
                <td>${plot.s2} kg</td>
                <td><span class="badge badge-${badgeClass}">+${plot.improvement.toFixed(1)}%</span></td>
            </tr>
        `;
    }).join('');
}
// Photo Map Functions
function toggleMapView() {
    const container = document.getElementById('photo-map-container');
    const toggleText = document.getElementById('map-toggle-text');
    
    mapVisible = !mapVisible;
    
    if (mapVisible) {
        container.style.display = 'block';
        toggleText.textContent = 'Hide Map';
        
        // Initialize map if first time
        if (!photoMap) {
            initializePhotoMap();
        } else {
            updatePhotoMap();
        }
    } else {
        container.style.display = 'none';
        toggleText.textContent = 'Show Map';
    }
}

function initializePhotoMap() {
    // Default center (Malaysia - between MADA and IADA Barat Laut)
    const defaultLat = 5.5;
    const defaultLng = 100.5;
    
    photoMap = L.map('photo-map').setView([defaultLat, defaultLng], 9);
    
    // Add OpenStreetMap tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18
    }).addTo(photoMap);
    
    updatePhotoMap();
}

function updatePhotoMap() {
    if (!photoMap) return;
    
    // Clear existing markers
    mapMarkers.forEach(marker => photoMap.removeLayer(marker));
    mapMarkers = [];
    
    const regionFilter = document.getElementById('map-region-filter').value;
    
    // Filter photos with GPS
    const photosWithGPS = allPhotos.filter(photo => {
        const plot = allPlots.find(p => p.id == photo.plot_id);
        if (!plot) return false;
        
        const matchRegion = !regionFilter || plot.region === regionFilter;
        return matchRegion && photo.latitude && photo.longitude;
    });
    
    const photosWithoutGPS = allPhotos.filter(photo => !photo.latitude || !photo.longitude);
    const uniquePlots = new Set(photosWithGPS.map(p => p.plot_id));
    
    // Update statistics
    document.getElementById('map-gps-count').textContent = photosWithGPS.length;
    document.getElementById('map-no-gps-count').textContent = photosWithoutGPS.length;
    document.getElementById('map-plots-count').textContent = uniquePlots.size;
    
    if (photosWithGPS.length === 0) {
        return;
    }
    
    // Group photos by location
    const photoGroups = {};
    
    photosWithGPS.forEach(photo => {
        const key = `${photo.latitude},${photo.longitude}`;
        if (!photoGroups[key]) {
            photoGroups[key] = [];
        }
        photoGroups[key].push(photo);
    });
    
    // Add markers for each location
    let bounds = [];
    
    Object.keys(photoGroups).forEach(key => {
        const photos = photoGroups[key];
        const firstPhoto = photos[0];
        const plot = allPlots.find(p => p.id == firstPhoto.plot_id);
        
        if (!plot) return;
        
        const lat = parseFloat(firstPhoto.latitude);
        const lng = parseFloat(firstPhoto.longitude);
        
        bounds.push([lat, lng]);
        
        // Marker color by region
        const markerColor = plot.region === 'IADA Barat Laut' ? '#3b82f6' : '#10b981';
        
        const markerIcon = L.divIcon({
            className: 'custom-marker',
            html: `<div style="
                background: ${markerColor};
                width: 30px;
                height: 30px;
                border-radius: 50%;
                border: 3px solid white;
                box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                display: flex;
                align-items: center;
                justify-content: center;
                color: white;
                font-weight: bold;
                font-size: 12px;
            ">${photos.length}</div>`,
            iconSize: [30, 30],
            iconAnchor: [15, 15]
        });
        
        const marker = L.marker([lat, lng], { icon: markerIcon }).addTo(photoMap);
        
        // Create popup content
        let popupContent = `
            <div style="min-width: 200px;">
                <h4 style="margin: 0 0 10px 0; color: #374151;">${plot.plot_lot}</h4>
                <p style="margin: 5px 0; color: #6b7280;"><strong>Farmer:</strong> ${plot.farmer_name}</p>
                <p style="margin: 5px 0; color: #6b7280;"><strong>Photos here:</strong> ${photos.length}</p>
                
                <button onclick="viewPlotPhotos(${plot.id}, ${lat}, ${lng})" style="
                    margin-top: 10px;
                    padding: 6px 12px;
                    background: #10b981;
                    color: white;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                ">View Photos</button>
            </div>
        `;
        
        marker.bindPopup(popupContent);
        mapMarkers.push(marker);
    });
    
    // Fit map to markers
    if (bounds.length > 0) {
        photoMap.fitBounds(bounds, { padding: [50, 50] });
    }
}

// Updated viewPlotPhotos to filter by GPS
function viewPlotPhotos(plotId, targetLat = null, targetLng = null) {
    const plot = allPlots.find(p => p.id == plotId);
    
    // Start with all photos for this plot
    let plotPhotos = allPhotos.filter(p => p.plot_id == plotId);
    
    // FIX: If GPS coordinates are provided, filter to show ONLY matching photos
    if (targetLat !== null && targetLng !== null) {
        plotPhotos = plotPhotos.filter(p => {
            // Use a small epsilon for float comparison or exact match if strings match
            return parseFloat(p.latitude) === parseFloat(targetLat) && 
                   parseFloat(p.longitude) === parseFloat(targetLng);
        });
    }
    
    if (!plot || plotPhotos.length === 0) {
        alert('No photos found for this location');
        return;
    }
    
    let content = `
        <div>
            <h3 style="color: #10b981; margin-bottom: 5px;">${plot.plot_lot}</h3>
            ${targetLat ? `<p style="color: #6b7280; font-size: 0.9rem; margin-bottom: 15px;">📍 Exact Location: ${targetLat}, ${targetLng}</p>` : ''}
            
            <p style="margin-bottom: 15px; color: #6b7280;">
                <strong>Farmer:</strong> ${plot.farmer_name}<br>
                <strong>Location:</strong> ${plot.region} - ${plot.location}
            </p>
            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px;">
    `;
    
    plotPhotos.forEach(photo => {
        const date = new Date(photo.uploaded_at).toLocaleDateString();
        // Check for GPS data safely
        const lat = parseFloat(photo.latitude);
        const lng = parseFloat(photo.longitude);
        const hasGPS = !isNaN(lat) && !isNaN(lng);

        content += `
            <div style="position: relative;">
                <img src="${photo.filepath}" 
                     style="width: 100%; height: 150px; object-fit: cover; border-radius: 8px; cursor: pointer;"
                     onclick="window.open('${photo.filepath}', '_blank')">
                <div style="margin-top: 5px; font-size: 0.75rem; color: #6b7280;">
                    ${date}
                    ${hasGPS ? '<br>📍 GPS Available' : ''}
                </div>
            </div>
        `;
    });
    
    content += `</div></div>`;
    
    // Ensure the modal exists before trying to open it
    const modalContent = document.getElementById('photo-detail-content');
    const modal = document.getElementById('photo-detail-modal');
    
    if (modalContent && modal) {
        modalContent.innerHTML = content;
        modal.classList.add('active');
    } else {
        console.error("Photo modal elements missing in HTML");
    }
}

function closePhotoDetailModal() {
    document.getElementById('photo-detail-modal').classList.remove('active');
}

// Bulk Operations Functions

// Populate plot dropdown for bulk photo upload
function populateBulkPhotoPlots() {
    const select = document.getElementById('bulk-photo-plot');
    if (!select) return;
    
    select.innerHTML = '<option value="">Select Plot</option>';
    allPlots.forEach(plot => {
        select.innerHTML += `<option value="${plot.id}">${plot.plot_lot} - ${plot.farmer_name}</option>`;
    });
}

// Download Templates
function downloadFarmerTemplate() {
    const csv = 'Name,Phone,Password,Region,Location\n' +
                'John Doe,0123456789,password123,MADA,Wilayah I\n' +
                'Jane Smith,0123456788,password456,IADA Barat Laut,Pasir Panjang';
    
    downloadCSV(csv, 'farmer_import_template.csv');
}

function downloadYieldTemplate() {
    const csv = 'Plot Lot,Year,Season,Yield KG,Notes\n' +
                'A-001,2025,1,5000,Good harvest\n' +
                'A-001,2025,2,5500,Improved yield';
    
    downloadCSV(csv, 'yield_import_template.csv');
}

function downloadCSV(content, filename) {
    const blob = new Blob([content], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);
}

// Handle Farmer Import
async function handleFarmerImport(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const statusDiv = document.getElementById('farmer-import-status');
    const progressContainer = document.getElementById('import-progress-container');
    const progressBar = document.getElementById('import-progress-bar');
    const progressText = document.getElementById('import-progress-text');
    
    statusDiv.style.display = 'block';
    statusDiv.className = 'success-message';
    statusDiv.textContent = 'Reading file...';
    
    progressContainer.style.display = 'block';
    
    try {
        const text = await file.text();
        const lines = text.split('\n').filter(line => line.trim());
        
        // Skip header
        const dataLines = lines.slice(1);
        
        let success = 0;
        let failed = 0;
        
        for (let i = 0; i < dataLines.length; i++) {
            const line = dataLines[i];
            const [name, phone, password, region, location] = line.split(',').map(s => s.trim());
            
            if (!name || !phone || !password) {
                failed++;
                continue;
            }
            
            try {
                const data = await apiCall('/admin/create_user.php', {
                    method: 'POST',
                    body: JSON.stringify({
                        name,
                        phone,
                        password,
                        role: 'farmer',
                        region,
                        location
                    })
                });
                
                if (data.success) {
                    success++;
                } else {
                    failed++;
                }
            } catch (error) {
                failed++;
            }
            
            // Update progress
            const progress = ((i + 1) / dataLines.length) * 100;
            progressBar.style.width = progress + '%';
            progressText.textContent = `Importing: ${i + 1} of ${dataLines.length}`;
        }
        
        statusDiv.className = 'success-message';
        statusDiv.textContent = `Import complete! Success: ${success}, Failed: ${failed}`;
        
        setTimeout(() => {
            progressContainer.style.display = 'none';
            statusDiv.style.display = 'none';
            event.target.value = '';
        }, 3000);
        
        loadUsers();
        
    } catch (error) {
        statusDiv.className = 'error-message';
        statusDiv.textContent = 'Import failed: ' + error.message;
        progressContainer.style.display = 'none';
    }
}

// Handle Yield Import
async function handleYieldImport(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const statusDiv = document.getElementById('yield-import-status');
    const progressContainer = document.getElementById('import-progress-container');
    const progressBar = document.getElementById('import-progress-bar');
    const progressText = document.getElementById('import-progress-text');
    
    statusDiv.style.display = 'block';
    statusDiv.className = 'success-message';
    statusDiv.textContent = 'Reading file...';
    
    progressContainer.style.display = 'block';
    
    try {
        const text = await file.text();
        const lines = text.split('\n').filter(line => line.trim());
        
        const dataLines = lines.slice(1);
        
        let success = 0;
        let failed = 0;
        
        for (let i = 0; i < dataLines.length; i++) {
            const line = dataLines[i];
            const [plotLot, year, season, yieldKg, notes] = line.split(',').map(s => s.trim());
            
            // Find plot by lot number
            const plot = allPlots.find(p => p.plot_lot === plotLot);
            
            if (!plot || !year || !season || !yieldKg) {
                failed++;
                continue;
            }
            
            try {
                const data = await apiCall('/plots/update_yield.php', {
                    method: 'POST',
                    body: JSON.stringify({
                        plot_id: plot.id,
                        year: parseInt(year),
                        season: season,
                        yield_kg: parseFloat(yieldKg),
                        notes: notes || ''
                    })
                });
                
                if (data.success) {
                    success++;
                } else {
                    failed++;
                }
            } catch (error) {
                failed++;
            }
            
            const progress = ((i + 1) / dataLines.length) * 100;
            progressBar.style.width = progress + '%';
            progressText.textContent = `Importing: ${i + 1} of ${dataLines.length}`;
        }
        
        statusDiv.className = 'success-message';
        statusDiv.textContent = `Import complete! Success: ${success}, Failed: ${failed}`;
        
        setTimeout(() => {
            progressContainer.style.display = 'none';
            statusDiv.style.display = 'none';
            event.target.value = '';
        }, 3000);
        
        loadPlots();
        
    } catch (error) {
        statusDiv.className = 'error-message';
        statusDiv.textContent = 'Import failed: ' + error.message;
        progressContainer.style.display = 'none';
    }
}

// Handle Bulk Photo Upload
async function handleBulkPhotoUpload(event) {
    const files = event.target.files;
    const plotId = document.getElementById('bulk-photo-plot').value;
    
    if (!plotId) {
        alert('Please select a plot first');
        event.target.value = '';
        return;
    }
    
    if (files.length === 0) return;
    
    if (files.length > 10) {
        alert('Maximum 10 photos at once');
        event.target.value = '';
        return;
    }
    
    const statusDiv = document.getElementById('photo-upload-status');
    const progressContainer = document.getElementById('import-progress-container');
    const progressBar = document.getElementById('import-progress-bar');
    const progressText = document.getElementById('import-progress-text');
    
    statusDiv.style.display = 'block';
    statusDiv.className = 'success-message';
    
    progressContainer.style.display = 'block';
    
    let success = 0;
    let failed = 0;
    
    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        
        const formData = new FormData();
        formData.append('photo', file);
        formData.append('plot_id', plotId);
        
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`${API_BASE}/photos/upload.php`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });
            
            const data = await response.json();
            
            if (data.success) {
                success++;
            } else {
                failed++;
            }
        } catch (error) {
            failed++;
        }
        
        const progress = ((i + 1) / files.length) * 100;
        progressBar.style.width = progress + '%';
        progressText.textContent = `Uploading: ${i + 1} of ${files.length}`;
    }
    
    statusDiv.className = 'success-message';
    statusDiv.textContent = `Upload complete! Success: ${success}, Failed: ${failed}`;
    
    setTimeout(() => {
        progressContainer.style.display = 'none';
        statusDiv.style.display = 'none';
        event.target.value = '';
    }, 3000);
    
    loadPhotos();
}

/* ---------- LOADERS FOR LOCATIONS ---------- */

async function loadStates() {
    const res = await fetch('/api/states');
    const data = await res.json();

    ['filter-state', 'add-state', 'edit-state'].forEach(id => {
        const select = document.getElementById(id);
        select.innerHTML = '<option value="">Select State</option>';
        data.forEach(s => {
            select.innerHTML += `<option value="${s.id}">${s.state_code} - ${s.state_name}</option>`;
        });
    });
}

async function loadRegions(stateId, targetId) {
    const res = await fetch(`/api/regions?state_id=${stateId}`);
    const data = await res.json();
    const select = document.getElementById(targetId);

    select.innerHTML = '<option value="">Select Region</option>';
    data.forEach(r => {
        select.innerHTML += `<option value="${r.id}">
            ${r.region_code} - ${r.region_name} (${r.authority})
        </option>`;
    });
    select.disabled = false;
}

async function loadCooperations(regionId, targetId) {
    const res = await fetch(`/api/cooperations?region_id=${regionId}`);
    const data = await res.json();
    const select = document.getElementById(targetId);

    select.innerHTML = '<option value="">Select PPK</option>';
    data.forEach(c => {
        select.innerHTML += `<option value="${c.id}">
            ${c.cooperation_code} - ${c.cooperation_name}
        </option>`;
    });
    select.disabled = false;
}

/* ---------- FILTER CASCADE ---------- */

const filterState = document.getElementById('filter-state');
const filterRegion = document.getElementById('filter-region');

if (filterState) {
    filterState.addEventListener('change', e => {
        loadRegions(e.target.value, 'filter-region');
    });
}

if (filterRegion) {
    filterRegion.addEventListener('change', e => {
        loadCooperations(e.target.value, 'filter-cooperation');
    });
}

/* ---------- ADD MODAL CASCADE ---------- */

const addStateSelect = document.getElementById('add-state');
const addRegionSelect = document.getElementById('add-region');

if (addStateSelect) {
    addStateSelect.addEventListener('change', e => {
        loadRegions(e.target.value, 'add-region');
    });
}

if (addRegionSelect) {
    addRegionSelect.addEventListener('change', e => {
        loadCooperations(e.target.value, 'add-cooperation');
    });
}
/* ---------- CRUD ---------- */

async function loadLocations() {
    const res = await fetch('/api/locations');
    const data = await res.json();
    const tbody = document.getElementById('locations-table-body');

    tbody.innerHTML = '';
    data.forEach(l => {
        tbody.innerHTML += `
        <tr>
            <td>${l.state_name}</td>
            <td>${l.authority}</td>
            <td>${l.region_name}</td>
            <td>${l.cooperation_name}</td>
            <td>${l.location_name}</td>
            <td>
                <button onclick="openEdit(${l.id})">Edit</button>
            </td>
        </tr>`;
    });
}

async function addLocation() {
    await fetch('/api/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            cooperation_id: document.getElementById('add-cooperation').value,
            location_name: document.getElementById('add-location-name').value
        })
    });
    closeAddLocationModal();
    loadLocations();
}

async function updateLocation() {
    const id = document.getElementById('edit-location-id').value;
    await fetch(`/api/locations/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            cooperation_id: document.getElementById('edit-cooperation').value,
            location_name: document.getElementById('edit-location-name').value
        })
    });
    closeEditLocationModal();
    loadLocations();
}

async function deleteLocation() {
    const id = document.getElementById('edit-location-id').value;
    await fetch(`/api/locations/${id}`, { method: 'DELETE' });
    closeEditLocationModal();
    loadLocations();
}
function openAddLocationModal() {
    const modal = document.getElementById('add-location-modal');
    if (modal) modal.style.display = 'block';
}

function closeAddLocationModal() {
    const modal = document.getElementById('add-location-modal');
    if (modal) modal.style.display = 'none';
}

function openEditLocationModal() {
    const modal = document.getElementById('edit-location-modal');
    if (modal) modal.style.display = 'block';
}

function closeEditLocationModal() {
    const modal = document.getElementById('edit-location-modal');
    if (modal) modal.style.display = 'none';
}
// ========================================
// LOCATION HIERARCHY MANAGEMENT
// ========================================

// Load Location Hierarchy
async function loadLocationHierarchy() {
    try {
        const response = await fetch(`${API_BASE}/locations/get_hierarchy.php`);
        const data = await response.json();
        
        if (data.success) {
            locationHierarchy = {
                states: data.states,
                regions: data.regions,
                cooperations: data.cooperations,
                locations: data.locations
            };
            
            renderLocationHierarchy();
            populateLocationDropdowns();
        }
    } catch (error) {
        console.error('Error loading locations:', error);
    }
}

// Render Location Hierarchy Tree with Edit Buttons
function renderLocationHierarchy() {
    const container = document.getElementById('location-hierarchy');
    if (!container) return;
    
    let html = '';
    
    locationHierarchy.states.forEach(state => {
        html += `
            <div style="margin-bottom: 20px; padding: 15px; background: #f9fafb; border-radius: 8px; border: 2px solid #e5e7eb;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                    <h4 style="color: #3b82f6; margin: 0;">
                        🏛️ ${state.state_name} (${state.state_code})
                    </h4>
                    <button class="btn btn-sm btn-secondary" onclick='editState(${JSON.stringify(state).replace(/'/g, "&#39;")})'>
                        Edit
                    </button>
                </div>
        `;
        
        const stateRegions = locationHierarchy.regions.filter(r => r.state_id == state.id);
        
        stateRegions.forEach(region => {
            html += `
                <div style="margin-left: 20px; margin-bottom: 15px; padding: 10px; background: white; border-radius: 6px; border-left: 3px solid #10b981;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <strong style="color: #10b981;">📍 ${region.region_name}</strong> 
                            <span style="color: #6b7280; font-size: 0.875rem;">(${region.authority})</span>
                        </div>
                        <button class="btn btn-sm btn-secondary" onclick='editRegion(${JSON.stringify(region).replace(/'/g, "&#39;")})'>
                            Edit
                        </button>
                    </div>
            `;
            
            const regionCoops = locationHierarchy.cooperations.filter(c => c.region_id == region.id);
            
            if (regionCoops.length > 0) {
                html += '<div style="margin-left: 20px; margin-top: 8px;">';
                
                regionCoops.forEach(coop => {
                    html += `
                        <div style="margin-bottom: 8px; padding: 8px; background: #fef3c7; border-radius: 6px;">
                            <div style="display: flex; justify-content: space-between; align-items: center;">
                                <strong style="color: #f59e0b;">🏢 ${coop.cooperation_name}</strong>
                                <button class="btn btn-sm btn-secondary" onclick='editCooperation(${JSON.stringify(coop).replace(/'/g, "&#39;")})'>
                                    Edit
                                </button>
                            </div>
                    `;
                    
                    const coopLocations = locationHierarchy.locations.filter(l => l.cooperation_id == coop.id);
                    
                    if (coopLocations.length > 0) {
                        html += '<div style="margin-left: 20px; margin-top: 5px; display: flex; flex-direction: column; gap: 5px;">';
                        
                        coopLocations.forEach(loc => {
                            html += `
                                <div style="display: flex; justify-content: space-between; align-items: center; padding: 6px 12px; background: #e5e7eb; border-radius: 12px;">
                                    <span style="font-size: 0.875rem;">📌 ${loc.location_name}</span>
                                    <button class="btn btn-sm btn-secondary" onclick='editLocationItem(${JSON.stringify(loc).replace(/'/g, "&#39;")})' style="font-size: 0.75rem; padding: 4px 8px;">
                                        Edit
                                    </button>
                                </div>
                            `;
                        });
                        
                        html += '</div>';
                    }
                    
                    html += '</div>';
                });
                
                html += '</div>';
            }
            
            html += '</div>';
        });
        
        html += '</div>';
    });
    
    container.innerHTML = html || '<p class="text-center" style="color: #999;">No locations configured yet</p>';
}

// Populate all location dropdowns
function populateLocationDropdowns() {
    console.log('Populating dropdowns with:', locationHierarchy);
    
    // All state dropdown IDs
    const stateDropdowns = [
        'new-user-state',
        'new-plot-state', 
        'new-region-state',
        'new-coop-state',
        'new-loc-state',
        'edit-region-state',  
        'edit-coop-state',   
        'edit-loc-state',
        'edit-user-state'
    ];
    
    stateDropdowns.forEach(id => {
        const select = document.getElementById(id);
        if (select) {
            select.innerHTML = '<option value="">Select State</option>';
            locationHierarchy.states.forEach(state => {
                select.innerHTML += `<option value="${state.id}">${state.state_name}</option>`;
            });
            console.log(`Populated ${id} with ${locationHierarchy.states.length} states`);
        } else {
            console.log(`Dropdown ${id} not found`);
        }
    });
}
// State Modal Functions
function openAddStateModal() {
    document.getElementById('add-state-modal').classList.add('active');
}

function closeAddStateModal() {
    document.getElementById('add-state-modal').classList.remove('active');
    document.getElementById('new-state-code').value = '';
    document.getElementById('new-state-name').value = '';
}

async function addState() {
    const code = document.getElementById('new-state-code').value.trim();
    const name = document.getElementById('new-state-name').value.trim();
    
    if (!code || !name) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const data = await apiCall('/locations/add_state.php', {
            method: 'POST',
            body: JSON.stringify({ state_code: code, state_name: name })
        });
        
        if (data.success) {
            closeAddStateModal();
            loadLocationHierarchy();
            alert('State added successfully!');
        } else {
            alert(data.error || 'Error adding state');
        }
    } catch (error) {
        alert('Error adding state');
    }
}

// Region Modal Functions
function openAddRegionModal() {
    populateLocationDropdowns();
    document.getElementById('add-region-modal').classList.add('active');
}

function closeAddRegionModal() {
    document.getElementById('add-region-modal').classList.remove('active');
}

async function addRegion() {
    const stateId = document.getElementById('new-region-state').value;
    const code = document.getElementById('new-region-code').value.trim();
    const name = document.getElementById('new-region-name').value.trim();
    const authority = document.getElementById('new-region-authority').value.trim();
    
    if (!stateId || !code || !name || !authority) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const data = await apiCall('/locations/add_region.php', {
            method: 'POST',
            body: JSON.stringify({
                state_id: stateId,
                region_code: code,
                region_name: name,
                authority: authority
            })
        });
        
        if (data.success) {
            closeAddRegionModal();
            loadLocationHierarchy();
            alert('Region added successfully!');
        } else {
            alert(data.error || 'Error adding region');
        }
    } catch (error) {
        alert('Error adding region');
    }
}

// Cooperation Modal Functions
function openAddCooperationModal() {
    populateLocationDropdowns();
    document.getElementById('add-cooperation-modal').classList.add('active');
}

function closeAddCooperationModal() {
    document.getElementById('add-cooperation-modal').classList.remove('active');
}

function filterRegionsForCoop() {
    const stateId = document.getElementById('new-coop-state').value;
    const regionSelect = document.getElementById('new-coop-region');
    
    regionSelect.innerHTML = '<option value="">Select Region</option>';
    
    if (stateId) {
        const filteredRegions = locationHierarchy.regions.filter(r => r.state_id == stateId);
        filteredRegions.forEach(region => {
            regionSelect.innerHTML += `<option value="${region.id}">${region.region_name} (${region.authority})</option>`;
        });
    }
}

async function addCooperation() {
    const regionId = document.getElementById('new-coop-region').value;
    const code = document.getElementById('new-coop-code').value.trim();
    const name = document.getElementById('new-coop-name').value.trim();
    
    if (!regionId || !code || !name) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const data = await apiCall('/locations/add_cooperation.php', {
            method: 'POST',
            body: JSON.stringify({
                region_id: regionId,
                cooperation_code: code,
                cooperation_name: name
            })
        });
        
        if (data.success) {
            closeAddCooperationModal();
            loadLocationHierarchy();
            alert('Cooperation added successfully!');
        } else {
            alert(data.error || 'Error adding cooperation');
        }
    } catch (error) {
        alert('Error adding cooperation');
    }
}

// Location Modal Functions
function openAddLocationModal() {
    populateLocationDropdowns();
    document.getElementById('add-location-modal').classList.add('active');
}

function closeAddLocationModal() {
    document.getElementById('add-location-modal').classList.remove('active');
}

function filterRegionsForLoc() {
    const stateId = document.getElementById('new-loc-state').value;
    const regionSelect = document.getElementById('new-loc-region');
    
    regionSelect.innerHTML = '<option value="">Select Region</option>';
    document.getElementById('new-loc-cooperation').innerHTML = '<option value="">Select Cooperation</option>';
    
    if (stateId) {
        const filteredRegions = locationHierarchy.regions.filter(r => r.state_id == stateId);
        filteredRegions.forEach(region => {
            regionSelect.innerHTML += `<option value="${region.id}">${region.region_name}</option>`;
        });
    }
}

function filterCooperationsForLoc() {
    const regionId = document.getElementById('new-loc-region').value;
    const coopSelect = document.getElementById('new-loc-cooperation');
    
    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    
    if (regionId) {
        const filteredCoops = locationHierarchy.cooperations.filter(c => c.region_id == regionId);
        filteredCoops.forEach(coop => {
            coopSelect.innerHTML += `<option value="${coop.id}">${coop.cooperation_name}</option>`;
        });
    }
}

async function addLocation() {
    const coopId = document.getElementById('new-loc-cooperation').value;
    const name = document.getElementById('new-loc-name').value.trim();
    
    if (!coopId || !name) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const data = await apiCall('/locations/add_location.php', {
            method: 'POST',
            body: JSON.stringify({
                cooperation_id: coopId,
                location_name: name
            })
        });
        
        if (data.success) {
            closeAddLocationModal();
            loadLocationHierarchy();
            alert('Location added successfully!');
        } else {
            alert(data.error || 'Error adding location');
        }
    } catch (error) {
        alert('Error adding location');
    }
}

// Update User Creation Dropdowns
function updateUserRegions() {
    const stateId = document.getElementById('new-user-state').value;
    const regionSelect = document.getElementById('new-user-region');
    
    regionSelect.innerHTML = '<option value="">Select Region</option>';
    document.getElementById('new-user-cooperation').innerHTML = '<option value="">Select Cooperation</option>';
    document.getElementById('new-user-location').innerHTML = '<option value="">Select Location</option>';
    
    if (stateId) {
        const filtered = locationHierarchy.regions.filter(r => r.state_id == stateId);
        filtered.forEach(region => {
            regionSelect.innerHTML += `<option value="${region.id}">${region.region_name} (${region.authority})</option>`;
        });
    }
}

function updateUserCooperations() {
    const regionId = document.getElementById('new-user-region').value;
    const coopSelect = document.getElementById('new-user-cooperation');
    
    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    document.getElementById('new-user-location').innerHTML = '<option value="">Select Location</option>';
    
    if (regionId) {
        const filtered = locationHierarchy.cooperations.filter(c => c.region_id == regionId);
        filtered.forEach(coop => {
            coopSelect.innerHTML += `<option value="${coop.id}">${coop.cooperation_name}</option>`;
        });
    }
}

function updateUserLocations() {
    const coopId = document.getElementById('new-user-cooperation').value;
    const locSelect = document.getElementById('new-user-location');
    
    locSelect.innerHTML = '<option value="">Select Location</option>';
    
    if (coopId) {
        const filtered = locationHierarchy.locations.filter(l => l.cooperation_id == coopId);
        filtered.forEach(loc => {
            locSelect.innerHTML += `<option value="${loc.id}">${loc.location_name}</option>`;
        });
    }
}
// ========================================
// EDIT LOCATION HIERARCHY
// ========================================

// Edit State
function editState(state) {
    console.log('Edit state called:', state);
    
    document.getElementById('edit-state-id').value = state.id;
    document.getElementById('edit-state-code').value = state.state_code;
    document.getElementById('edit-state-name').value = state.state_name;
    
    document.getElementById('edit-state-modal').classList.add('active');
}

function closeEditStateModal() {
    document.getElementById('edit-state-modal').classList.remove('active');
}
async function updateState() {
    const id = document.getElementById('edit-state-id').value;
    const code = document.getElementById('edit-state-code').value.trim();
    const name = document.getElementById('edit-state-name').value.trim();
    
    if (!code || !name) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const data = await apiCall('/locations/update_state.php', {
            method: 'POST',
            body: JSON.stringify({ id, state_code: code, state_name: name })
        });
        
        if (data.success) {
            closeEditStateModal();
            loadLocationHierarchy();
            alert('State updated successfully!');
        } else {
            alert(data.error || 'Error updating state');
        }
    } catch (error) {
        alert('Error updating state');
    }
}


async function deleteState() {
    const id = document.getElementById('edit-state-id').value;
    
    if (!confirm('Are you sure? This will affect all regions, cooperations, and locations under this state.')) {
        return;
    }
    
    try {
        const data = await apiCall('/locations/delete_state.php', {
            method: 'POST',
            body: JSON.stringify({ id })
        });
        
        if (data.success) {
            closeEditStateModal();
            loadLocationHierarchy();
            alert('State deleted successfully!');
        } else {
            alert(data.error || 'Error deleting state');
        }
    } catch (error) {
        alert('Error deleting state');
    }
}


// Edit Region
function editRegion(region) {
    console.log('Edit region called:', region);
    
    if (!locationHierarchy.states.length) {
        alert('Location data not loaded yet. Please wait and try again.');
        return;
    }
    
    populateLocationDropdowns();
    
    document.getElementById('edit-region-id').value = region.id;
    document.getElementById('edit-region-state').value = region.state_id;
    document.getElementById('edit-region-code').value = region.region_code;
    document.getElementById('edit-region-name').value = region.region_name;
    document.getElementById('edit-region-authority').value = region.authority;
    
    document.getElementById('edit-region-modal').classList.add('active');
}

function closeEditRegionModal() {
    document.getElementById('edit-region-modal').classList.remove('active');
}

async function updateRegion() {
    const id = document.getElementById('edit-region-id').value;
    const stateId = document.getElementById('edit-region-state').value;
    const code = document.getElementById('edit-region-code').value.trim();
    const name = document.getElementById('edit-region-name').value.trim();
    const authority = document.getElementById('edit-region-authority').value.trim();
    
    if (!stateId || !code || !name || !authority) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const data = await apiCall('/locations/update_region.php', {
            method: 'POST',
            body: JSON.stringify({
                id,
                state_id: stateId,
                region_code: code,
                region_name: name,
                authority
            })
        });
        
        if (data.success) {
            closeEditRegionModal();
            loadLocationHierarchy();
            alert('Region updated successfully!');
        } else {
            alert(data.error || 'Error updating region');
        }
    } catch (error) {
        alert('Error updating region');
    }
}

async function deleteRegion() {
    const id = document.getElementById('edit-region-id').value;
    const name = document.getElementById('edit-region-name').value;
    
    const warningMsg = `⚠️ CRITICAL WARNING ⚠️\n\n` +
        `Are you sure you want to delete the region "${name}"?\n\n` +
        `This will PERMANENTLY DELETE all:\n` +
        `1. Cooperations under this region\n` +
        `2. Locations under those cooperations\n` +
        `3. Users and Plots assigned to this area\n\n` +
        `This action cannot be undone.`;

    if (!confirm(warningMsg)) {
        return;
    }
    
    const btn = document.querySelector('#edit-region-modal .btn-danger') || document.activeElement;
    const originalText = btn ? btn.innerText : 'Delete';

    if (btn) {
        btn.disabled = true;
        btn.innerText = 'Deleting...';
    }
    
    try {
        const data = await apiCall('/locations/delete_region.php', {
            method: 'POST',
            body: JSON.stringify({ id })
        });
        
        if (data.success) {
            closeEditRegionModal();
            loadLocationHierarchy();
            alert('Region deleted successfully!');
        } else {
            alert(data.error || 'Error deleting region');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Error deleting region');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerText = originalText;
        }
    }
}

function editCooperation(coop) {
    console.log('Edit cooperation called:', coop);
    
    if (!locationHierarchy.regions.length || !locationHierarchy.states.length) {
        alert('Location data not loaded yet. Please wait and try again.');
        return;
    }
    
    populateLocationDropdowns();
    
    const region = locationHierarchy.regions.find(r => r.id == coop.region_id);
    if (!region) {
        alert('Region not found');
        return;
    }
    
    document.getElementById('edit-coop-id').value = coop.id;
    document.getElementById('edit-coop-code').value = coop.cooperation_code;
    document.getElementById('edit-coop-name').value = coop.cooperation_name;
    
    // Set state
    const stateSelect = document.getElementById('edit-coop-state');
    stateSelect.value = region.state_id;
    
    // Manually populate regions
    const regionSelect = document.getElementById('edit-coop-region');
    regionSelect.innerHTML = '<option value="">Select Region</option>';
    const stateRegions = locationHierarchy.regions.filter(r => r.state_id == region.state_id);
    stateRegions.forEach(r => {
        regionSelect.innerHTML += `<option value="${r.id}">${r.region_name} (${r.authority})</option>`;
    });
    regionSelect.value = coop.region_id;
    
    document.getElementById('edit-cooperation-modal').classList.add('active');
}

function closeEditCooperationModal() {
    document.getElementById('edit-cooperation-modal').classList.remove('active');
}

function filterRegionsForEditCoop() {
    const stateId = document.getElementById('edit-coop-state').value;
    const regionSelect = document.getElementById('edit-coop-region');
    
    regionSelect.innerHTML = '<option value="">Select Region</option>';
    
    if (stateId) {
        const filtered = locationHierarchy.regions.filter(r => r.state_id == stateId);
        filtered.forEach(region => {
            regionSelect.innerHTML += `<option value="${region.id}">${region.region_name} (${region.authority})</option>`;
        });
    }
}

async function updateCooperation() {
    const id = document.getElementById('edit-coop-id').value;
    const regionId = document.getElementById('edit-coop-region').value;
    const code = document.getElementById('edit-coop-code').value.trim();
    const name = document.getElementById('edit-coop-name').value.trim();
    
    if (!regionId || !code || !name) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const data = await apiCall('/locations/update_cooperation.php', {
            method: 'POST',
            body: JSON.stringify({
                id,
                region_id: regionId,
                cooperation_code: code,
                cooperation_name: name
            })
        });
        
        if (data.success) {
            closeEditCooperationModal();
            loadLocationHierarchy();
            alert('Cooperation updated successfully!');
        } else {
            alert(data.error || 'Error updating cooperation');
        }
    } catch (error) {
        alert('Error updating cooperation');
    }
}

async function deleteCooperation() {
    const id = document.getElementById('edit-coop-id').value;
    const name = document.getElementById('edit-coop-name').value;
    
    const warningMsg = `Are you sure you want to delete the cooperation "${name}"?\n\n` +
        `WARNING: This will delete all Locations assigned to this Cooperation.\n` +
        `Users assigned to these locations may lose their assignment data.`;

    if (!confirm(warningMsg)) {
        return;
    }
    
    const btn = document.querySelector('#edit-cooperation-modal .btn-danger') || document.activeElement;
    const originalText = btn ? btn.innerText : 'Delete';

    if (btn) {
        btn.disabled = true;
        btn.innerText = 'Deleting...';
    }
    
    try {
        const data = await apiCall('/locations/delete_cooperation.php', {
            method: 'POST',
            body: JSON.stringify({ id })
        });
        
        if (data.success) {
            closeEditCooperationModal();
            loadLocationHierarchy();
            alert('Cooperation deleted successfully!');
        } else {
            alert(data.error || 'Error deleting cooperation');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Error deleting cooperation');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerText = originalText;
        }
    }
}

// Edit Location
function editLocationItem(location) {
    console.log('Edit location called:', location);
    
    // First, make sure we have location hierarchy data
    if (!locationHierarchy.cooperations.length || !locationHierarchy.regions.length || !locationHierarchy.states.length) {
        alert('Location data not loaded yet. Please wait a moment and try again.');
        return;
    }
    
    // Populate all state dropdowns first
    populateLocationDropdowns();
    
    // Find cooperation, region, and state
    const coop = locationHierarchy.cooperations.find(c => c.id == location.cooperation_id);
    if (!coop) {
        alert('Cooperation not found');
        console.error('Cooperation not found for ID:', location.cooperation_id);
        return;
    }
    
    const region = locationHierarchy.regions.find(r => r.id == coop.region_id);
    if (!region) {
        alert('Region not found');
        console.error('Region not found for ID:', coop.region_id);
        return;
    }
    
    // Set the basic values
    document.getElementById('edit-loc-id').value = location.id;
    document.getElementById('edit-loc-name').value = location.location_name;
    
    // Set state
    const stateSelect = document.getElementById('edit-loc-state');
    stateSelect.value = region.state_id;
    
    // Manually populate regions for this state
    const regionSelect = document.getElementById('edit-loc-region');
    regionSelect.innerHTML = '<option value="">Select Region</option>';
    const stateRegions = locationHierarchy.regions.filter(r => r.state_id == region.state_id);
    stateRegions.forEach(r => {
        regionSelect.innerHTML += `<option value="${r.id}">${r.region_name}</option>`;
    });
    regionSelect.value = coop.region_id;
    
    // Manually populate cooperations for this region
    const coopSelect = document.getElementById('edit-loc-cooperation');
    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    const regionCoops = locationHierarchy.cooperations.filter(c => c.region_id == coop.region_id);
    regionCoops.forEach(c => {
        coopSelect.innerHTML += `<option value="${c.id}">${c.cooperation_name}</option>`;
    });
    coopSelect.value = location.cooperation_id;
    
    // Show the modal
    document.getElementById('edit-location-modal').classList.add('active');
}


function filterRegionsForEditLoc() {
    const stateId = document.getElementById('edit-loc-state').value;
    const regionSelect = document.getElementById('edit-loc-region');
    const coopSelect = document.getElementById('edit-loc-cooperation');
    
    regionSelect.innerHTML = '<option value="">Select Region</option>';
    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    
    if (stateId) {
        const filtered = locationHierarchy.regions.filter(r => r.state_id == stateId);
        filtered.forEach(region => {
            regionSelect.innerHTML += `<option value="${region.id}">${region.region_name}</option>`;
        });
    }
}

function filterCooperationsForEditLoc() {
    const regionId = document.getElementById('edit-loc-region').value;
    const coopSelect = document.getElementById('edit-loc-cooperation');
    
    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    
    if (regionId) {
        const filtered = locationHierarchy.cooperations.filter(c => c.region_id == regionId);
        filtered.forEach(coop => {
            coopSelect.innerHTML += `<option value="${coop.id}">${coop.cooperation_name}</option>`;
        });
    }
}
// Update Location
async function updateLocationItem() {
    const id = document.getElementById('edit-loc-id').value;
    const coopId = document.getElementById('edit-loc-cooperation').value;
    const name = document.getElementById('edit-loc-name').value.trim();
    
    if (!coopId || !name) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const data = await apiCall('/locations/update_location.php', {
            method: 'POST',
            body: JSON.stringify({
                id,
                cooperation_id: coopId,
                location_name: name
            })
        });
        
        if (data.success) {
            closeEditLocationModal();
            loadLocationHierarchy();
            alert('Location updated successfully!');
} else {
alert(data.error || 'Error updating location');
}
} catch (error) {
alert('Error updating location');
}
}
// Delete Location
async function deleteLocationItem() {
    const id = document.getElementById('edit-loc-id').value;
    const name = document.getElementById('edit-loc-name').value; // Get name for better confirmation

    if (!confirm(`Are you sure you want to delete location "${name}"?`)) {
        return;
    }

    // UI Experience: Lock the delete button
    const btn = document.querySelector('#edit-location-modal .btn-danger') || document.activeElement;
    const originalText = btn ? btn.innerText : 'Delete';

    if (btn) {
        btn.disabled = true;
        btn.innerText = 'Deleting...';
    }

    try {
        const data = await apiCall('/locations/delete_location.php', {
            method: 'POST',
            body: JSON.stringify({ id })
        });
        
        if (data.success) {
            closeEditLocationModal();
            loadLocationHierarchy();
            alert('Location deleted successfully!');
        } else {
            alert(data.error || 'Error deleting location');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Error deleting location: ' + error.message);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerText = originalText;
        }
    }
}


// ========================================
// PLANT HEALTH ANALYSIS FUNCTIONS
// ========================================

// Load Health Analyses
async function loadHealthAnalyses() {
    console.log('Loading health analyses...');
    try {
        const data = await apiCall('/plant_health/get_analyses.php');
        
        console.log('Health analyses response:', data);
        
        if (data.success) {
            allHealthAnalyses = data.analyses || [];
            console.log('Loaded analyses count:', allHealthAnalyses.length);
            updateHealthStats();
            renderHealthAnalyses();
        } else {
            console.error('Failed to load analyses:', data.error);
            const container = document.getElementById('health-analyses-list');
            if (container) {
                container.innerHTML = `<p class="text-center" style="padding: 20px; color: #dc2626;">Error: ${data.error || 'Failed to load analyses'}</p>`;
            }
        }
    } catch (error) {
        console.error('Error loading health analyses:', error);
        const container = document.getElementById('health-analyses-list');
        if (container) {
            container.innerHTML = `<p class="text-center" style="padding: 20px; color: #dc2626;">Error loading analyses: ${error.message}</p>`;
        }
    }
}

// Update Health Statistics
function updateHealthStats() {
    const total = allHealthAnalyses.length;
    const healthy = allHealthAnalyses.filter(a => 
        a.health_status === 'Healthy'
    ).length;
    const moderate = allHealthAnalyses.filter(a => 
        a.health_status === 'Minor Issues' || a.health_status === 'Moderate Disease'
    ).length;
    const severe = allHealthAnalyses.filter(a => 
        a.health_status === 'Severe Disease' || a.health_status === 'Critical'
    ).length;
    
    const statTotal = document.getElementById('health-total-count');
    const statHealthy = document.getElementById('health-healthy-count');
    const statModerate = document.getElementById('health-moderate-count');
    const statSevere = document.getElementById('health-severe-count');
    
    if (statTotal) statTotal.textContent = total;
    if (statHealthy) statHealthy.textContent = healthy;
    if (statModerate) statModerate.textContent = moderate;
    if (statSevere) statSevere.textContent = severe;
}

// Helper function to get health status color
function getHealthColor(status) {
    const healthColors = {
        'Healthy': '#10b981',
        'Minor Issues': '#f59e0b',
        'Moderate Disease': '#f59e0b',
        'Severe Disease': '#ef4444',
        'Critical': '#dc2626'
    };
    return healthColors[status] || '#6b7280';
}

// Helper function to get urgency level color
function getUrgencyColor(urgency) {
    const urgencyColors = {
        'Low': '#10b981',
        'Medium': '#f59e0b',
        'High': '#ef4444',
        'Critical': '#dc2626'
    };
    return urgencyColors[urgency] || '#6b7280';
}

// Render Health Analyses
function renderHealthAnalyses() {
    const container = document.getElementById('health-analyses-list');
    
    if (!container) {
        console.error('health-analyses-list container not found!');
        return;
    }
    
    const regionFilter = document.getElementById('health-region-filter')?.value || '';
    const statusFilter = document.getElementById('health-status-filter')?.value || '';
    const urgencyFilter = document.getElementById('health-urgency-filter')?.value || '';
    
    console.log('Rendering analyses:', {
        total: allHealthAnalyses.length,
        regionFilter,
        statusFilter,
        urgencyFilter
    });
    
    let filtered = allHealthAnalyses.filter(analysis => {
        const matchRegion = !regionFilter || analysis.region === regionFilter;
        const matchStatus = !statusFilter || analysis.health_status === statusFilter;
        const matchUrgency = !urgencyFilter || analysis.urgency_level === urgencyFilter;
        return matchRegion && matchStatus && matchUrgency;
    });
    
    console.log('Filtered analyses:', filtered.length);
    
    if (filtered.length === 0) {
        container.innerHTML = '<p class="text-center" style="padding: 20px; color: #999;">No analyses found. Upload a plant image from the farmer dashboard to get started.</p>';
        return;
    }
    
    container.innerHTML = filtered.map(analysis => {
        const date = new Date(analysis.analyzed_at).toLocaleDateString();
        const time = new Date(analysis.analyzed_at).toLocaleTimeString();
        const urgencyColor = getUrgencyColor(analysis.urgency_level);
        const healthColor = getHealthColor(analysis.health_status);
        
        return `
            <div style="padding: 15px; margin-bottom: 15px; background: white; border-radius: 8px; border-left: 4px solid ${healthColor}; cursor: pointer; transition: all 0.3s; box-shadow: 0 2px 4px rgba(0,0,0,0.1);" onclick="viewHealthAnalysis(${analysis.id})">
                <div style="display: flex; gap: 15px;">
                    <img src="${analysis.image_path}" style="width: 120px; height: 120px; object-fit: cover; border-radius: 8px;" onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'120\' height=\'120\'%3E%3Crect fill=\'%23ddd\' width=\'120\' height=\'120\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' dominant-baseline=\'middle\' text-anchor=\'middle\' fill=\'%23999\'%3ENo Image%3C/text%3E%3C/svg%3E'">
                    <div style="flex: 1;">
                        <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 10px;">
                            <div>
                                <strong style="font-size: 1.1rem; color: #374151;">Plot: ${analysis.plot_lot || 'Unknown'}</strong>
                                <div style="font-size: 0.875rem; color: #6b7280; margin-top: 5px;">
                                    <strong>Farmer:</strong> ${analysis.farmer_name || 'Unknown'} ${analysis.farmer_phone ? '(' + analysis.farmer_phone + ')' : ''}<br>
                                    <strong>Location:</strong> ${analysis.region || 'Unknown'} - ${analysis.location || 'Unknown'}
                                </div>
                            </div>
                            <span style="padding: 4px 12px; background: ${urgencyColor}15; color: ${urgencyColor}; border-radius: 12px; font-size: 0.75rem; font-weight: 600;">
                                ${analysis.urgency_level || 'Unknown'} Urgency
                            </span>
                        </div>
                        <div style="display: flex; gap: 10px; margin-top: 10px; margin-bottom: 10px;">
                            <span style="padding: 6px 12px; background: ${healthColor}15; color: ${healthColor}; border-radius: 8px; font-size: 0.875rem; font-weight: 600;">
                                ${analysis.health_status || 'Unknown'}
                            </span>
                        </div>
                        <div style="font-size: 0.875rem; color: #6b7280;">
                            📅 ${date} ${time}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// View Health Analysis Detail
function viewHealthAnalysis(analysisId) {
    console.log('Viewing analysis:', analysisId);
    console.log('All analyses:', allHealthAnalyses);
    console.log('Looking for ID:', analysisId, 'Type:', typeof analysisId);
    
    // Convert to number to handle type mismatch
    const numericId = parseInt(analysisId);
    
    // Try both strict and loose comparison
    const analysis = allHealthAnalyses.find(a => a.id == numericId || a.id === numericId || a.id == analysisId);
    
    if (!analysis) {
        console.error('Analysis not found:', analysisId);
        console.log('Available IDs:', allHealthAnalyses.map(a => ({ id: a.id, type: typeof a.id })));
        alert('Analysis not found. Check console for details.');
        return;
    }
    
    console.log('Found analysis:', analysis);
    
    const date = new Date(analysis.analyzed_at).toLocaleDateString();
    const time = new Date(analysis.analyzed_at).toLocaleTimeString();
    
    const urgencyColor = getUrgencyColor(analysis.urgency_level);
    const healthColor = getHealthColor(analysis.health_status);
    
    const modalContent = document.getElementById('health-analysis-content');
    if (!modalContent) {
        console.error('health-analysis-content not found!');
        return;
    }
    
    modalContent.innerHTML = `
        <div style="line-height: 1.6;">
            <!-- Header -->
            <div style="margin-bottom: 20px; padding-bottom: 15px; border-bottom: 2px solid #e5e7eb;">
                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 15px;">
                    <div>
                        <h3 style="margin: 0; color: #374151;">Plot: ${analysis.plot_lot || 'Unknown'}</h3>
                        <p style="margin: 5px 0; color: #6b7280;">
                            <strong>Farmer:</strong> ${analysis.farmer_name || 'Unknown'} ${analysis.farmer_phone ? '(' + analysis.farmer_phone + ')' : ''}<br>
                            <strong>Location:</strong> ${analysis.region || 'Unknown'} - ${analysis.location || 'Unknown'}
                        </p>
                    </div>
                </div>
                <p style="margin: 0; color: #6b7280; font-size: 0.875rem;">📅 Analyzed: ${date} ${time}</p>
            </div>
            
            <!-- Status Cards -->
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px;">
                <div style="padding: 20px; background: ${healthColor}15; border-radius: 8px; border-left: 4px solid ${healthColor};">
                    <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 5px;">Health Status</div>
                    <div style="font-size: 1.5rem; font-weight: 700; color: ${healthColor};">${analysis.health_status || 'Unknown'}</div>
                </div>
                <div style="padding: 20px; background: ${urgencyColor}15; border-radius: 8px; border-left: 4px solid ${urgencyColor};">
                    <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 5px;">Urgency Level</div>
                    <div style="font-size: 1.5rem; font-weight: 700; color: ${urgencyColor};">${analysis.urgency_level || 'Unknown'}</div>
                </div>
            </div>
            
            <!-- Image -->
            <div style="margin-bottom: 20px; text-align: center;">
                <img src="${analysis.image_path}" style="max-width: 100%; max-height: 500px; object-fit: contain; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';">
                <div style="display: none; padding: 40px; background: #f3f4f6; border-radius: 8px; color: #6b7280;">
                    Image not available
                </div>
            </div>
            
            <!-- Analysis Results -->
            <div style="background: #f9fafb; padding: 20px; border-radius: 8px;">
                <h4 style="color: #374151; margin-bottom: 15px;">📋 AI Analysis Results</h4>
                <div style="white-space: pre-wrap; line-height: 1.8; color: #4b5563; font-size: 0.95rem;">
                    ${formatHealthAnalysisText(analysis.analysis_result || 'No analysis available')}
                </div>
            </div>
        </div>
    `;
    
    const modal = document.getElementById('health-analysis-modal');
    if (modal) {
        modal.classList.add('active');
    } else {
        console.error('health-analysis-modal not found!');
    }
}

function closeHealthAnalysisModal() {
    const modal = document.getElementById('health-analysis-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}

// Format Health Analysis Text
function formatHealthAnalysisText(text) {
    if (!text) return 'No analysis available';
    
    // Convert markdown-style formatting
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong style="color: #374151;">$1</strong>');
    text = text.replace(/^(#+)\s+(.+)$/gm, (match, hashes, content) => {
        const level = Math.min(hashes.length, 4);
        return `<h${level + 3} style="color: #10b981; margin-top: 20px; margin-bottom: 10px; font-weight: 600;">${content}</h${level + 3}>`;
    });
    
    // Convert bullet points
    text = text.replace(/^[•\-\*]\s+(.+)$/gm, '<div style="margin-left: 20px; margin-bottom: 5px;">• $1</div>');
    
    // Convert numbered lists
    text = text.replace(/^(\d+)\.\s+(.+)$/gm, '<div style="margin-left: 20px; margin-bottom: 5px;">$1. $2</div>');
    
    // Highlight important sections
    text = text.replace(/(Health Status|Disease Detection|Symptoms|Recommended Actions|Preventive Measures|Urgency Level):/gi, 
        '<strong style="color: #059669; font-size: 1.05rem;">$1:</strong>');
    
    return text;
}
// --- Admin Modals ---

function openPhotoModal(url) {
    const modal = document.getElementById('photo-detail-modal');
    document.getElementById('photo-detail-content').innerHTML = `
        <img src="${url}" style="width:100%; height:auto;">
    `; // [cite: 19]
    modal.style.display = 'block';
}

function openAdminAnalysisModal(item) {
    const modal = document.getElementById('health-analysis-modal');
    const content = document.getElementById('health-analysis-content'); // [cite: 20]
    
    content.innerHTML = `
        <div class="row">
            <div class="col-md-4">
                <img src="${item.image_path}" class="img-fluid rounded mb-3">
                <ul class="list-group">
                    <li class="list-group-item"><strong>Farmer:</strong> ${item.farmer_name}</li>
                    <li class="list-group-item"><strong>Contact:</strong> ${item.farmer_phone}</li>
                    <li class="list-group-item"><strong>Location:</strong> ${item.location}</li>
                </ul>
            </div>
            <div class="col-md-8">
                <h4>AI Analysis Report</h4>
                <div class="analysis-text p-3 bg-light rounded">
                    ${formatGeminiText(item.analysis_result)}
                </div>
            </div>
        </div>
    `;
    modal.style.display = 'block';
}

// --- Utilities ---

function getUrgencyColor(level) {
    switch(level) {
        case 'Critical': return '#dc2626';
        case 'High': return '#ea580c';
        case 'Medium': return '#ca8a04';
        default: return '#16a34a';
    }
}

function animateValue(id, value) {
    document.getElementById(id).innerText = value;
}

// Close modal handlers (global)
window.closePhotoDetailModal = () => document.getElementById('photo-detail-modal').style.display = 'none';
window.closeHealthAnalysisModal = () => document.getElementById('health-analysis-modal').style.display = 'none';