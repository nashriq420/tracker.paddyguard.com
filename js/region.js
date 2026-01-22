const API_BASE = '/api'; // Relative path is safer
let currentUser = null;
let allFarmers = [];
let allPlots = [];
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
    loadFarmers();
    loadPlots();
    
    // Listeners
    const farmerSearch = document.getElementById('farmer-search');
    if (farmerSearch) farmerSearch.addEventListener('input', filterFarmers);

    const plotSearch = document.getElementById('plot-search');
    if (plotSearch) plotSearch.addEventListener('input', filterPlots);
    
    document.getElementById('year-filter').addEventListener('change', () => { filterPlots(); updateStats(); });
    document.getElementById('location-filter').addEventListener('change', filterPlots);
});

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

// API Helper
// API Helper with better Error Handling
async function apiCall(endpoint, options = {}) {
    const token = localStorage.getItem('token');
    options.headers = {
        ...options.headers,
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    };
    
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, options);
        
        // 1. Get text first, before parsing JSON
        const text = await response.text();
        
        // 2. Try to parse it
        try {
            return JSON.parse(text);
        } catch (e) {
            // 3. If parsing fails, log the raw text so you can see the PHP error
            console.error(`Server returned non-JSON for ${endpoint}:`, text);
            throw new Error('Server returned invalid data. Check console for details.');
        }
    } catch (error) {
        console.error('API Call failed:', error);
        throw error;
    }
}

// Load Farmers
async function loadFarmers() {
    try {
        const data = await apiCall('/admin/get_users.php');
        if (data.success) {
            allFarmers = data.users.filter(u => u.role === 'farmer');
            updateStats();
            renderFarmers();
            populateFarmerDropdown(); // Populate dropdown for "Add Plot"
        }
    } catch (error) {
        console.error('Error loading farmers:', error);
    }
}

// Load Plots
async function loadPlots() {
    try {
        const data = await apiCall('/plots/get_plots.php');
        if (data.success) {
            allPlots = data.plots || [];
            updateStats();
            renderPlots();
            renderFarmers(); // Re-render farmers to update plot counts
        }
    } catch (error) {
        console.error('Error loading plots:', error);
    }
}
// Load user's full location information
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
            document.getElementById('user-region').textContent = `${regionText}${locationText ? ' - ' + locationText : ''}`;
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
        const s1 = plot[`season1_${year}`];
        const s2 = plot[`season2_${year}`];
        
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
function renderFarmers() {
    const tbody = document.getElementById('farmers-table-body');
    const searchInput = document.getElementById('farmer-search');
    if (!tbody) return;
    
    const search = searchInput ? searchInput.value.toLowerCase() : '';
    
    let filtered = allFarmers.filter(farmer => {
        return farmer.name.toLowerCase().includes(search) || 
               farmer.phone.includes(search);
    });
    
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center">No farmers found</td></tr>';
        return;
    }
    
    tbody.innerHTML = filtered.map(farmer => {
        // Count plots using loose equality to match string/number IDs
        const plotCount = allPlots.filter(p => p.farmer_id == farmer.id).length;
        const locationDisplay = farmer.full_location || farmer.location || '-';
        
        return `
            <tr>
                <td><strong>${farmer.name}</strong></td>
                <td>${farmer.phone}</td>
                <td>${locationDisplay}</td>
                <td><span class="badge badge-success">${plotCount}</span></td>
                <td>${new Date(farmer.created_at).toLocaleDateString()}</td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="viewFarmer(${farmer.id})">View</button>
                </td>
            </tr>
        `;
    }).join('');
}

