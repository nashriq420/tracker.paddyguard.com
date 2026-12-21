const API_BASE = '/api'; // Relative path is safer
let currentUser = null;
let allFarmers = [];
let allPlots = [];
let allPhotos = [];
let currentEditPlotId = null;
let locationHierarchy = {
    states: [],
    regions: [],
    cooperations: [],
    locations: []
};

// Check authentication
function checkAuth() {
    const token = localStorage.getItem('token');
    const user = JSON.parse(localStorage.getItem('user') || '{}');

    if (!token || user.role !== 'region_manager') {
        window.location.href = 'index.html';
        return;
    }

    currentUser = user;
    document.getElementById('user-name').textContent = user.name;

    // Load user's full location details
    loadUserLocation();
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    loadLocationHierarchy();
    loadFarmersSummary();
    loadPlotsSummary();
    loadFarmers(1);
    loadPlots(1);
    loadPhotos();
    loadActivityLogs();
    if (window.TrialsModule) {
        TrialsModule.init('trials-module-root');
    }

    // Listeners
    const farmerSearch = document.getElementById('farmer-search');
    if (farmerSearch) farmerSearch.addEventListener('input', filterFarmers);

    const plotSearch = document.getElementById('plot-search');
    if (plotSearch) plotSearch.addEventListener('input', filterPlots);

    document.getElementById('year-filter').addEventListener('change', () => { filterPlots(); updateStats(); });
    document.getElementById('location-filter').addEventListener('change', filterPlots);
});

function closeViewFarmerModal() {
    document.getElementById('view-farmer-modal').classList.remove('active');
}

// Logout
function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = 'index.html';
}

// API Helper
// API Helper - Wraps apiCallWithUI for background fetching (no global spinner)
async function apiCall(endpoint, options = {}) {
    // Default to no loading spinner for data fetching
    return apiCallWithUI(endpoint, {
        showLoading: false,
        showError: true,
        ...options
    });
}

// Pagination State
let currentFarmersPage = 1;
let currentPlotsPage = 1;
const itemsPerPage = 25;
let farmersTotalCount = 0;
let plotsTotalCount = 0;

// Load Farmers Summary
async function loadFarmersSummary() {
    try {
        const data = await apiCall('/admin/get_users.php?summary_only=1&role=farmer');
        if (data.success) {
            allFarmers = data.users;
            updateStats();
            populateFarmerDropdown();
        }
    } catch (error) {
        console.error('Error loading farmers summary:', error);
    }
}

// Load Farmers Paginated
async function loadFarmers(page = 1) {
    currentFarmersPage = page;
    const search = document.getElementById('farmer-search')?.value || '';
    
    try {
        const data = await apiCall(`/admin/get_users.php?page=${page}&limit=${itemsPerPage}&search=${encodeURIComponent(search)}&role=farmer`);
        if (data.success) {
            farmersTotalCount = data.totalCount || data.users.length;
            renderFarmers(data.users);
            if (window.renderPagination) {
                renderPagination(farmersTotalCount, currentFarmersPage, itemsPerPage, 'farmers-pagination', 'changeFarmersPage');
            }
        }
    } catch (error) {
        console.error('Error loading farmers:', error);
    }
}

function changeFarmersPage(page) {
    loadFarmers(page);
}

// Load Plots Summary
async function loadPlotsSummary() {
    try {
        const data = await apiCall('/plots/get_plots.php?summary_only=1');
        if (data.success) {
            allPlots = data.plots || [];
            updateStats();
        }
    } catch (error) {
        console.error('Error loading plots summary:', error);
    }
}

