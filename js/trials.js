// ==========================================
// TRIALS MANAGEMENT MODULE (Admin & PPK)
// Shared by admin.html and region.html
// ==========================================

(function () {
    const DNO_TEXT = 'Data not obtain';

    const state = {
        mountId: 'trials-module-root',
        initialized: false,
        trials: [],
        scope: null,
        hierarchy: { states: [], regions: [], cooperations: [], locations: [] },
        activeTrial: null,
        activeSeasonId: null,
        activeSubTab: 'sprays', // 'sprays' | 'gallery'
        galleryFilterSpray: 'all', // 'all' | '1'..'6'
        search: '',
        statusFilter: '',
        regionFilter: '',
        cooperationFilter: '',
        pdfLang: 'en',
    };

    function dno(value, suffix = '') {
        if (value === null || value === undefined || String(value).trim() === '') {
            return `<span class="trial-not-obtained">${DNO_TEXT}</span>`;
        }
        return `${escapeHTML(value)}${suffix ? escapeHTML(suffix) : ''}`;
    }

    function dnoNumber(value, decimals = 2, unit = '') {
        if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
            return `<span class="trial-not-obtained">${DNO_TEXT}</span>`;
        }
        const formatted = Number(value).toLocaleString('en-MY', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
        });
        return `${escapeHTML(formatted)}${unit ? ' ' + escapeHTML(unit) : ''}`;
    }

    function statusBadge(status) {
        const s = String(status || 'pending').toLowerCase();
        return `<span class="trial-status-badge trial-status-${escapeAttr(s)}">${escapeHTML(s)}</span>`;
    }

    function toastSuccess(msg) {
        if (window.UI?.message) UI.message.success('Success', msg);
        else alert(msg);
    }

    function toastError(msg) {
        if (window.UI?.message) UI.message.error('Error', msg);
        else alert(msg);
    }

    async function trialApi(endpoint, options = {}, loadingMessage = 'Loading...') {
        return apiCallWithUI(endpoint, {
            showLoading: false,
            showError: false,
            ...options,
        }, loadingMessage);
    }

    function getUserRole() {
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        return user.role || '';
    }

    function ensureModals() {
        if (document.getElementById('trial-form-modal')) return;

        const modalsHtml = `
        <!-- Add/Edit Trial Modal -->
        <div id="trial-form-modal" class="modal">
            <div class="modal-content trial-modal-wide">
                <div class="modal-header">
                    <h3 class="modal-title" id="trial-form-modal-title">Add New Trial</h3>
                    <button class="close-btn" onclick="TrialsModule.closeTrialModal()">&times;</button>
                </div>
                <div id="trial-form-error" class="error-message" style="display:none;"></div>
                <input type="hidden" id="trial-form-id">
                <div class="form-group">
                    <label>Trial Name / Title *</label>
                    <input type="text" id="trial-name" class="form-control" placeholder="e.g. PaddyGuard MR297 Demo">
                </div>
                <div class="trial-form-grid">
                    <div class="form-group">
                        <label>Region / Authority</label>
                        <select id="trial-region-id" class="form-control" onchange="TrialsModule.onRegionSelectChange()">
                            <option value="">Select Region</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>PPK / Cooperation</label>
                        <select id="trial-coop-id" class="form-control" onchange="TrialsModule.onCoopSelectChange()">
                            <option value="">Select PPK</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Location (Dropdown)</label>
                        <select id="trial-location-id" class="form-control">
                            <option value="">Select Location</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Location Details / Address</label>
                        <input type="text" id="trial-location-text" class="form-control" placeholder="e.g. Block A, Kampung Baru">
                    </div>
                </div>
                <div class="trial-form-grid">
                    <div class="form-group">
                        <label>Person In Charge (PIC) — Optional</label>
                        <input type="text" id="trial-pic" class="form-control" placeholder="Officer / person managing this trial">
                    </div>
                    <div class="form-group">
                        <label>PIC Phone — Optional</label>
                        <input type="tel" id="trial-pic-phone" class="form-control" placeholder="e.g. 012-3456789">
                    </div>
                </div>
                <div class="trial-plots-editor">
                    <div class="trial-plots-editor-header">
                        <label>Plots &amp; Owners / Participants (Optional)</label>
                        <button type="button" class="btn btn-primary trial-btn-sm" onclick="TrialsModule.addPlotRow()">+ Add Plot</button>
                    </div>
                    <div id="trial-plots-rows"></div>
                    <div class="trial-plots-total-bar">
                        <span>Total Trial Area:</span>
                        <strong id="trial-plots-total-area">Data not obtain</strong>
                    </div>
                </div>
                <div class="trial-form-grid">
                    <div class="form-group">
                        <label>Trial Start Date</label>
                        <input type="date" id="trial-start-date" class="form-control">
                    </div>
                    <div class="form-group">
                        <label>Status</label>
                        <select id="trial-status" class="form-control">
                            <option value="active">Active</option>
                            <option value="planned">Planned</option>
                            <option value="completed">Completed</option>
                            <option value="archived">Archived</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Paddy Variety</label>
                        <input type="text" id="trial-variety" class="form-control" placeholder="e.g. MR297, MR315">
                    </div>
                    <div class="form-group">
                        <label>Total Trial Area (ha) — Auto-sum from plots</label>
                        <input type="number" step="0.0001" id="trial-area-ha" class="form-control" placeholder="Auto-calculated from plots" readonly style="background:#f3f4f6;">
                    </div>
                </div>
                <div class="trial-form-grid" id="trial-initial-season-row">
                    <div class="form-group">
                        <label>Initial Season Year (Optional)</label>
                        <input type="number" id="trial-init-year" class="form-control" value="${new Date().getFullYear()}" min="2000" max="2100">
                    </div>
                    <div class="form-group">
                        <label>Initial Season (5 scheduled sprays + optional 6th)</label>
                        <select id="trial-init-season" class="form-control">
                            <option value="">None yet</option>
                            <option value="1" selected>Season 1</option>
                            <option value="2">Season 2</option>
                        </select>
                    </div>
                </div>
                <div class="form-group">
                    <label>Treatment / Protocol Notes</label>
                    <textarea id="trial-treatment-notes" class="form-control" rows="3" placeholder="Dosage plan, control plot comparison, soil/crop observations..."></textarea>
                </div>
                <button class="btn btn-success btn-block" onclick="TrialsModule.submitTrial()">Save Trial</button>
            </div>
        </div>

        <!-- Add/Edit Season Modal -->
        <div id="trial-season-modal" class="modal">
            <div class="modal-content trial-modal-wide">
                <div class="modal-header">
                    <h3 class="modal-title" id="trial-season-modal-title">Add Season</h3>
                    <button class="close-btn" onclick="TrialsModule.closeSeasonModal()">&times;</button>
                </div>
                <div id="trial-season-error" class="error-message" style="display:none;"></div>
                <input type="hidden" id="trial-season-id">
                <div class="trial-form-grid">
                    <div class="form-group">
                        <label>Year *</label>
                        <input type="number" id="season-year" class="form-control" min="2000" max="2100">
                    </div>
                    <div class="form-group">
                        <label>Season *</label>
                        <select id="season-number" class="form-control">
                            <option value="1">Season 1</option>
                            <option value="2">Season 2</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Season Start Date</label>
                        <input type="date" id="season-start-date" class="form-control">
                    </div>
                    <div class="form-group">
                        <label>Harvest Date</label>
                        <input type="date" id="season-harvest-date" class="form-control">
                    </div>
                    <div class="form-group">
                        <label>Total Yield (kg)</label>
                        <input type="number" step="0.01" id="season-total-yield" class="form-control" placeholder="Leave blank for Data not obtain">
                    </div>
                    <div class="form-group">
                        <label>Yield per ha (kg/ha)</label>
                        <input type="number" step="0.01" id="season-yield-per-ha" class="form-control" placeholder="Auto-calculated if blank">
                    </div>
                    <div class="form-group">
                        <label>Control Plot Yield (kg)</label>
                        <input type="number" step="0.01" id="season-control-yield" class="form-control" placeholder="Optional">
                    </div>
                    <div class="form-group">
                        <label>Season Status</label>
                        <select id="season-status" class="form-control">
                            <option value="ongoing">Ongoing</option>
                            <option value="pending">Pending</option>
                            <option value="completed">Completed</option>
                        </select>
                    </div>
                </div>
                <div class="form-group">
                    <label>Season Notes</label>
                    <textarea id="season-notes" class="form-control" rows="3" placeholder="Weather, pest pressure, yield remarks..."></textarea>
                </div>
                <button class="btn btn-success btn-block" onclick="TrialsModule.submitSeason()">Save Season</button>
            </div>
        </div>

        <!-- Edit Spray Modal -->
        <div id="trial-spray-modal" class="modal">
            <div class="modal-content trial-modal-wide">
                <div class="modal-header">
                    <h3 class="modal-title" id="trial-spray-modal-title">Edit Scheduled Spray</h3>
                    <button class="close-btn" onclick="TrialsModule.closeSprayModal()">&times;</button>
                </div>
                <div id="trial-spray-error" class="error-message" style="display:none;"></div>
                <input type="hidden" id="spray-form-id">
                <div class="trial-form-grid">
                    <div class="form-group">
                        <label>Scheduled Date</label>
                        <input type="date" id="spray-scheduled-date" class="form-control">
                    </div>
                    <div class="form-group">
                        <label>Actual Spray Date</label>
                        <input type="date" id="spray-actual-date" class="form-control">
                    </div>
                    <div class="form-group">
                        <label>Days After Sowing (DAS)</label>
                        <input type="number" id="spray-das" class="form-control" placeholder="e.g. 21">
                    </div>
                    <div class="form-group">
                        <label>Status</label>
                        <select id="spray-status" class="form-control">
                            <option value="pending">Pending</option>
                            <option value="completed">Completed</option>
                            <option value="rescheduled">Rescheduled</option>
                            <option value="missed">Missed</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Product / Formula Used</label>
                        <input type="text" id="spray-product" class="form-control" placeholder="e.g. PaddyGuard Growth Enhancer">
                    </div>
                    <div class="form-group">
                        <label>Dosage / Rate</label>
                        <input type="text" id="spray-dosage" class="form-control" placeholder="e.g. 100ml / 20L water">
                    </div>
                    <div class="form-group">
                        <label>Weather Condition</label>
                        <input type="text" id="spray-weather" class="form-control" placeholder="e.g. Sunny, light breeze">
                    </div>
                </div>
                <div class="form-group">
                    <label>Remarks / Observations</label>
                    <textarea id="spray-remarks" class="form-control" rows="3" placeholder="Crop condition, pests, leaf color..."></textarea>
                </div>
                <button class="btn btn-success btn-block" onclick="TrialsModule.submitSpray()">Save Spray</button>
            </div>
        </div>

        <!-- Upload Spray Photo Modal -->
        <div id="trial-upload-modal" class="modal">
            <div class="modal-content">
                <div class="modal-header">
                    <h3 class="modal-title" id="trial-upload-modal-title">Upload Spray Photos</h3>
                    <button class="close-btn" onclick="TrialsModule.closeUploadModal()">&times;</button>
                </div>
                <div id="trial-upload-error" class="error-message" style="display:none;"></div>
                <input type="hidden" id="upload-spray-id">
                <div class="form-group">
                    <label>Select Photo(s) * (JPG, PNG, GIF, WEBP — max 10MB each)</label>
                    <input type="file" id="upload-spray-files" class="form-control" accept="image/*" multiple>
                </div>
                <div class="form-group">
                    <label>Date Taken</label>
                    <input type="date" id="upload-spray-date" class="form-control">
                </div>
                <div class="form-group">
                    <label>Caption / Notes</label>
                    <input type="text" id="upload-spray-caption" class="form-control" placeholder="e.g. Plot corner view before Spray 1">
                </div>
                <button class="btn btn-success btn-block" id="upload-spray-submit-btn" onclick="TrialsModule.submitSprayPhotos()">Upload Photo(s)</button>
            </div>
        </div>

        <!-- Lightbox Modal -->
        <div id="trial-lightbox-modal" class="modal" onclick="if(event.target === this) TrialsModule.closeLightbox()">
            <div class="modal-content" style="max-width: 90vw; max-height: 92vh; padding: 12px; background: #111827; color: #f9fafb; border-radius: 12px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                    <span id="trial-lightbox-title" style="font-weight:600;"></span>
                    <button class="close-btn" style="color:#fff;" onclick="TrialsModule.closeLightbox()">&times;</button>
                </div>
                <img id="trial-lightbox-img" src="" alt="Trial Photo" style="display:block; max-width:100%; max-height:70vh; margin:0 auto; border-radius:8px; object-fit:contain;">
                <div id="trial-lightbox-meta" style="margin-top:10px; font-size:0.85rem; color:#d1d5db;"></div>
            </div>
        </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalsHtml);
    }

    async function loadHierarchy() {
        try {
            const res = await trialApi('/locations/get_hierarchy.php');
            if (res.success) {
                state.hierarchy = {
                    states: res.states || [],
                    regions: res.regions || [],
                    cooperations: res.cooperations || [],
                    locations: res.locations || [],
                };
            }
        } catch (err) {
            console.error('Failed to load hierarchy for trials:', err);
        }
    }

    async function init(mountId = 'trials-module-root') {
        const role = getUserRole();
        if (role !== 'admin' && role !== 'region_manager') {
            return;
        }
        state.mountId = mountId;
        ensureModals();
        renderShell();
        if (!state.initialized) {
            state.initialized = true;
            await loadHierarchy();
        }
        await loadTrials();
    }

    function renderShell() {
        const root = document.getElementById(state.mountId);
        if (!root) return;

        root.innerHTML = `
            <div id="trials-list-view">
                <div class="card">
                    <div class="card-header">
                        <h3 class="card-title">🧪 Trial Management</h3>
                        <button class="btn btn-success" onclick="TrialsModule.openTrialModal()">+ Add New Trial</button>
                    </div>
                    <div id="trial-scope-banner-container"></div>
                    <div id="trial-stats-container" class="trial-stats-grid"></div>
                    <div class="search-bar" style="flex-wrap: wrap;">
                        <input type="text" class="search-input" id="trial-search-input" placeholder="Search plot number, name, PIC, location..." oninput="TrialsModule.onFilterChange()">
                        <select id="trial-status-filter" onchange="TrialsModule.onFilterChange()">
                            <option value="">All Statuses</option>
                            <option value="active">Active</option>
                            <option value="planned">Planned</option>
                            <option value="completed">Completed</option>
                            <option value="archived">Archived</option>
                        </select>
                        ${getUserRole() === 'admin' ? `
                        <select id="trial-ppk-filter" onchange="TrialsModule.onFilterChange()">
                            <option value="">All PPKs</option>
                        </select>` : ''}
                        <select id="trial-list-pdf-lang" class="trial-pdf-lang-select" aria-label="PDF report language" onchange="TrialsModule.setPdfLang(this.value)">
                            <option value="en"${state.pdfLang === 'en' ? ' selected' : ''}>PDF: EN</option>
                            <option value="ms"${state.pdfLang === 'ms' ? ' selected' : ''}>PDF: BM</option>
                        </select>
                        <button class="btn btn-secondary" onclick="TrialsModule.loadTrials()">🔄 Refresh</button>
                    </div>
                    <div class="table-container">
                        <table>
                            <thead>
                                <tr>
                                    <th>Plot #</th>
                                    <th>Trial Name</th>
                                    <th>Location / PPK</th>
                                    <th>In Charge</th>
                                    <th>Start Date</th>
                                    <th>Seasons</th>
                                    <th>Spray Progress</th>
                                    <th>Total Yield</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody id="trials-table-body">
                                <tr><td colspan="10" class="text-center">Loading trials...</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
            <div id="trials-detail-view" style="display:none;"></div>
        `;
    }

    function populateAdminPpkFilter() {
        const select = document.getElementById('trial-ppk-filter');
        if (!select) return;
        const current = select.value;
        const options = state.hierarchy.cooperations.map(c =>
            `<option value="${escapeAttr(c.id)}">${escapeHTML(c.cooperation_name)}${c.region_name ? ' (' + escapeHTML(c.region_name) + ')' : ''}</option>`
        ).join('');
        select.innerHTML = `<option value="">All PPKs</option>${options}`;
        select.value = current;
    }

    let filterTimer = null;
    function onFilterChange() {
        clearTimeout(filterTimer);
        filterTimer = setTimeout(() => {
            state.search = document.getElementById('trial-search-input')?.value || '';
            state.statusFilter = document.getElementById('trial-status-filter')?.value || '';
            state.cooperationFilter = document.getElementById('trial-ppk-filter')?.value || '';
            loadTrials();
        }, 200);
    }

    async function loadTrials() {
        const tbody = document.getElementById('trials-table-body');
        if (!tbody) return;

        populateAdminPpkFilter();

        const params = new URLSearchParams();
        if (state.search) params.set('search', state.search);
        if (state.statusFilter) params.set('status', state.statusFilter);
        if (state.cooperationFilter) params.set('cooperation_id', state.cooperationFilter);

        try {
            const res = await trialApi(`/trials/get_trials.php?${params.toString()}`);
            if (!res.success) {
                throw new Error(res.error || 'Failed to load trials');
            }
            state.trials = res.trials || [];
            state.scope = res.scope || null;
            renderScopeBanner();
            renderStats(res.summary || {});
            renderTrialsTable();
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="10" class="text-center" style="color:#dc2626;">${escapeHTML(err.message || 'Failed to load trials')}</td></tr>`;
        }
    }

    function renderScopeBanner() {
        const container = document.getElementById('trial-scope-banner-container');
        if (!container || !state.scope) return;

        if (state.scope.role === 'admin') {
            container.innerHTML = `
                <div class="trial-scope-banner">
                    <span><strong>Access:</strong> Admin — You can manage trials across all PPKs and regions.</span>
                    <span>Each season automatically includes <strong>5 scheduled sprays (+ optional 6th)</strong> with individual &amp; full galleries.</span>
                </div>
            `;
        } else {
            const ppk = state.scope.cooperation_name || state.scope.region_name || null;
            container.innerHTML = `
                <div class="trial-scope-banner">
                    <span><strong>PPK Scope:</strong> ${dno(ppk)} — You can only view and manage trials belonging to your respective PPK.</span>
                    <span>Each season includes <strong>5 scheduled sprays (+ optional 6th)</strong> &amp; total yield tracking.</span>
                </div>
            `;
        }
    }

    function renderStats(summary) {
        const container = document.getElementById('trial-stats-container');
        if (!container) return;

        const yieldText = summary.total_yield_kg !== null && summary.total_yield_kg !== undefined
            ? `${Number(summary.total_yield_kg).toLocaleString('en-MY', { maximumFractionDigits: 2 })} kg`
            : DNO_TEXT;

        container.innerHTML = `
            <div class="stat-card blue">
                <div class="stat-label">Total Trials</div>
                <div class="stat-value">${safeNumber(summary.total_trials, 0)}</div>
            </div>
            <div class="stat-card green">
                <div class="stat-label">Active Trials</div>
                <div class="stat-value">${safeNumber(summary.active_trials, 0)}</div>
            </div>
            <div class="stat-card purple">
                <div class="stat-label">Sprays Completed</div>
                <div class="stat-value">${safeNumber(summary.completed_sprays, 0)} / ${safeNumber(summary.total_sprays, 0)}</div>
            </div>
            <div class="stat-card orange">
                <div class="stat-label">Total Yield Recorded</div>
                <div class="stat-value" style="font-size:${summary.total_yield_kg !== null && summary.total_yield_kg !== undefined ? '1.5rem' : '1rem'};">${escapeHTML(yieldText)}</div>
            </div>
        `;
    }

    function renderTrialsTable() {
        const tbody = document.getElementById('trials-table-body');
        if (!tbody) return;

        if (!state.trials.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="10" class="text-center" style="padding: 28px; color: #6b7280;">
                        No trials found. Click <strong>+ Add New Trial</strong> to create one.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = state.trials.map(t => {
            const locationParts = [];
            if (t.location_display) locationParts.push(escapeHTML(t.location_display));
            if (t.ppk_display) locationParts.push(`<small style="color:#065f46;font-weight:600;">${escapeHTML(t.ppk_display)}</small>`);
            const locHtml = locationParts.length ? locationParts.join('<br>') : dno(null);

            const optDoneNote = Number(t.optional_completed_sprays || 0) > 0
                ? ` <small style="color:#4b5563;">(+${safeNumber(t.optional_completed_sprays)} opt)</small>`
                : '';
            const sprayHtml = t.total_sprays > 0
                ? `<span class="trial-spray-progress">${safeNumber(t.completed_sprays)}/${safeNumber(t.total_sprays)}</span>${optDoneNote} <small style="color:#6b7280;">(${safeNumber(t.photo_count)} photos)</small>`
                : dno(null);

            const plotDisplay = t.plot_count > 1
                ? `<strong>${dno(t.plot_number)}</strong> <small style="color:#059669;font-weight:600;">(+${t.plot_count - 1} more)</small>`
                : `<strong>${dno(t.plot_number)}</strong>`;
            const ownerDisplay = dno(t.person_in_charge);

            return `
                <tr>
                    <td>${plotDisplay}</td>
                    <td>${dno(t.trial_name)}</td>
                    <td>${locHtml}</td>
                    <td>${ownerDisplay}</td>
                    <td>${dno(t.start_date)}</td>
                    <td>${safeNumber(t.season_count)}</td>
                    <td>${sprayHtml}</td>
                    <td>${dnoNumber(t.total_yield_kg, 2, 'kg')}</td>
                    <td>${statusBadge(t.status)}</td>
                    <td>
                        <div class="trial-btn-group">
                            <button class="btn btn-primary trial-btn-sm" onclick="TrialsModule.openTrialDetail(${safeNumber(t.id)})">Open</button>
                            <button class="btn btn-success trial-btn-sm" onclick="TrialsModule.exportTrialPdf(${safeNumber(t.id)}, '${escapeJSString(t.plot_number || t.trial_name)}')">PDF</button>
                            <button class="btn btn-secondary trial-btn-sm" onclick="TrialsModule.openTrialModal(${safeNumber(t.id)})">Edit</button>
                            <button class="btn btn-danger trial-btn-sm" onclick="TrialsModule.deleteTrial(${safeNumber(t.id)}, '${escapeJSString(t.plot_number || t.trial_name)}')">Delete</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    // ==================== TRIAL DETAIL VIEW ====================
    async function openTrialDetail(trialId, keepSeasonId = null) {
        const listView = document.getElementById('trials-list-view');
        const detailView = document.getElementById('trials-detail-view');
        if (!listView || !detailView) return;

        listView.style.display = 'none';
        detailView.style.display = 'block';
        detailView.innerHTML = `<div class="card"><p style="text-align:center; padding:30px;">Loading trial details...</p></div>`;

        try {
            const res = await trialApi(`/trials/get_trial_detail.php?id=${encodeURIComponent(trialId)}`);
            if (!res.success || !res.trial) {
                throw new Error(res.error || 'Failed to load trial details');
            }
            state.activeTrial = res.trial;

            const seasons = res.trial.seasons || [];
            if (keepSeasonId && seasons.some(s => Number(s.id) === Number(keepSeasonId))) {
                state.activeSeasonId = Number(keepSeasonId);
            } else if (state.activeSeasonId && seasons.some(s => Number(s.id) === Number(state.activeSeasonId))) {
                // keep current
            } else {
                state.activeSeasonId = seasons.length ? Number(seasons[0].id) : null;
            }
            state.galleryFilterSpray = 'all';
            renderTrialDetail();
        } catch (err) {
            toastError(err.message || 'Failed to load trial');
            backToList();
        }
    }

    function backToList() {
        state.activeTrial = null;
        state.activeSeasonId = null;
        const listView = document.getElementById('trials-list-view');
        const detailView = document.getElementById('trials-detail-view');
        if (listView) listView.style.display = 'block';
        if (detailView) detailView.style.display = 'none';
        loadTrials();
    }

    function renderTrialDetail() {
        const detailView = document.getElementById('trials-detail-view');
        const t = state.activeTrial;
        if (!detailView || !t) return;

        const seasons = t.seasons || [];
        const activeSeason = seasons.find(s => Number(s.id) === Number(state.activeSeasonId)) || null;

        const seasonTabsHtml = seasons.map(s => `
            <button class="trial-season-tab ${Number(s.id) === Number(state.activeSeasonId) ? 'active' : ''}"
                onclick="TrialsModule.selectSeason(${safeNumber(s.id)})">
                ${escapeHTML(s.year)} Season ${escapeHTML(s.season)}
                <small style="opacity:0.85;">(${safeNumber(s.photo_count)} photos)</small>
            </button>
        `).join('');

        detailView.innerHTML = `
            <div class="card">
                <div style="margin-bottom: 14px;">
                    <button class="btn btn-secondary trial-btn-sm" onclick="TrialsModule.backToList()">← Back to All Trials</button>
                </div>

                <div class="trial-detail-header">
                    <div class="trial-detail-top">
                        <div>
                            <h2 class="trial-detail-title">🧪 ${dno(t.trial_name)}</h2>
                            <div class="trial-detail-subtitle">
                                Plot Number: <strong>${dno(t.plot_number)}</strong> &nbsp;|&nbsp; ${statusBadge(t.status)}
                            </div>
                        </div>
                        <div class="trial-btn-group">
                            <select id="trial-detail-pdf-lang" class="trial-pdf-lang-select" aria-label="PDF report language" onchange="TrialsModule.setPdfLang(this.value)">
                                <option value="en"${state.pdfLang === 'en' ? ' selected' : ''}>EN</option>
                                <option value="ms"${state.pdfLang === 'ms' ? ' selected' : ''}>Bahasa Melayu</option>
                            </select>
                            <button class="btn btn-primary trial-btn-sm" onclick="TrialsModule.exportTrialPdf(${safeNumber(t.id)}, '${escapeJSString(t.plot_number || t.trial_name)}')">📄 Export PDF Report</button>
                            <button class="btn btn-secondary trial-btn-sm" onclick="TrialsModule.openTrialModal(${safeNumber(t.id)})">✏️ Edit Trial</button>
                            <button class="btn btn-danger trial-btn-sm" onclick="TrialsModule.deleteTrial(${safeNumber(t.id)}, '${escapeJSString(t.plot_number || t.trial_name)}')">🗑️ Delete</button>
                        </div>
                    </div>

                    <div class="trial-meta-grid">
                        <div class="trial-meta-item">
                            <div class="trial-meta-label">Location</div>
                            <div class="trial-meta-value">${dno(t.location_display)}</div>
                        </div>
                        <div class="trial-meta-item">
                            <div class="trial-meta-label">PPK / Cooperation</div>
                            <div class="trial-meta-value">${dno(t.ppk_display)}</div>
                        </div>
                        <div class="trial-meta-item">
                            <div class="trial-meta-label">Region / Authority</div>
                            <div class="trial-meta-value">${dno(t.region_display)}</div>
                        </div>
                        <div class="trial-meta-item">
                            <div class="trial-meta-label">Person In Charge</div>
                            <div class="trial-meta-value">${dno(t.person_in_charge)}</div>
                        </div>
                        <div class="trial-meta-item">
                            <div class="trial-meta-label">PIC Phone</div>
                            <div class="trial-meta-value">${dno(t.pic_phone)}</div>
                        </div>
                        <div class="trial-meta-item">
                            <div class="trial-meta-label">Trial Date</div>
                            <div class="trial-meta-value">${dno(t.start_date)}</div>
                        </div>
                        <div class="trial-meta-item">
                            <div class="trial-meta-label">Paddy Variety</div>
                            <div class="trial-meta-value">${dno(t.variety)}</div>
                        </div>
                        <div class="trial-meta-item">
                            <div class="trial-meta-label">Area (ha)</div>
                            <div class="trial-meta-value">${dnoNumber(t.area_ha, 4, 'ha')}</div>
                        </div>
                    </div>

                    <div class="trial-notes-box">
                        <strong>Plots &amp; Owners / Participants (${(t.plots || []).length}):</strong>
                        ${(t.plots && t.plots.length)
                            ? `<div class="table-container" style="margin-top:8px;">
                                <table style="font-size:0.86rem;">
                                    <thead>
                                        <tr>
                                            <th style="width:48px;">#</th>
                                            <th>Plot Number</th>
                                            <th>Owner / Participant</th>
                                            <th>Phone Number</th>
                                            <th style="text-align:right;">Area (ha)</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${t.plots.map((pl, idx) => `
                                            <tr>
                                                <td>${idx + 1}</td>
                                                <td><strong>${dno(pl.plot_number)}</strong></td>
                                                <td>${dno(pl.owner_name)}</td>
                                                <td>${dno(pl.owner_phone)}</td>
                                                <td style="text-align:right;">${dnoNumber(pl.area_ha, 4, 'ha')}</td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                    <tfoot>
                                        <tr style="background:#ecfdf5;font-weight:700;">
                                            <td colspan="4" style="text-align:right;">Total Trial Area</td>
                                            <td style="text-align:right;">${dnoNumber(t.area_ha, 4, 'ha')}</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>`
                            : `<div style="margin-top:6px;">${dno(null)}</div>`
                        }
                    </div>

                    <div class="trial-notes-box">
                        <strong>Treatment / Protocol Notes:</strong><br>
                        ${t.treatment_notes ? formatTextWithBreaks(t.treatment_notes) : dno(null)}
                    </div>
                </div>

                <!-- Season Bar -->
                <div class="trial-season-bar">
                    <div class="trial-season-tabs">
                        ${seasonTabsHtml || `<span style="color:#6b7280;font-size:0.9rem;">No seasons added yet.</span>`}
                    </div>
                    <button class="btn btn-success trial-btn-sm" onclick="TrialsModule.openSeasonModal()">+ Add Season (5 Sprays)</button>
                </div>

                <div id="trial-active-season-content">
                    ${activeSeason ? renderSeasonContent(activeSeason) : `
                        <div class="trial-empty-gallery" style="padding: 32px;">
                            No season recorded for this trial yet. Click <strong>+ Add Season (5 Sprays)</strong> to begin tracking sprays, galleries, and total yield.
                        </div>
                    `}
                </div>
            </div>
        `;
    }

    function renderSeasonContent(season) {
        const sprays = season.sprays || [];
        const fullGallery = season.full_gallery || [];
        const completedCount = sprays.filter(sp => Number(sp.spray_number) <= 5 && sp.status === 'completed').length;
        const optionalCompleted = sprays.some(sp => Number(sp.spray_number) === 6 && sp.status === 'completed');
        const optionalNote = optionalCompleted ? ' <small style="color:#4b5563;">(+ optional #6 completed)</small>' : '';

        const yieldCompare = (season.total_yield_kg !== null && season.control_yield_kg !== null && season.control_yield_kg > 0)
            ? (() => {
                const diff = season.total_yield_kg - season.control_yield_kg;
                const pct = (diff / season.control_yield_kg) * 100;
                const sign = diff >= 0 ? '+' : '';
                return `<span style="font-size:0.85rem;font-weight:600;color:${diff >= 0 ? '#059669' : '#dc2626'};">(${sign}${diff.toFixed(2)} kg / ${sign}${pct.toFixed(1)}% vs control)</span>`;
            })()
            : '';

        return `
            <div class="trial-season-summary">
                <div class="trial-season-summary-header">
                    <div>
                        <h3 style="margin:0;color:#065f46;">${escapeHTML(season.year)} — Season ${escapeHTML(season.season)} &nbsp; ${statusBadge(season.status)}</h3>
                        <div style="font-size:0.85rem;color:#374151;margin-top:4px;">
                            Scheduled Sprays Completed: <strong>${completedCount} / 5</strong>${optionalNote} &nbsp;|&nbsp; Total Season Photos: <strong>${fullGallery.length}</strong>
                        </div>
                    </div>
                    <div class="trial-btn-group">
                        <button class="btn btn-primary trial-btn-sm" onclick="TrialsModule.openSeasonModal(${safeNumber(season.id)})">✏️ Edit Yield &amp; Season</button>
                        <button class="btn btn-danger trial-btn-sm" onclick="TrialsModule.deleteSeason(${safeNumber(season.id)})">🗑️ Delete Season</button>
                    </div>
                </div>

                <div class="trial-meta-grid">
                    <div class="trial-meta-item">
                        <div class="trial-meta-label">Total Yield (Season)</div>
                        <div class="trial-yield-highlight">${dnoNumber(season.total_yield_kg, 2, 'kg')}</div>
                        ${yieldCompare}
                    </div>
                    <div class="trial-meta-item">
                        <div class="trial-meta-label">Yield per Hectare</div>
                        <div class="trial-meta-value">${dnoNumber(season.yield_per_ha_kg, 2, 'kg/ha')}</div>
                    </div>
                    <div class="trial-meta-item">
                        <div class="trial-meta-label">Control Plot Yield</div>
                        <div class="trial-meta-value">${dnoNumber(season.control_yield_kg, 2, 'kg')}</div>
                    </div>
                    <div class="trial-meta-item">
                        <div class="trial-meta-label">Season Start Date</div>
                        <div class="trial-meta-value">${dno(season.season_start_date)}</div>
                    </div>
                    <div class="trial-meta-item">
                        <div class="trial-meta-label">Harvest Date</div>
                        <div class="trial-meta-value">${dno(season.harvest_date)}</div>
                    </div>
                </div>

                <div style="margin-top:10px;font-size:0.88rem;color:#374151;">
                    <strong>Season Notes:</strong> ${season.notes ? formatTextWithBreaks(season.notes) : dno(null)}
                </div>
            </div>

            <div class="trial-subtabs">
                <button class="trial-subtab-btn ${state.activeSubTab === 'sprays' ? 'active' : ''}"
                    onclick="TrialsModule.switchSubTab('sprays')">
                    💧 5 Scheduled Sprays (+ Optional 6th) &amp; Galleries
                </button>
                <button class="trial-subtab-btn ${state.activeSubTab === 'gallery' ? 'active' : ''}"
                    onclick="TrialsModule.switchSubTab('gallery')">
                    🖼️ Full Season Gallery (${fullGallery.length})
                </button>
            </div>

            ${state.activeSubTab === 'sprays' ? renderSpraysGrid(sprays) : renderFullGallery(fullGallery)}
        `;
    }

    function renderSpraysGrid(sprays) {
        return `
            <div class="trial-sprays-grid">
                ${sprays.map(sp => {
                    const photos = sp.photos || [];
                    const thumbsHtml = photos.length
                        ? `<div class="trial-thumb-grid">
                            ${photos.map(p => `
                                <div class="trial-thumb-item">
                                    <img src="${safeImageUrl(p.filepath)}" alt="Spray ${safeNumber(sp.spray_number)} photo"
                                        onclick="TrialsModule.openLightbox(${safeNumber(p.id)})">
                                    <button class="trial-thumb-delete" title="Delete photo"
                                        onclick="TrialsModule.deletePhoto(${safeNumber(p.id)})">&times;</button>
                                </div>
                            `).join('')}
                        </div>`
                        : `<div class="trial-empty-gallery">${DNO_TEXT} — No photos uploaded for Spray #${safeNumber(sp.spray_number)}</div>`;

                    const isOptional = Number(sp.spray_number) === 6;
                    const optBadge = isOptional ? '<span class="trial-optional-badge">Optional</span>' : '';
                    return `
                        <div class="trial-spray-card${isOptional ? ' trial-spray-card-optional' : ''}">
                            <div class="trial-spray-header">
                                <h4 class="trial-spray-title">Spray #${safeNumber(sp.spray_number)}${optBadge}</h4>
                                ${statusBadge(sp.status)}
                            </div>

                            <div class="trial-spray-fields">
                                <div>
                                    <div class="trial-spray-field-label">Scheduled Date</div>
                                    <div class="trial-spray-field-val">${dno(sp.scheduled_date)}</div>
                                </div>
                                <div>
                                    <div class="trial-spray-field-label">Actual Date</div>
                                    <div class="trial-spray-field-val">${dno(sp.actual_date)}</div>
                                </div>
                                <div>
                                    <div class="trial-spray-field-label">DAS</div>
                                    <div class="trial-spray-field-val">${sp.days_after_sowing !== null && sp.days_after_sowing !== '' ? escapeHTML(sp.days_after_sowing) + ' days' : dno(null)}</div>
                                </div>
                                <div>
                                    <div class="trial-spray-field-label">Weather</div>
                                    <div class="trial-spray-field-val">${dno(sp.weather_condition)}</div>
                                </div>
                                <div>
                                    <div class="trial-spray-field-label">Product Used</div>
                                    <div class="trial-spray-field-val">${dno(sp.product_used)}</div>
                                </div>
                                <div>
                                    <div class="trial-spray-field-label">Dosage</div>
                                    <div class="trial-spray-field-val">${dno(sp.dosage)}</div>
                                </div>
                            </div>

                            <div style="font-size:0.84rem;color:#374151;">
                                <div class="trial-spray-field-label">Remarks</div>
                                <div class="trial-spray-field-val">${sp.remarks ? formatTextWithBreaks(sp.remarks) : dno(null)}</div>
                            </div>

                            <div class="trial-btn-group">
                                <button class="btn btn-secondary trial-btn-sm" onclick="TrialsModule.openSprayModal(${safeNumber(sp.id)})">✏️ Edit Spray</button>
                                <button class="btn btn-success trial-btn-sm" onclick="TrialsModule.openUploadModal(${safeNumber(sp.id)}, ${safeNumber(sp.spray_number)})">📷 Upload Photos</button>
                            </div>

                            <div class="trial-spray-gallery-header">
                                <span>Spray #${safeNumber(sp.spray_number)} Gallery</span>
                                <span>${photos.length} photo(s)</span>
                            </div>
                            ${thumbsHtml}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    function renderFullGallery(fullGallery) {
        const filterChips = [
            `<button class="trial-filter-chip ${state.galleryFilterSpray === 'all' ? 'active' : ''}" onclick="TrialsModule.setGalleryFilter('all')">All Sprays (${fullGallery.length})</button>`,
            ...[1, 2, 3, 4, 5, 6].map(n => {
                const count = fullGallery.filter(p => Number(p.spray_number) === n).length;
                const label = n === 6 ? `Spray #${n} (Optional)` : `Spray #${n}`;
                return `<button class="trial-filter-chip ${String(state.galleryFilterSpray) === String(n) ? 'active' : ''}" onclick="TrialsModule.setGalleryFilter('${n}')">${label} (${count})</button>`;
            }),
        ].join('');

        const filtered = state.galleryFilterSpray === 'all'
            ? fullGallery
            : fullGallery.filter(p => String(p.spray_number) === String(state.galleryFilterSpray));

        const gridHtml = filtered.length
            ? `<div class="trial-full-gallery-grid">
                ${filtered.map(p => `
                    <div class="trial-photo-card">
                        <img src="${safeImageUrl(p.filepath)}" alt="Spray ${safeNumber(p.spray_number)} photo"
                            onclick="TrialsModule.openLightbox(${safeNumber(p.id)})">
                        <div class="trial-photo-card-body">
                            <span class="trial-photo-spray-tag">Spray #${safeNumber(p.spray_number)}</span>
                            <div><strong>Caption:</strong> ${dno(p.caption)}</div>
                            <div><strong>Date:</strong> ${dno(p.taken_at)}</div>
                            <div><strong>By:</strong> ${dno(p.uploaded_by_name)}</div>
                            ${p.latitude && p.longitude ? `<div style="color:#059669;font-size:0.75rem;">📍 ${Number(p.latitude).toFixed(5)}, ${Number(p.longitude).toFixed(5)}</div>` : ''}
                            <div class="trial-photo-actions">
                                <button class="btn btn-primary trial-btn-sm" onclick="TrialsModule.openLightbox(${safeNumber(p.id)})">View</button>
                                <button class="btn btn-danger trial-btn-sm" onclick="TrialsModule.deletePhoto(${safeNumber(p.id)})">Delete</button>
                            </div>
                        </div>
                    </div>
                `).join('')}
            </div>`
            : `<div class="trial-empty-gallery" style="padding:36px;">${DNO_TEXT} — No photos available for this selection.</div>`;

        return `
            <div class="trial-gallery-filters">${filterChips}</div>
            ${gridHtml}
        `;
    }

    function selectSeason(seasonId) {
        state.activeSeasonId = Number(seasonId);
        state.galleryFilterSpray = 'all';
        renderTrialDetail();
    }

    function switchSubTab(tab) {
        state.activeSubTab = tab;
        renderTrialDetail();
    }

    function setGalleryFilter(filterVal) {
        state.galleryFilterSpray = filterVal;
        renderTrialDetail();
    }

    // ==================== LOCATION DROPDOWN CASCADE ====================
    function populateRegionDropdown(selectedRegionId = '') {
        const select = document.getElementById('trial-region-id');
        if (!select) return;
        const opts = state.hierarchy.regions.map(r =>
            `<option value="${escapeAttr(r.id)}">${escapeHTML(r.region_name)}${r.authority ? ' - ' + escapeHTML(r.authority) : ''}</option>`
        ).join('');
        select.innerHTML = `<option value="">Select Region</option>${opts}`;
        select.value = selectedRegionId ? String(selectedRegionId) : '';
    }

    function onRegionSelectChange(selectedCoopId = '', selectedLocId = '') {
        const regionId = document.getElementById('trial-region-id')?.value || '';
        const coopSelect = document.getElementById('trial-coop-id');
        if (!coopSelect) return;

        const coops = regionId
            ? state.hierarchy.cooperations.filter(c => String(c.region_id) === String(regionId))
            : state.hierarchy.cooperations;

        coopSelect.innerHTML = `<option value="">Select PPK</option>` + coops.map(c =>
            `<option value="${escapeAttr(c.id)}">${escapeHTML(c.cooperation_name)}</option>`
        ).join('');
        coopSelect.value = selectedCoopId ? String(selectedCoopId) : '';
        onCoopSelectChange(selectedLocId);
    }

    function onCoopSelectChange(selectedLocId = '') {
        const coopId = document.getElementById('trial-coop-id')?.value || '';
        const locSelect = document.getElementById('trial-location-id');
        if (!locSelect) return;

        const locs = coopId
            ? state.hierarchy.locations.filter(l => String(l.cooperation_id) === String(coopId))
            : state.hierarchy.locations;

        locSelect.innerHTML = `<option value="">Select Location</option>` + locs.map(l =>
            `<option value="${escapeAttr(l.id)}">${escapeHTML(l.location_name)}</option>`
        ).join('');
        locSelect.value = selectedLocId ? String(selectedLocId) : '';
    }

    // ==================== MULTIPLE PLOT ROWS ====================
    function recalcTotalPlotArea() {
        const container = document.getElementById('trial-plots-rows');
        const totalEl = document.getElementById('trial-plots-total-area');
        const areaInput = document.getElementById('trial-area-ha');
        if (!container) return;

        let sum = 0;
        let hasAny = false;
        container.querySelectorAll('.trial-row-area-ha').forEach(inp => {
            const raw = inp.value.trim();
            if (raw !== '' && !Number.isNaN(Number(raw))) {
                sum += Number(raw);
                hasAny = true;
            }
        });

        const formatted = hasAny ? (Math.round(sum * 10000) / 10000).toFixed(4) : '';
        if (areaInput) areaInput.value = formatted;
        if (totalEl) totalEl.textContent = hasAny ? `${formatted} ha` : DNO_TEXT;
    }

    function addPlotRow(plot = {}) {
        const container = document.getElementById('trial-plots-rows');
        if (!container) return;
        const row = document.createElement('div');
        row.className = 'trial-plot-row';
        row.innerHTML = `
            <input type="text" class="form-control trial-row-plot-number" placeholder="Plot Number (optional)" value="${escapeAttr(plot.plot_number || '')}">
            <input type="text" class="form-control trial-row-owner-name" placeholder="Owner / Participant (optional)" value="${escapeAttr(plot.owner_name || '')}">
            <input type="tel" class="form-control trial-row-owner-phone" placeholder="Phone (optional)" value="${escapeAttr(plot.owner_phone || '')}">
            <input type="number" step="0.0001" min="0" class="form-control trial-row-area-ha" placeholder="Area (ha)" value="${escapeAttr(plot.area_ha ?? '')}" oninput="TrialsModule.recalcTotalPlotArea()">
            <button type="button" class="trial-plot-remove-btn" title="Remove plot" onclick="this.parentElement.remove(); TrialsModule.recalcTotalPlotArea();">&times;</button>
        `;
        container.appendChild(row);
        recalcTotalPlotArea();
    }

    function collectPlotRows() {
        const container = document.getElementById('trial-plots-rows');
        if (!container) return [];
        const rows = Array.from(container.querySelectorAll('.trial-plot-row'));
        return rows.map(row => ({
            plot_number: row.querySelector('.trial-row-plot-number')?.value.trim() || '',
            owner_name: row.querySelector('.trial-row-owner-name')?.value.trim() || '',
            owner_phone: row.querySelector('.trial-row-owner-phone')?.value.trim() || '',
            area_ha: row.querySelector('.trial-row-area-ha')?.value.trim() || '',
        })).filter(p => p.plot_number || p.owner_name || p.owner_phone || p.area_ha !== '');
    }

    // ==================== ADD / EDIT TRIAL MODAL ====================
    async function openTrialModal(trialId = null) {
        ensureModals();
        const errEl = document.getElementById('trial-form-error');
        errEl.style.display = 'none';

        const isEdit = Boolean(trialId);
        let trial = null;
        if (isEdit) {
            if (state.activeTrial && Number(state.activeTrial.id) === Number(trialId)) {
                trial = state.activeTrial;
            } else {
                try {
                    const detail = await trialApi(`/trials/get_trial_detail.php?id=${encodeURIComponent(trialId)}`);
                    if (detail.success && detail.trial) {
                        trial = detail.trial;
                    }
                } catch (_) {
                    trial = state.trials.find(t => Number(t.id) === Number(trialId));
                }
            }
        }

        document.getElementById('trial-form-modal-title').textContent = isEdit ? 'Edit Trial' : 'Add New Trial';
        document.getElementById('trial-form-id').value = isEdit && trial ? trial.id : '';
        document.getElementById('trial-name').value = trial?.trial_name || '';
        document.getElementById('trial-pic').value = trial?.person_in_charge || '';
        document.getElementById('trial-pic-phone').value = trial?.pic_phone || '';

        const plotsContainer = document.getElementById('trial-plots-rows');
        plotsContainer.innerHTML = '';
        if (trial && Array.isArray(trial.plots) && trial.plots.length > 0) {
            trial.plots.forEach(p => addPlotRow(p));
        } else if (trial && (trial.plot_number || trial.area_ha !== null)) {
            addPlotRow({
                plot_number: trial.plot_number || '',
                owner_name: '',
                owner_phone: '',
                area_ha: trial.area_ha ?? '',
            });
        } else {
            addPlotRow();
        }
        recalcTotalPlotArea();

        document.getElementById('trial-start-date').value = trial?.start_date || '';
        document.getElementById('trial-status').value = trial?.status || 'active';
        document.getElementById('trial-location-text').value = trial?.location_text || '';
        document.getElementById('trial-variety').value = trial?.variety || '';
        document.getElementById('trial-area-ha').value = trial?.area_ha ?? '';
        document.getElementById('trial-treatment-notes').value = trial?.treatment_notes || '';
        document.getElementById('trial-initial-season-row').style.display = isEdit ? 'none' : 'grid';

        const defaultRegionId = trial?.region_id || (state.scope?.role === 'region_manager' ? state.scope?.region_id : '') || '';
        const defaultCoopId = trial?.cooperation_id || (state.scope?.role === 'region_manager' ? state.scope?.cooperation_id : '') || '';
        const defaultLocId = trial?.location_id || '';

        populateRegionDropdown(defaultRegionId);
        onRegionSelectChange(defaultCoopId, defaultLocId);

        // Lock region/PPK for region_manager if mapped
        const regionSel = document.getElementById('trial-region-id');
        const coopSel = document.getElementById('trial-coop-id');
        if (state.scope?.role === 'region_manager' && state.scope?.cooperation_id) {
            regionSel.disabled = true;
            coopSel.disabled = true;
        } else {
            regionSel.disabled = false;
            coopSel.disabled = false;
        }

        document.getElementById('trial-form-modal').classList.add('active');
    }

    function closeTrialModal() {
        document.getElementById('trial-form-modal')?.classList.remove('active');
    }

    async function submitTrial() {
        const errEl = document.getElementById('trial-form-error');
        errEl.style.display = 'none';

        const id = document.getElementById('trial-form-id').value;
        const plots = collectPlotRows();
        const payload = {
            id: id || null,
            trial_name: document.getElementById('trial-name').value.trim(),
            plots,
            plot_number: plots[0]?.plot_number || '',
            person_in_charge: document.getElementById('trial-pic').value.trim(),
            pic_phone: document.getElementById('trial-pic-phone').value.trim(),
            start_date: document.getElementById('trial-start-date').value,
            status: document.getElementById('trial-status').value,
            region_id: document.getElementById('trial-region-id').value || null,
            cooperation_id: document.getElementById('trial-coop-id').value || null,
            location_id: document.getElementById('trial-location-id').value || null,
            location_text: document.getElementById('trial-location-text').value.trim(),
            variety: document.getElementById('trial-variety').value.trim(),
            area_ha: document.getElementById('trial-area-ha').value,
            treatment_notes: document.getElementById('trial-treatment-notes').value.trim(),
        };

        if (!id) {
            payload.initial_year = document.getElementById('trial-init-year').value;
            payload.initial_season = document.getElementById('trial-init-season').value;
        }

        if (!payload.trial_name) {
            errEl.textContent = 'Trial name (title) is required.';
            errEl.style.display = 'block';
            return;
        }

        try {
            const res = await trialApi('/trials/save_trial.php', {
                method: 'POST',
                body: JSON.stringify(payload),
                showLoading: true,
            }, 'Saving trial...');
            if (!res.success) throw new Error(res.error || 'Failed to save trial');

            closeTrialModal();
            toastSuccess(res.message || 'Trial saved');

            if (state.activeTrial && Number(state.activeTrial.id) === Number(res.trial_id)) {
                openTrialDetail(res.trial_id, state.activeSeasonId);
            } else {
                loadTrials();
            }
        } catch (err) {
            errEl.textContent = err.message || 'Error saving trial';
            errEl.style.display = 'block';
        }
    }

    async function deleteTrial(trialId, plotNumber) {
        if (!confirm(`Delete trial "${plotNumber}" and all its seasons, sprays, and photos?`)) return;
        try {
            const res = await trialApi('/trials/delete_trial.php', {
                method: 'POST',
                body: JSON.stringify({ id: trialId }),
                showLoading: true,
            }, 'Deleting trial...');
            if (!res.success) throw new Error(res.error || 'Failed to delete trial');
            toastSuccess('Trial deleted');
            if (state.activeTrial && Number(state.activeTrial.id) === Number(trialId)) {
                backToList();
            } else {
                loadTrials();
            }
        } catch (err) {
            toastError(err.message || 'Failed to delete trial');
        }
    }

    // ==================== ADD / EDIT SEASON MODAL ====================
    function openSeasonModal(seasonId = null) {
        if (!state.activeTrial) return;
        const errEl = document.getElementById('trial-season-error');
        errEl.style.display = 'none';

        const season = seasonId
            ? (state.activeTrial.seasons || []).find(s => Number(s.id) === Number(seasonId))
            : null;
        const isEdit = Boolean(season);

        document.getElementById('trial-season-modal-title').textContent = isEdit
            ? `Edit ${season.year} Season ${season.season} Yield & Details`
            : 'Add New Season (5 scheduled sprays + optional 6th)';
        document.getElementById('trial-season-id').value = isEdit ? season.id : '';

        const yearInput = document.getElementById('season-year');
        const seasonSelect = document.getElementById('season-number');
        yearInput.value = isEdit ? season.year : new Date().getFullYear();
        seasonSelect.value = isEdit ? season.season : '1';
        yearInput.disabled = isEdit;
        seasonSelect.disabled = isEdit;

        document.getElementById('season-start-date').value = season?.season_start_date || '';
        document.getElementById('season-harvest-date').value = season?.harvest_date || '';
        document.getElementById('season-total-yield').value = season?.total_yield_kg ?? '';
        document.getElementById('season-yield-per-ha').value = season?.yield_per_ha_kg ?? '';
        document.getElementById('season-control-yield').value = season?.control_yield_kg ?? '';
        document.getElementById('season-status').value = season?.status || 'ongoing';
        document.getElementById('season-notes').value = season?.notes || '';

        document.getElementById('trial-season-modal').classList.add('active');
    }

    function closeSeasonModal() {
        document.getElementById('trial-season-modal')?.classList.remove('active');
    }

    async function submitSeason() {
        if (!state.activeTrial) return;
        const errEl = document.getElementById('trial-season-error');
        errEl.style.display = 'none';

        const seasonId = document.getElementById('trial-season-id').value;
        const payload = {
            id: seasonId || null,
            trial_id: state.activeTrial.id,
            year: document.getElementById('season-year').value,
            season: document.getElementById('season-number').value,
            season_start_date: document.getElementById('season-start-date').value,
            harvest_date: document.getElementById('season-harvest-date').value,
            total_yield_kg: document.getElementById('season-total-yield').value,
            yield_per_ha_kg: document.getElementById('season-yield-per-ha').value,
            control_yield_kg: document.getElementById('season-control-yield').value,
            status: document.getElementById('season-status').value,
            notes: document.getElementById('season-notes').value.trim(),
        };

        try {
            const res = await trialApi('/trials/save_season.php', {
                method: 'POST',
                body: JSON.stringify(payload),
                showLoading: true,
            }, 'Saving season...');
            if (!res.success) throw new Error(res.error || 'Failed to save season');
            closeSeasonModal();
            toastSuccess(res.message || 'Season saved');
            openTrialDetail(state.activeTrial.id, res.season_id || state.activeSeasonId);
        } catch (err) {
            errEl.textContent = err.message || 'Error saving season';
            errEl.style.display = 'block';
        }
    }

    async function deleteSeason(seasonId) {
        if (!state.activeTrial) return;
        if (!confirm('Delete this season and all its scheduled sprays and photos?')) return;
        try {
            const res = await trialApi('/trials/delete_season.php', {
                method: 'POST',
                body: JSON.stringify({ id: seasonId }),
                showLoading: true,
            }, 'Deleting season...');
            if (!res.success) throw new Error(res.error || 'Failed to delete season');
            toastSuccess('Season deleted');
            openTrialDetail(state.activeTrial.id);
        } catch (err) {
            toastError(err.message || 'Failed to delete season');
        }
    }

    // ==================== EDIT SPRAY MODAL ====================
    function findSpray(sprayId) {
        const seasons = state.activeTrial?.seasons || [];
        for (const s of seasons) {
            const found = (s.sprays || []).find(sp => Number(sp.id) === Number(sprayId));
            if (found) return found;
        }
        return null;
    }

    function openSprayModal(sprayId) {
        const sp = findSpray(sprayId);
        if (!sp) return;
        const errEl = document.getElementById('trial-spray-error');
        errEl.style.display = 'none';

        document.getElementById('trial-spray-modal-title').textContent = Number(sp.spray_number) === 6
            ? `Edit Spray #6 (Optional)`
            : `Edit Scheduled Spray #${sp.spray_number}`;
        document.getElementById('spray-form-id').value = sp.id;
        document.getElementById('spray-scheduled-date').value = sp.scheduled_date || '';
        document.getElementById('spray-actual-date').value = sp.actual_date || '';
        document.getElementById('spray-das').value = sp.days_after_sowing ?? '';
        document.getElementById('spray-status').value = sp.status || 'pending';
        document.getElementById('spray-product').value = sp.product_used || '';
        document.getElementById('spray-dosage').value = sp.dosage || '';
        document.getElementById('spray-weather').value = sp.weather_condition || '';
        document.getElementById('spray-remarks').value = sp.remarks || '';

        document.getElementById('trial-spray-modal').classList.add('active');
    }

    function closeSprayModal() {
        document.getElementById('trial-spray-modal')?.classList.remove('active');
    }

    async function submitSpray() {
        const errEl = document.getElementById('trial-spray-error');
        errEl.style.display = 'none';

        const payload = {
            id: document.getElementById('spray-form-id').value,
            scheduled_date: document.getElementById('spray-scheduled-date').value,
            actual_date: document.getElementById('spray-actual-date').value,
            days_after_sowing: document.getElementById('spray-das').value,
            status: document.getElementById('spray-status').value,
            product_used: document.getElementById('spray-product').value.trim(),
            dosage: document.getElementById('spray-dosage').value.trim(),
            weather_condition: document.getElementById('spray-weather').value.trim(),
            remarks: document.getElementById('spray-remarks').value.trim(),
        };

        try {
            const res = await trialApi('/trials/save_spray.php', {
                method: 'POST',
                body: JSON.stringify(payload),
                showLoading: true,
            }, 'Saving spray...');
            if (!res.success) throw new Error(res.error || 'Failed to save spray');
            closeSprayModal();
            toastSuccess('Spray schedule updated');
            openTrialDetail(state.activeTrial.id, state.activeSeasonId);
        } catch (err) {
            errEl.textContent = err.message || 'Error saving spray';
            errEl.style.display = 'block';
        }
    }

    // ==================== UPLOAD / DELETE PHOTOS ====================
    function openUploadModal(sprayId, sprayNumber) {
        const errEl = document.getElementById('trial-upload-error');
        errEl.style.display = 'none';
        document.getElementById('trial-upload-modal-title').textContent = Number(sprayNumber) === 6
            ? `Upload Photos — Spray #6 (Optional)`
            : `Upload Photos — Spray #${sprayNumber}`;
        document.getElementById('upload-spray-id').value = sprayId;
        document.getElementById('upload-spray-files').value = '';
        document.getElementById('upload-spray-date').value = new Date().toISOString().split('T')[0];
        document.getElementById('upload-spray-caption').value = '';
        document.getElementById('trial-upload-modal').classList.add('active');
    }

    function closeUploadModal() {
        document.getElementById('trial-upload-modal')?.classList.remove('active');
    }

    async function submitSprayPhotos() {
        const errEl = document.getElementById('trial-upload-error');
        errEl.style.display = 'none';

        const filesInput = document.getElementById('upload-spray-files');
        if (!filesInput.files || filesInput.files.length === 0) {
            errEl.textContent = 'Please select at least one photo file.';
            errEl.style.display = 'block';
            return;
        }

        const formData = new FormData();
        formData.append('spray_id', document.getElementById('upload-spray-id').value);
        formData.append('taken_at', document.getElementById('upload-spray-date').value);
        formData.append('caption', document.getElementById('upload-spray-caption').value.trim());
        for (const file of filesInput.files) {
            formData.append('photos[]', file);
        }

        try {
            const res = await trialApi('/trials/upload_spray_photo.php', {
                method: 'POST',
                body: formData,
                showLoading: true,
            }, 'Uploading photo(s)...');
            if (!res.success) throw new Error(res.error || 'Upload failed');
            closeUploadModal();
            toastSuccess(res.message || 'Photo(s) uploaded');
            if (res.errors && res.errors.length) {
                toastError('Some files skipped: ' + res.errors.join('; '));
            }
            openTrialDetail(state.activeTrial.id, state.activeSeasonId);
        } catch (err) {
            errEl.textContent = err.message || 'Failed to upload photos';
            errEl.style.display = 'block';
        }
    }

    async function deletePhoto(photoId) {
        if (!confirm('Delete this trial photo?')) return;
        try {
            const res = await trialApi('/trials/delete_spray_photo.php', {
                method: 'POST',
                body: JSON.stringify({ id: photoId }),
                showLoading: true,
            }, 'Deleting photo...');
            if (!res.success) throw new Error(res.error || 'Failed to delete photo');
            toastSuccess('Photo deleted');
            openTrialDetail(state.activeTrial.id, state.activeSeasonId);
        } catch (err) {
            toastError(err.message || 'Failed to delete photo');
        }
    }

    function setPdfLang(lang) {
        const normalized = lang === 'ms' ? 'ms' : 'en';
        state.pdfLang = normalized;
        const listSel = document.getElementById('trial-list-pdf-lang');
        const detailSel = document.getElementById('trial-detail-pdf-lang');
        if (listSel && listSel.value !== normalized) listSel.value = normalized;
        if (detailSel && detailSel.value !== normalized) detailSel.value = normalized;
    }

    async function exportTrialPdf(trialId, label = 'trial', lang = null) {
        const API_BASE = window.API_BASE || '/api';
        const token = localStorage.getItem('token');
        const selectedLang = (lang === 'ms' || lang === 'en') ? lang : (state.pdfLang === 'ms' ? 'ms' : 'en');
        try {
            if (window.UI?.loading) UI.loading.show(selectedLang === 'ms' ? 'Menjana laporan PDF...' : 'Generating PDF report...');
            const response = await fetch(`${API_BASE}/trials/export_trial_pdf.php?id=${encodeURIComponent(trialId)}&lang=${encodeURIComponent(selectedLang)}`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`,
                },
            });
            if (window.UI?.loading) UI.loading.hide();

            if (!response.ok) {
                let errMsg = 'Failed to export PDF report';
                try {
                    const errJson = await response.json();
                    if (errJson.error) errMsg = errJson.error;
                } catch (_) {}
                throw new Error(errMsg);
            }

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            const safeLabel = String(label || `trial_${trialId}`).replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || `trial_${trialId}`;
            const prefix = selectedLang === 'ms' ? 'Laporan_Percubaan_' : 'Trial_Report_';
            a.href = url;
            a.download = `${prefix}${safeLabel}.pdf`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            window.URL.revokeObjectURL(url);
            toastSuccess(selectedLang === 'ms' ? 'Laporan PDF telah dimuat turun' : 'PDF report downloaded');
        } catch (err) {
            if (window.UI?.loading) UI.loading.hide();
            toastError(err.message || 'Failed to export PDF report');
        }
    }

    function openLightbox(photoId) {
        const seasons = state.activeTrial?.seasons || [];
        let photo = null;
        for (const s of seasons) {
            const found = (s.full_gallery || []).find(p => Number(p.id) === Number(photoId));
            if (found) {
                photo = found;
                break;
            }
        }
        if (!photo) return;

        document.getElementById('trial-lightbox-title').textContent = `Spray #${photo.spray_number} — ${state.activeTrial?.plot_number || ''}`;
        document.getElementById('trial-lightbox-img').src = safeImageUrl(photo.filepath);
        const gps = (photo.latitude && photo.longitude)
            ? `GPS: ${Number(photo.latitude).toFixed(6)}, ${Number(photo.longitude).toFixed(6)}`
            : `GPS: ${DNO_TEXT}`;
        document.getElementById('trial-lightbox-meta').innerHTML = `
            <div><strong>Caption:</strong> ${photo.caption ? escapeHTML(photo.caption) : DNO_TEXT}</div>
            <div><strong>Date Taken:</strong> ${photo.taken_at ? escapeHTML(photo.taken_at) : DNO_TEXT} &nbsp;|&nbsp; <strong>Uploaded By:</strong> ${photo.uploaded_by_name ? escapeHTML(photo.uploaded_by_name) : DNO_TEXT}</div>
            <div>${escapeHTML(gps)}</div>
        `;
        document.getElementById('trial-lightbox-modal').classList.add('active');
    }

    function closeLightbox() {
        document.getElementById('trial-lightbox-modal')?.classList.remove('active');
    }

    window.TrialsModule = {
        init,
        loadTrials,
        onFilterChange,
        openTrialDetail,
        backToList,
        selectSeason,
        switchSubTab,
        setGalleryFilter,
        onRegionSelectChange,
        onCoopSelectChange,
        openTrialModal,
        closeTrialModal,
        submitTrial,
        deleteTrial,
        openSeasonModal,
        closeSeasonModal,
        submitSeason,
        deleteSeason,
        openSprayModal,
        closeSprayModal,
        submitSpray,
        openUploadModal,
        closeUploadModal,
        submitSprayPhotos,
        deletePhoto,
        openLightbox,
        closeLightbox,
        exportTrialPdf,
        setPdfLang,
        addPlotRow,
        recalcTotalPlotArea,
    };
})();
