const API_BASE = '/api';
let currentUser = null;
let myPlots = [];
let myPhotos = [];
let activityLogs = [];
let isOnline = navigator.onLine;

// Check authentication (Fixed Null-Null issue)
function checkAuth() {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || '{}');

    if (!token || user.role !== 'farmer') {
        window.location.href = 'index.html';
        return;
    }

    currentUser = user;
    document.getElementById('user-name').textContent = user.name;

    // Load user's full location details
    loadUserLocation();
}

function notifyWarning(message) {
    if (window.UI?.message) UI.message.warning('Validation', message);
    else alert(message);
}

function notifyError(message) {
    if (window.UI?.message) UI.message.error('Error', message);
    else alert(message);
}

function notifySuccess(message) {
    if (window.UI?.message) UI.message.success('Success', message);
    else alert(message);
}

// Load user's full location information
async function loadUserLocation() {
    try {
        const data = await apiCall('/admin/get_current_user.php');

        if (data.success && data.user && data.user.full_location) {
            document.getElementById('user-location').textContent = data.user.full_location;
        } else {
            document.getElementById('user-location').textContent = 'Location not assigned';
        }
    } catch (error) {
        console.error('Error loading location:', error);
        document.getElementById('user-location').textContent = 'Location not assigned';
    }
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    loadUserProfile();
    loadPlots();
    loadPhotos();
    loadActivityLogs();
    setupPhotoUpload();
    setupOfflineSync();
    showPendingUploads();
    setupHealthAnalysis();

    // Year filter listener
    document.getElementById('year-filter').addEventListener('change', renderPlots);

    // Listen for online/offline events
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
});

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
        // Logout should continue even if the audit API is unavailable.
    } finally {
        // Always clear local storage and redirect
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = 'index.html';
    }
}

// API Helper with offline support
async function apiCall(endpoint, options = {}) {
    const token = localStorage.getItem('token');
    options.headers = {
        ...options.headers,
        'Authorization': `Bearer ${token}`
    };

    // Don't set Content-Type for FormData (multipart)
    if (!(options.body instanceof FormData)) {
        options.headers['Content-Type'] = 'application/json';
    }

    try {
        const response = await fetch(`${API_BASE}${endpoint}`, options);
        const data = await response.json();

        // Cache successful responses
        if (data.success && endpoint.includes('get_')) {
            localStorage.setItem(`cache_${endpoint}`, JSON.stringify({
                data,
                timestamp: Date.now()
            }));
        }

        return data;
    } catch (error) {
        console.error('API call failed:', error);

        // Try to get from cache if offline
        if (!navigator.onLine) {
            const cached = localStorage.getItem(`cache_${endpoint}`);
            if (cached) {
                const { data, timestamp } = JSON.parse(cached);
                showOfflineIndicator();
                return data;
            }
        }

        throw error;
    }
}

// load fresh user data
async function loadUserProfile() {
    try {
        const response = await fetch(`${API_BASE}/admin/get_current_user.php`, {
            headers: {
                'Authorization': `Bearer ${escapeHTML(localStorage.getItem('token'))}`
            }
        });

        const data = await response.json();

        if (data.success && data.user) {
            // Update the global currentUser object
            currentUser = { ...currentUser, ...data.user };

            // Update the display
            document.getElementById('user-name').textContent = currentUser.name;

            // Construct location string
            const region = currentUser.region || currentUser.region_name || '';
            const location = currentUser.location || currentUser.location_name || '';

            const locationEl = document.getElementById('user-location');
            if (region && location) {
                locationEl.textContent = `${escapeHTML(region)} - ${escapeHTML(location)}`;
            } else if (region) {
                locationEl.textContent = region;
            } else {
                locationEl.textContent = 'Location info not available';
            }

            // Update localStorage to keep it fresh
            localStorage.setItem('user', JSON.stringify(currentUser));
        }
    } catch (error) {
        console.error('Error loading profile:', error);
    }
}

// Load Plots
async function loadPlots() {
    try {
        const data = await apiCall('/plots/get_plots.php');

        if (data.success) {
            myPlots = data.plots;
            updateStats();
            renderPlots();
            populatePlotSelect();
            populateHealthPlotSelect();
        }
    } catch (error) {
        console.error('Error loading plots:', error);
        showError('Failed to load plots. Using cached data if available.');
    }
}

// Load Photos
async function loadPhotos() {
    try {
        const data = await apiCall('/photos/get_photos.php');

        if (data.success) {
            myPhotos = data.photos;
            updateStats();
            renderPhotos();
        }
    } catch (error) {
        console.error('Error loading photos:', error);
    }
}

