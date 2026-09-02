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
let allLogs = [];
let currentLogPage = 0;
let logsPerPage = 50;
let totalLogs = 0;
let allActivityLogs = [];
let usersSummaryLoaded = false;
let plotsSummaryLoaded = false;
let analyticsSummaryCache = {};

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
        return false;
    }

    currentUser = user;
    document.getElementById('user-name').textContent = user.name;
    return true;
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    if (!checkAuth()) return;
    initializeTranslationFallback();
    bindDashboardListeners();
    loadInitialDashboardData();
});

async function loadInitialDashboardData() {
    setStatLoadingState();

    await Promise.all([
        loadUsersSummary(),
        loadPlotsSummary()
    ]);

    loadDeferredDashboardData();
}

function loadDeferredDashboardData() {
    const runWhenIdle = window.requestIdleCallback || ((callback) => setTimeout(callback, 150));

    runWhenIdle(() => {
        loadUsers(1);
        loadPlots(1);
        loadLocationHierarchy();
        loadQuickStats();
        loadPhotos({ showLoading: false, showError: false });
        loadHealthAnalyses();
        loadActivityLogs();
        populateLogUserFilter();
    });
}

function setStatLoadingState() {
    ['stat-users', 'stat-plots', 'stat-managers', 'stat-farmers'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = '<span class="skeleton skeleton-stat"></span>';
    });
}

function renderTableSkeleton(tbodyId, columnCount, rowCount = 5) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;

    const rows = Array.from({ length: rowCount }, (_, rowIndex) => {
        const cells = Array.from({ length: columnCount }, (_, columnIndex) => {
            const widthClass = columnIndex === 0 ? 'skeleton-wide' : columnIndex === columnCount - 1 ? 'skeleton-short' : '';
            return `<td><span class="skeleton skeleton-line ${escapeHTML(widthClass)}"></span></td>`;
        }).join('');
        return `<tr class="skeleton-row" aria-hidden="true" data-loading-row="${escapeHTML(rowIndex)}">${escapeHTML(cells)}</tr>`;
    }).join('');

    tbody.innerHTML = rows;
}

function bindDashboardListeners() {
    const userSearch = document.getElementById('user-search');
    const roleFilter = document.getElementById('role-filter');
    const plotSearch = document.getElementById('plot-search');
    const yearFilter = document.getElementById('year-filter');
    const regionFilter = document.getElementById('region-filter');
    const showAllPlots = document.getElementById('show-all-plots');

    if (userSearch) userSearch.addEventListener('input', filterUsers);
    if (roleFilter) roleFilter.addEventListener('change', filterUsers);
    if (plotSearch) plotSearch.addEventListener('input', filterPlots);
    if (yearFilter) yearFilter.addEventListener('change', filterPlots);
    if (regionFilter) regionFilter.addEventListener('change', filterPlots);
    if (showAllPlots) showAllPlots.addEventListener('change', filterPlots);

    const analyticsYear = document.getElementById('analytics-year');
    if (analyticsYear) analyticsYear.addEventListener('change', renderAnalytics);

    const mapRegionFilter = document.getElementById('map-region-filter');
    if (mapRegionFilter) mapRegionFilter.addEventListener('change', updatePhotoMap);

    const photoRegionFilter = document.getElementById('photo-region-filter');
    if (photoRegionFilter) {
        photoRegionFilter.addEventListener('change', () => {
            updatePhotoLocationFilter();
            renderPhotosByRegion();
        });
    }

    const photoLocationFilter = document.getElementById('photo-location-filter');
    if (photoLocationFilter) photoLocationFilter.addEventListener('change', renderPhotosByRegion);

    const bulkFarmerFile = document.getElementById('bulk-farmer-file');
    const bulkYieldFile = document.getElementById('bulk-yield-file');
    const bulkPhotoFiles = document.getElementById('bulk-photo-files');

    if (bulkFarmerFile) bulkFarmerFile.addEventListener('change', handleFarmerImport);
    if (bulkYieldFile) bulkYieldFile.addEventListener('change', handleYieldImport);
    if (bulkPhotoFiles) bulkPhotoFiles.addEventListener('change', handleBulkPhotoUpload);

    const healthRegionFilter = document.getElementById('health-region-filter');
    const healthStatusFilter = document.getElementById('health-status-filter');
    const healthUrgencyFilter = document.getElementById('health-urgency-filter');

    if (healthRegionFilter) healthRegionFilter.addEventListener('change', renderHealthAnalyses);
    if (healthStatusFilter) healthStatusFilter.addEventListener('change', renderHealthAnalyses);
    if (healthUrgencyFilter) healthUrgencyFilter.addEventListener('change', renderHealthAnalyses);

    const logActivityFilter = document.getElementById('log-activity-type-filter');
    const logUserFilter = document.getElementById('log-user-filter');
    const logDateFrom = document.getElementById('log-date-from');
    const logDateTo = document.getElementById('log-date-to');

    if (logActivityFilter) logActivityFilter.addEventListener('change', applyLogFilters);
    if (logUserFilter) logUserFilter.addEventListener('change', applyLogFilters);
    if (logDateFrom) logDateFrom.addEventListener('change', applyLogFilters);
    if (logDateTo) logDateTo.addEventListener('change', applyLogFilters);
}

function initializeTranslationFallback() {
    const languageSelect = document.getElementById('language-select');
    if (!languageSelect) return;

    languageSelect.addEventListener('change', () => {
        const language = languageSelect.value;
        const cookieValue = language ? `/en/${language}` : '';

        document.cookie = `googtrans=${cookieValue};path=/`;
        document.cookie = `googtrans=${cookieValue};path=/;domain=${window.location.hostname}`;
        window.location.reload();
    });

    const currentLanguage = getCurrentTranslatedLanguage();
    if (currentLanguage) languageSelect.value = currentLanguage;

    window.setTimeout(() => {
        const googleCombo = document.querySelector('.goog-te-combo');
        if (googleCombo) {
            googleCombo.addEventListener('change', () => {
                languageSelect.value = googleCombo.value || '';
            });
        }
    }, 1000);
}

function getCurrentTranslatedLanguage() {
    const match = document.cookie.match(/(?:^|;\s*)googtrans=([^;]+)/);
    if (!match) return '';

    const parts = decodeURIComponent(match[1]).split('/');
    return parts[2] || '';
}

