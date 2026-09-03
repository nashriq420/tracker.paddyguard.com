// ========================================
// UI UTILITIES FOR PADDY GUARD
// Handles loading, messages, confirmations
// ========================================

const Security = {
    escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, (char) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[char]));
    },

    escapeAttr(value) {
        return this.escapeHTML(value).replace(/`/g, '&#96;');
    },

    escapeJSString(value) {
        return String(value ?? '')
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/"/g, '\\"')
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n')
            .replace(/\u2028/g, '\\u2028')
            .replace(/\u2029/g, '\\u2029')
            .replace(/</g, '\\x3c')
            .replace(/>/g, '\\x3e');
    },

    safeImageUrl(value) {
        const raw = String(value ?? '').trim();
        if (!raw) return '';

        try {
            const url = new URL(raw, window.location.origin);
            if (!['http:', 'https:'].includes(url.protocol)) return '';

            return this.escapeAttr(url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : url.href);
        } catch (error) {
            return '';
        }
    },

    safeNumber(value, fallback = 0) {
        const number = Number(value);
        return Number.isFinite(number) ? number : fallback;
    },

    formatTextWithBreaks(value) {
        return this.escapeHTML(value).replace(/\r?\n/g, '<br>');
    }
};

const escapeHTML = Security.escapeHTML.bind(Security);
const escapeAttr = Security.escapeAttr.bind(Security);
const escapeJSString = Security.escapeJSString.bind(Security);
const safeImageUrl = Security.safeImageUrl.bind(Security);
const safeNumber = Security.safeNumber.bind(Security);
const formatTextWithBreaks = Security.formatTextWithBreaks.bind(Security);

const UI = {
    // ========================================
    // LOADING INDICATORS
    // ========================================
    
    loading: {
        overlay: null,
        
        init() {
            if (!this.overlay) {
                this.overlay = document.createElement('div');
                this.overlay.className = 'loading-overlay';
                this.overlay.innerHTML = `
                    <div style="text-align: center;">
                        <div class="loading-spinner"></div>
                        <div class="loading-text">Loading...</div>
                    </div>
                `;
                document.body.appendChild(this.overlay);
            }
        },
        
        show(message = 'Loading...') {
            this.init();
            this.overlay.querySelector('.loading-text').textContent = message;
            this.overlay.classList.add('active');
        },
        
        hide() {
            if (this.overlay) {
                this.overlay.classList.remove('active');
            }
        },
        
        button(button, loading = true) {
            if (loading) {
                button.disabled = true;
                button.classList.add('btn-loading');
                button.dataset.originalText = button.textContent;
            } else {
                button.disabled = false;
                button.classList.remove('btn-loading');
                if (button.dataset.originalText) {
                    button.textContent = button.dataset.originalText;
                }
            }
        }
    },
    
    // ========================================
    // TOAST MESSAGES
    // ========================================
    
    message: {
        container: null,
        
        init() {
            if (!this.container) {
                this.container = document.createElement('div');
                this.container.className = 'message-container';
                document.body.appendChild(this.container);
            }
        },
        
        show(type, title, text, duration = 5000) {
            this.init();
            
            const icons = {
                success: '✓',
                error: '✕',
                warning: '⚠',
                info: 'ℹ'
            };
            
            const message = document.createElement('div');
            message.className = `message message-${type}`;
            message.innerHTML = `
                <div class="message-icon">${icons[type] || icons.info}</div>
                <div class="message-content">
                    <div class="message-title"></div>
                    <div class="message-text"></div>
                </div>
                <button class="message-close" onclick="this.parentElement.remove()">×</button>
            `;
            message.querySelector('.message-title').textContent = title || '';
            message.querySelector('.message-text').textContent = text || '';
            
            this.container.appendChild(message);
            
            // Auto remove after duration
            if (duration > 0) {
                setTimeout(() => {
                    message.style.animation = 'slideOutRight 0.3s ease-out';
                    setTimeout(() => message.remove(), 300);
                }, duration);
            }
            
            // Click to dismiss
            message.addEventListener('click', (e) => {
                if (!e.target.classList.contains('message-close')) {
                    message.remove();
                }
            });
        },
        
        success(title, text, duration) {
            this.show('success', title, text, duration);
        },
        
        error(title, text, duration = 7000) {
            this.show('error', title, text, duration);
        },
        
        warning(title, text, duration) {
            this.show('warning', title, text, duration);
        },
        
        info(title, text, duration) {
            this.show('info', title, text, duration);
        }
    },
    
    // ========================================
    // CONFIRMATION DIALOGS
    // ========================================
    
    confirm: {
        dialog: null,
        initialized: false,
        
        init() {
            if (this.initialized) return;
            
            this.dialog = document.createElement('div');
            this.dialog.className = 'confirm-dialog';
            this.dialog.innerHTML = `
                <div class="confirm-content">
                    <div class="confirm-icon"></div>
                    <h3 class="confirm-title"></h3>
                    <p class="confirm-message"></p>
                    <div class="confirm-actions">
                        <button class="btn btn-secondary confirm-cancel">Cancel</button>
                        <button class="btn btn-danger confirm-ok">Confirm</button>
                    </div>
                </div>
            `;
            
            // Append to body immediately
            if (document.body) {
                document.body.appendChild(this.dialog);
            } else {
                // Wait for DOM to be ready
                document.addEventListener('DOMContentLoaded', () => {
                    document.body.appendChild(this.dialog);
                });
            }
            
            // Close on backdrop click
            this.dialog.addEventListener('click', (e) => {
                if (e.target === this.dialog) {
                    this.hide();
                }
            });
            
            this.initialized = true;
        },
        
        show(options = {}) {
            // Always initialize first
            if (!this.initialized) {
                this.init();
            }
            
            // Wait a moment for DOM to be ready if needed
            if (!this.dialog || !this.dialog.querySelector) {
                setTimeout(() => this.show(options), 100);
                return;
            }
            
            const defaults = {
                title: 'Confirm Action',
                message: 'Are you sure you want to proceed?',
                icon: '⚠',
                iconType: 'warning',
                confirmText: 'Confirm',
                cancelText: 'Cancel',
                confirmClass: 'btn-danger',
                onConfirm: () => {},
                onCancel: () => {}
            };
            
            const config = { ...defaults, ...options };
            
            // Set content with null checks
            const iconEl = this.dialog.querySelector('.confirm-icon');
            const titleEl = this.dialog.querySelector('.confirm-title');
            const messageEl = this.dialog.querySelector('.confirm-message');
            const confirmBtn = this.dialog.querySelector('.confirm-ok');
            const cancelBtn = this.dialog.querySelector('.confirm-cancel');
            
            if (!iconEl || !titleEl || !messageEl || !confirmBtn || !cancelBtn) {
                console.error('Confirmation dialog elements not found');
                // Fallback to browser confirm
                if (confirm(config.message)) {
                    config.onConfirm();
                } else {
                    config.onCancel();
                }
                return;
            }
            
            iconEl.textContent = config.icon;
            iconEl.className = `confirm-icon ${config.iconType}`;
            
            titleEl.textContent = config.title;
            messageEl.textContent = config.message;
            
            confirmBtn.textContent = config.confirmText;
            confirmBtn.className = `btn ${config.confirmClass}`;
            cancelBtn.textContent = config.cancelText;
            
            // Set handlers
            confirmBtn.onclick = () => {
                config.onConfirm();
                this.hide();
            };
            
            cancelBtn.onclick = () => {
                config.onCancel();
                this.hide();
            };
            
            // Show dialog
            this.dialog.classList.add('active');
        },
        
        hide() {
            if (this.dialog) {
                this.dialog.classList.remove('active');
            }
        },
        
        delete(itemName, onConfirm) {
            this.show({
                title: 'Delete Confirmation',
                message: `Are you sure you want to delete "${itemName}"? This action cannot be undone.`,
                icon: '🗑',
                iconType: 'danger',
                confirmText: 'Delete',
                confirmClass: 'btn-danger',
                onConfirm: onConfirm
            });
        }
    },

    modal: {
        show(id) {
            const modal = document.getElementById(id);
            if (modal) modal.classList.add('active');
            return modal;
        },

        hide(id) {
            const modal = document.getElementById(id);
            if (modal) modal.classList.remove('active');
            return modal;
        }
    },

    details: {
        parseObject(value) {
            if (!value) return {};
            if (typeof value === 'object') return value;

            try {
                const parsed = JSON.parse(value);
                return parsed && typeof parsed === 'object' ? parsed : {};
            } catch (error) {
                return {};
            }
        },

        label(key) {
            return String(key || '')
                .replace(/_/g, ' ')
                .replace(/\b\w/g, char => char.toUpperCase());
        },

        formatValue(value) {
            if (value === null || value === undefined || value === '') return '-';
            if (typeof value === 'object') {
                return Object.entries(value)
                    .map(([key, item]) => `${this.label(key)}: ${this.formatValue(item)}`)
                    .join(', ');
            }
            return String(value);
        },

        rows(data, hiddenKeys = []) {
            const hidden = new Set(hiddenKeys);
            const entries = Object.entries(data || {})
                .filter(([key, value]) => !hidden.has(key) && value !== null && value !== undefined && value !== '');

            if (!entries.length) return '';

            return `
                <table class="detail-table" style="width: 100%; border-collapse: collapse;">
                    ${entries.map(([key, value]) => `
                        <tr>
                            <td style="padding: 6px 8px; width: 150px; color: #6b7280; vertical-align: top;"><strong>${escapeHTML(this.label(key))}</strong></td>
                            <td style="padding: 6px 8px; color: #374151;">${escapeHTML(this.formatValue(value))}</td>
                        </tr>
                    `).join('')}
                </table>
            `;
        }
    }
};

// ========================================
// ENHANCED API CALL WRAPPER
// ========================================

async function apiCallWithUI(endpoint, options = {}, loadingMessage = 'Processing...') {
    const API_BASE = window.API_BASE || '/api';
    const token = localStorage.getItem('token');
    
    options.headers = {
        ...options.headers,
        'Authorization': `Bearer ${token}`
    };
    
    // Don't set Content-Type for FormData
    if (!(options.body instanceof FormData)) {
        options.headers['Content-Type'] = 'application/json';
    }
    
    // Show loading
    if (options.showLoading !== false) {
        UI.loading.show(loadingMessage);
    }
    
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, options);
        
        // Get response text first
        const text = await response.text();
        
        UI.loading.hide();
        
        // Try to parse JSON
        let data;
        try {
            data = text ? JSON.parse(text) : {};
        } catch (parseError) {
            console.error('JSON Parse Error:', parseError);
            console.error('Response text:', text);
            throw new Error('Server returned invalid response. Please check server logs.');
        }
        
        // Check HTTP status
        if (!response.ok) {
            throw new Error(data.error || `HTTP ${response.status}: ${response.statusText}`);
        }
        
        // Check success flag
        if (data.success === false && data.error) {
            throw new Error(data.error);
        }
        
        return data;
        
    } catch (error) {
        UI.loading.hide();
        
        // Show error message
        if (options.showError !== false) {
            UI.message.error(
                'Operation Failed',
                error.message || 'An unexpected error occurred. Please try again.'
            );
        }
        
        console.error('API Call Error:', error);
        throw error;
    }
}

// ========================================
// FORM VALIDATION HELPERS
// ========================================

const Validator = {
    required(value, fieldName) {
        if (!value || value.trim() === '') {
            return `${fieldName} is required`;
        }
        return null;
    },
    
    phone(value) {
        if (value && !/^[0-9]{10,15}$/.test(value.replace(/[\s\-]/g, ''))) {
            return 'Please enter a valid phone number';
        }
        return null;
    },
    
    password(value) {
        if (value && value.length < 6) {
            return 'Password must be at least 6 characters';
        }
        return null;
    },
    
    number(value, fieldName) {
        if (value && isNaN(value)) {
            return `${fieldName} must be a number`;
        }
        return null;
    },
    
    validateForm(formData, rules) {
        const errors = [];
        
        for (const [field, validators] of Object.entries(rules)) {
            const value = formData[field];
            
            for (const validator of validators) {
                const error = validator(value, field);
                if (error) {
                    errors.push(error);
                    break;
                }
            }
        }
        
        return errors;
    },
    
    showErrors(errors) {
        if (errors.length > 0) {
            UI.message.error(
                'Validation Error',
                errors.join('\n')
            );
            return true;
        }
        return false;
    }
};

// ========================================
// PASSWORD CHANGE FUNCTIONALITY
// ========================================

function initPasswordChange() {
    const navbar = document.querySelector('.navbar-user');
    if (!navbar) return;
    
    // Add password change button
    const changePasswordBtn = document.createElement('button');
    changePasswordBtn.className = 'btn btn-sm btn-secondary';
    changePasswordBtn.textContent = '🔒 Change Password';
    changePasswordBtn.onclick = openPasswordChangeModal;
    
    navbar.insertBefore(changePasswordBtn, navbar.querySelector('.btn-danger'));
    
    // Create modal
    createPasswordChangeModal();
}

function createPasswordChangeModal() {
    const modal = document.createElement('div');
    modal.id = 'password-change-modal';
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content">
            <div class="modal-header">
                <h3 class="modal-title">Change Password</h3>
                <button class="close-btn" onclick="closePasswordChangeModal()">×</button>
            </div>
            <div id="password-error" class="error-message" style="display:none;"></div>
            <div class="form-group">
                <label>Current Password</label>
                <input type="password" id="current-password" class="form-control" placeholder="Enter current password">
            </div>
            <div class="form-group">
                <label>New Password</label>
                <input type="password" id="new-password" class="form-control" placeholder="At least 6 characters">
            </div>
            <div class="form-group">
                <label>Confirm New Password</label>
                <input type="password" id="confirm-password" class="form-control" placeholder="Re-enter new password">
            </div>
            <button class="btn btn-success btn-block" onclick="changePassword()">Update Password</button>
        </div>
    `;
    document.body.appendChild(modal);
}

function openPasswordChangeModal() {
    document.getElementById('password-change-modal').classList.add('active');
    document.getElementById('current-password').value = '';
    document.getElementById('new-password').value = '';
    document.getElementById('confirm-password').value = '';
    document.getElementById('password-error').style.display = 'none';
}

function closePasswordChangeModal() {
    document.getElementById('password-change-modal').classList.remove('active');
}

async function changePassword() {
    const currentPassword = document.getElementById('current-password').value;
    const newPassword = document.getElementById('new-password').value;
    const confirmPassword = document.getElementById('confirm-password').value;
    const errorDiv = document.getElementById('password-error');
    
    // Validation
    const errors = [];
    
    if (!currentPassword) {
        errors.push('Current password is required');
    }
    
    if (!newPassword) {
        errors.push('New password is required');
    } else if (newPassword.length < 6) {
        errors.push('New password must be at least 6 characters');
    }
    
    if (newPassword !== confirmPassword) {
        errors.push('New passwords do not match');
    }
    
    if (errors.length > 0) {
        errorDiv.textContent = errors.join('. ');
        errorDiv.style.display = 'block';
        return;
    }
    
    try {
        const data = await apiCallWithUI('/auth/change_password.php', {
            method: 'POST',
            body: JSON.stringify({
                current_password: currentPassword,
                new_password: newPassword
            })
        }, 'Updating password...');
        
        if (data.success) {
            closePasswordChangeModal();
            UI.message.success(
                'Password Updated',
                'Your password has been changed successfully.'
            );
        }
        
    } catch (error) {
        errorDiv.textContent = error.message;
        errorDiv.style.display = 'block';
    }
}

// ========================================
// ENHANCED DELETE FUNCTIONS
// ========================================

function deleteWithConfirmation(itemType, itemName, itemId, onSuccess) {
    UI.confirm.delete(itemName, async () => {
        try {
            const endpoint = {
                'user': '/admin/delete_user.php',
                'plot': '/plots/delete_plot.php',
                'state': '/locations/delete_state.php',
                'region': '/locations/delete_region.php',
                'cooperation': '/locations/delete_cooperation.php',
                'location': '/locations/delete_location.php'
            }[itemType];
            
            if (!endpoint) {
                throw new Error('Invalid item type');
            }
            
            // Build request body with correct parameter names
            const requestBody = {};
            
            if (itemType === 'user') {
                requestBody.user_id = itemId;
            } else if (itemType === 'plot') {
                requestBody.plot_id = itemId;
            } else {
                requestBody.id = itemId;
            }
            
            const data = await apiCallWithUI(endpoint, {
                method: 'POST',
                body: JSON.stringify(requestBody)
            }, `Deleting ${itemType}...`);
            
            if (data.success) {
                UI.message.success(
                    'Deleted Successfully',
                    `${itemType.charAt(0).toUpperCase() + itemType.slice(1)} "${itemName}" has been deleted.`
                );
                
                if (onSuccess) {
                    onSuccess();
                }
            }
            
        } catch (error) {
            console.error(`Delete ${itemType} error:`, error);
            // Error message already shown by apiCallWithUI
        }
    });
}

// ========================================
// INITIALIZATION
// ========================================

// Initialize immediately if DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeUI);
} else {
    // DOM already loaded
    initializeUI();
}