// Load Plots Paginated
async function loadPlots(page = 1) {
    currentPlotsPage = page;
    const search = document.getElementById('plot-search')?.value || '';
    const location = document.getElementById('location-filter')?.value || '';
    
    try {
        const data = await apiCall(`/plots/get_plots.php?page=${page}&limit=${itemsPerPage}&search=${encodeURIComponent(search)}&location=${encodeURIComponent(location)}`);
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

// Load Photos
async function loadPhotos() {
    try {
        const data = await apiCall('/photos/get_photos.php');
        if (data.success) {
            allPhotos = data.photos;
            renderPhotos();
        }
    } catch (error) {
        console.error('Error loading photos:', error);
    }
}

// Load User Location
async function loadUserLocation() {
    try {
        const data = await apiCall('/admin/get_current_user.php');

        if (data.success && data.user) {
            // Update current user with full location data
            currentUser.authority = data.user.authority;
            currentUser.region_name = data.user.region_name;
            currentUser.full_location = data.user.full_location;

            const regionText = data.user.authority || data.user.region || 'Unknown Region';
            const locationText = data.user.location_name || '';
            document.getElementById('user-region').textContent = `${escapeHTML(regionText)}${escapeHTML(locationText ? ' - ' + locationText : '')}`;
        } else {
            document.getElementById('user-region').textContent = 'Location not assigned';
        }
    } catch (error) {
        console.error('Error loading location:', error);
        document.getElementById('user-region').textContent = 'Location not assigned';
    }
}

// Update Statistics
function updateStats() {
    const year = document.getElementById('year-filter').value;

    document.getElementById('stat-farmers').textContent = allFarmers.length;
    document.getElementById('stat-plots').textContent = allPlots.length;

    let season1Complete = 0;
    let improvements = [];

    allPlots.forEach(plot => {
        const s1 = plot[`season1_${escapeHTML(year)}`];
        const s2 = plot[`season2_${escapeHTML(year)}`];

        if (s1) season1Complete++;

        if (s1 && s2 && s1 > 0) {
            const percent = ((s2 - s1) / s1) * 100;
            improvements.push(percent);
        }
    });

    document.getElementById('stat-season1').textContent = season1Complete;

    if (improvements.length > 0) {
        const avg = improvements.reduce((a, b) => a + b, 0) / improvements.length;
        document.getElementById('stat-avg').textContent = (avg > 0 ? '+' : '') + avg.toFixed(1) + '%';
    } else {
        document.getElementById('stat-avg').textContent = '-';
    }
}

// Render Farmers Table
function renderFarmers(farmersToRender) {
    const tbody = document.getElementById('farmers-table-body');
    if (!tbody || !farmersToRender) return;

    if (farmersToRender.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center">No farmers found</td></tr>';
        return;
    }

    tbody.innerHTML = farmersToRender.map((farmer) => {
        // Count plots from the global summary allPlots
        const plotCount = allPlots.filter(p => p.farmer_id == farmer.id).length;
        const locationDisplay = farmer.full_location || farmer.location || '-';

        return `
            <tr data-farmer-id="${escapeAttr(farmer.id)}">
                <td><strong>${escapeHTML(farmer.name)}</strong></td>
                <td>${escapeHTML(farmer.phone)}</td>
                <td>${escapeHTML(locationDisplay)}</td>
                <td><span class="badge badge-success">${escapeHTML(plotCount)}</span></td>
                <td>${new Date(farmer.created_at).toLocaleDateString()}</td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="viewFarmerById(${farmer.id})">View</button>
                </td>
            </tr>
        `;
    }).join('');
}

function viewFarmerById(farmerId) {
    const farmer = allFarmers.find(f => f.id == farmerId);

    if (!farmer) {
        UI.message.error('Error', 'Farmer not found');
        return;
    }

    viewFarmerWithData(farmer);
}

function viewFarmerWithData(farmer) {
    const year = document.getElementById('year-filter').value;
    const farmerPlots = allPlots.filter(p => p.farmer_id == farmer.id);

    // Stats calculation
    let totalYield = 0;
    let season1Complete = 0;
    let season2Complete = 0;

    farmerPlots.forEach(plot => {
        const s1 = parseFloat(plot[`season1_${escapeHTML(year)}`]) || 0;
        const s2 = parseFloat(plot[`season2_${escapeHTML(year)}`]) || 0;
        if (s1 > 0) season1Complete++;
        if (s2 > 0) season2Complete++;
        totalYield += s1 + s2;
    });

    const plotsByLocation = {};
    farmerPlots.forEach(plot => {
        const locationKey = plot.location_name || plot.location || 'Unknown Location';
        if (!plotsByLocation[locationKey]) {
            plotsByLocation[locationKey] = {
                location: locationKey,
                cooperation: plot.cooperation_name || '',
                region: plot.region_name || plot.region || '',
                plots: []
            };
        }
        plotsByLocation[locationKey].plots.push(plot);
    });

    let plotsHTML = '';
    const locations = Object.keys(plotsByLocation);

    if (locations.length > 0) {
        plotsHTML = '<h4 style="margin-top: 20px;">Plots by Location:</h4>';

        locations.forEach(locationKey => {
            const locationData = plotsByLocation[locationKey];
            const plotCount = locationData.plots.length;

            plotsHTML += `
                <div style="margin-top: 15px; padding: 12px; background: #f9fafb; border-left: 4px solid #10b981; border-radius: 6px;">
                    <div style="margin-bottom: 10px;">
                        <strong style="color: #10b981; font-size: 1.1rem;">📍 ${escapeHTML(locationData.location)}</strong>
                        ${locationData.cooperation ? `<br><span style="color: #6b7280; font-size: 0.9rem;">🏢 ${escapeHTML(locationData.cooperation)}</span>` : ''}
                        ${locationData.region ? `<br><span style="color: #6b7280; font-size: 0.9rem;">🗺️ ${escapeHTML(locationData.region)}</span>` : ''}
                        <span style="margin-left: 10px; padding: 4px 8px; background: #dbeafe; color: #1e40af; border-radius: 12px; font-size: 0.85rem;">
                            ${escapeHTML(plotCount)} plot${plotCount > 1 ? 's' : ''}
                        </span>
                    </div>
                    <div class="table-container">
                        <table style="font-size: 0.9rem;">
                            <thead>
                                <tr>
                                    <th style="padding: 8px;">Plot Lot</th>
                                    <th style="padding: 8px; text-align: center;">Season 1 (kg)</th>
                                    <th style="padding: 8px; text-align: center;">Season 2 (kg)</th>
                                    <th style="padding: 8px; text-align: center;">Change</th>
                                    <th style="padding: 8px; text-align: center;">Photos</th>
                                </tr>
                            </thead>
                            <tbody>
            `;

            locationData.plots.forEach(plot => {
                const s1 = plot[`season1_${escapeHTML(year)}`];
                const s2 = plot[`season2_${escapeHTML(year)}`];

                let changeCell = '-';
                if (s1 && s2) {
                    const diff = s2 - s1;
                    const percent = ((diff / s1) * 100).toFixed(1);
                    const color = diff > 0 ? '#10b981' : '#f59e0b';
                    const arrow = diff > 0 ? '↗' : '↘';
                    changeCell = `<span style="color: ${escapeHTML(color)}; font-weight: bold;">${escapeHTML(arrow)} ${percent > 0 ? '+' : ''}${escapeHTML(percent)}%</span>`;
                }

                // Get photos for this plot
                const plotPhotos = allPhotos.filter(p => p.plot_id == plot.id);
                let photosHtml = '';
                if (plotPhotos.length > 0) {
                    photosHtml = `<div style="display: flex; gap: 5px; flex-wrap: wrap; justify-content: center;">
                        ${plotPhotos.map(p => {
                        const photoUrl = p.filepath.startsWith('http') ? p.filepath :
                            p.filepath.startsWith('/') ? p.filepath : '/' + p.filepath;
                        return `<img src="${safeImageUrl(photoUrl)}"
                                 onclick="openImageModal('${escapeJSString(safeImageUrl(photoUrl))}')"
                                 onerror="this.style.display='none'"
                                 style="width: 40px; height: 40px; object-fit: cover; border-radius: 4px; cursor: pointer; border: 1px solid #ddd;"
                                 title="Uploaded: ${new Date(p.uploaded_at).toLocaleDateString()}">`;
                    }).join('')}
                    </div>`;
                } else {
                    photosHtml = '<span style="color: #999; font-size: 0.8rem;">No photos</span>';
                }

                plotsHTML += `
                    <tr style="border-bottom: 1px solid #e5e7eb;">
                        <td style="padding: 8px;"><strong>${escapeHTML(plot.plot_lot)}</strong></td>
                        <td style="padding: 8px; text-align: center;">${escapeHTML(s1 ? escapeHTML(s1) : '-')}</td>
                        <td style="padding: 8px; text-align: center;">${escapeHTML(s2 ? escapeHTML(s2) : '-')}</td>
                        <td style="padding: 8px; text-align: center;">${escapeHTML(changeCell)}</td>
                        <td style="padding: 8px; text-align: center;">${escapeHTML(photosHtml)}</td>
                    </tr>
                `;
            });

            plotsHTML += `</tbody></table></div></div>`;
        });
    } else {
        plotsHTML = '<p style="margin-top: 20px; color: #999;">No plots assigned yet</p>';
    }

    // Populate Modal
    const detailsDiv = document.getElementById('farmer-details');
    const locationDisplay = farmer.full_location || farmer.location || '-';
    const regionDisplay = farmer.authority || farmer.region || '-';

    detailsDiv.innerHTML = `
        <div style="line-height: 1.8;">
            <div style="display: flex; align-items: center; gap: 15px; margin-bottom: 20px; padding-bottom: 15px; border-bottom: 2px solid #e5e7eb;">
                <div style="width: 60px; height: 60px; background: linear-gradient(135deg, #10b981, #059669); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-size: 1.5rem; font-weight: bold;">
                    ${escapeHTML((farmer.name || '?').charAt(0).toUpperCase())}
                </div>
                <div>
                    <h3 style="margin: 0; color: #374151;">${escapeHTML(farmer.name)}</h3>
                    <p style="margin: 5px 0 0 0; color: #6b7280;">📞 ${escapeHTML(farmer.phone)}</p>
                </div>
            </div>
            
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px;">
                <div>
                    <p style="margin: 5px 0; color: #6b7280; font-size: 0.875rem;">Region</p>
                    <p style="margin: 0; font-weight: 600; color: #374151;">${escapeHTML(regionDisplay)}</p>
                </div>
                <div>
                    <p style="margin: 5px 0; color: #6b7280; font-size: 0.875rem;">Primary Location</p>
                    <p style="margin: 0; font-weight: 600; color: #374151;">${escapeHTML(locationDisplay)}</p>
                </div>
                <div>
                    <p style="margin: 5px 0; color: #6b7280; font-size: 0.875rem;">Joined</p>
                    <p style="margin: 0; font-weight: 600; color: #374151;">${new Date(farmer.created_at).toLocaleDateString()}</p>
                </div>
                <div>
                    <p style="margin: 5px 0; color: #6b7280; font-size: 0.875rem;">Total Locations</p>
                    <p style="margin: 0; font-weight: 600; color: #374151;">${locations.length}</p>
                </div>
            </div>
            
            <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 20px;">
                <div style="padding: 15px; background: linear-gradient(135deg, #dbeafe, #bfdbfe); border-radius: 8px;">
                    <p style="margin: 0; font-size: 0.875rem; color: #1e40af;">Total Plots</p>
                    <p style="margin: 5px 0 0 0; font-size: 2rem; font-weight: 700; color: #1e40af;">${farmerPlots.length}</p>
                </div>
                <div style="padding: 15px; background: linear-gradient(135deg, #d1fae5, #a7f3d0); border-radius: 8px;">
                    <p style="margin: 0; font-size: 0.875rem; color: #065f46;">Total Yield (${escapeHTML(year)})</p>
                    <p style="margin: 5px 0 0 0; font-size: 2rem; font-weight: 700; color: #065f46;">${totalYield.toFixed(0)} kg</p>
                </div>
            </div>
            
            ${escapeHTML(plotsHTML)}
        </div>
    `;

    document.getElementById('view-farmer-modal').classList.add('active');
}

// Render Plots Table
function renderPlots(plotsToRender) {
    const tbody = document.getElementById('plots-table-body');
    const year = document.getElementById('year-filter').value;

    if (!tbody || !plotsToRender) return;

    if (plotsToRender.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center">No plots found</td></tr>';
        return;
    }

    tbody.innerHTML = plotsToRender.map(plot => {
        const s1 = plot[`season1_${escapeHTML(year)}`];
        const s2 = plot[`season2_${escapeHTML(year)}`];
        let change = '-';

        if (s1 && s2) {
            const diff = s2 - s1;
            const percent = ((diff / s1) * 100).toFixed(1);
            const badge = diff > 0 ? 'success' : 'warning';
            change = `<span class="badge badge-${escapeHTML(badge)}">${percent > 0 ? '+' : ''}${escapeHTML(percent)}%</span>`;
        }

        const locationDisplay = plot.location_name || plot.location || '-';
        const safePlotLot = escapeJSString(plot.plot_lot || '');

        return `
            <tr>
                <td><strong>${escapeHTML(plot.plot_lot || 'N/A')}</strong></td>
                <td>${escapeHTML(plot.farmer_name || 'N/A')}</td>
                <td>${escapeHTML(locationDisplay)}</td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="editYield(${plot.id}, ${escapeHTML(year)}, 1, ${escapeHTML(s1 || 0)})">
                        ${escapeHTML(s1 ? s1 + ' kg' : 'Add')}
                    </button>
                </td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="editYield(${plot.id}, ${escapeHTML(year)}, 2, ${escapeHTML(s2 || 0)})">
                        ${escapeHTML(s2 ? s2 + ' kg' : 'Add')}
                    </button>
                </td>
                <td>${change}</td>
                <td>
                    <button class="btn btn-sm btn-danger" onclick="deletePlot(${Number(plot.id) || 0}, '${escapeHTML(safePlotLot)}')">Delete</button>
                </td>
            </tr>
        `;
    }).join('');
}

function renderPhotos() {
    const galleryCard = document.getElementById('photo-gallery-card');
    const gallery = document.getElementById('photo-gallery');

    if (!galleryCard || !gallery) return;

    if (allPhotos.length === 0) {
        galleryCard.style.display = 'none';
        return;
    }

    galleryCard.style.display = 'block';

    gallery.innerHTML = allPhotos.map(photo => {
        const plot = allPlots.find(p => p.id === photo.plot_id);
        const date = new Date(photo.uploaded_at).toLocaleDateString();
        const time = new Date(photo.uploaded_at).toLocaleTimeString();

        const photoUrl = photo.filepath.startsWith('http') ? photo.filepath :
            photo.filepath.startsWith('/') ? photo.filepath : '/' + photo.filepath;

        const lat = parseFloat(photo.latitude);
        const lng = parseFloat(photo.longitude);
        const hasGps = !isNaN(lat) && !isNaN(lng);

        return `
            <div class="photo-item">
                <img src="${safeImageUrl(photoUrl)}" alt="Plot photo" onclick="openImageModal('${escapeJSString(safeImageUrl(photoUrl))}')">
                <div class="photo-info">
                    <strong>${escapeHTML(plot ? escapeHTML(plot.plot_lot) : 'Unknown')}</strong><br>
                    ${escapeHTML(plot ? escapeHTML(plot.farmer_name) : 'Unknown Farmer')}<br>
                    ${escapeHTML(date)} ${escapeHTML(time)}<br>
                    ${hasGps ?
                `📍 ${lat.toFixed(4)}, ${lng.toFixed(4)}` :
                '📍 No GPS data'}
                </div>
            </div>
        `;
    }).join('');
}

// Filter functions
let farmerFilterTimeout;
function filterFarmers() {
    clearTimeout(farmerFilterTimeout);
    farmerFilterTimeout = setTimeout(() => {
        loadFarmers(1);
    }, 300);
}

let plotFilterTimeout;
function filterPlots() {
    clearTimeout(plotFilterTimeout);
    plotFilterTimeout = setTimeout(() => {
        loadPlots(1);
    }, 300);
    updateStats();
}

// Add Farmer Modal
function openAddFarmerModal() {
    document.getElementById('add-farmer-modal').classList.add('active');
}

function closeAddFarmerModal() {
    document.getElementById('add-farmer-modal').classList.remove('active');
    clearFarmerForm();
}

function clearFarmerForm() {
    document.getElementById('new-farmer-name').value = '';
    document.getElementById('new-farmer-phone').value = '';
    document.getElementById('new-farmer-password').value = '';
    document.getElementById('new-farmer-location').value = '';
}

async function addFarmer() {
    const name = document.getElementById('new-farmer-name').value.trim();
    const phone = document.getElementById('new-farmer-phone').value.trim();
    const password = document.getElementById('new-farmer-password').value;
    const locationId = document.getElementById('new-farmer-location').value;

    if (!name || !phone || !password || !locationId) {
        UI.message.warning('Validation Error', 'Please fill in all fields');
        return;
    }

    // Submit with UI
    const submitBtn = document.querySelector('#add-farmer-modal .btn-success') || document.activeElement;

    try {
        UI.loading.button(submitBtn, true);

        const data = await apiCallWithUI('/admin/create_user.php', {
            method: 'POST',
            body: JSON.stringify({
                name,
                phone,
                password,
                role: 'farmer',
                location_id: locationId
            })
        }, 'Creating Farmer...');

        if (data.success) {
            closeAddFarmerModal();
            loadFarmers();
            UI.message.success('Success', 'Farmer created successfully!');


        }
    } catch (error) {
        // Error already shown by apiCallWithUI usually, but if not:
        console.error(error);
    } finally {
        UI.loading.button(submitBtn, false);
    }
}

// Add Plot Logic
function openAddPlotModal() {
    document.getElementById('add-plot-modal').classList.add('active');
}

function closeAddPlotModal() {
    document.getElementById('add-plot-modal').classList.remove('active');
    document.getElementById('new-plot-lot').value = '';
}

async function addPlot() {
    const plot_lot = document.getElementById('new-plot-lot').value.trim();
    const farmer_id = document.getElementById('new-plot-farmer').value;
    const locationId = document.getElementById('new-plot-location').value;

    if (!plot_lot || !farmer_id || !locationId) {
        UI.message.warning('Validation Error', 'Please fill in all fields');
        return;
    }

    const submitBtn = document.querySelector('#add-plot-modal .btn-success') || document.activeElement;

    try {
        UI.loading.button(submitBtn, true);

        const data = await apiCallWithUI('/plots/create_plot.php', {
            method: 'POST',
            body: JSON.stringify({
                plot_lot,
                farmer_id,
                location_id: locationId
            })
        }, 'Creating Plot...');

        if (data.success) {
            closeAddPlotModal();
            loadPlots();
            UI.message.success('Success', 'Plot created successfully!');


        }
    } catch (error) {
        console.error(error);
    } finally {
        UI.loading.button(submitBtn, false);
    }
}

// Edit Yield Modal
function editYield(plotId, year, season, currentKg) {
    currentEditPlotId = plotId;

    const plot = allPlots.find(p => p.id == plotId);
    if (!plot) {
        alert('Plot not found');
        return;
    }

    document.getElementById('edit-plot-lot').textContent = plot.plot_lot;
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

async function saveYield() {
    if (!currentEditPlotId) return;

    const plot_id = currentEditPlotId;
    const year = document.getElementById('edit-year').value;
    const season = document.getElementById('edit-season').value.includes('1') ? '1' : '2';
    const yield_kg = document.getElementById('edit-yield-kg').value;
    const notes = document.getElementById('edit-notes').value;

    if (!yield_kg) {
        UI.message.warning('Validation Error', 'Please enter yield value');
        return;
    }

    const submitBtn = document.querySelector('#edit-yield-modal .btn-success') || document.activeElement;

    try {
        UI.loading.button(submitBtn, true);

        const data = await apiCallWithUI('/plots/update_yield.php', {
            method: 'POST',
            body: JSON.stringify({
                plot_id,
                year,
                season,
                yield_kg,
                notes
            })
        }, 'Saving Yield...');

        if (data.success) {
            closeEditYieldModal();
            loadPlots();
            UI.message.success('Success', 'Yield updated successfully!');


        }
    } catch (error) {
        console.error(error);
    } finally {
        UI.loading.button(submitBtn, false);
    }
}

async function deletePlot(plotId, plotLot) {
    deleteWithConfirmation('plot', plotLot, plotId, () => {
        loadPlots();

    });
}

// Location Hierarchy Management
async function loadLocationHierarchy() {
    try {
        const data = await apiCall('/locations/get_hierarchy.php');

        if (data.success) {
            locationHierarchy = {
                states: data.states,
                regions: data.regions,
                cooperations: data.cooperations,
                locations: data.locations
            };

            populateRegionManagerDropdowns();
        }
    } catch (error) {
        console.error('Failed to load location hierarchy', error);
    }
}

function populateRegionManagerDropdowns() {
    let userRegions = locationHierarchy.regions.filter(r => r.region_name === currentUser.region);

    if (userRegions.length === 0) {
        userRegions = locationHierarchy.regions.filter(r => r.authority === currentUser.region);
    }

    if (userRegions.length === 0) {
        console.error('No regions found for:', currentUser.region);
        return;
    }

    // Populate farmer region dropdown
    const farmerRegionSelect = document.getElementById('new-farmer-region');
    if (farmerRegionSelect) {
        farmerRegionSelect.innerHTML = '<option value="">Select Region</option>';
        userRegions.forEach(region => {
            farmerRegionSelect.innerHTML += `<option value="${escapeAttr(region.id)}">${escapeHTML(region.region_name)} (${escapeHTML(region.authority)})</option>`;
        });
    }

    // Populate plot region dropdown
    const plotRegionSelect = document.getElementById('new-plot-region');
    if (plotRegionSelect) {
        plotRegionSelect.innerHTML = '<option value="">Select Region</option>';
        userRegions.forEach(region => {
            plotRegionSelect.innerHTML += `<option value="${escapeAttr(region.id)}">${escapeHTML(region.region_name)} (${escapeHTML(region.authority)})</option>`;
        });
    }

    // Populate Farmer list in plot modal
    populateFarmerDropdown();

    // Populate locations in filter
    const locationFilter = document.getElementById('location-filter');
    if (locationFilter) {
        // Get all locations under these regions
        const regionIds = userRegions.map(r => r.id);
        const cooperations = locationHierarchy.cooperations.filter(c => regionIds.includes(c.region_id));
        const coopIds = cooperations.map(c => c.id);
        const locations = locationHierarchy.locations.filter(l => coopIds.includes(l.cooperation_id));

        locationFilter.innerHTML = '<option value="">All Locations</option>';
        locations.forEach(loc => {
            locationFilter.innerHTML += `<option value="${escapeAttr(loc.id)}">${escapeHTML(loc.location_name)}</option>`;
        });
    }
}

function populateFarmerDropdown() {
    const select = document.getElementById('new-plot-farmer');
    if (!select) return;

    select.innerHTML = '<option value="">Select Farmer</option>';
    allFarmers.forEach(farmer => {
        select.innerHTML += `<option value="${escapeAttr(farmer.id)}">${escapeHTML(farmer.name)} (${escapeHTML(farmer.phone)})</option>`;
    });
}

function updateFarmerCooperations() {
    const regionId = document.getElementById('new-farmer-region').value;
    const coopSelect = document.getElementById('new-farmer-cooperation');
    const locationSelect = document.getElementById('new-farmer-location');

    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    locationSelect.innerHTML = '<option value="">Select Location</option>';

    if (regionId) {
        const filtered = locationHierarchy.cooperations.filter(c => c.region_id == regionId);
        filtered.forEach(coop => {
            coopSelect.innerHTML += `<option value="${escapeAttr(coop.id)}">${escapeHTML(coop.cooperation_name)}</option>`;
        });
    }
}

function updateFarmerLocations() {
    const coopId = document.getElementById('new-farmer-cooperation').value;
    const locationSelect = document.getElementById('new-farmer-location');

    locationSelect.innerHTML = '<option value="">Select Location</option>';

    if (coopId) {
        const filtered = locationHierarchy.locations.filter(l => l.cooperation_id == coopId);
        filtered.forEach(loc => {
            locationSelect.innerHTML += `<option value="${escapeAttr(loc.id)}">${escapeHTML(loc.location_name)}</option>`;
        });
    }
}

function updatePlotCooperations() {
    const regionId = document.getElementById('new-plot-region').value;
    const coopSelect = document.getElementById('new-plot-cooperation');
    const locationSelect = document.getElementById('new-plot-location');

    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    locationSelect.innerHTML = '<option value="">Select Location</option>';

    if (regionId) {
        const filtered = locationHierarchy.cooperations.filter(c => c.region_id == regionId);
        filtered.forEach(coop => {
            coopSelect.innerHTML += `<option value="${escapeAttr(coop.id)}">${escapeHTML(coop.cooperation_name)}</option>`;
        });
    }
}

function updatePlotLocations() {
    const coopId = document.getElementById('new-plot-cooperation').value;
    const locationSelect = document.getElementById('new-plot-location');

    locationSelect.innerHTML = '<option value="">Select Location</option>';

    if (coopId) {
        const filtered = locationHierarchy.locations.filter(l => l.cooperation_id == coopId);
        filtered.forEach(loc => {
            locationSelect.innerHTML += `<option value="${escapeAttr(loc.id)}">${escapeHTML(loc.location_name)}</option>`;
        });
    }
}

// Activity Logging
async function logActivity(activityType, description, options = {}) {
    try {
        await apiCall('/logs/log_activity.php', {
            method: 'POST',
            showError: false, // Don't show UI error for background logging
            body: JSON.stringify({
                activity_type: activityType,
                description: description,
                ...options
            })
        });
    } catch (error) {
        console.error('Failed to log activity:', error);
    }
}

async function loadActivityLogs() {
    const tbody = document.getElementById('activity-logs-body');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="4" class="text-center">Loading...</td></tr>';

    try {
        const data = await apiCall('/logs/get_logs.php?limit=50');

        if (data.success && data.logs.length > 0) {
            tbody.innerHTML = data.logs.map(log => {
                const date = new Date(log.created_at).toLocaleString();
                const typeColor = getLogTypeColor(log.activity_type);

                return `
                    <tr>
                        <td style="font-size: 0.85rem; color: #666;">${escapeHTML(date)}</td>
                        <td>
                            <strong>${escapeHTML(log.user_name)}</strong><br>
                            <span style="font-size: 0.75rem; color: #888;">${escapeHTML(log.user_role)}</span>
                        </td>
                        <td><span class="badge" style="background: ${escapeHTML(typeColor)}">${escapeHTML(log.activity_type)}</span></td>
                        <td>${escapeHTML(log.description)}</td>
                    </tr>
                `;
            }).join('');
        } else {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center">No recent activity</td></tr>';
        }
    } catch (error) {
        console.error('Error loading logs:', error);
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-red">Error loading logs</td></tr>';
    }
}

function getLogTypeColor(type) {
    if (type.includes('CREATE') || type.includes('ADD')) return '#10b981'; // Green
    if (type.includes('UPDATE') || type.includes('EDIT')) return '#3b82f6'; // Blue
    if (type.includes('DELETE') || type.includes('REMOVE')) return '#ef4444'; // Red
    return '#6b7280'; // Gray
}

// Image Modal Functions
function openImageModal(src) {
    const modal = document.getElementById('image-view-modal');
    const fullImage = document.getElementById('modal-full-image');
    if (modal && fullImage) {
        fullImage.src = safeImageUrl(src);
        modal.classList.add('active');
    }
}

function closeImageModal() {
    document.getElementById('image-view-modal').classList.remove('active');
}