// Logout
async function logout() {
    try {
        // Call logout API to log the activity
        await apiCallWithUI('/auth/logout.php', {
            method: 'POST',
            showLoading: false,
            showError: false
        });
    } catch (error) {
        // Even if logout API fails, still clear local storage
        console.log('Logout API error:', error);
    } finally {
        // Always clear local storage and redirect
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = 'index.html';
    }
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
    const selectedContent = document.getElementById(`content-${escapeHTML(tabName)}`);
    if (selectedContent) {
        selectedContent.classList.add('active');
    }

    // Activate selected button
    const selectedButton = document.getElementById(`tab-${escapeHTML(tabName)}`);
    if (selectedButton) {
        selectedButton.classList.add('active');
    }

    // Load tab-specific data
    switch (tabName) {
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

//// Modified saveYield with UI Utilities
async function saveYield() {
    const plot_id = currentEditPlotId;
    const year = document.getElementById('edit-year').value;
    const season = document.getElementById('edit-season').value.includes('1') ? '1' : '2';
    const yield_kg = document.getElementById('edit-yield-kg').value;
    const notes = document.getElementById('edit-notes').value;

    if (!yield_kg) {
        UI.message.warning('Validation Error', 'Please enter yield value');
        return;
    }

    // Defined inner function to perform the actual save
    const executeSave = async () => {
        try {
            const data = await apiCallWithUI('/plots/update_yield.php', {
                method: 'POST',
                body: JSON.stringify({ plot_id, year, season, yield_kg, notes })
            }, 'Saving Yield Data...');

            if (data.success) {
                closeEditYieldModal();
                analyticsSummaryCache = {};
                loadPlots(currentPlotsPage || 1); // Refresh background
                loadPlotsSummary();
                if (document.getElementById('content-analytics')?.classList.contains('active')) {
                    renderAnalytics();
                }
                UI.message.success('Success', 'Yield updated successfully!');

                // Update quick stats
                loadQuickStats();
            }
        } catch (error) {
            // Error handled by apiCallWithUI
        }
    };

    try {
        // Step 1: Validate the yield data
        const validationData = await apiCallWithUI('/validation/validate_yield.php', {
            method: 'POST',
            body: JSON.stringify({
                plot_id,
                year: parseInt(year),
                season,
                yield_kg: parseFloat(yield_kg)
            })
        }, 'Validating...');

        // Step 2: Check validation results
        if (validationData.validation && !validationData.validation.is_valid) {
            const errors = validationData.validation.errors || [];
            const warnings = validationData.validation.warnings || [];

            // Build alert message HTML
            let message = '';

            if (errors.length > 0) {
                message += '<strong>Errors:</strong><br>';
                errors.forEach(e => {
                    message += `• ${escapeHTML(e.message)}<br>`;
                });
            }

            if (warnings.length > 0) {
                message += '<br><strong>Warnings:</strong><br>';
                warnings.forEach(w => {
                    message += `• ${escapeHTML(w.message)}<br>`;
                });
            }

            message += '<br>Do you want to force save this data? It will be flagged for review.';

            // Use UI Confirm for override
            UI.confirm.show({
                title: 'Validation Alerts',
                message: '', // We can't pass HTML to message easily in standard confirm, but let's try or assume text
                // Since UI.confirm uses textContent, we might need to modify UI utils or just send text
                // sending text version:
                message: "Data has validation issues. " + (errors.length ? "Errors found. " : "") + (warnings.length ? "Warnings found." : "") + " Save anyway?",
                confirmText: 'Force Save',
                confirmClass: 'btn-warning',
                onConfirm: executeSave
            });

        } else if (validationData.validation && validationData.validation.warnings && validationData.validation.warnings.length > 0) {
            // Warnings only
            UI.confirm.show({
                title: 'Validation Warnings',
                message: 'There are warnings for this data. Continue saving?',
                confirmText: 'Save',
                onConfirm: executeSave
            });
        } else {
            // No issues, save directly
            await executeSave();
        }

    } catch (error) {
        console.error('Validation Error:', error);
    }
}

// Edit Yield Modal
function editYield(plotId, year, season, currentKg, plotLot) {
    currentEditPlotId = plotId;

    document.getElementById('edit-plot-lot').textContent = plotLot;
    document.getElementById('edit-year').value = year;
    document.getElementById('edit-season').value = `Season ${escapeHTML(season)}`;
    document.getElementById('edit-yield-kg').value = currentKg || '';
    document.getElementById('edit-notes').value = '';

    document.getElementById('edit-yield-modal').classList.add('active');
}

function closeEditYieldModal() {
    document.getElementById('edit-yield-modal').classList.remove('active');
    currentEditPlotId = null;
}
// ========================================
// QUALITY DASHBOARD FUNCTIONS
// ========================================

async function loadQualityDashboard() {
    const container = document.getElementById('quality-dashboard-root');

    try {
        const year = new Date().getFullYear();
        const data = await apiCall(`/validation/get_quality_dashboard.php?year=${escapeHTML(year)}`);

        if (data.success) {
            qualityData = data.data;
            renderQualityDashboard();
        } else {
            container.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #dc2626;">
                    <p style="font-size: 1.25rem; font-weight: 600;">Error loading dashboard</p>
                    <p>${escapeHTML(data.error || 'Unknown error')}</p>
                </div>
            `;
        }
    } catch (error) {
        console.error('Error loading quality dashboard:', error);
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #dc2626;">
                <p style="font-size: 1.25rem; font-weight: 600;">Error loading dashboard</p>
                <p>${escapeHTML(error.message)}</p>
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
                <div style="font-size: 2rem; font-weight: 700; color: #1e40af;">${escapeHTML(overview.total_plots || 0)}</div>
                <div style="font-size: 0.75rem; color: #1e40af; margin-top: 4px;">${escapeHTML(overview.plots_with_data || 0)} with data</div>
            </div>
            
            <div class="quality-stat-card" style="background: linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%);">
                <div style="font-size: 0.875rem; color: #065f46; margin-bottom: 8px;">Valid Entries</div>
                <div style="font-size: 2rem; font-weight: 700; color: #065f46;">${escapeHTML(overview.valid_entries || 0)}</div>
                <div style="font-size: 0.75rem; color: #065f46; margin-top: 4px;">
                    ✓ ${overview.plots_with_data > 0 ? ((overview.valid_entries / overview.plots_with_data) * 100).toFixed(1) : 0}% valid
                </div>
            </div>
            
            <div class="quality-stat-card" style="background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);">
                <div style="font-size: 0.875rem; color: #92400e; margin-bottom: 8px;">Warnings</div>
                <div style="font-size: 2rem; font-weight: 700; color: #92400e;">${escapeHTML(overview.warnings || 0)}</div>
                <div style="font-size: 0.75rem; color: #92400e; margin-top: 4px;">⚠️ Needs review</div>
            </div>
            
            <div class="quality-stat-card" style="background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);">
                <div style="font-size: 0.875rem; color: #dc2626; margin-bottom: 8px;">Errors</div>
                <div style="font-size: 2rem; font-weight: 700; color: #dc2626;">${escapeHTML(overview.errors || 0)}</div>
                <div style="font-size: 0.75rem; color: #dc2626; margin-top: 4px;">❌ Action required</div>
            </div>
            
            <div class="quality-stat-card" style="background: linear-gradient(135deg, #e9d5ff 0%, #d8b4fe 100%);">
                <div style="font-size: 0.875rem; color: #7e22ce; margin-bottom: 8px;">Quality Score</div>
                <div style="font-size: 2rem; font-weight: 700; color: #7e22ce;">${escapeHTML(overview.quality_score || 0)}%</div>
                <div style="font-size: 0.75rem; color: #7e22ce; margin-top: 4px;">
                    ${overview.quality_score >= 90 ? 'Excellent' : overview.quality_score >= 75 ? 'Good' : 'Needs Improvement'}
                </div>
            </div>
            
            <div class="quality-stat-card" style="background: linear-gradient(135deg, #fed7aa 0%, #fdba74 100%);">
                <div style="font-size: 0.875rem; color: #9a3412; margin-bottom: 8px;">Completion Rate</div>
                <div style="font-size: 2rem; font-weight: 700; color: #9a3412;">${escapeHTML(overview.completion_rate || 0)}%</div>
                <div style="font-size: 0.75rem; color: #9a3412; margin-top: 4px;">
                    ${escapeHTML((overview.total_plots || 0) - (overview.plots_with_data || 0))} plots missing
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
                    <input type="number" value="${safeNumber(validationRules.minYield, 2000)}"
                           onchange="updateValidationRule('min_yield', this.value)">
                    <p>Plots below this will be flagged as errors</p>
                </div>
                
                <div class="rule-card">
                    <label>Maximum Yield (kg)</label>
                    <input type="number" value="${safeNumber(validationRules.maxYield, 12000)}"
                           onchange="updateValidationRule('max_yield', this.value)">
                    <p>Plots above this will be flagged as errors</p>
                </div>
                
                <div class="rule-card">
                    <label>Max Increase (%)</label>
                    <input type="number" value="${safeNumber(validationRules.maxIncrease, 100)}"
                           onchange="updateValidationRule('max_increase_percent', this.value)">
                    <p>Season-to-season increase threshold</p>
                </div>
                
                <div class="rule-card">
                    <label>Max Decrease (%)</label>
                    <input type="number" value="${safeNumber(validationRules.maxDecrease, 50)}"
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
                        <div class="alert-item alert-${escapeAttr(alert.severity || 'medium')}">
                            <div style="flex: 1;">
                                <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
                                    <strong style="font-size: 1rem;">${escapeHTML(alert.plot_lot || 'Unknown')}</strong>
                                    <span style="padding: 2px 8px; border-radius: 12px; font-size: 0.75rem; background: rgba(0,0,0,0.1);">
                                        ${escapeHTML((alert.severity || 'medium').toUpperCase())}
                                    </span>
                                    <span style="padding: 2px 8px; border-radius: 12px; font-size: 0.75rem; background: rgba(0,0,0,0.1);">
                                        ${escapeHTML((alert.alert_type || 'warning').toUpperCase())}
                                    </span>
                                </div>
                                
                                <div style="font-size: 0.875rem; margin-bottom: 4px;">
                                    <strong>Farmer:</strong> ${escapeHTML(alert.farmer_name || 'N/A')}
                                </div>
                                
                                <div style="font-size: 0.875rem; margin-bottom: 4px;">
                                    <strong>Location:</strong> ${escapeHTML(alert.region || 'N/A')} - ${escapeHTML(alert.location || 'N/A')}
                                </div>
                                
                                <div style="font-size: 0.875rem; margin-bottom: 4px;">
                                    <strong>Issue:</strong> ${escapeHTML(alert.issue || 'See details below')}
                                </div>
                                
                                ${alert.expected ? `
                                    <div style="font-size: 0.875rem; margin-bottom: 4px;">
                                        <strong>Value:</strong> ${escapeHTML(alert.yield_kg)} kg (Expected: ${escapeHTML(alert.expected)})
                                    </div>
                                ` : ''}
                                
                                ${alert.previous && alert.change ? `
                                    <div style="font-size: 0.875rem; margin-bottom: 4px;">
                                        <strong>Change:</strong> ${escapeHTML(alert.previous)} kg → ${escapeHTML(alert.yield_kg)} kg (${escapeHTML(alert.change)})
                                    </div>
                                ` : ''}
                                
                                <div style="font-size: 0.75rem; color: rgba(0,0,0,0.6); margin-top: 8px;">
                                    Season ${escapeHTML(alert.season || '?')} ${escapeHTML(alert.year || '?')} • ${escapeHTML(alert.created_at ? new Date(alert.created_at).toLocaleString() : 'Unknown date')}
                                </div>
                            </div>
                            
                            <div class="alert-actions">
                                <button onclick="resolveAlert(${escapeHTML(alert.id)})" 
                                        class="btn btn-sm btn-success" style="white-space: nowrap;">
                                    ✓ Valid
                                </button>
                                <button onclick="flagAlert(${escapeHTML(alert.id)})" 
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
                            ${regionalStats.map(region => {
                                const completionRate = Math.max(0, Math.min(100, safeNumber(region.completion_rate)));
                                const qualityScore = safeNumber(region.quality_score);
                                return `
                                <tr>
                                    <td><strong>${escapeHTML(region.region || 'Unknown')}</strong></td>
                                    <td style="text-align: center;">${safeNumber(region.total_plots)}</td>
                                    <td style="text-align: center;">
                                        <span class="badge badge-success">${safeNumber(region.valid_entries)}</span>
                                    </td>
                                    <td style="text-align: center;">
                                        <span class="badge badge-warning">${safeNumber(region.warnings)}</span>
                                    </td>
                                    <td style="text-align: center;">
                                        <span class="badge" style="background: #fee2e2; color: #dc2626;">${safeNumber(region.errors)}</span>
                                    </td>
                                    <td style="text-align: center;">${safeNumber(region.avg_yield)} kg</td>
                                    <td style="text-align: center;">
                                        <div style="display: flex; align-items: center; gap: 8px; justify-content: center;">
                                            <div style="width: 80px; height: 8px; background: #e5e7eb; border-radius: 4px; overflow: hidden;">
                                                <div style="height: 100%; background: #10b981; width: ${escapeHTML(completionRate)}%;"></div>
                                            </div>
                                            <span style="font-size: 0.875rem; font-weight: 600;">${escapeHTML(completionRate)}%</span>
                                        </div>
                                    </td>
                                    <td style="text-align: center;">
                                        <span style="font-size: 1.125rem; font-weight: 700; color: ${qualityScore >= 90 ? '#10b981' : qualityScore >= 75 ? '#f59e0b' : '#dc2626'};">
                                            ${escapeHTML(qualityScore)}%
                                        </span>
                                    </td>
                                </tr>
                            `}).join('')}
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
    UI.confirm.show({
        title: 'Resolve Alert',
        message: 'Are you sure you want to mark this alert as VALID/RESOLVED?',
        confirmText: 'Resolve',
        onConfirm: async () => {
            try {
                const data = await apiCallWithUI('/validation/manage_alerts.php', {
                    method: 'POST',
                    body: JSON.stringify({
                        action: 'resolve',
                        alert_id: alertId
                    })
                }, 'Resolving...');

                if (data.success) {
                    loadQualityDashboard();
                    if (typeof loadQuickStats === 'function') loadQuickStats();
                    UI.message.success('Resolved', 'Alert marked as resolved.');
                }
            } catch (error) {
                // Handled by apiCallWithUI
            }
        }
    });
}

async function flagAlert(alertId) {
    // UI Utilities doesn't have prompt yet, sticking to native for input then using API wrapper
    const note = prompt("Enter a note about why this is being flagged:");
    if (note === null) return;

    try {
        const data = await apiCallWithUI('/validation/manage_alerts.php', {
            method: 'POST',
            body: JSON.stringify({
                action: 'flag',
                alert_id: alertId,
                notes: note
            })
        }, 'Flagging...');

        if (data.success) {
            loadQualityDashboard();
            UI.message.success('Flagged', 'Alert has been flagged.');
        }
    } catch (error) {
        // Handled by apiCallWithUI
    }
}
// ========================================
// DATA LOADING
// ========================================

// Pagination State
let currentUsersPage = 1;
let currentPlotsPage = 1;
const itemsPerPage = 25;
let usersTotalCount = 0;
let plotsTotalCount = 0;

// Load Users Summary (for stats & dropdowns)
async function loadUsersSummary() {
    try {
        const data = await apiCall('/admin/get_users.php?summary_only=1');
        if (data.success) {
            allUsers = data.users;
            usersSummaryLoaded = true;
            updateStats();
            populateFarmerDropdown();
        }
    } catch (error) {
        console.error('Error loading users summary:', error);
    }
}

// Load Users Paginated
async function loadUsers(page = 1) {
    currentUsersPage = page;
    const search = document.getElementById('user-search')?.value || '';
    const role = document.getElementById('role-filter')?.value || '';
    renderTableSkeleton('users-table-body', 7);
    
    try {
        const data = await apiCall(`/admin/get_users.php?page=${page}&limit=${itemsPerPage}&search=${encodeURIComponent(search)}&role=${encodeURIComponent(role)}`);

        if (data.success) {
            usersTotalCount = data.totalCount || data.users.length;
            renderUsers(data.users);
            if (window.renderPagination) {
                renderPagination(usersTotalCount, currentUsersPage, itemsPerPage, 'users-pagination', 'changeUsersPage');
            }
        }
    } catch (error) {
        console.error('Error loading users:', error);
    }
}

function changeUsersPage(page) {
    loadUsers(page);
}

// Load Plots Summary (for stats, dropdowns & charts)
async function loadPlotsSummary() {
    try {
        const activeYear = document.getElementById('analytics-year')?.value || new Date().getFullYear();
        const data = await apiCall(`/plots/get_plots.php?summary_only=1&year=${encodeURIComponent(activeYear)}`);
        if (data.success) {
            allPlots = data.plots;
            plotsSummaryLoaded = true;
            updateStats();
            if (document.getElementById('content-analytics')?.classList.contains('active')) {
                renderAnalytics();
            }
            populateBulkPhotoPlots();
        }
    } catch (error) {
        console.error('Error loading plots summary:', error);
    }
}

// Load Plots
async function loadPlots(page = 1) {
    currentPlotsPage = page;
    const search = document.getElementById('plot-search')?.value || '';
    const region = document.getElementById('region-filter')?.value || '';
    const year = document.getElementById('year-filter')?.value || new Date().getFullYear();
    const showAll = document.getElementById('show-all-plots')?.checked ? 1 : 0;
    renderTableSkeleton('plots-table-body', 8);

    try {
        const data = await apiCall(`/plots/get_plots.php?page=${page}&limit=${itemsPerPage}&search=${encodeURIComponent(search)}&region=${encodeURIComponent(region)}&year=${encodeURIComponent(year)}&show_all=${escapeHTML(showAll)}`);

        if (data.success) {
            plotsTotalCount = data.totalCount || data.plots.length;
            renderPlots(data.plots);
            if (window.renderPagination) {
                renderPagination(plotsTotalCount, currentPlotsPage, itemsPerPage, 'plots-pagination', 'changePlotsPage');
            }
        }
    } catch (error) {
        console.error('Error loading plots:', error);
    }
}

function changePlotsPage(page) {
    loadPlots(page);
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
        const qualResponse = await apiCall(`/validation/get_quality_dashboard.php?year=${escapeHTML(year)}`);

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
    setStatValue('stat-users', usersSummaryLoaded, allUsers.length);
    setStatValue('stat-plots', plotsSummaryLoaded, allPlots.length);
    setStatValue('stat-managers', usersSummaryLoaded, allUsers.filter(u => u.role === 'region_manager').length);
    setStatValue('stat-farmers', usersSummaryLoaded, allUsers.filter(u => u.role === 'farmer').length);

    const quickPhotoEl = document.getElementById('quick-total-photos');
    if (quickPhotoEl) quickPhotoEl.textContent = allPhotos.length;
}

function setStatValue(id, loaded, value) {
    const el = document.getElementById(id);
    if (!el) return;

    if (loaded) {
        el.textContent = value;
    } else {
        el.innerHTML = '<span class="skeleton skeleton-stat"></span>';
    }
}

//View user details
function viewUserDetails(userId) {
    const user = allUsers.find(u => u.id == userId);
    if (!user) {
        UI.message.error('Error', 'User not found');
        return;
    }

    const roleDisplay = user.role.replace('_', ' ').toUpperCase();
    let message = [
        `Name: ${escapeHTML(user.name || '')}`,
        `Phone: ${escapeHTML(user.phone || '')}`,
        `Role: ${escapeHTML(roleDisplay)}`,
        `Region: ${escapeHTML(user.region || 'N/A')}`,
        `Location: ${escapeHTML(user.location || 'N/A')}`,
        `Joined: ${new Date(user.created_at).toLocaleDateString()}`
    ].join('\n');

    UI.message.info('User Details', message);
}
// Render Plots Table
function renderPlots(plotsToRender) {
    const tbody = document.getElementById('plots-table-body');
    const yearFilter = document.getElementById('year-filter');

    if (!tbody || !plotsToRender || !yearFilter) return;

    const year = yearFilter.value;

    if (plotsToRender.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center">No plots found</td></tr>';
        return;
    }

    tbody.innerHTML = plotsToRender.map(plot => {
        const s1Key = `season1_${escapeHTML(year)}`;
        const s2Key = `season2_${escapeHTML(year)}`;
        const s1 = plot[s1Key];
        const s2 = plot[s2Key];
        let change = '-';

        if (s1 && s2) {
            const diff = s2 - s1;
            const percent = ((diff / s1) * 100).toFixed(1);
            const badge = diff > 0 ? 'success' : 'warning';
            change = `<span class="badge badge-${escapeHTML(badge)}">${percent > 0 ? '+' : ''}${escapeHTML(percent)}%</span>`;
        }

        const regionDisplay = plot.region_name || plot.region || '-';
        const locationDisplay = plot.location_name || plot.location || '-';
        const safePlotLot = escapeJSString(plot.plot_lot || '');

        return `
            <tr>
                <td><strong>${escapeHTML(plot.plot_lot)}</strong></td>
                <td>${escapeHTML(plot.farmer_name || 'N/A')}</td>
                <td>${escapeHTML(regionDisplay)}</td>
                <td>${escapeHTML(locationDisplay)}</td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick='editYield(${plot.id}, ${escapeHTML(year)}, 1, ${escapeHTML(s1 || 0)}, "${escapeHTML(safePlotLot)}")'>
                        ${escapeHTML(s1 ? escapeHTML(s1) + ' kg' : 'Add')}
                    </button>
                </td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick='editYield(${plot.id}, ${escapeHTML(year)}, 2, ${escapeHTML(s2 || 0)}, "${escapeHTML(safePlotLot)}")'>
                        ${escapeHTML(s2 ? escapeHTML(s2) + ' kg' : 'Add')}
                    </button>
                </td>
                <td>${escapeHTML(change)}</td>
                <td>
                    <button class="btn btn-sm btn-danger" onclick='deletePlot(${Number(plot.id) || 0}, "${escapeHTML(safePlotLot)}")'>Delete</button>
                </td>
            </tr>
        `;
    }).join('');
}
// Filter functions
let userFilterTimeout;
function filterUsers() {
    clearTimeout(userFilterTimeout);
    userFilterTimeout = setTimeout(() => {
        loadUsers(1);
    }, 300);
}

let plotFilterTimeout;
function filterPlots() {
    clearTimeout(plotFilterTimeout);
    plotFilterTimeout = setTimeout(() => {
        loadPlots(1);
    }, 300);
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
            locationSelect.innerHTML += `<option value="${escapeAttr(loc)}">${escapeHTML(loc)}</option>`;
        });
    }
}

async function addUser() {
    // 1. Gather Form Data
    const formData = {
        name: document.getElementById('new-user-name').value.trim(),
        phone: document.getElementById('new-user-phone').value.trim(),
        password: document.getElementById('new-user-password').value,
        role: document.getElementById('new-user-role').value,
        location_id: document.getElementById('new-user-location').value
    };

    // 2. Validate (Using your new Validator pattern)
    // We construct the rules object dynamically based on the role
    const rules = {
        name: [v => Validator.required(v, 'Name')],
        phone: [
            v => Validator.required(v, 'Phone'),
            v => Validator.phone(v)
        ],
        password: [
            v => Validator.required(v, 'Password'),
            v => Validator.password(v)
        ]
    };

    // Add location validation only if not admin
    if (formData.role !== 'admin') {
        rules.location_id = [v => Validator.required(v, 'Location')];
    }

    const errors = Validator.validateForm(formData, rules);

    // If there are errors, show them and stop
    if (Validator.showErrors(errors)) {
        return;
    }

    // 3. Submit with Loading State
    // Find the button (assuming it's the active element or finding it by class)
    const submitBtn = document.querySelector('#add-user-modal .btn-success') || document.activeElement;

    try {
        // A. Turn on loading state
        UI.loading.button(submitBtn, true);

        // B. API Call
        const data = await apiCallWithUI('/admin/create_user.php', {
            method: 'POST',
            body: JSON.stringify(formData)
        }, 'Creating User...'); // Optional: override the full screen loader message

        // C. Success
        if (data.success) {
            closeAddUserModal();
            loadUsers();
            UI.message.success('Success', 'User created successfully!');
        }

    } catch (error) {
        // Error is handled by apiCallWithUI, but we catch here if we need specific logic
        console.error(error);
    } finally {
        // D. Turn off loading state (Always runs, even if error)
        UI.loading.button(submitBtn, false);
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
        select.innerHTML += `<option value="${escapeAttr(farmer.id)}">${escapeHTML(farmer.name)} (${escapeHTML(farmer.phone)})</option>`;
    });
}

function updatePlotLocationOptions() {
    const region = document.getElementById('new-plot-region').value;
    const locationSelect = document.getElementById('new-plot-location');

    locationSelect.innerHTML = '<option value="">Select Location</option>';

    if (region && regions[region]) {
        regions[region].forEach(loc => {
            locationSelect.innerHTML += `<option value="${escapeAttr(loc)}">${escapeHTML(loc)}</option>`;
        });
    }
}

// Add Plot Modal

async function addPlot() {
    const plot_lot = document.getElementById('new-plot-lot').value.trim();
    const farmer_id = document.getElementById('new-plot-farmer').value;
    const region_id = document.getElementById('new-plot-region').value;
    const location_id = document.getElementById('new-plot-location').value;

    if (!plot_lot || !farmer_id || !location_id) {
        UI.message.warning('Validation Error', 'Please fill in Lot, Farmer, and Location');
        return;
    }

    try {
        const data = await apiCallWithUI('/plots/create_plot.php', {
            method: 'POST',
            body: JSON.stringify({
                plot_lot: plot_lot,
                farmer_id: farmer_id,
                location_id: location_id,
                region: region_id
            })
        }, 'Creating Plot...');

        if (data.success) {
            closeAddPlotModal();
            analyticsSummaryCache = {};
            loadPlots();
            loadPlotsSummary();
            UI.message.success('Success', 'Plot created successfully!');
        }
    } catch (error) {
        // Handled by apiCallWithUI
    }
}

let allPhotos = [];

// Photo filter listeners (called after DOMContentLoaded in main init block)
function initPhotoListeners() {
    const photoRegionFilter = document.getElementById('photo-region-filter');
    const photoLocationFilter = document.getElementById('photo-location-filter');
    if (photoRegionFilter) photoRegionFilter.addEventListener('change', () => {
        updatePhotoLocationFilter();
        renderPhotosByRegion();
    });
    if (photoLocationFilter) photoLocationFilter.addEventListener('change', renderPhotosByRegion);
}

// Load Photos
async function loadPhotos(options = {}) {
    try {
        const data = await apiCallWithUI('/photos/get_photos.php', options);
        if (data.success) {
            allPhotos = data.photos;
            updateStats();
            renderPhotosByRegion();
        }
    } catch (error) {
        console.error('Error loading photos:', error);
    }
}

// renderUsers with Edit button support — accepts paginated array from loadUsers()
// This overrides the earlier definition to add the Edit button
function renderUsers(usersToRender) {
    const tbody = document.getElementById('users-table-body');
    if (!tbody || !usersToRender) return;

    if (usersToRender.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center">No users found</td></tr>';
        return;
    }

    tbody.innerHTML = usersToRender.map(user => {
        const roleClass = user.role === 'admin' ? 'admin' : user.role === 'region_manager' ? 'region' : 'farmer';
        const roleName = user.role.replace('_', ' ');

        // Show Edit button only for non-admin users
        const actionBtn = user.role === 'admin'
            ? '<span style="color: #999;">-</span>'
            : `<button class="btn btn-sm btn-secondary" onclick="openEditUserModal(${escapeHTML(user.id)})">Edit</button>`;

        return `
            <tr>
                <td>${escapeHTML(user.name)}</td>
                <td>${escapeHTML(user.phone)}</td>
                <td><span class="badge badge-${escapeHTML(roleClass)}">${escapeHTML(roleName)}</span></td>
                <td>${escapeHTML(user.region || '-')}</td>
                <td>${escapeHTML(user.location || '-')}</td>
                <td>${new Date(user.created_at).toLocaleDateString()}</td>
                <td>${escapeHTML(actionBtn)}</td>
            </tr>
        `;
    }).join('');
}

function openEditUserModal(userId) {
    const user = allUsers.find(u => u.id == userId);
    if (!user) {
        UI.message.error('Error', 'User not found');
        return;
    }

    populateLocationDropdowns();

    document.getElementById('edit-user-id').value = user.id;
    document.getElementById('edit-user-name').value = user.name;
    document.getElementById('edit-user-phone').value = user.phone;
    document.getElementById('edit-user-password').value = '';
    document.getElementById('edit-user-role').value = user.role;

    toggleEditUserRegionFields();

    if (user.location_id) {
        const location = locationHierarchy.locations.find(l => l.id == user.location_id);
        if (location) {
            const cooperation = locationHierarchy.cooperations.find(c => c.id == location.cooperation_id);
            if (cooperation) {
                const region = locationHierarchy.regions.find(r => r.id == cooperation.region_id);
                if (region) {
                    document.getElementById('edit-user-state').value = region.state_id;
                    updateEditUserRegions();
                    document.getElementById('edit-user-region').value = cooperation.region_id;
                    updateEditUserCooperations();
                    document.getElementById('edit-user-cooperation').value = location.cooperation_id;
                    updateEditUserLocations();
                    document.getElementById('edit-user-location').value = user.location_id;
                }
            }
        }
    }
    document.getElementById('edit-user-modal').classList.add('active');
}

function closeEditUserModal() { document.getElementById('edit-user-modal').classList.remove('active'); }

function toggleEditUserRegionFields() {
    const role = document.getElementById('edit-user-role').value;
    document.getElementById('edit-user-region-fields').style.display = role === 'admin' ? 'none' : 'block';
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
            regionSelect.innerHTML += `<option value="${escapeAttr(region.id)}">${escapeHTML(region.region_name)} (${escapeHTML(region.authority)})</option>`;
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
            regionSelect.innerHTML += `<option value="${escapeAttr(region.id)}">${escapeHTML(region.region_name)} (${escapeHTML(region.authority)})</option>`;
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
            locationSelect.innerHTML += `<option value="${escapeAttr(loc.id)}">${escapeHTML(loc.location_name)}</option>`;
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
            coopSelect.innerHTML += `<option value="${escapeAttr(coop.id)}">${escapeHTML(coop.cooperation_name)}</option>`;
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
            locationSelect.innerHTML += `<option value="${escapeAttr(loc.id)}">${escapeHTML(loc.location_name)}</option>`;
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
            locationSelect.innerHTML += `<option value="${escapeAttr(loc.id)}">${escapeHTML(loc.location_name)}</option>`;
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
    // 1. Gather Form Data
    const formData = {
        user_id: document.getElementById('edit-user-id').value,
        name: document.getElementById('edit-user-name').value.trim(),
        phone: document.getElementById('edit-user-phone').value.trim(),
        password: document.getElementById('edit-user-password').value,
        role: document.getElementById('edit-user-role').value,
        location_id: document.getElementById('edit-user-location').value
    };

    // 2. Validate
    const rules = {
        name: [v => Validator.required(v, 'Name')],
        phone: [
            v => Validator.required(v, 'Phone'),
            v => Validator.phone(v)
        ]
    };

    // Password is optional during update, but if provided, must be valid
    if (formData.password) {
        rules.password = [v => Validator.password(v)];
    }

    if (formData.role !== 'admin') {
        rules.location_id = [v => Validator.required(v, 'Location')];
    }

    const errors = Validator.validateForm(formData, rules);
    if (Validator.showErrors(errors)) return;

    // 3. Submit with Loading State
    const submitBtn = document.querySelector('#edit-user-modal .btn-success') || document.activeElement;

    try {
        UI.loading.button(submitBtn, true);

        const data = await apiCallWithUI('/admin/update_user.php', {
            method: 'POST',
            body: JSON.stringify(formData)
        }, 'Updating User...');

        if (data.success) {
            closeEditUserModal();
            loadUsers();
            UI.message.success('Success', 'User updated successfully!');
        }

    } catch (error) {
        console.error(error);
    } finally {
        UI.loading.button(submitBtn, false);
    }
}

function deletePlot(plotId, plotLot) {
    deleteWithConfirmation('plot', plotLot, plotId, () => {
        loadPlots();
        loadQuickStats();
    });
}

function deleteUser() {
    const userId = document.getElementById('edit-user-id').value;
    const user = allUsers.find(u => u.id == userId);

    if (!user) {
        UI.message.error('Error', 'User not found');
        return;
    }

    closeEditUserModal();
    deleteWithConfirmation('user', user.name, userId, () => {
        loadUsers();
        loadPlots();
        loadQuickStats();
    });
}

// Photo Gallery Functions
function updatePhotoLocationFilter() {
    const region = document.getElementById('photo-region-filter').value;
    const locationSelect = document.getElementById('photo-location-filter');

    locationSelect.innerHTML = '<option value="">All Locations</option>';

    if (region && regions[region]) {
        regions[region].forEach(loc => {
            locationSelect.innerHTML += `<option value="${escapeAttr(loc)}">${escapeHTML(loc)}</option>`;
        });
    }
}

// Replace the renderPhotosByRegion function in admin.js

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
        grouped[plot.region][plot.location].push({ ...photo, plot });
    });

    // Render
    let html = '';

    Object.keys(grouped).sort().forEach(region => {
        html += `<div style="margin-bottom: 30px;">`;
        html += `<h3 style="color: #10b981; margin-bottom: 15px;">📍 ${escapeHTML(region)}</h3>`;

        Object.keys(grouped[region]).sort().forEach(location => {
            const photos = grouped[region][location];

            html += `<div style="margin-bottom: 25px; padding-left: 20px;">`;
            html += `<h4 style="color: #6b7280; margin-bottom: 10px;">📌 ${escapeHTML(location)} (${photos.length} photos)</h4>`;
            html += `<div class="photo-grid">`;

            photos.forEach(photo => {
                const date = new Date(photo.uploaded_at).toLocaleDateString();
                const time = new Date(photo.uploaded_at).toLocaleTimeString();

                // Convert latitude and longitude to numbers, handle null/undefined
                const lat = photo.latitude ? parseFloat(photo.latitude) : null;
                const lon = photo.longitude ? parseFloat(photo.longitude) : null;

                // Escape single quotes in data for onclick
                const safeFilepath = safeImageUrl(photo.filepath);
                const safePlotLot = escapeJSString(photo.plot.plot_lot || '');
                const safeFarmerName = escapeJSString(photo.plot.farmer_name || '');

                // Changed onclick to call openPhotoPopup instead of window.open
                html += `
                    <div class="photo-item">
                        <img src="${escapeHTML(safeFilepath)}" alt="Plot ${escapeAttr(photo.plot.plot_lot)}" onclick="openPhotoPopup('${escapeJSString(safeFilepath)}', '${escapeHTML(safePlotLot)}', '${escapeHTML(safeFarmerName)}', '${escapeHTML(date)}', '${escapeHTML(time)}', ${escapeHTML(lat)}, ${escapeHTML(lon)})" style="cursor: pointer;">
                        <div class="photo-info">
                            <strong>${escapeHTML(photo.plot.plot_lot)}</strong><br>
                            ${escapeHTML(photo.plot.farmer_name)}<br>
                            ${escapeHTML(date)} ${escapeHTML(time)}<br>
                            ${lat && lon ?
                        `📍 ${lat.toFixed(4)}, ${lon.toFixed(4)}` :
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

// Add new functions for photo popup
function openPhotoPopup(filepath, plotLot, farmerName, date, time, lat, lon) {
    const modal = document.getElementById('photo-popup-modal');
    const img = document.getElementById('photo-popup-img');
    const info = document.getElementById('photo-popup-info');

    img.src = safeImageUrl(filepath);

    const gpsInfo = (lat && lon)
        ? `<p><strong>GPS:</strong> ${parseFloat(lat).toFixed(6)}, ${parseFloat(lon).toFixed(6)}</p>`
        : '<p><strong>GPS:</strong> No location data</p>';

    info.innerHTML = `
        <p><strong>Plot:</strong> ${escapeHTML(plotLot)}</p>
        <p><strong>Farmer:</strong> ${escapeHTML(farmerName)}</p>
        <p><strong>Date:</strong> ${escapeHTML(date)} at ${escapeHTML(time)}</p>
        ${escapeHTML(gpsInfo)}
    `;

    modal.classList.add('active');
}

function closePhotoPopup() {
    const modal = document.getElementById('photo-popup-modal');
    modal.classList.remove('active');
}

// Close popup when clicking outside the image
window.addEventListener('click', function (event) {
    const modal = document.getElementById('photo-popup-modal');
    if (event.target === modal) {
        closePhotoPopup();
    }
});

// Close popup with Escape key
window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
        closePhotoPopup();
    }
});

// (Old unpaginated loadPlots removed — paginated version is at the top of the DATA LOADING section)

// Analytics Functions
async function renderAnalytics() {
    const year = document.getElementById('analytics-year')?.value || new Date().getFullYear();
    const summary = await getAnalyticsSummary(year);

    renderYieldTrendsChart(summary);
    renderRegionPerformanceChart(summary);
    renderImprovementChart(summary);
    renderTopPlotsTable(summary);
}

async function getAnalyticsSummary(year) {
    if (analyticsSummaryCache[year]) {
        return analyticsSummaryCache[year];
    }

    try {
        const data = await apiCall(`/analytics/get_summary.php?year=${encodeURIComponent(year)}`);
        if (data.success) {
            analyticsSummaryCache[year] = data;
            if (typeof data.total_plots === 'number') {
                setStatValue('stat-plots', true, data.total_plots);
            }
            return data;
        }
    } catch (error) {
        console.error('Error loading analytics summary:', error);
    }

    return { success: false, year, total_plots: 0, regional: [], top_plots: [] };
}

function groupRegionalSummary(summary) {
    const regionData = {};

    (summary.regional || []).forEach(row => {
        const region = row.region || row.authority || 'Unknown';
        if (!regionData[region]) {
            regionData[region] = {
                season1Avg: 0,
                season2Avg: 0,
                season1Total: 0,
                season2Total: 0,
                season1Count: 0,
                season2Count: 0
            };
        }

        if (String(row.season) === '1') {
            regionData[region].season1Avg = Number(row.avg_yield) || 0;
            regionData[region].season1Total = Number(row.total_yield) || 0;
            regionData[region].season1Count = Number(row.plot_count) || 0;
        } else if (String(row.season) === '2') {
            regionData[region].season2Avg = Number(row.avg_yield) || 0;
            regionData[region].season2Total = Number(row.total_yield) || 0;
            regionData[region].season2Count = Number(row.plot_count) || 0;
        }
    });

    return regionData;
}

function renderYieldTrendsChart(summary) {
    const ctx = document.getElementById('yieldTrendsChart');
    if (!ctx) return;

    const regionData = groupRegionalSummary(summary);
    const regions = Object.keys(regionData);
    const season1Avg = regions.map(region => regionData[region].season1Avg);
    const season2Avg = regions.map(region => regionData[region].season2Avg);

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
                        label: function (context) {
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

function renderRegionPerformanceChart(summary) {
    const ctx = document.getElementById('regionPerformanceChart');
    if (!ctx) return;

    const regionData = groupRegionalSummary(summary);
    const regions = Object.keys(regionData);
    const averages = regions.map(region => {
        const data = regionData[region];
        const totalYield = data.season1Total + data.season2Total;
        const plotCount = Math.max(data.season1Count, data.season2Count);
        return plotCount > 0 ? totalYield / plotCount : 0;
    });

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
                        label: function (context) {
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

function renderImprovementChart(summary) {
    const ctx = document.getElementById('improvementChart');
    if (!ctx) return;

    const regionData = groupRegionalSummary(summary);
    const regions = Object.keys(regionData).filter(region => regionData[region].season1Avg > 0 && regionData[region].season2Avg > 0);
    const avgImprovements = regions.map(region => {
        const data = regionData[region];
        return ((data.season2Avg - data.season1Avg) / data.season1Avg) * 100;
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
                        label: function (context) {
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
                        color: function (context) {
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

function renderTopPlotsTable(summary) {
    const tbody = document.getElementById('top-plots-table');
    if (!tbody) return;

    const plotsWithImprovement = summary.top_plots || [];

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
                <td><strong>${escapeHTML(medal)} ${index + 1}</strong></td>
                <td><strong>${escapeHTML(plot.plot_lot)}</strong></td>
                <td>${escapeHTML(plot.farmer_name || 'N/A')}</td>
                <td>${escapeHTML(regionDisplay)}</td>
                <td>${escapeHTML(locationDisplay)}</td>
                <td>${escapeHTML(plot.season1)} kg</td>
                <td>${escapeHTML(plot.season2)} kg</td>
                <td><span class="badge badge-${escapeHTML(badgeClass)}">+${plot.improvement.toFixed(1)}%</span></td>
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
        const key = `${escapeHTML(photo.latitude)},${escapeHTML(photo.longitude)}`;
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
                background: ${escapeHTML(markerColor)};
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
                <h4 style="margin: 0 0 10px 0; color: #374151;">${escapeHTML(plot.plot_lot)}</h4>
                <p style="margin: 5px 0; color: #6b7280;"><strong>Farmer:</strong> ${escapeHTML(plot.farmer_name)}</p>
                <p style="margin: 5px 0; color: #6b7280;"><strong>Photos here:</strong> ${photos.length}</p>
                
                <button onclick="viewPlotPhotos(${plot.id}, ${escapeHTML(lat)}, ${escapeHTML(lng)})" style="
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
            <h3 style="color: #10b981; margin-bottom: 5px;">${escapeHTML(plot.plot_lot)}</h3>
            ${targetLat ? `<p style="color: #6b7280; font-size: 0.9rem; margin-bottom: 15px;">📍 Exact Location: ${targetLat}, ${escapeHTML(targetLng)}</p>` : ''}
            
            <p style="margin-bottom: 15px; color: #6b7280;">
                <strong>Farmer:</strong> ${escapeHTML(plot.farmer_name)}<br>
                <strong>Location:</strong> ${escapeHTML(plot.region)} - ${escapeHTML(plot.location)}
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
                <img src="${safeImageUrl(photo.filepath)}"
                     style="width: 100%; height: 150px; object-fit: cover; border-radius: 8px; cursor: pointer;"
                     onclick="window.open('${escapeJSString(safeImageUrl(photo.filepath))}', '_blank')">
                <div style="margin-top: 5px; font-size: 0.75rem; color: #6b7280;">
                    ${escapeHTML(date)}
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
        select.innerHTML += `<option value="${escapeAttr(plot.id)}">${escapeHTML(plot.plot_lot)} - ${escapeHTML(plot.farmer_name)}</option>`;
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
            select.innerHTML += `<option value="${escapeAttr(s.id)}">${escapeHTML(s.state_code)} - ${escapeHTML(s.state_name)}</option>`;
        });
    });
}

async function loadRegions(stateId, targetId) {
    const res = await fetch(`/api/regions?state_id=${stateId}`);
    const data = await res.json();
    const select = document.getElementById(targetId);

    select.innerHTML = '<option value="">Select Region</option>';
    data.forEach(r => {
        select.innerHTML += `<option value="${escapeAttr(r.id)}">
            ${escapeHTML(r.region_code)} - ${escapeHTML(r.region_name)} (${escapeHTML(r.authority)})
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
        select.innerHTML += `<option value="${escapeAttr(c.id)}">
            ${escapeHTML(c.cooperation_code)} - ${escapeHTML(c.cooperation_name)}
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
            <td>${escapeHTML(l.state_name)}</td>
            <td>${escapeHTML(l.authority)}</td>
            <td>${escapeHTML(l.region_name)}</td>
            <td>${escapeHTML(l.cooperation_name)}</td>
            <td>${escapeHTML(l.location_name)}</td>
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
                        🏛️ ${escapeHTML(state.state_name)} (${escapeHTML(state.state_code)})
                    </h4>
                    <button class="btn btn-sm btn-secondary" onclick='editState(${escapeAttr(JSON.stringify(state))})'>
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
                            <strong style="color: #10b981;">📍 ${escapeHTML(region.region_name)}</strong>
                            <span style="color: #6b7280; font-size: 0.875rem;">(${escapeHTML(region.authority)})</span>
                        </div>
                        <button class="btn btn-sm btn-secondary" onclick='editRegion(${escapeAttr(JSON.stringify(region))})'>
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
                                <strong style="color: #f59e0b;">🏢 ${escapeHTML(coop.cooperation_name)}</strong>
                                <button class="btn btn-sm btn-secondary" onclick='editCooperation(${escapeAttr(JSON.stringify(coop))})'>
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
                                    <span style="font-size: 0.875rem;">📌 ${escapeHTML(loc.location_name)}</span>
                                    <button class="btn btn-sm btn-secondary" onclick='editLocationItem(${escapeAttr(JSON.stringify(loc))})' style="font-size: 0.75rem; padding: 4px 8px;">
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
                select.innerHTML += `<option value="${escapeAttr(state.id)}">${escapeHTML(state.state_name)}</option>`;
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
            regionSelect.innerHTML += `<option value="${escapeAttr(region.id)}">${escapeHTML(region.region_name)} (${escapeHTML(region.authority)})</option>`;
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
            regionSelect.innerHTML += `<option value="${escapeAttr(region.id)}">${escapeHTML(region.region_name)}</option>`;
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
            coopSelect.innerHTML += `<option value="${escapeAttr(coop.id)}">${escapeHTML(coop.cooperation_name)}</option>`;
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
            regionSelect.innerHTML += `<option value="${escapeAttr(region.id)}">${escapeHTML(region.region_name)} (${escapeHTML(region.authority)})</option>`;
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
            coopSelect.innerHTML += `<option value="${escapeAttr(coop.id)}">${escapeHTML(coop.cooperation_name)}</option>`;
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
            locSelect.innerHTML += `<option value="${escapeAttr(loc.id)}">${escapeHTML(loc.location_name)}</option>`;
        });
    }
}
// ========================================
// EDIT LOCATION HIERARCHY
// ========================================

// Edit State
function editState(state) {
    document.getElementById('edit-state-id').value = state.id;
    document.getElementById('edit-state-code').value = state.state_code;
    document.getElementById('edit-state-name').value = state.state_name;
    document.getElementById('edit-state-modal').classList.add('active');
}
function closeEditStateModal() { document.getElementById('edit-state-modal').classList.remove('active'); }

async function updateState() {
    const id = document.getElementById('edit-state-id').value;
    const code = document.getElementById('edit-state-code').value.trim();
    const name = document.getElementById('edit-state-name').value.trim();

    try {
        const data = await apiCallWithUI('/locations/update_state.php', {
            method: 'POST',
            body: JSON.stringify({ id, state_code: code, state_name: name })
        }, 'Updating State...');

        if (data.success) {
            closeEditStateModal();
            loadLocationHierarchy();
            UI.message.success('Success', 'State updated!');
        }
    } catch (error) { }
}

async function deleteState() {
    const id = document.getElementById('edit-state-id').value;
    const name = document.getElementById('edit-state-name').value;

    closeEditStateModal();
    deleteWithConfirmation('state', name, id, () => {
        loadLocationHierarchy();
    });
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

    closeEditRegionModal();
    deleteWithConfirmation('region', name, id, () => {
        loadLocationHierarchy();
    });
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
        regionSelect.innerHTML += `<option value="${escapeAttr(r.id)}">${escapeHTML(r.region_name)} (${escapeHTML(r.authority)})</option>`;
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
            regionSelect.innerHTML += `<option value="${escapeAttr(region.id)}">${escapeHTML(region.region_name)} (${escapeHTML(region.authority)})</option>`;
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
    closeEditCooperationModal();
    deleteWithConfirmation('cooperation', name, id, () => loadLocationHierarchy());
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
        regionSelect.innerHTML += `<option value="${escapeAttr(r.id)}">${escapeHTML(r.region_name)}</option>`;
    });
    regionSelect.value = coop.region_id;

    // Manually populate cooperations for this region
    const coopSelect = document.getElementById('edit-loc-cooperation');
    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    const regionCoops = locationHierarchy.cooperations.filter(c => c.region_id == coop.region_id);
    regionCoops.forEach(c => {
        coopSelect.innerHTML += `<option value="${escapeAttr(c.id)}">${escapeHTML(c.cooperation_name)}</option>`;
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
            regionSelect.innerHTML += `<option value="${escapeAttr(region.id)}">${escapeHTML(region.region_name)}</option>`;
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
            coopSelect.innerHTML += `<option value="${escapeAttr(coop.id)}">${escapeHTML(coop.cooperation_name)}</option>`;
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
    const name = document.getElementById('edit-loc-name').value;
    closeEditLocationModal();
    deleteWithConfirmation('location', name, id, () => loadLocationHierarchy());
}


// ========================================
// PLANT HEALTH ANALYSIS FUNCTIONS
// ========================================

// Load Health Analyses
async function loadHealthAnalyses() {
    try {
        const data = await apiCallWithUI('/plant_health/get_analyses.php', { showLoading: false });
        if (data.success) {
            allHealthAnalyses = data.analyses || [];
            updateHealthStats();
            renderHealthAnalyses();
        }
    } catch (error) {
        console.error('Error loading health analyses:', error);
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
            <div style="padding: 15px; margin-bottom: 15px; background: white; border-radius: 8px; border-left: 4px solid ${escapeHTML(healthColor)}; cursor: pointer; transition: all 0.3s; box-shadow: 0 2px 4px rgba(0,0,0,0.1);" onclick="viewHealthAnalysis(${analysis.id})">
                <div style="display: flex; gap: 15px;">
                    <img src="${safeImageUrl(analysis.image_path)}" style="width: 120px; height: 120px; object-fit: cover; border-radius: 8px;" onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'120\' height=\'120\'%3E%3Crect fill=\'%23ddd\' width=\'120\' height=\'120\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' dominant-baseline=\'middle\' text-anchor=\'middle\' fill=\'%23999\'%3ENo Image%3C/text%3E%3C/svg%3E'">
                    <div style="flex: 1;">
                        <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 10px;">
                            <div>
                                <strong style="font-size: 1.1rem; color: #374151;">Plot: ${escapeHTML(analysis.plot_lot || 'Unknown')}</strong>
                                <div style="font-size: 0.875rem; color: #6b7280; margin-top: 5px;">
                                    <strong>Farmer:</strong> ${escapeHTML(analysis.farmer_name || 'Unknown')} ${escapeHTML(analysis.farmer_phone ? '(' + escapeHTML(analysis.farmer_phone) + ')' : '')}<br>
                                    <strong>Location:</strong> ${escapeHTML(analysis.region || 'Unknown')} - ${escapeHTML(analysis.location || 'Unknown')}
                                </div>
                            </div>
                            <span style="padding: 4px 12px; background: ${escapeHTML(urgencyColor)}15; color: ${escapeHTML(urgencyColor)}; border-radius: 12px; font-size: 0.75rem; font-weight: 600;">
                                ${escapeHTML(analysis.urgency_level || 'Unknown')} Urgency
                            </span>
                        </div>
                        <div style="display: flex; gap: 10px; margin-top: 10px; margin-bottom: 10px;">
                            <span style="padding: 6px 12px; background: ${escapeHTML(healthColor)}15; color: ${escapeHTML(healthColor)}; border-radius: 8px; font-size: 0.875rem; font-weight: 600;">
                                ${escapeHTML(analysis.health_status || 'Unknown')}
                            </span>
                        </div>
                        <div style="font-size: 0.875rem; color: #6b7280;">
                            📅 ${escapeHTML(date)} ${escapeHTML(time)}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// View Health Analysis Detail
function viewHealthAnalysis(analysisId) {

    // Convert to number to handle type mismatch
    const numericId = parseInt(analysisId);

    // Try both strict and loose comparison
    const analysis = allHealthAnalyses.find(a => a.id == numericId || a.id === numericId || a.id == analysisId);

    if (!analysis) {
        UI.message.error('Error', 'Analysis not found');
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
                        <h3 style="margin: 0; color: #374151;">Plot: ${escapeHTML(analysis.plot_lot || 'Unknown')}</h3>
                        <p style="margin: 5px 0; color: #6b7280;">
                            <strong>Farmer:</strong> ${escapeHTML(analysis.farmer_name || 'Unknown')} ${escapeHTML(analysis.farmer_phone ? '(' + escapeHTML(analysis.farmer_phone) + ')' : '')}<br>
                            <strong>Location:</strong> ${escapeHTML(analysis.region || 'Unknown')} - ${escapeHTML(analysis.location || 'Unknown')}
                        </p>
                    </div>
                </div>
                <p style="margin: 0; color: #6b7280; font-size: 0.875rem;">📅 Analyzed: ${escapeHTML(date)} ${escapeHTML(time)}</p>
            </div>
            
            <!-- Status Cards -->
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px;">
                <div style="padding: 20px; background: ${escapeHTML(healthColor)}15; border-radius: 8px; border-left: 4px solid ${escapeHTML(healthColor)};">
                    <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 5px;">Health Status</div>
                    <div style="font-size: 1.5rem; font-weight: 700; color: ${escapeHTML(healthColor)};">${escapeHTML(analysis.health_status || 'Unknown')}</div>
                </div>
                <div style="padding: 20px; background: ${escapeHTML(urgencyColor)}15; border-radius: 8px; border-left: 4px solid ${escapeHTML(urgencyColor)};">
                    <div style="font-size: 0.875rem; color: #6b7280; margin-bottom: 5px;">Urgency Level</div>
                    <div style="font-size: 1.5rem; font-weight: 700; color: ${escapeHTML(urgencyColor)};">${escapeHTML(analysis.urgency_level || 'Unknown')}</div>
                </div>
            </div>
            
            <!-- Image -->
            <div style="margin-bottom: 20px; text-align: center;">
                <img src="${safeImageUrl(analysis.image_path)}" style="max-width: 100%; max-height: 500px; object-fit: contain; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';">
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
    text = escapeHTML(text);

    // Convert markdown-style formatting
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong style="color: #374151;">$1</strong>');
    text = text.replace(/^(#+)\s+(.+)$/gm, (match, hashes, content) => {
        const level = Math.min(hashes.length, 4);
        return `<h${escapeHTML(level + 3)} style="color: #10b981; margin-top: 20px; margin-bottom: 10px; font-weight: 600;">${escapeHTML(content)}</h${escapeHTML(level + 3)}>`;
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
        <img src="${safeImageUrl(url)}" style="width:100%; height:auto;">
    `; // [cite: 19]
    modal.style.display = 'block';
}

function openAdminAnalysisModal(item) {
    const modal = document.getElementById('health-analysis-modal');
    const content = document.getElementById('health-analysis-content'); // [cite: 20]

    content.innerHTML = `
        <div class="row">
            <div class="col-md-4">
                <img src="${safeImageUrl(item.image_path)}" class="img-fluid rounded mb-3">
                <ul class="list-group">
                    <li class="list-group-item"><strong>Farmer:</strong> ${escapeHTML(item.farmer_name)}</li>
                    <li class="list-group-item"><strong>Contact:</strong> ${escapeHTML(item.farmer_phone)}</li>
                    <li class="list-group-item"><strong>Location:</strong> ${escapeHTML(item.location)}</li>
                </ul>
            </div>
            <div class="col-md-8">
                <h4>AI Analysis Report</h4>
                <div class="analysis-text p-3 bg-light rounded">
                    ${formatHealthAnalysisText(item.analysis_result)}
                </div>
            </div>
        </div>
    `;
    modal.style.display = 'block';
}

// Load Activity Logs with Filters
async function loadActivityLogs() {
    console.log('Loading activity logs...');
    const tbody = document.getElementById('audit-logs-table');
    renderTableSkeleton('audit-logs-table', 8);

    try {
        // Build query parameters from filters
        const params = new URLSearchParams();
        params.append('limit', logsPerPage);
        params.append('offset', currentLogPage * logsPerPage);

        // Get filter values
        const activityType = document.getElementById('log-activity-type-filter')?.value || '';
        const userId = document.getElementById('log-user-filter')?.value || '';
        const dateFrom = document.getElementById('log-date-from')?.value || '';
        const dateTo = document.getElementById('log-date-to')?.value || '';

        // Add filters to params if they have values
        if (activityType) params.append('activity_type', activityType);
        if (userId) params.append('user_id', userId);
        if (dateFrom) params.append('date_from', dateFrom);
        if (dateTo) params.append('date_to', dateTo);

        console.log('Fetching logs with params:', params.toString());

        // Fetch logs with filters
        const data = await apiCall(`/logs/get_logs.php?${escapeHTML(params.toString())}`);

        if (data.success) {
            allActivityLogs = data.logs || [];
            totalLogs = data.total || allActivityLogs.length;

            console.log('Loaded logs:', allActivityLogs.length, 'Total:', totalLogs);

            renderActivityLogs();
            updateLogStatistics();
            updateLogPagination();

        } else {
            if (tbody) tbody.innerHTML = `<tr><td colspan="8" class="text-center text-danger">${escapeHTML(data.error || 'Failed to load')}</td></tr>`;
            console.error('API returned error:', data.error);
        }
    } catch (error) {
        console.error('Error loading logs:', error);
        if (tbody) tbody.innerHTML = `<tr><td colspan="8" class="text-center text-danger">System Error: ${escapeHTML(error.message)}</td></tr>`;
    }
}

// Apply Log Filters (called by filter buttons)
function applyLogFilters() {
    console.log('Applying filters...');
    currentLogPage = 0; // Reset to first page
    loadActivityLogs();
}

// Clear Log Filters
function clearLogFilters() {
    console.log('Clearing filters...');

    // Clear all filter inputs
    const activityFilter = document.getElementById('log-activity-type-filter');
    const userFilter = document.getElementById('log-user-filter');
    const dateFrom = document.getElementById('log-date-from');
    const dateTo = document.getElementById('log-date-to');

    if (activityFilter) activityFilter.value = '';
    if (userFilter) userFilter.value = '';
    if (dateFrom) dateFrom.value = '';
    if (dateTo) dateTo.value = '';

    // Reset and reload
    currentLogPage = 0;
    loadActivityLogs();
}

// Refresh Logs
function refreshLogs() {
    console.log('Refreshing logs...');
    loadActivityLogs();
}

// Pagination Functions
function previousLogPage() {
    if (currentLogPage > 0) {
        currentLogPage--;
        console.log('Going to page:', currentLogPage);
        loadActivityLogs();
    }
}

function nextLogPage() {
    const maxPage = Math.ceil(totalLogs / logsPerPage) - 1;
    if (currentLogPage < maxPage) {
        currentLogPage++;
        console.log('Going to page:', currentLogPage);
        loadActivityLogs();
    }
}

// Update Pagination Display
function updateLogPagination() {
    const showingFrom = totalLogs > 0 ? (currentLogPage * logsPerPage + 1) : 0;
    const showingTo = Math.min((currentLogPage + 1) * logsPerPage, totalLogs);

    const fromEl = document.getElementById('log-showing-from');
    const toEl = document.getElementById('log-showing-to');
    const totalEl = document.getElementById('log-total-count');
    const prevBtn = document.getElementById('log-prev-btn');
    const nextBtn = document.getElementById('log-next-btn');

    if (fromEl) fromEl.textContent = showingFrom;
    if (toEl) toEl.textContent = showingTo;
    if (totalEl) totalEl.textContent = totalLogs;

    // Enable/disable pagination buttons
    if (prevBtn) prevBtn.disabled = currentLogPage === 0;
    if (nextBtn) nextBtn.disabled = showingTo >= totalLogs;

    console.log(`Showing ${showingFrom}-${showingTo} of ${totalLogs}`);
}

// Render Activity Logs Table
// Find the "renderActivityLogs" function and replace it with this fixed version:

function renderActivityLogs() {
    const tbody = document.getElementById('audit-logs-table');

    if (!tbody) {
        console.error('audit-logs-table element not found!');
        return;
    }

    if (allActivityLogs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="text-center" style="padding: 20px;">No activity logs found</td></tr>`;
        return;
    }

    tbody.innerHTML = allActivityLogs.map(log => {
        // 1. Format Timestamp
        const date = new Date(log.created_at);
        const timeString = date.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });

        // 2. Extract Data safely
        const userName = log.user_name || 'Unknown';
        const userRole = (log.user_role || 'unknown').replace('_', ' ');
        const action = log.activity_type || log.action_type || 'UNKNOWN';
        const description = log.description || '-';
        const ipAddress = log.ip_address || '-';

        // 3. Extract Region/Location from the "new_values" (JSON data)
        let regionDisplay = '-';
        if (log.new_values) {
            // Check for region name or location name in the extra data
            if (log.new_values.region_name) regionDisplay = log.new_values.region_name;
            else if (log.new_values.location_name) regionDisplay = log.new_values.location_name;
        }

        // 4. Badge Colors
        let roleBadge = userRole === 'admin' ? 'bg-danger' : userRole === 'region manager' ? 'bg-primary' : 'bg-success';
        let actionColor = action.includes('delete') ? '#ef4444' : action.includes('update') ? '#f59e0b' : '#10b981';

        // 5. Return Corrected HTML Row (8 Columns to match Header)
        return `
            <tr>
                <td style="white-space:nowrap;">${escapeHTML(timeString)}</td>
                <td><strong>${escapeHTML(userName)}</strong></td>
                <td><span class="badge ${escapeHTML(roleBadge)}">${escapeHTML(userRole.toUpperCase())}</span></td>
                <td><span style="color:${escapeHTML(actionColor)}; font-weight:bold;">${escapeHTML(action.toUpperCase())}</span></td>
                <td>${escapeHTML(description)}</td>
                <td>${escapeHTML(regionDisplay)}</td>  <td>${escapeHTML(ipAddress)}</td>
<td>
    <button class="btn btn-sm btn-secondary" onclick="viewLogDetails(${log.id})">View</button>
</td>
            </tr>
        `;
    }).join('');
}


function viewActivityDetails(activity) {
    console.log('Activity data:', activity); // Debug log

    // FIXED: Changed to match your HTML modal ID
    const modal = document.getElementById('log-detail-modal');
    const content = document.getElementById('log-detail-content');

    if (!modal || !content) {
        console.error('Modal elements not found!');
        return;
    }

    if (!activity) {
        content.innerHTML = '<p style="color: #ef4444;">Activity data not found</p>';
        modal.classList.add('active');
        return;
    }

    // Format the timestamp
    let formattedTime = 'Invalid Date';
    if (activity.timestamp || activity.created_at) {
        const date = new Date(activity.timestamp || activity.created_at);
        if (!isNaN(date.getTime())) {
            formattedTime = date.toLocaleString('en-GB', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            });
        }
    }

    // Get user info
    const userName = activity.user_name || activity.name || 'Unknown User';
    const userRole = activity.user_role || activity.role || 'Unknown Role';

    content.innerHTML = `
        <div style="line-height: 1.8;">
            <h4 style="color: #374151; margin-bottom: 15px; padding-bottom: 10px; border-bottom: 2px solid #e5e7eb;">
                Activity Details
            </h4>
            
            <div style="display: grid; gap: 12px;">
                <div>
                    <strong style="color: #6b7280;">User:</strong>
                    <span style="color: #374151;">${escapeHTML(userName)} (${escapeHTML(userRole)})</span>
                </div>
                
                <div>
                    <strong style="color: #6b7280;">Action:</strong>
                    <span style="color: #374151;">${escapeHTML(activity.action || 'undefined')}</span>
                </div>
                
                <div>
                    <strong style="color: #6b7280;">Time:</strong>
                    <span style="color: #374151;">${escapeHTML(formattedTime)}</span>
                </div>
                
                <div>
                    <strong style="color: #6b7280;">IP Address:</strong>
                    <span style="color: #374151;">${escapeHTML(activity.ip_address || 'N/A')}</span>
                </div>
                
                ${activity.description ? `
                <div>
                    <strong style="color: #6b7280;">Description:</strong>
                    <span style="color: #374151;">${escapeHTML(activity.description)}</span>
                </div>
                ` : ''}
                
                ${activity.user_agent ? `
                <div>
                    <strong style="color: #6b7280;">User Agent:</strong>
                    <span style="color: #374151; font-size: 0.875rem;">${escapeHTML(activity.user_agent)}</span>
                </div>
                ` : ''}
            </div>
        </div>
    `;

    modal.classList.add('active');
}

function closeLogDetailModal() {
    const modal = document.getElementById('log-detail-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}
// Update Log Statistics
async function updateLogStatistics() {
    console.log('Updating log statistics...');

    // 1. Update Total from current loaded data
    const totalEl = document.getElementById('log-stat-total');
    if (totalEl) totalEl.textContent = totalLogs;

    // 2. Fetch "Today" count
    try {
        const today = new Date().toISOString().split('T')[0];

        const todayData = await apiCall(`/logs/get_logs.php?date_from=${escapeHTML(today)}&date_to=${escapeHTML(today)}&limit=1`);
        const todayEl = document.getElementById('log-stat-today');
        if (todayEl && todayData.success) {
            todayEl.textContent = todayData.total || 0;
        }

        // 3. Fetch "This Week" count
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);
        const weekAgoStr = weekAgo.toISOString().split('T')[0];

        const weekData = await apiCall(`/logs/get_logs.php?date_from=${escapeHTML(weekAgoStr)}&date_to=${escapeHTML(today)}&limit=1`);
        const weekEl = document.getElementById('log-stat-week');
        if (weekEl && weekData.success) {
            weekEl.textContent = weekData.total || 0;
        }

        // 4. Get Active Users (Unique User IDs in current list)
        const uniqueUsers = new Set(allActivityLogs.map(log => log.user_id)).size;
        const usersEl = document.getElementById('log-stat-users');
        if (usersEl) {
            usersEl.textContent = uniqueUsers;
        }

        console.log('Statistics updated');

    } catch (e) {
        console.error('Stats update failed:', e);
    }
}

//Update Activity Stats
function updateActivityStats() {
    const total = allActivityLogs.length;

    // Count by action type
    let creates = 0;
    let updates = 0;
    let deletes = 0;

    allActivityLogs.forEach(log => {
        const action = (log.action || log.action_type || '').toUpperCase();
        if (action.includes('CREATE') || action.includes('ADD')) creates++;
        else if (action.includes('UPDATE') || action.includes('EDIT')) updates++;
        else if (action.includes('DELETE') || action.includes('REMOVE')) deletes++;
    });

    const totalEl = document.getElementById('audit-stat-total');
    const createEl = document.getElementById('audit-stat-create');
    const updateEl = document.getElementById('audit-stat-update');
    const deleteEl = document.getElementById('audit-stat-delete');

    if (totalEl) totalEl.textContent = total;
    if (createEl) createEl.textContent = creates;
    if (updateEl) updateEl.textContent = updates;
    if (deleteEl) deleteEl.textContent = deletes;
}

// View Activity Detail using YOUR existing endpoint
// REPLACE your existing viewActivityDetail function with this:

async function viewActivityDetail(logId) {
    console.log('Viewing log details for ID:', logId);

    // 1. Try to find the log in our local array first (Best for file-based logs)
    // We compare weakly (==) to match "1" with 1, or "file_1" with "file_1"
    const localLog = allActivityLogs.find(l => l.id == logId);

    if (localLog) {
        showSimpleLogDetail(localLog);
        return;
    }

    // 2. Fallback: If not found locally, try API (Only works for numeric DB IDs)
    // This is only needed if you implement pagination that doesn't load all data
    if (typeof logId === 'number' || (typeof logId === 'string' && /^\d+$/.test(logId))) {
        try {
            const data = await apiCall(`/logs/get_log_details.php?id=${logId}`);
            if (data.success && data.log) {
                // Convert API format to Simple Detail format if needed, or create specific renderer
                // For now, re-using simple detail is safest
                showSimpleLogDetail(data.log);
                return;
            }
        } catch (error) {
            console.error('Error fetching log details:', error);
        }
    }

    UI.message.error('Error', 'Log details not found');
}

// ENSURE showSimpleLogDetail handles the data structure correctly
function showSimpleLogDetail(log) {
    const content = document.getElementById('audit-detail-content');
    if (!content) return;

    // Handle variable field names between DB and File sources
    const timestamp = log.timestamp || log.created_at || log.date;
    const userName = log.username || log.user_name || log.user || 'Unknown';
    const userRole = log.role || log.user_role || 'unknown';
    const action = log.action || log.action_type || 'UNKNOWN';
    const entity = log.entity || log.entity_type || 'SYSTEM'; // Default to SYSTEM for file logs
    const description = log.description || log.entity_name || log.details || 'N/A';
    const ipAddress = log.ip_address || log.ip || 'N/A';

    // Parse additional data if it's a string
    let extraData = log.new_values || log.additional_data || log.data || {};
    if (typeof extraData === 'string') {
        try { extraData = JSON.parse(extraData); } catch (e) { }
    }

    content.innerHTML = `
        <div style="line-height: 1.8;">
            <div style="padding: 15px; background: #f9fafb; border-radius: 8px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
                    <h4 style="margin:0; color: #374151;">Activity Details</h4>
                    <span style="font-size:0.75rem; background:#e5e7eb; padding:2px 8px; border-radius:4px;">
                        Source: ${escapeHTML(log.source ? log.source.toUpperCase() : 'DB')}
                    </span>
                </div>
                <table style="width: 100%;">
                    <tr><td style="padding: 5px; width: 120px;"><strong>Time:</strong></td><td>${new Date(timestamp).toLocaleString()}</td></tr>
                    <tr><td style="padding: 5px;"><strong>User:</strong></td><td>${escapeHTML(userName)} <span class="badge badge-secondary">${escapeHTML(userRole)}</span></td></tr>
                    <tr><td style="padding: 5px;"><strong>Action:</strong></td><td>${escapeHTML(action)}</td></tr>
                    <tr><td style="padding: 5px;"><strong>Entity:</strong></td><td>${escapeHTML(entity)}</td></tr>
                    <tr><td style="padding: 5px;"><strong>IP Address:</strong></td><td>${escapeHTML(ipAddress)}</td></tr>
                    <tr><td style="padding: 5px; vertical-align:top;"><strong>Description:</strong></td><td>${escapeHTML(description)}</td></tr>
                </table>
            </div>
            
            ${Object.keys(extraData).length > 0 ? `
            <div style="margin-top: 15px;">
                <h5 style="margin-bottom: 10px; color: #374151;">Additional Data</h5>
                <pre style="background: #1f2937; color: #10b981; padding: 15px; border-radius: 8px; overflow-x: auto; font-size: 0.85rem;">${escapeHTML(JSON.stringify(extraData, null, 2))}</pre>
            </div>
            ` : ''}
        </div>
    `;

    const modal = document.getElementById('audit-detail-modal');
    if (modal) modal.classList.add('active');
}
// Fallback function to show simple log detail
function showSimpleLogDetail(log) {
    const content = document.getElementById('audit-detail-content');
    if (!content) return;

    const timestamp = log.timestamp || log.created_at || log.date;
    const userName = log.username || log.user_name || log.user || 'Unknown';
    const userRole = log.role || log.user_role || 'unknown';
    const action = log.action || log.action_type || 'UNKNOWN';
    const entity = log.entity || log.entity_type || 'UNKNOWN';
    const description = log.description || log.entity_name || log.details || 'N/A';
    const ipAddress = log.ip_address || log.ip || 'N/A';

    content.innerHTML = `
        <div style="line-height: 1.8;">
            <div style="padding: 15px; background: #f9fafb; border-radius: 8px;">
                <h4 style="margin-bottom: 10px; color: #374151;">Activity Details</h4>
                <table style="width: 100%;">
                    <tr>
                        <td style="padding: 5px;"><strong>Timestamp:</strong></td>
                        <td style="padding: 5px;">${new Date(timestamp).toLocaleString()}</td>
                    </tr>
                    <tr>
                        <td style="padding: 5px;"><strong>User:</strong></td>
                        <td style="padding: 5px;">${escapeHTML(userName)} (${escapeHTML(userRole)})</td>
                    </tr>
                    <tr>
                        <td style="padding: 5px;"><strong>Action:</strong></td>
                        <td style="padding: 5px;">${escapeHTML(action)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 5px;"><strong>Entity:</strong></td>
                        <td style="padding: 5px;">${escapeHTML(entity)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 5px;"><strong>Description:</strong></td>
                        <td style="padding: 5px;">${escapeHTML(description)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 5px;"><strong>IP Address:</strong></td>
                        <td style="padding: 5px;">${escapeHTML(ipAddress)}</td>
                    </tr>
                </table>
            </div>
        </div>
    `;

    document.getElementById('audit-detail-modal').classList.add('active');
}

function closeAuditDetailModal() {
    const modal = document.getElementById('audit-detail-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}

// Export Activity Logs to CSV
async function exportAuditLogs() {
    try {
        if (allActivityLogs.length === 0) {
            alert('No logs to export');
            return;
        }

        // Create CSV
        const headers = ['Timestamp', 'User', 'Role', 'Action', 'Entity', 'Description', 'IP Address'];
        const csv = [
            headers.join(','),
            ...allActivityLogs.map(log => {
                const timestamp = log.timestamp || log.created_at || log.date;
                const userName = log.username || log.user_name || log.user || 'Unknown';
                const userRole = log.role || log.user_role || 'unknown';
                const action = log.action || log.action_type || 'UNKNOWN';
                const entity = log.entity || log.entity_type || 'UNKNOWN';
                const description = log.description || log.entity_name || log.details || '';
                const ipAddress = log.ip_address || log.ip || '';

                return [
                    new Date(timestamp).toLocaleString(),
                    userName,
                    userRole,
                    action,
                    entity,
                    description,
                    ipAddress
                ].map(v => `"${v}"`).join(',');
            })
        ].join('\n');

        // Download
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `activity_logs_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);

        alert('Activity logs exported successfully!');
    } catch (error) {
        console.error('Export error:', error);
        alert('Failed to export activity logs');
    }
}
// Update Pagination
function updateLogPagination() {
    const showingFrom = currentLogPage * logsPerPage + 1;
    const showingTo = Math.min((currentLogPage + 1) * logsPerPage, totalLogs);

    document.getElementById('log-showing-from').textContent = totalLogs > 0 ? showingFrom : 0;
    document.getElementById('log-showing-to').textContent = showingTo;
    document.getElementById('log-total-count').textContent = totalLogs;

    // Enable/disable buttons
    document.getElementById('log-prev-btn').disabled = currentLogPage === 0;
    document.getElementById('log-next-btn').disabled = showingTo >= totalLogs;
}

// Pagination functions
function previousLogPage() {
    if (currentLogPage > 0) {
        currentLogPage--;
        loadActivityLogs();
    }
}

function nextLogPage() {
    if ((currentLogPage + 1) * logsPerPage < totalLogs) {
        currentLogPage++;
        loadActivityLogs();
    }
}

// Populate user filter dropdown
async function populateLogUserFilter() {
    const select = document.getElementById('log-user-filter');
    if (!select) return;

    try {
        const data = await apiCall('/admin/get_users.php');

        if (data.success) {
            select.innerHTML = '<option value="">All Users</option>';
            data.users.forEach(user => {
                select.innerHTML += `<option value="${escapeAttr(user.id)}">${escapeHTML(user.name)} (${escapeHTML(user.role.replace('_', ' '))})</option>`;
            });
        }
    } catch (error) {
        console.error('Error loading users for filter:', error);
    }
}

// Apply filters
function applyLogFilters() {
    currentLogPage = 0;
    loadActivityLogs();
}

// Clear filters
function clearLogFilters() {
    document.getElementById('log-activity-type-filter').value = '';
    document.getElementById('log-user-filter').value = '';
    document.getElementById('log-date-from').value = '';
    document.getElementById('log-date-to').value = '';
    applyLogFilters();
}

// Refresh logs
function refreshLogs() {
    loadActivityLogs();
}

// View log details
// Global variable to store the currently viewed log ID (helper for modal actions)
let currentLogId = null;

// ========================================
// ACTIVITY LOG DETAIL VIEWING
// ========================================

// Main function called by "View" buttons in the table
function viewLogDetails(logId) {
    console.log('Viewing log ID:', logId);

    // Find the log in our loaded array
    const log = allActivityLogs.find(l => l.id == logId);

    if (!log) {
        UI.message.error('Error', 'Activity log not found');
        console.error('Log not found for ID:', logId);
        return;
    }

    console.log('Found log:', log);

    // Format the timestamp
    let formattedTime = 'Invalid Date';
    if (log.created_at || log.timestamp) {
        const date = new Date(log.created_at || log.timestamp);
        if (!isNaN(date.getTime())) {
            formattedTime = date.toLocaleString('en-GB', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: true
            });
        }
    }

    // Get user info safely
    const userName = log.user_name || 'Unknown User';
    const userRole = (log.user_role || 'unknown').replace('_', ' ').toUpperCase();
    const actionType = (log.activity_type || log.action_type || 'UNKNOWN').toUpperCase();
    const description = log.description || '-';
    const ipAddress = log.ip_address || 'N/A';

    // Get region/location from new_values if available
    let regionDisplay = '-';
    let locationDisplay = '-';

    if (log.new_values) {
        try {
            const newValues = typeof log.new_values === 'string'
                ? JSON.parse(log.new_values)
                : log.new_values;

            regionDisplay = newValues.region_name || newValues.region || '-';
            locationDisplay = newValues.location_name || newValues.location || '-';
        } catch (e) {
            console.error('Error parsing new_values:', e);
        }
    }

    // Build the detail HTML
    const content = document.getElementById('log-detail-content');

    if (!content) {
        console.error('log-detail-content element not found!');
        return;
    }

    content.innerHTML = `
        <div style="line-height: 1.8;">
            <!-- Header Section -->
            <div style="padding: 15px; background: #f9fafb; border-radius: 8px; border-left: 4px solid #10b981; margin-bottom: 20px;">
                <h4 style="margin: 0 0 10px 0; color: #374151;">Activity Details</h4>
                <div style="display: grid; gap: 12px;">
                    <div>
                        <strong style="color: #6b7280;">Timestamp:</strong>
                        <span style="color: #374151;">${escapeHTML(formattedTime)}</span>
                    </div>
                    
                    <div>
                        <strong style="color: #6b7280;">User:</strong>
                        <span style="color: #374151;">${escapeHTML(userName)}</span>
                        <span class="badge badge-secondary" style="margin-left: 8px;">${escapeHTML(userRole)}</span>
                    </div>
                    
                    <div>
                        <strong style="color: #6b7280;">Action:</strong>
                        <span style="color: #374151; font-weight: 600;">${escapeHTML(actionType)}</span>
                    </div>
                    
                    <div>
                        <strong style="color: #6b7280;">Description:</strong>
                        <span style="color: #374151;">${escapeHTML(description)}</span>
                    </div>
                    
                    ${regionDisplay !== '-' ? `
                    <div>
                        <strong style="color: #6b7280;">Region:</strong>
                        <span style="color: #374151;">${escapeHTML(regionDisplay)}</span>
                    </div>
                    ` : ''}
                    
                    ${locationDisplay !== '-' ? `
                    <div>
                        <strong style="color: #6b7280;">Location:</strong>
                        <span style="color: #374151;">${escapeHTML(locationDisplay)}</span>
                    </div>
                    ` : ''}
                    
                    <div>
                        <strong style="color: #6b7280;">IP Address:</strong>
                        <span style="color: #374151;">${escapeHTML(ipAddress)}</span>
                    </div>
                </div>
            </div>
            
            ${log.new_values ? `
            <!-- Additional Data Section -->
            <div>
                <h4 style="color: #374151; margin-bottom: 10px;">Additional Data</h4>
                <pre style="background: #1f2937; color: #10b981; padding: 15px; border-radius: 8px; overflow-x: auto; font-size: 0.875rem; line-height: 1.5;">${escapeHTML(JSON.stringify(typeof log.new_values === 'string' ? JSON.parse(log.new_values) : log.new_values, null, 2))}</pre>
            </div>
            ` : ''}
        </div>
    `;

    // Open the modal
    const modal = document.getElementById('log-detail-modal');
    if (modal) {
        modal.classList.add('active');
    } else {
        console.error('log-detail-modal element not found!');
    }
}

// Close modal function
function closeLogDetailModal() {
    const modal = document.getElementById('log-detail-modal');
    if (modal) {
        modal.classList.remove('active');
    }
}

// Export Activity Logs to CSV
async function exportLogs() {
    try {
        // Show loading indicator
        UI.loading.show('Preparing export...');

        // Check if we have logs to export
        if (!allActivityLogs || allActivityLogs.length === 0) {
            UI.loading.hide();
            UI.message.warning('No Data', 'No activity logs available to export');
            return;
        }

        console.log('Exporting', allActivityLogs.length, 'logs');

        // Create CSV headers
        const headers = ['Timestamp', 'User', 'Role', 'Action', 'Description', 'Region/Location', 'IP Address'];

        // Create CSV rows
        const csvRows = [headers.join(',')];

        allActivityLogs.forEach(log => {
            // Format timestamp
            const timestamp = log.created_at || log.timestamp || '';
            const formattedTime = timestamp ? new Date(timestamp).toLocaleString('en-GB') : 'N/A';

            // Get user info
            const userName = (log.user_name || 'Unknown').replace(/"/g, '""'); // Escape quotes
            const userRole = (log.user_role || 'unknown').replace('_', ' ');
            const actionType = (log.action_type || 'UNKNOWN').toUpperCase();
            const description = (log.description || '').replace(/"/g, '""'); // Escape quotes
            const ipAddress = log.ip_address || 'N/A';

            // Get region/location
            let regionLocation = '-';
            if (log.new_values) {
                try {
                    const newValues = typeof log.new_values === 'string'
                        ? JSON.parse(log.new_values)
                        : log.new_values;

                    const region = newValues.region_name || newValues.region || '';
                    const location = newValues.location_name || newValues.location || '';

                    if (region && location) {
                        regionLocation = `${escapeHTML(region)} - ${escapeHTML(location)}`;
                    } else if (region) {
                        regionLocation = region;
                    } else if (location) {
                        regionLocation = location;
                    }
                } catch (e) {
                    console.error('Error parsing new_values:', e);
                }
            }
            regionLocation = regionLocation.replace(/"/g, '""'); // Escape quotes

            // Create row with properly escaped values
            const row = [
                `"${escapeHTML(formattedTime)}"`,
                `"${escapeHTML(userName)}"`,
                `"${escapeHTML(userRole)}"`,
                `"${escapeHTML(actionType)}"`,
                `"${escapeHTML(description)}"`,
                `"${escapeHTML(regionLocation)}"`,
                `"${escapeHTML(ipAddress)}"`
            ];

            csvRows.push(row.join(','));
        });

        // Join all rows
        const csvContent = csvRows.join('\n');

        // Create and download file
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');

        // Create filename with current date
        const dateStr = new Date().toISOString().split('T')[0];
        link.href = url;
        link.download = `activity_logs_${escapeHTML(dateStr)}.csv`;

        // Trigger download
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        // Clean up
        window.URL.revokeObjectURL(url);

        UI.loading.hide();
        UI.message.success('Success', `Exported ${allActivityLogs.length} activity logs to CSV`);

    } catch (error) {
        console.error('Export error:', error);
        UI.loading.hide();
        UI.message.error('Export Failed', 'An error occurred while exporting logs: ' + error.message);
    }
}

// Helper function to log activity from frontend
async function logActivity(activityType, description, options = {}) {
    try {
        await apiCall('/logs/log_activity.php', {
            method: 'POST',
            body: JSON.stringify({
                activity_type: activityType,
                description: description,
                ...options
            })
        });
    } catch (error) {
        console.error('Error logging activity:', error);
    }
}
// --- Utilities ---

function getUrgencyColor(level) {
    switch (level) {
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
