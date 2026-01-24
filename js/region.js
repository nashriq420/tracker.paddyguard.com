const API_BASE = '/api';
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
    console.log('Logged in user:', currentUser);

    document.getElementById('user-name').textContent = user.name;

    const regionText = user.region || 'Unknown Region';
    const locationText = user.location || '';
    document.getElementById('user-region').textContent = `${regionText}${locationText ? ' - ' + locationText : ''}`;
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    loadLocationHierarchy();
    loadFarmers();
    loadPlots();
    loadPhotos();

    document.getElementById('farmer-search').addEventListener('input', filterFarmers);
    document.getElementById('plot-search').addEventListener('input', filterPlots);
    document.getElementById('year-filter').addEventListener('change', filterPlots);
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

// Load Farmers
async function loadFarmers() {
    console.log('Loading farmers...');
    try {
        const data = await apiCall('/admin/get_users.php');
        console.log('Users API response:', data);

        if (data.success) {
            allFarmers = data.users.filter(u => u.role === 'farmer');
            console.log('Loaded farmers:', allFarmers.length);
            updateStats();
            renderFarmers();
            populateFarmerDropdown();
        }
    } catch (error) {
        console.error('Error loading farmers:', error);
    }
}

// Load Plots
async function loadPlots() {
    console.log('Loading plots...');
    try {
        const data = await apiCall('/plots/get_plots.php');
        console.log('Plots API response:', data);

        if (data.success) {
            allPlots = data.plots || [];
            console.log('Loaded plots:', allPlots.length);
            updateStats();
            renderPlots();
            renderFarmers(); // Update farmers table with plot counts
        } else {
            console.error('Error loading plots:', data.error);
        }
    } catch (error) {
        console.error('Error loading plots:', error);
    }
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

// Render Photos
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

        return `
            <div class="photo-item">
                <img src="${photo.filepath}" alt="Plot photo" onclick="window.open('${photo.filepath}', '_blank')">
                <div class="photo-info">
                    <strong>${plot ? plot.plot_lot : 'Unknown'}</strong><br>
                    ${plot ? plot.farmer_name : 'Unknown Farmer'}<br>
                    ${date} ${time}<br>
                    ${photo.latitude && photo.longitude ?
                `📍 ${photo.latitude.toFixed(4)}, ${photo.longitude.toFixed(4)}` :
                '📍 No GPS data'}
                </div>
            </div>
        `;
    }).join('');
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

        if (s1 && s2) {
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

    if (!tbody || !searchInput) return;

    const search = searchInput.value.toLowerCase();

    let filtered = allFarmers.filter(farmer => {
        return farmer.name.toLowerCase().includes(search) ||
            farmer.phone.includes(search);
    });

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center">No farmers found</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map((farmer, index) => {
        const plotCount = allPlots.filter(p => parseInt(p.farmer_id) === parseInt(farmer.id)).length;
        const locationDisplay = farmer.full_location || farmer.location || '-';

        return `
            <tr data-farmer-id="${farmer.id}">
                <td><strong>${farmer.name}</strong></td>
                <td>${farmer.phone}</td>
                <td>${locationDisplay}</td>
                <td><span class="badge badge-success">${plotCount}</span></td>
                <td>${new Date(farmer.created_at).toLocaleDateString()}</td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="viewFarmerByIndex(${index})">View</button>
                </td>
            </tr>
        `;
    }).join('');
}

// View farmer by index
function viewFarmerByIndex(index) {
    const searchInput = document.getElementById('farmer-search');
    const search = searchInput ? searchInput.value.toLowerCase() : '';

    let filtered = allFarmers.filter(farmer => {
        return farmer.name.toLowerCase().includes(search) ||
            farmer.phone.includes(search);
    });

    const farmer = filtered[index];

    if (!farmer) {
        alert('Farmer not found');
        return;
    }

    viewFarmerWithData(farmer);
}