// FIX: Combined View Farmer Function
function viewFarmer(farmerId) {
    // FIX: Use '==' (loose equality) to handle string vs number ID mismatch
    const farmer = allFarmers.find(f => f.id == farmerId);
    
    if (!farmer) {
        console.error('Farmer not found for ID:', farmerId);
        alert('Farmer data not found. Please refresh.');
        return;
    }

    const year = new Date().getFullYear();
    const farmerPlots = allPlots.filter(p => p.farmer_id == farmer.id);
    
    // Stats calculation
    let totalYield = 0;
    let season1Complete = 0;
    let season2Complete = 0;
    
    farmerPlots.forEach(plot => {
        const s1 = parseFloat(plot[`season1_${year}`]) || 0;
        const s2 = parseFloat(plot[`season2_${year}`]) || 0;
        if (s1 > 0) season1Complete++;
        if (s2 > 0) season2Complete++;
        totalYield += s1 + s2;
    });

    // Build Plots HTML
    let plotsHTML = '';
    if (farmerPlots.length > 0) {
        plotsHTML = `
            <h4 style="margin-top: 20px; border-bottom: 2px solid #e5e7eb; padding-bottom: 8px;">
                Plots (${farmerPlots.length})
            </h4>
            <div style="max-height: 300px; overflow-y: auto;">
        `;
        
        farmerPlots.forEach(plot => {
            const s1 = plot[`season1_${year}`] || '-';
            const s2 = plot[`season2_${year}`] || '-';
            const locationDisplay = plot.location_name || plot.location || '-';
            
            plotsHTML += `
                <div style="background: #f9fafb; padding: 12px; border-radius: 8px; margin-top: 10px; border: 1px solid #e5e7eb;">
                    <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                        <strong style="color: #10b981;">${plot.plot_lot}</strong>
                        <span style="font-size: 0.85rem; color: #6b7280;">${locationDisplay}</span>
                    </div>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 0.9rem;">
                        <div>S1: <strong>${s1} kg</strong></div>
                        <div>S2: <strong>${s2} kg</strong></div>
                    </div>
                </div>
            `;
        });
        
        plotsHTML += '</div>';
    } else {
        plotsHTML = '<p style="margin-top: 20px; color: #999; text-align: center;">No plots assigned yet</p>';
    }

    // Populate Modal
    const detailsDiv = document.getElementById('farmer-details');
    const regionDisplay = farmer.authority || farmer.region || '-';
    const locDisplay = farmer.full_location || farmer.location || '-';

    detailsDiv.innerHTML = `
        <div style="text-align: center; margin-bottom: 20px;">
            <div style="width: 60px; height: 60px; background: #10b981; color: white; font-size: 1.5rem; font-weight: bold; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 10px;">
                ${farmer.name.charAt(0).toUpperCase()}
            </div>
            <h3 style="margin: 0; color: #111827;">${farmer.name}</h3>
            <p style="color: #6b7280; margin: 5px 0;">${farmer.phone}</p>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px; background: #f3f4f6; padding: 15px; border-radius: 8px;">
            <div>
                <small style="color: #6b7280;">Region</small>
                <div style="font-weight: 600;">${regionDisplay}</div>
            </div>
            <div>
                <small style="color: #6b7280;">Location</small>
                <div style="font-weight: 600;">${locDisplay}</div>
            </div>
             <div>
                <small style="color: #6b7280;">Total Yield</small>
                <div style="font-weight: 600; color: #059669;">${totalYield.toFixed(0)} kg</div>
            </div>
            <div>
                <small style="color: #6b7280;">Plots</small>
                <div style="font-weight: 600;">${farmerPlots.length}</div>
            </div>
        </div>

        ${plotsHTML}
    `;

    document.getElementById('view-farmer-modal').classList.add('active');
}

function closeViewFarmerModal() {
    document.getElementById('view-farmer-modal').classList.remove('active');
}

// Render Plots Table
function renderPlots() {
    const tbody = document.getElementById('plots-table-body');
    const searchInput = document.getElementById('plot-search');
    const year = document.getElementById('year-filter').value;
    const locationFilter = document.getElementById('location-filter').value;
    
    if (!tbody) return;
    
    const search = searchInput ? searchInput.value.toLowerCase() : '';
    
    let filtered = allPlots.filter(plot => {
        const matchSearch = (plot.plot_lot && plot.plot_lot.toLowerCase().includes(search)) || 
                          (plot.farmer_name && plot.farmer_name.toLowerCase().includes(search));
        const matchLocation = !locationFilter || 
                            plot.location === locationFilter || 
                            plot.location_name === locationFilter;
        return matchSearch && matchLocation;
    });
    
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center">No plots found</td></tr>';
        return;
    }
    
    tbody.innerHTML = filtered.map(plot => {
        const s1 = plot[`season1_${year}`];
        const s2 = plot[`season2_${year}`];
        let change = '-';
        
        if (s1 && s2) {
            const diff = s2 - s1;
            const percent = ((diff / s1) * 100).toFixed(1);
            const badge = diff > 0 ? 'success' : 'warning';
            change = `<span class="badge badge-${badge}">${percent > 0 ? '+' : ''}${percent}%</span>`;
        }
        
        const safePlotLot = (plot.plot_lot || '').replace(/'/g, "\\'").replace(/"/g, "&quot;");
        
        return `
            <tr>
                <td><strong>${plot.plot_lot || 'N/A'}</strong></td>
                <td>${plot.farmer_name || 'N/A'}</td>
                <td>${plot.location_name || plot.location || '-'}</td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="editYield(${plot.id}, ${year}, 1, ${s1 || 0}, '${safePlotLot}')">
                        ${s1 ? s1 + ' kg' : 'Add'}
                    </button>
                </td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="editYield(${plot.id}, ${year}, 2, ${s2 || 0}, '${safePlotLot}')">
                        ${s2 ? s2 + ' kg' : 'Add'}
                    </button>
                </td>
                <td>${change}</td>
                <td>
                    <button class="btn btn-sm btn-danger" onclick="deletePlot(${plot.id}, '${safePlotLot}')">Delete</button>
                </td>
            </tr>
        `;
    }).join('');
}