// Load Activity Logs
async function loadActivityLogs() {
    try {
        const data = await apiCall('/logs/get_farmer_logs.php');

        if (data.success) {
            activityLogs = data.logs;
            renderActivityLogs();
        }
    } catch (error) {
        console.error('Error loading activity logs:', error);
    }
}

// Update Statistics
function updateStats() {
    const year = document.getElementById('year-filter').value;

    document.getElementById('stat-plots').textContent = myPlots.length;

    let season1Complete = 0;
    let season2Complete = 0;

    myPlots.forEach(plot => {
        if (plot[`season1_${escapeHTML(year)}`]) season1Complete++;
        if (plot[`season2_${escapeHTML(year)}`]) season2Complete++;
    });

    document.getElementById('stat-season1').textContent = season1Complete;
    document.getElementById('stat-season2').textContent = season2Complete;
    document.getElementById('stat-photos').textContent = myPhotos.length;

    // Show pending uploads count
    const pendingCount = getPendingUploadsCount();
    if (pendingCount > 0) {
        document.getElementById('stat-photos').textContent += ` (+${escapeHTML(pendingCount)} pending)`;
    }
}

// Render Plots Table
function renderPlots() {
    const tbody = document.getElementById('plots-table-body');
    const year = document.getElementById('year-filter').value;

    if (myPlots.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center">No plots assigned yet</td></tr>';
        return;
    }

    tbody.innerHTML = myPlots.map(plot => {
        const s1 = plot[`season1_${escapeHTML(year)}`];
        const s2 = plot[`season2_${escapeHTML(year)}`];
        let change = '-';

        if (s1 && s2) {
            const diff = s2 - s1;
            const percent = ((diff / s1) * 100).toFixed(1);
            const badge = diff > 0 ? 'success' : 'warning';
            change = `<span class="badge badge-${escapeHTML(badge)}">${percent > 0 ? '+' : ''}${escapeHTML(percent)}%</span>`;
        }

        const plotPhotos = myPhotos.filter(p => p.plot_id === plot.id).length;

        return `
            <tr>
                <td><strong>${escapeHTML(plot.plot_lot)}</strong></td>
                <td>${escapeHTML(plot.location)}</td>
                <td>${s1 ? escapeHTML(s1) + ' kg' : '<span style="color: #999;">Not recorded</span>'}</td>
                <td>${s2 ? escapeHTML(s2) + ' kg' : '<span style="color: #999;">Not recorded</span>'}</td>
                <td>${change}</td>

                <td>
                    <span class="badge badge-success">${escapeHTML(plotPhotos)} photos</span>
                    
                </td>
                                <td><button class="btn btn-sm btn-primary" onclick="viewPlotDetails(${plot.id})">
                        View</button>
                </td>
            </tr>
        `;
    }).join('');
}

// Edit Yield Modal Functions
let currentEditPlotId = null;
let currentEditYear = null;
let currentEditSeason = null;

window.editYield = function (plotId, year, season, currentKg) {
    const plot = myPlots.find(p => p.id === plotId);

    if (!plot) {
        notifyError('Plot not found');
        return;
    }

    currentEditPlotId = plotId;
    currentEditYear = year;
    currentEditSeason = season;

    document.getElementById('edit-plot-lot').textContent = plot.plot_lot;
    document.getElementById('edit-year').value = year;
    document.getElementById('edit-season').value = `Season ${escapeHTML(season)}`;
    document.getElementById('edit-yield-kg').value = currentKg || '';
    document.getElementById('edit-notes').value = '';

    document.getElementById('edit-yield-modal').classList.add('active');
}

window.closeEditYieldModal = function () {
    document.getElementById('edit-yield-modal').classList.remove('active');
    currentEditPlotId = null;
    currentEditYear = null;
    currentEditSeason = null;
}