// View farmer with data
function viewFarmerWithData(farmer) {
    const farmerPlots = allPlots.filter(p => parseInt(p.farmer_id) === parseInt(farmer.id));

    let totalYield = 0;
    let season1Complete = 0;
    let season2Complete = 0;
    const yearFilter = document.getElementById('year-filter');
    const year = yearFilter ? yearFilter.value : new Date().getFullYear();

    farmerPlots.forEach(plot => {
        const s1 = plot[`season1_${year}`];
        const s2 = plot[`season2_${year}`];
        if (s1) {
            season1Complete++;
            totalYield += parseFloat(s1);
        }
        if (s2) {
            season2Complete++;
            totalYield += parseFloat(s2);
        }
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
                        <strong style="color: #10b981; font-size: 1.1rem;">📍 ${locationData.location}</strong>
                        ${locationData.cooperation ? `<br><span style="color: #6b7280; font-size: 0.9rem;">🏢 ${locationData.cooperation}</span>` : ''}
                        ${locationData.region ? `<br><span style="color: #6b7280; font-size: 0.9rem;">🗺️ ${locationData.region}</span>` : ''}
                        <span style="margin-left: 10px; padding: 4px 8px; background: #dbeafe; color: #1e40af; border-radius: 12px; font-size: 0.85rem;">
                            ${plotCount} plot${plotCount > 1 ? 's' : ''}
                        </span>
                    </div>
                    
                    <table style="width: 100%; margin-top: 10px; background: white; border-radius: 4px;">
                        <thead style="background: #f3f4f6;">
                            <tr>
                                <th style="padding: 8px; text-align: left;">Plot Lot</th>
                                <th style="padding: 8px; text-align: center;">Season 1 (kg)</th>
                                <th style="padding: 8px; text-align: center;">Season 2 (kg)</th>
                                <th style="padding: 8px; text-align: center;">Change</th>
                                <th style="padding: 8px; text-align: center;">Photos</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

            locationData.plots.forEach(plot => {
                const s1 = plot[`season1_${year}`];
                const s2 = plot[`season2_${year}`];

    let changeCell = '-';
    if (s1 && s2) {
        const diff = s2 - s1;
        const percent = ((diff / s1) * 100).toFixed(1);
        const color = diff > 0 ? '#10b981' : '#f59e0b';
        const arrow = diff > 0 ? '↗' : '↘';
        changeCell = `<span style="color: ${color}; font-weight: bold;">${arrow} ${percent > 0 ? '+' : ''}${percent}%</span>`;
    }

                // Get photos for this plot
 // Get photos for this plot
    const plotPhotos = allPhotos.filter(p => p.plot_id == plot.id);
    let photosHtml = '';
    if (plotPhotos.length > 0) {
        photosHtml = `<div style="display: flex; gap: 5px; flex-wrap: wrap; justify-content: center;">
            ${plotPhotos.map(p => {
                // Ensure proper URL - handle both absolute and relative paths
                const photoUrl = p.filepath.startsWith('http') ? p.filepath : 
                                p.filepath.startsWith('/') ? p.filepath : '/' + p.filepath;
                
                return `<img src="${photoUrl}" 
                     onclick="openImageModal('${photoUrl}')"
                     onerror="this.style.display='none'; console.error('Failed to load:', '${photoUrl}')"
                     style="width: 40px; height: 40px; object-fit: cover; border-radius: 4px; cursor: pointer; border: 1px solid #ddd;"
                     title="Uploaded: ${new Date(p.uploaded_at).toLocaleDateString()}">`;
            }).join('')}
        </div>`;
    } else {
        photosHtml = '<span style="color: #999; font-size: 0.8rem;">No photos</span>';
    }

    plotsHTML += `
        <tr style="border-bottom: 1px solid #e5e7eb;">
            <td style="padding: 8px;"><strong>${plot.plot_lot}</strong></td>
            <td style="padding: 8px; text-align: center;">${s1 || '-'}</td>
            <td style="padding: 8px; text-align: center;">${s2 || '-'}</td>
            <td style="padding: 8px; text-align: center;">${changeCell}</td>
            <td style="padding: 8px; text-align: center;">${photosHtml}</td>
        </tr>
    `;
});

            plotsHTML += `</tbody></table></div>`;
        });
    } else {
        plotsHTML = '<p style="margin-top: 20px; color: #999;">No plots assigned yet</p>';
    }

    const detailsDiv = document.getElementById('farmer-details');
    const locationDisplay = farmer.full_location || farmer.location || '-';
    const regionDisplay = farmer.authority || farmer.region || '-';

    detailsDiv.innerHTML = `
        <div style="line-height: 1.8;">
            <div style="display: flex; align-items: center; gap: 15px; margin-bottom: 20px; padding-bottom: 15px; border-bottom: 2px solid #e5e7eb;">
                <div style="width: 60px; height: 60px; background: linear-gradient(135deg, #10b981, #059669); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-size: 1.5rem; font-weight: bold;">
                    ${farmer.name.charAt(0).toUpperCase()}
                </div>
                <div>
                    <h3 style="margin: 0; color: #374151;">${farmer.name}</h3>
                    <p style="margin: 5px 0 0 0; color: #6b7280;">📞 ${farmer.phone}</p>
                </div>
            </div>
            
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px;">
                <div>
                    <p style="margin: 5px 0; color: #6b7280; font-size: 0.875rem;">Region</p>
                    <p style="margin: 0; font-weight: 600; color: #374151;">${regionDisplay}</p>
                </div>
                <div>
                    <p style="margin: 5px 0; color: #6b7280; font-size: 0.875rem;">Primary Location</p>
                    <p style="margin: 0; font-weight: 600; color: #374151;">${locationDisplay}</p>
                </div>
                <div>
                    <p style="margin: 5px 0; color: #6b7280; font-size: 0.875rem;">Joined</p>
                    <p style="margin: 0; font-weight: 600; color: #374151;">${new Date(farmer.created_at).toLocaleDateString()}</p>
                </div>
                <div>
                    <p style="margin: 5px 0; color: #6b7280; font-size: 0.875rem;">Locations</p>
                    <p style="margin: 0; font-weight: 600; color: #374151;">${locations.length}</p>
                </div>
            </div>
            
            <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 20px;">
                <div style="padding: 15px; background: linear-gradient(135deg, #dbeafe, #bfdbfe); border-radius: 8px;">
                    <p style="margin: 0; font-size: 0.875rem; color: #1e40af;">Total Plots</p>
                    <p style="margin: 5px 0 0 0; font-size: 2rem; font-weight: 700; color: #1e40af;">${farmerPlots.length}</p>
                </div>
                <div style="padding: 15px; background: linear-gradient(135deg, #d1fae5, #a7f3d0); border-radius: 8px;">
                    <p style="margin: 0; font-size: 0.875rem; color: #065f46;">Total Yield (${year})</p>
                    <p style="margin: 5px 0 0 0; font-size: 2rem; font-weight: 700; color: #065f46;">${totalYield.toFixed(0)} kg</p>
                </div>
                <div style="padding: 15px; background: linear-gradient(135deg, #e9d5ff, #d8b4fe); border-radius: 8px;">
                    <p style="margin: 0; font-size: 0.875rem; color: #7e22ce;">Season 1 Complete</p>
                    <p style="margin: 5px 0 0 0; font-size: 2rem; font-weight: 700; color: #7e22ce;">${season1Complete}</p>
                </div>
                <div style="padding: 15px; background: linear-gradient(135deg, #fed7aa, #fdba74); border-radius: 8px;">
                    <p style="margin: 0; font-size: 0.875rem; color: #9a3412;">Season 2 Complete</p>
                    <p style="margin: 5px 0 0 0; font-size: 2rem; font-weight: 700; color: #9a3412;">${season2Complete}</p>
                </div>
            </div>
            
            ${plotsHTML}
        </div>
    `;

    document.getElementById('view-farmer-modal').classList.add('active');
}