function initializeUI() {
    // Pre-initialize UI components
    UI.loading.init();
    UI.message.init();
    UI.confirm.init();
    
    // Initialize password change functionality
    if (document.querySelector('.navbar-user')) {
        initPasswordChange();
    }
    
    // Add keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // ESC to close modals
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal.active').forEach(modal => {
                modal.classList.remove('active');
            });
            UI.confirm.hide();
        }
    });
}

// ========================================
// PAGINATION HELPER
// ========================================

function renderPagination(totalCount, currentPage, itemsPerPage, containerId, onPageChangeFunction) {
    const container = document.getElementById(containerId);
    if (!container) return;
    if (!/^[A-Za-z_$][\w$]*$/.test(onPageChangeFunction)) return;

    const totalPages = Math.ceil(totalCount / itemsPerPage);
    if (totalPages <= 1) {
        container.innerHTML = '';
        return;
    }

    let html = `
        <div style="display: flex; justify-content: space-between; align-items: center;">
            <div style="color: #6b7280; font-size: 0.875rem;">
                Showing ${Math.min((currentPage - 1) * itemsPerPage + 1, totalCount)} to ${Math.min(currentPage * itemsPerPage, totalCount)} of ${totalCount} entries
            </div>
            <div style="display: flex; gap: 5px;">
                <button class="btn btn-sm btn-secondary" onclick="${onPageChangeFunction}(${currentPage - 1})" ${currentPage === 1 ? 'disabled' : ''}>← Prev</button>
    `;

    const startPage = Math.max(1, currentPage - 2);
    const endPage = Math.min(totalPages, currentPage + 2);

    if (startPage > 1) {
        html += `<button class="btn btn-sm btn-secondary" onclick="${onPageChangeFunction}(1)">1</button>`;
        if (startPage > 2) html += `<span style="padding: 4px 8px;">...</span>`;
    }

    for (let i = startPage; i <= endPage; i++) {
        const isCurrent = i === currentPage;
        html += `<button class="btn btn-sm ${isCurrent ? 'btn-primary' : 'btn-secondary'}" onclick="${onPageChangeFunction}(${i})">${i}</button>`;
    }

    if (endPage < totalPages) {
        if (endPage < totalPages - 1) html += `<span style="padding: 4px 8px;">...</span>`;
        html += `<button class="btn btn-sm btn-secondary" onclick="${onPageChangeFunction}(${totalPages})">${totalPages}</button>`;
    }

    html += `
                <button class="btn btn-sm btn-secondary" onclick="${onPageChangeFunction}(${currentPage + 1})" ${currentPage === totalPages ? 'disabled' : ''}>Next →</button>
            </div>
        </div>
    `;

    container.innerHTML = html;
}

// ========================================
// EXPORT FOR USE IN OTHER FILES
// ========================================

window.Security = Security;
window.escapeHTML = escapeHTML;
window.escapeAttr = escapeAttr;
window.escapeJSString = escapeJSString;
window.safeImageUrl = safeImageUrl;
window.safeNumber = safeNumber;
window.formatTextWithBreaks = formatTextWithBreaks;
window.UI = UI;
window.apiCallWithUI = apiCallWithUI;
window.Validator = Validator;
window.deleteWithConfirmation = deleteWithConfirmation;
window.renderPagination = renderPagination;