window.saveYield = async function () {
    const yield_kg = document.getElementById('edit-yield-kg').value;
    const notes = document.getElementById('edit-notes').value;

    if (!yield_kg) {
        notifyWarning('Please enter yield value');
        return;
    }

    try {
        const data = await apiCall('/plots/update_yield.php', {
            method: 'POST',
            body: JSON.stringify({
                plot_id: currentEditPlotId,
                year: currentEditYear,
                season: currentEditSeason,
                yield_kg,
                notes
            })
        });

        if (data.success) {
            closeEditYieldModal();
            loadPlots();
            loadActivityLogs(); // Refresh activity
            notifySuccess('Yield updated successfully!');
        } else {
            notifyError(data.error || 'Error updating yield');
        }
    } catch (error) {
        notifyError('Error updating yield');
    }
}
// View Plot Photos
window.viewPlotPhotos = function (plotId) {
    const plot = myPlots.find(p => p.id === plotId);
    const plotPhotos = myPhotos.filter(p => p.plot_id === plotId);

    if (!plot) {
        notifyError('Plot not found');
        return;
    }

    const modal = document.getElementById('plot-photos-modal');
    const content = document.getElementById('plot-photos-content');

    if (plotPhotos.length === 0) {
        content.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #999;">
                <div style="font-size: 4rem; margin-bottom: 20px;">ðŸ"¸</div>
                <h3>No photos yet</h3>
                <p>Upload photos for ${escapeHTML(plot.plot_lot)} to see them here</p>
            </div>
        `;
    } else {
        content.innerHTML = `
            <h3 style="margin-bottom: 20px; color: #10b981;">${escapeHTML(plot.plot_lot)}</h3>
            <div class="photo-grid">
                ${plotPhotos.map(photo => {
            const date = new Date(photo.uploaded_at).toLocaleDateString();
            const time = new Date(photo.uploaded_at).toLocaleTimeString();
            const lat = parseFloat(photo.latitude);
            const lng = parseFloat(photo.longitude);
            const hasGPS = !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0;

            return `
                        <div class="photo-item">
                            <img src="${safeImageUrl(photo.filepath)}" alt="Plot photo" loading="lazy" onclick="viewImage('${escapeJSString(safeImageUrl(photo.filepath))}')" style="cursor: pointer;">
                            <div class="photo-info">
                                <span style="color: #6b7280; font-size: 0.85rem;">${escapeHTML(date)} ${escapeHTML(time)}</span><br>
                                ${hasGPS ?
                    `<span style="color: #3b82f6; font-size: 0.85rem;">ðŸ" ${lat.toFixed(6)}, ${lng.toFixed(6)}</span>` :
                    '<span style="color: #9ca3af; font-size: 0.85rem;">ðŸ" No GPS data</span>'}
                            </div>
                        </div>
                    `;
        }).join('')}
            </div>
        `;
    }

    modal.classList.add('active');
}

window.closePlotPhotosModal = function () {
    document.getElementById('plot-photos-modal').classList.remove('active');
}

// Image Preview Modal Functions
window.viewImage = function (url) {
    const modal = document.getElementById('image-preview-modal');
    const img = document.getElementById('preview-image');
    img.src = safeImageUrl(url);
    modal.classList.add('active');
}

window.closeImageModal = function () {
    const modal = document.getElementById('image-preview-modal');
    modal.classList.remove('active');
    setTimeout(() => {
        document.getElementById('preview-image').src = '';
    }, 300);
}

// View Plot Details with Photos
window.viewPlotDetails = function (plotId) {
    const plot = myPlots.find(p => parseInt(p.id) === parseInt(plotId));
    const plotPhotos = myPhotos.filter(p => parseInt(p.plot_id) === parseInt(plotId));
    const year = document.getElementById('year-filter').value;

    if (!plot) {
        notifyError('Plot not found. Please refresh the page and try again.');
        return;
    }

    const s1 = plot[`season1_${escapeHTML(year)}`];
    const s2 = plot[`season2_${escapeHTML(year)}`];

    let changeHtml = '-';
    if (s1 && s2) {
        const diff = s2 - s1;
        const percent = ((diff / s1) * 100).toFixed(1);
        const color = diff > 0 ? '#10b981' : '#f59e0b';
        const arrow = diff > 0 ? '↗' : '↘';
        changeHtml = `<span style="color: ${escapeHTML(color)}; font-weight: bold;">${escapeHTML(arrow)} ${percent > 0 ? '+' : ''}${escapeHTML(percent)}%</span>`;
    }

    const modal = document.getElementById('plot-photos-modal');
    const content = document.getElementById('plot-photos-content');

    content.innerHTML = `
        <div style="margin-bottom: 30px;">
            <h3 style="color: #10b981; margin-bottom: 20px;">${escapeHTML(plot.plot_lot)}</h3>
            
            <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; background: #f9fafb; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
                <div>
                    <p style="color: #6b7280; font-size: 0.875rem; margin-bottom: 5px;">Location</p>
                    <p style="font-weight: 600; color: #374151;">${escapeHTML(plot.location || plot.location_name || 'N/A')}</p>
                </div>
                <div>
                    <p style="color: #6b7280; font-size: 0.875rem; margin-bottom: 5px;">Year</p>
                    <p style="font-weight: 600; color: #374151;">${escapeHTML(year)}</p>
                </div>
                <div>
                    <p style="color: #6b7280; font-size: 0.875rem; margin-bottom: 5px;">Season 1 Yield</p>
                    <p style="font-weight: 600; color: #374151;">${escapeHTML(s1 ? escapeHTML(s1) + ' kg' : 'Not recorded')}</p>
                </div>
                <div>
                    <p style="color: #6b7280; font-size: 0.875rem; margin-bottom: 5px;">Season 2 Yield</p>
                    <p style="font-weight: 600; color: #374151;">${escapeHTML(s2 ? escapeHTML(s2) + ' kg' : 'Not recorded')}</p>
                </div>
                <div style="grid-column: span 2;">
                    <p style="color: #6b7280; font-size: 0.875rem; margin-bottom: 5px;">Performance Change</p>
                    <p style="font-weight: 600;">${changeHtml}</p>
                </div>
            </div>
        </div>
        
        <h4 style="color: #374151; margin-bottom: 15px;">📸 Plot Photos (${plotPhotos.length})</h4>
        ${plotPhotos.length === 0 ?
            '<p style="text-align: center; padding: 40px; color: #999;">No photos uploaded yet</p>' :
            `<div class="photo-grid">
                ${plotPhotos.map(photo => {
                const date = new Date(photo.uploaded_at).toLocaleDateString();
                const time = new Date(photo.uploaded_at).toLocaleTimeString();
                const lat = parseFloat(photo.latitude);
                const lng = parseFloat(photo.longitude);
                const hasGPS = !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0;

                return `
                        <div class="photo-item">
                            <img src="${safeImageUrl(photo.filepath)}" alt="Plot photo" loading="lazy" onclick="viewImage('${escapeJSString(safeImageUrl(photo.filepath))}')" style="cursor: pointer;">
                            <div class="photo-info">
                                <span style="color: #6b7280; font-size: 0.85rem;">${escapeHTML(date)} ${escapeHTML(time)}</span><br>
                                ${hasGPS ?
                        `<span style="color: #3b82f6; font-size: 0.85rem;">📍 ${lat.toFixed(6)}, ${lng.toFixed(6)}</span>` :
                        '<span style="color: #9ca3af; font-size: 0.85rem;">📍 No GPS data</span>'}
                            </div>
                        </div>
                    `;
            }).join('')}
            </div>`
        }
    `;

    modal.classList.add('active');
}

// Render Activity Logs
function renderActivityLogs() {
    const container = document.getElementById('activity-log-list');

    if (!container) return;

    if (activityLogs.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #999; padding: 20px;">No activity recorded yet</p>';
        return;
    }

    container.innerHTML = activityLogs.slice(0, 10).map(log => {
        const date = new Date(log.created_at).toLocaleDateString();
        const time = new Date(log.created_at).toLocaleTimeString();
        const icon = getActivityIcon(log.activity_type);

        return `
            <div style="border-left: 3px solid #10b981; padding: 12px; margin-bottom: 12px; background: #f9fafb; border-radius: 4px;">
                <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
                    <span style="font-size: 1.5rem;">${escapeHTML(icon)}</span>
                    <div>
                        <strong>${escapeHTML(log.activity_type)}</strong>
                        ${log.plot_lot ? `<span style="color: #10b981;"> - ${escapeHTML(log.plot_lot)}</span>` : ''}
                        <div style="color: #6b7280; font-size: 0.85rem;">${escapeHTML(date)} ${escapeHTML(time)}</div>
                    </div>
                </div>
                ${log.description ? `<div style="color: #374151; margin-left: 40px;">${escapeHTML(log.description)}</div>` : ''}
            </div>
        `;
    }).join('');
}

function getActivityIcon(type) {
    const icons = {
        'Photo Uploaded': '📸',
        'Yield Updated': '📊',
        'Health Analysis': '🔬',
        'Plot Created': '✅',
        'login': '🔐',
        'logout': '🚪'
    };
    return icons[type] || '📋';
}
// View Plot Activity
window.viewPlotActivity = function (plotId) {
    const plot = myPlots.find(p => p.id === plotId);
    const plotLogs = activityLogs.filter(log => log.plot_id === plotId);

    if (!plot) {
        notifyError('Plot not found');
        return;
    }

    const modal = document.getElementById('plot-activity-modal');
    const content = document.getElementById('plot-activity-content');

    content.innerHTML = `
        <h3 style="margin-bottom: 20px; color: #10b981;">${escapeHTML(plot.plot_lot)} - Activity Log</h3>
        ${plotLogs.length === 0 ?
            '<p style="text-align: center; color: #999; padding: 40px;">No activity recorded yet</p>' :
            plotLogs.map(log => {
                const date = new Date(log.created_at).toLocaleDateString();
                const time = new Date(log.created_at).toLocaleTimeString();
                const icon = getActivityIcon(log.activity_type);

                return `
                    <div style="border-left: 3px solid #10b981; padding: 12px; margin-bottom: 12px; background: #f9fafb; border-radius: 4px;">
                        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
                            <span style="font-size: 1.5rem;">${icon}</span>
                            <div>
                                <strong>${escapeHTML(log.activity_type)}</strong>
                                <div style="color: #6b7280; font-size: 0.85rem;">${escapeHTML(date)} ${escapeHTML(time)}</div>
                            </div>
                        </div>
                        ${log.description ? `<div style="color: #374151; margin-left: 40px;">${escapeHTML(log.description)}</div>` : ''}
                    </div>
                `;
            }).join('')
        }
    `;

    modal.classList.add('active');
}

window.closePlotActivityModal = function () {
    document.getElementById('plot-activity-modal').classList.remove('active');
}

function getActivityIcon(type) {
    const icons = {
        'Photo Uploaded': 'ðŸ"¸',
        'Yield Updated': 'ðŸ"Š',
        'Health Analysis': 'ðŸ"¬',
        'Plot Created': 'âœ…'
    };
    return icons[type] || 'ðŸ"‹';
}
// Populate plot select for photo upload
function populatePlotSelect() {
    const select = document.getElementById('photo-plot-select');
    select.innerHTML = '<option value="">Select a plot to upload photo</option>';

    myPlots.forEach(plot => {
        select.innerHTML += `<option value="${escapeAttr(plot.id)}">${escapeHTML(plot.plot_lot)} - ${escapeHTML(plot.location)}</option>`;
    });
}

// Populate health analysis plot dropdown
function populateHealthPlotSelect() {
    const select = document.getElementById('health-plot-select');
    if (!select) return;

    select.innerHTML = '<option value="">Select a plot to analyze</option>';

    myPlots.forEach(plot => {
        select.innerHTML += `<option value="${escapeAttr(plot.id)}">${escapeHTML(plot.plot_lot)} - ${escapeHTML(plot.location)}</option>`;
    });
}
// Setup Photo Upload (Updated for Camera & Gallery)
function setupPhotoUpload() {
    const uploadArea = document.getElementById('upload-area');
    const galleryInput = document.getElementById('photo-input');
    const cameraInput = document.getElementById('camera-input');
    const btnGallery = document.getElementById('btn-gallery');
    const btnCamera = document.getElementById('btn-camera');

    // Gallery Button Click
    if (btnGallery) {
        btnGallery.addEventListener('click', (e) => {
            e.stopPropagation(); // Stop click from bubbling up
            galleryInput.click();
        });
    }

    // Camera Button Click
    if (btnCamera) {
        btnCamera.addEventListener('click', (e) => {
            e.stopPropagation();
            cameraInput.click();
        });
    }

    // Handle File Selections (Reusable function)
    const handleFile = (e) => {
        if (e.target.files.length > 0) {
            uploadPhoto(e.target.files[0]);
        }
    };

    galleryInput.addEventListener('change', handleFile);
    if (cameraInput) {
        cameraInput.addEventListener('change', handleFile);
    }

    // Drag and drop support (remains on the main container)
    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('dragover');
    });

    uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('dragover');
    });

    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            uploadPhoto(e.dataTransfer.files[0]);
        }
    });
}