// Render Plots Table
function renderPlots() {
    const tbody = document.getElementById('plots-table-body');
    const searchInput = document.getElementById('plot-search');
    const yearFilter = document.getElementById('year-filter');
    const locationFilter = document.getElementById('location-filter');

    if (!tbody || !searchInput || !yearFilter || !locationFilter) return;

    const search = searchInput.value.toLowerCase();
    const year = yearFilter.value;
    const locationFilterValue = locationFilter.value;

    let filtered = allPlots.filter(plot => {
        const matchSearch = (plot.plot_lot && plot.plot_lot.toLowerCase().includes(search)) ||
            (plot.farmer_name && plot.farmer_name.toLowerCase().includes(search));
        const matchLocation = !locationFilterValue ||
            plot.location === locationFilterValue ||
            plot.location_name === locationFilterValue;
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

        const locationDisplay = plot.location_name || plot.location || '-';
        const safePlotLot = (plot.plot_lot || '').replace(/'/g, "\\'").replace(/"/g, "&quot;");

        return `
            <tr>
                <td><strong>${plot.plot_lot || 'N/A'}</strong></td>
                <td>${plot.farmer_name || 'N/A'}</td>
                <td>${locationDisplay}</td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="editYield(${plot.id}, ${year}, 1, ${s1 || 0})">
                        ${s1 ? s1 + ' kg' : 'Add'}
                    </button>
                </td>
                <td>
                    <button class="btn btn-sm btn-secondary" onclick="editYield(${plot.id}, ${year}, 2, ${s2 || 0})">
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

// Filter functions
function filterFarmers() {
    renderFarmers();
}

function filterPlots() {
    renderPlots();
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

// Add Plot Modal
function openAddPlotModal() {
    document.getElementById('add-plot-modal').classList.add('active');
}

function closeAddPlotModal() {
    document.getElementById('add-plot-modal').classList.remove('active');
}

function populateFarmerDropdown() {
    const select = document.getElementById('new-plot-farmer');
    select.innerHTML = '<option value="">Select Farmer</option>';
    allFarmers.forEach(farmer => {
        select.innerHTML += `<option value="${farmer.id}">${farmer.name} (${farmer.phone})</option>`;
    });
}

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
            body: JSON.stringify({
                plot_lot,
                farmer_id,
                location_id: locationId
            })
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
    document.getElementById('edit-season').value = `Season ${season}`;
    document.getElementById('edit-yield-kg').value = currentKg || '';
    document.getElementById('edit-notes').value = '';

    document.getElementById('edit-yield-modal').classList.add('active');
}

function closeEditYieldModal() {
    document.getElementById('edit-yield-modal').classList.remove('active');
    currentEditPlotId = null;
}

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
        const data = await apiCall('/plots/update_yield.php', {
            method: 'POST',
            body: JSON.stringify({ plot_id, year, season, yield_kg, notes })
        });

        if (data.success) {
            closeEditYieldModal();
            loadPlots();
            alert('Yield updated successfully!');
        } else {
            alert(data.error || 'Error updating yield');
        }
    } catch (error) {
        alert('Error updating yield');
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
            alert(data.error || 'Error deleting plot');
        }
    } catch (error) {
        alert('Error deleting plot');
    }
}

// Location Hierarchy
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

    // Populate farmer region dropdown
    const farmerRegionSelect = document.getElementById('new-farmer-region');
    if (farmerRegionSelect) {
        farmerRegionSelect.innerHTML = '<option value="">Select Region</option>';
        userRegions.forEach(region => {
            farmerRegionSelect.innerHTML += `<option value="${region.id}">${region.region_name} (${region.authority})</option>`;
        });
    }

    // Populate plot region dropdown
    const plotRegionSelect = document.getElementById('new-plot-region');
    if (plotRegionSelect) {
        plotRegionSelect.innerHTML = '<option value="">Select Region</option>';
        userRegions.forEach(region => {
            plotRegionSelect.innerHTML += `<option value="${region.id}">${region.region_name}</option>`;
        });
    }
}

// Update farmer cooperations based on selected region
function updateFarmerCooperations() {
    const regionId = document.getElementById('new-farmer-region').value;
    const coopSelect = document.getElementById('new-farmer-cooperation');
    const locationSelect = document.getElementById('new-farmer-location');

    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    locationSelect.innerHTML = '<option value="">Select Location</option>';

    if (regionId) {
        const filtered = locationHierarchy.cooperations.filter(c => c.region_id == regionId);
        filtered.forEach(coop => {
            coopSelect.innerHTML += `<option value="${coop.id}">${coop.cooperation_name}</option>`;
        });
    }
}

// Update farmer locations based on selected cooperation
function updateFarmerLocations() {
    const coopId = document.getElementById('new-farmer-cooperation').value;
    const locationSelect = document.getElementById('new-farmer-location');

    locationSelect.innerHTML = '<option value="">Select Location</option>';

    if (coopId) {
        const filtered = locationHierarchy.locations.filter(l => l.cooperation_id == coopId);
        filtered.forEach(loc => {
            locationSelect.innerHTML += `<option value="${loc.id}">${loc.location_name}</option>`;
        });
    }
}

// Update plot cooperations
function updatePlotCooperations() {
    const regionId = document.getElementById('new-plot-region').value;
    const coopSelect = document.getElementById('new-plot-cooperation');
    const locationSelect = document.getElementById('new-plot-location');

    coopSelect.innerHTML = '<option value="">Select Cooperation</option>';
    locationSelect.innerHTML = '<option value="">Select Location</option>';

    if (regionId) {
        const filtered = locationHierarchy.cooperations.filter(c => c.region_id == regionId);
        filtered.forEach(coop => {
            coopSelect.innerHTML += `<option value="${coop.id}">${coop.cooperation_name}</option>`;
        });
    }
}

// Image Modal Functions
function openImageModal(src) {
    const modal = document.getElementById('image-view-modal');
    const img = document.getElementById('modal-full-image');
    if (modal && img) {
        img.src = src;
        modal.classList.add('active');
    }
}

function closeImageModal() {
    const modal = document.getElementById('image-view-modal');
    if (modal) {
        modal.classList.remove('active');
        setTimeout(() => {
            const img = document.getElementById('modal-full-image');
            if (img) img.src = '';
        }, 300);
    }
}

// Update plot locations
function updatePlotLocations() {
    const coopId = document.getElementById('new-plot-cooperation').value;
    const locationSelect = document.getElementById('new-plot-location');

    locationSelect.innerHTML = '<option value="">Select Location</option>';

    if (coopId) {
        const filtered = locationHierarchy.locations.filter(l => l.cooperation_id == coopId);
        filtered.forEach(loc => {
            locationSelect.innerHTML += `<option value="${loc.id}">${loc.location_name}</option>`;
        });
    }
}