// Edit Yield Logic
function editYield(plotId, year, season, currentKg, plotLot) {
    currentEditPlotId = plotId;
    
    // FIX: Safer lot number retrieval
    let displayLot = plotLot;
    if (!displayLot || displayLot === 'undefined') {
        const plot = allPlots.find(p => p.id == plotId);
        displayLot = plot ? plot.plot_lot : 'Unknown Plot';
    }
    
    document.getElementById('edit-plot-lot').textContent = displayLot;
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

// MODIFIED: saveYield with validation (Matches Admin logic)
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
    
    // Change button text to indicate processing
    const saveBtn = document.querySelector('#edit-yield-modal .btn-success');
    const originalText = saveBtn.textContent;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Validating...';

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
            }
            alert(successMsg);
        } else {
            alert(data.error || 'Error updating yield');
        }
        
    } catch (error) {
        console.error('Error:', error);
        alert('Error updating yield: ' + error.message);
    } finally {
        // Reset button state
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = originalText;
        }
    }
}

// Add Plot Logic
function openAddPlotModal() {
    document.getElementById('add-plot-modal').classList.add('active');
}

function closeAddPlotModal() {
    document.getElementById('add-plot-modal').classList.remove('active');
}

function populateFarmerDropdown() {
    const select = document.getElementById('new-plot-farmer');
    if (!select) return;
    
    select.innerHTML = '<option value="">Select Farmer</option>';
    allFarmers.forEach(farmer => {
        select.innerHTML += `<option value="${farmer.id}">${farmer.name} (${farmer.phone})</option>`;
    });
}

// Add Farmer Logic
function openAddFarmerModal() {
    document.getElementById('add-farmer-modal').classList.add('active');
}

function closeAddFarmerModal() {
    document.getElementById('add-farmer-modal').classList.remove('active');
    // clearFarmerForm(); // Uncomment if you have this function
}

// Filter functions
function filterFarmers() { renderFarmers(); }
function filterPlots() { renderPlots(); updateStats(); }

// ========================================
// LOCATION HIERARCHY
// ========================================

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
            populateRegionManagerDropdowns();
        }
    } catch (error) {
        console.error('Error loading locations:', error);
    }
}

// Populate dropdowns for region manager
function populateRegionManagerDropdowns() {
    console.log('Current user:', currentUser);
    console.log('Available regions:', locationHierarchy.regions);
    
    // Try to match by region_name first, then by authority
    let userRegions = locationHierarchy.regions.filter(r => r.region_name === currentUser.region);
    
    // If no match by region_name, try by authority
    if (userRegions.length === 0) {
        userRegions = locationHierarchy.regions.filter(r => r.authority === currentUser.region);
    }
    
    console.log('Filtered regions for:', currentUser.region, userRegions);
    
    if (userRegions.length === 0) {
        console.error('No regions found for:', currentUser.region);
        alert('No regions found for your area. Please contact admin.');
        return;
    }
    
    const fillSelect = (id, isReadOnly = false) => {
        const select = document.getElementById(id);
        if (select) {
            select.innerHTML = '';
            userRegions.forEach(region => {
                select.innerHTML += `<option value="${region.id}">${region.region_name} (${region.authority})</option>`;
            });
            
            // Auto-select the only/first region and make it readonly
            if (userRegions.length >= 1) {
                select.value = userRegions[0].id;
                if (isReadOnly) {
                    select.disabled = true;
                    select.style.backgroundColor = '#f3f4f6';
                    select.style.cursor = 'not-allowed';
                }
                select.dispatchEvent(new Event('change')); // Trigger change to load coops
            }
        }
    };

    // Make region selection readonly for farmer/plot creation
    fillSelect('new-farmer-region', true);
    fillSelect('new-plot-region', true);
}