// Setup Health Analysis Upload
function setupHealthAnalysis() {
    const btnGallery = document.getElementById('btn-health-gallery');
    const btnCamera = document.getElementById('btn-health-camera');
    const galleryInput = document.getElementById('health-input');
    const cameraInput = document.getElementById('health-camera-input');

    if (btnGallery) {
        btnGallery.addEventListener('click', (e) => {
            e.stopPropagation();
            // Reset input before opening so the same file can be picked again
            galleryInput.value = '';
            galleryInput.click();
        });
    }

    if (btnCamera) {
        btnCamera.addEventListener('click', (e) => {
            e.stopPropagation();
            // Reset input before opening so the same image can be retaken
            cameraInput.value = '';
            cameraInput.click();
        });
    }

    if (galleryInput) {
        galleryInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                uploadHealthPhoto(e.target.files[0]);
            }
        });
    }

    if (cameraInput) {
        cameraInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                uploadHealthPhoto(e.target.files[0]);
            }
        });
    }
}

// Upload Health Analysis Photo
async function uploadHealthPhoto(file) {
    const plotId = document.getElementById('health-plot-select').value;

    if (!plotId) {
        notifyWarning('Please select a plot first!');
        return;
    }

    if (!file.type.startsWith('image/')) {
        notifyWarning('Please select an image file');
        return;
    }

    // Reset file inputs to prevent stale state
    document.getElementById('health-input').value = '';
    document.getElementById('health-camera-input').value = '';

    document.getElementById('health-progress').style.display = 'block';
    document.getElementById('health-result').style.display = 'none';

    const formData = new FormData();
    formData.append('photo', file);
    formData.append('plot_id', plotId);

    try {
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_BASE}/plant_health/analyze_plant.php`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            },
            body: formData
        });

        const data = await response.json();

        document.getElementById('health-progress').style.display = 'none';

        if (data.success) {
            displayHealthResult(data);
        } else {
            notifyError('Analysis failed: ' + (data.error || 'Unknown error'));
        }
    } catch (error) {
        document.getElementById('health-progress').style.display = 'none';
        notifyError('Analysis error. Please try again.');
    }
}

// Display Health Analysis Result
function displayHealthResult(data) {
    const resultDiv = document.getElementById('health-result');

    const urgencyColor = {
        'low': '#10b981',
        'medium': '#f59e0b',
        'high': '#ef4444',
        'critical': '#dc2626'
    };

    const color = urgencyColor[data.urgency_level?.toLowerCase()] || '#6b7280';

    resultDiv.innerHTML = `
        <div style="background: white; border-radius: 12px; border: 1px solid #e5e7eb; border-top: 5px solid ${escapeHTML(color)}; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); overflow: hidden;">
            <div style="padding: 16px; border-bottom: 1px solid #f3f4f6; display: flex; justify-content: space-between; align-items: center; background: #f9fafb;">
                <h4 style="margin: 0; color: #111827; font-size: 1.1rem; display: flex; align-items: center; gap: 8px;">
                    <span style="font-size: 1.4rem;">${data.health_status === 'Healthy' ? '✅' : '⚠️'}</span>
                    ${escapeHTML(data.health_status || 'Analysis Complete')}
                </h4>
                <span style="background: ${escapeHTML(color)}15; color: ${escapeHTML(color)}; padding: 4px 12px; border-radius: 999px; font-size: 0.85rem; font-weight: bold; text-transform: uppercase;">
                    ${escapeHTML(data.urgency_level || 'N/A')}
                </span>
            </div>
            
            <div style="padding: 16px;">
                <div style="background: #f8fafc; padding: 16px; border-radius: 8px; color: #334155; line-height: 1.6; font-size: 1rem; border-left: 3px solid #cbd5e1;">
                    ${data.analysis_result ? formatTextWithBreaks(data.analysis_result) : 'No detailed analysis available'}
                </div>
                
                ${data.image_path ? `
                    <div style="margin-top: 16px; text-align: center;">
                        <img src="${safeImageUrl(data.image_path)}" style="max-width: 100%; max-height: 200px; border-radius: 8px; object-fit: cover; box-shadow: 0 2px 4px rgba(0,0,0,0.1);" alt="Analyzed plant">
                    </div>
                ` : ''}
            </div>
        </div>
    `;

    resultDiv.style.display = 'block';
}

// Upload Photo with offline support
async function uploadPhoto(file) {
    const plotId = document.getElementById('photo-plot-select').value;

    if (!plotId) {
        notifyWarning('Please select a plot first!');
        return;
    }

    // Validate file type
    if (!file.type.startsWith('image/')) {
        notifyWarning('Please select an image file');
        return;
    }

    // Show progress
    document.getElementById('upload-progress').style.display = 'block';
    document.getElementById('upload-success').style.display = 'none';

    const formData = new FormData();
    formData.append('photo', file);
    formData.append('plot_id', plotId);

    // Check if online
    if (!navigator.onLine) {
        // Save for later upload
        savePhotoForLater(file, plotId);
        document.getElementById('upload-progress').style.display = 'none';
        showOfflineUploadMessage();
        return;
    }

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

        document.getElementById('upload-progress').style.display = 'none';

        if (data.success) {
            // Show success message
            const successDiv = document.getElementById('upload-success');
            const gpsCoords = document.getElementById('gps-coords');

            if (data.latitude && data.longitude) {
                gpsCoords.textContent = `${data.latitude.toFixed(6)}, ${data.longitude.toFixed(6)}`;
            } else {
                gpsCoords.textContent = 'Location not available in photo';
            }

            successDiv.style.display = 'block';

            // Reload photos
            loadPhotos();

            // Reset file input
            document.getElementById('photo-input').value = '';

            setTimeout(() => {
                successDiv.style.display = 'none';
            }, 5000);
        } else {
            notifyError('Upload failed: ' + (data.error || 'Unknown error'));
        }
    } catch (error) {
        document.getElementById('upload-progress').style.display = 'none';

        // If error is due to network, save for later
        if (!navigator.onLine) {
            savePhotoForLater(file, plotId);
            showOfflineUploadMessage();
        } else {
            notifyError('Upload error. Please try again.');
        }
    }
}

// Save photo for later upload when back online
function savePhotoForLater(file, plotId) {
    const reader = new FileReader();

    reader.onload = (e) => {
        const pendingUploads = JSON.parse(localStorage.getItem('pending_photo_uploads') || '[]');

        pendingUploads.push({
            plotId,
            fileName: file.name,
            fileType: file.type,
            fileData: e.target.result,
            timestamp: Date.now()
        });

        localStorage.setItem('pending_photo_uploads', JSON.stringify(pendingUploads));
        showPendingUploads();
        updateStats();
    };

    reader.readAsDataURL(file);
}

// Get count of pending uploads
function getPendingUploadsCount() {
    const pendingUploads = JSON.parse(localStorage.getItem('pending_photo_uploads') || '[]');
    return pendingUploads.length;
}

// Show pending uploads indicator
function showPendingUploads() {
    const count = getPendingUploadsCount();

    if (count > 0) {
        let indicator = document.getElementById('pending-indicator');

        if (!indicator) {
            indicator = document.createElement('div');
            indicator.id = 'pending-indicator';
            indicator.className = 'pending-indicator';
            document.body.appendChild(indicator);
        }

        indicator.innerHTML = `
            <div style="display: flex; align-items: center; gap: 10px;">
                <span>📤 ${escapeHTML(count)} photo${count > 1 ? 's' : ''} pending upload</span>
                ${navigator.onLine ? '<span class="spinner"></span>' : ''}
            </div>
        `;

        // Add styles if not already added
        if (!document.getElementById('pending-indicator-styles')) {
            const style = document.createElement('style');
            style.id = 'pending-indicator-styles';
            style.textContent = `
                .pending-indicator {
                    position: fixed;
                    bottom: 20px;
                    left: 50%;
                    transform: translateX(-50%);
                    background: #fef3c7;
                    color: #92400e;
                    padding: 12px 20px;
                    border-radius: 8px;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.15);
                    z-index: 999;
                    font-size: 0.9rem;
                    font-weight: 600;
                }
            `;
            document.head.appendChild(style);
        }
    } else {
        const indicator = document.getElementById('pending-indicator');
        if (indicator) {
            indicator.remove();
        }
    }
}

// Setup offline sync
function setupOfflineSync() {
    // Try to sync when page loads
    if (navigator.onLine) {
        syncPendingUploads();
    }
}

// Sync pending uploads
async function syncPendingUploads() {
    const pendingUploads = JSON.parse(localStorage.getItem('pending_photo_uploads') || '[]');

    if (pendingUploads.length === 0) {
        return;
    }

    const uploaded = [];

    for (const upload of pendingUploads) {
        try {
            // Convert base64 to blob
            const response = await fetch(upload.fileData);
            const blob = await response.blob();
            const file = new File([blob], upload.fileName, { type: upload.fileType });

            const formData = new FormData();
            formData.append('photo', file);
            formData.append('plot_id', upload.plotId);

            const token = localStorage.getItem('token');
            const uploadResponse = await fetch(`${API_BASE}/photos/upload.php`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });

            const data = await uploadResponse.json();

            if (data.success) {
                uploaded.push(upload);
            }
        } catch (error) {
            console.error('Failed to sync photo:', error);
        }
    }

    // Remove uploaded items
    if (uploaded.length > 0) {
        const remaining = pendingUploads.filter(u => !uploaded.includes(u));
        localStorage.setItem('pending_photo_uploads', JSON.stringify(remaining));

        showSyncSuccessMessage(uploaded.length);
        showPendingUploads();
        loadPhotos();
        updateStats();
    }
}

// Handle online event
function handleOnline() {
    isOnline = true;
    syncPendingUploads();
}

// Handle offline event
function handleOffline() {
    isOnline = false;
    showOfflineIndicator();
}

// Show offline indicator
function showOfflineIndicator() {
    const indicator = document.createElement('div');
    indicator.className = 'offline-message';
    indicator.textContent = '📡 You are offline. Data will sync when connection is restored.';
    document.body.appendChild(indicator);

    setTimeout(() => {
        indicator.remove();
    }, 5000);

    const style = document.createElement('style');
    style.textContent = `
        .offline-message {
            position: fixed;
            top: 70px;
            left: 50%;
            transform: translateX(-50%);
            background: #fee2e2;
            color: #dc2626;
            padding: 12px 20px;
            border-radius: 8px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.15);
            z-index: 1000;
            font-size: 0.9rem;
            animation: slideInDown 0.3s;
        }
    `;
    document.head.appendChild(style);
}

// Show offline upload message
function showOfflineUploadMessage() {
    const message = document.createElement('div');
    message.className = 'success-message';
    message.textContent = '✓ Photo saved! Will upload when you\'re back online.';
    message.style.display = 'block';
    message.style.margin = '10px 0';

    const uploadArea = document.getElementById('upload-area');
    uploadArea.parentNode.insertBefore(message, uploadArea.nextSibling);

    setTimeout(() => {
        message.remove();
    }, 5000);
}

// Show sync success message
function showSyncSuccessMessage(count) {
    const message = document.createElement('div');
    message.className = 'success-message';
    message.textContent = `✓ Successfully uploaded ${escapeHTML(count)} photo${count > 1 ? 's' : ''}!`;
    message.style.position = 'fixed';
    message.style.top = '70px';
    message.style.left = '50%';
    message.style.transform = 'translateX(-50%)';
    message.style.zIndex = '1001';

    document.body.appendChild(message);

    setTimeout(() => {
        message.remove();
    }, 3000);
}

// Show error message
function showError(message) {
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.textContent = message;
    errorDiv.style.position = 'fixed';
    errorDiv.style.top = '70px';
    errorDiv.style.left = '50%';
    errorDiv.style.transform = 'translateX(-50%)';
    errorDiv.style.zIndex = '1001';

    document.body.appendChild(errorDiv);

    setTimeout(() => {
        errorDiv.remove();
    }, 5000);
}

// Render Photos (Updated with Farmer Name)
function renderPhotos() {
    if (myPhotos.length === 0) {
        document.getElementById('photo-gallery-card').style.display = 'none';
        return;
    }

    document.getElementById('photo-gallery-card').style.display = 'block';

    const gallery = document.getElementById('photo-gallery');
    gallery.innerHTML = myPhotos.map(photo => {
        const plot = myPlots.find(p => p.id === photo.plot_id);
        const date = new Date(photo.uploaded_at).toLocaleDateString();
        const time = new Date(photo.uploaded_at).toLocaleTimeString();

        // Convert coordinates safely
        const lat = parseFloat(photo.latitude);
        const lng = parseFloat(photo.longitude);
        const hasGPS = !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0;

        return `
            <div class="photo-item" role="button" tabindex="0" onclick="viewImage('${escapeJSString(safeImageUrl(photo.filepath))}')" onkeydown="if(event.key === 'Enter' || event.key === ' ') { event.preventDefault(); viewImage('${escapeJSString(safeImageUrl(photo.filepath))}'); }">
                <img src="${safeImageUrl(photo.filepath)}" alt="Plot photo" loading="lazy">
                <div class="photo-info">
                    <div style="font-weight: bold; color: #10b981; margin-bottom: 4px;">
                        ${escapeHTML(currentUser.name)} </div>
                    <strong>Plot: ${escapeHTML(plot ? escapeHTML(plot.plot_lot) : 'Unknown')}</strong><br>
                    <span style="color: #6b7280; font-size: 0.85rem;">${escapeHTML(date)} ${escapeHTML(time)}</span><br>
                    ${hasGPS ?
                `<span style="color: #3b82f6; font-size: 0.85rem;">📍 ${lat.toFixed(6)}, ${lng.toFixed(6)}</span>` :
                '<span style="color: #9ca3af; font-size: 0.85rem;">📍 No GPS data</span>'}
                </div>
            </div>
        `;
    }).join('');
}