// Cascading Dropdowns
function updateFarmerCooperations() {
    updateCooperations('new-farmer-region', 'new-farmer-cooperation', 'new-farmer-location');
}

function updateFarmerLocations() {
    updateLocations('new-farmer-cooperation', 'new-farmer-location');
}

function updatePlotCooperations() {
    updateCooperations('new-plot-region', 'new-plot-cooperation', 'new-plot-location');
}

function updatePlotLocations() {
    updateLocations('new-plot-cooperation', 'new-plot-location');
}

// Helper for cascading
function updateCooperations(regionIdSrc, coopIdDest, locIdDest) {
    const regionId = document.getElementById(regionIdSrc).value;
    const coopSelect = document.getElementById(coopIdDest);
    const locSelect = document.getElementById(locIdDest);
    
    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    locSelect.innerHTML = '<option value="">Select Location</option>';
    
    if (regionId) {
        const filtered = locationHierarchy.cooperations.filter(c => c.region_id == regionId);
        filtered.forEach(coop => {
            coopSelect.innerHTML += `<option value="${coop.id}">${coop.cooperation_name}</option>`;
        });
    }
}

function updateLocations(coopIdSrc, locIdDest) {
    const coopId = document.getElementById(coopIdSrc).value;
    const locSelect = document.getElementById(locIdDest);
    
    locSelect.innerHTML = '<option value="">Select Location</option>';
    
    if (coopId) {
        const filtered = locationHierarchy.locations.filter(l => l.cooperation_id == coopId);
        filtered.forEach(loc => {
            locSelect.innerHTML += `<option value="${loc.id}">${loc.location_name}</option>`;
        });
    }
}

// Add Plot Function
async function addPlot() {
    const plot_lot = document.getElementById('new-plot-lot').value.trim();
    const farmer_id = document.getElementById('new-plot-farmer').value;
    const locationId = document.getElementById('new-plot-location').value;
    
    if (!plot_lot || !farmer_id || !locationId) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const data = await apiCall('/plots/create_plot.php', {
            method: 'POST',
            body: JSON.stringify({ plot_lot, farmer_id, location_id: locationId })
        });
        
        if (data.success) {
            closeAddPlotModal();
            loadPlots();
            alert('Plot created successfully!');
        } else {
            alert(data.error || 'Error creating plot');
        }
    } catch (error) {
        alert('Error creating plot');
    }
}

// Add Farmer Function
async function addFarmer() {
    const name = document.getElementById('new-farmer-name').value.trim();
    const phone = document.getElementById('new-farmer-phone').value.trim();
    const password = document.getElementById('new-farmer-password').value;
    const locationId = document.getElementById('new-farmer-location').value;
    
    if (!name || !phone || !password || !locationId) {
        alert('Please fill in all fields');
        return;
    }
    
    try {
        const data = await apiCall('/admin/create_user.php', {
            method: 'POST',
            body: JSON.stringify({
                name,
                phone,
                password,
                role: 'farmer',
                location_id: locationId
            })
        });
        
        if (data.success) {
            closeAddFarmerModal();
            loadFarmers();
            alert('Farmer created successfully!');
        } else {
            alert(data.error || 'Error creating farmer');
        }
    } catch (error) {
        alert('Error creating farmer');
    }
}

async function deletePlot(plotId, plotLot) {
    if (!confirm(`Are you sure you want to delete plot ${plotLot}?`)) return;
    try {
        const data = await apiCall('/plots/delete_plot.php', {
            method: 'POST',
            body: JSON.stringify({ plot_id: plotId })
        });
        if (data.success) {
            loadPlots();
            alert('Plot deleted successfully!');
        } else {
            alert(data.error);
        }
    } catch (error) {
        alert('Error deleting plot');
    }
}