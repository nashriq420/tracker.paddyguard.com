// PWA Initialization and Management

class PWAManager {
    constructor() {
        this.deferredPrompt = null;
        this.isInstalled = false;
        this.isOnline = navigator.onLine;
        this.pendingUploads = [];
        
        this.init();
    }
    
    init() {
        // Check if already installed
        this.checkInstallation();
        
        // Register service worker
        this.registerServiceWorker();
        
        // Setup install prompt
        this.setupInstallPrompt();
        
        // Setup online/offline detection
        this.setupConnectivityMonitoring();
        
        // Setup update detection
        this.setupUpdateDetection();
        
        // Setup background sync
        this.setupBackgroundSync();
        
        console.log('[PWA] Initialized');
    }
    
    checkInstallation() {
        // Check if app is installed
        if (window.matchMedia('(display-mode: standalone)').matches || 
            window.navigator.standalone === true) {
            this.isInstalled = true;
            console.log('[PWA] App is installed');
        }
    }
    
    async registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            try {
                const registration = await navigator.serviceWorker.register('/sw.js', {
                    scope: '/'
                });
                
                console.log('[PWA] Service Worker registered:', registration);
                
                // Check for updates
                registration.addEventListener('updatefound', () => {
                    const newWorker = registration.installing;
                    console.log('[PWA] New service worker found');
                    
                    newWorker.addEventListener('statechange', () => {
                        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                            this.showUpdateNotification();
                        }
                    });
                });
                
                return registration;
            } catch (error) {
                console.error('[PWA] Service Worker registration failed:', error);
            }
        }
    }
    
    setupInstallPrompt() {
        // Listen for beforeinstallprompt event
        window.addEventListener('beforeinstallprompt', (e) => {
            console.log('[PWA] Install prompt available');
            e.preventDefault();
            this.deferredPrompt = e;
            this.showInstallButton();
        });
        
        // Listen for app installed
        window.addEventListener('appinstalled', () => {
            console.log('[PWA] App installed');
            this.isInstalled = true;
            this.hideInstallButton();
            this.showInstalledMessage();
        });
    }
    
    showInstallButton() {
        // Create install button
        const installBtn = document.createElement('button');
        installBtn.id = 'pwa-install-btn';
        installBtn.className = 'pwa-install-btn';
        installBtn.innerHTML = `
            <span>📱</span>
            <span>Install App</span>
        `;
        
        installBtn.addEventListener('click', () => this.promptInstall());
        
        // Add to page
        document.body.appendChild(installBtn);
        
        // Add styles
        const style = document.createElement('style');
        style.textContent = `
            .pwa-install-btn {
                position: fixed;
                bottom: 20px;
                right: 20px;
                background: #10b981;
                color: white;
                border: none;
                padding: 12px 20px;
                border-radius: 25px;
                font-size: 0.9rem;
                font-weight: 600;
                cursor: pointer;
                box-shadow: 0 4px 12px rgba(16, 185, 129, 0.4);
                z-index: 1000;
                display: flex;
                align-items: center;
                gap: 8px;
                transition: all 0.3s;
                animation: slideInUp 0.5s;
            }
            
            .pwa-install-btn:hover {
                background: #059669;
                transform: translateY(-2px);
                box-shadow: 0 6px 16px rgba(16, 185, 129, 0.5);
            }
            
            @keyframes slideInUp {
                from {
                    transform: translateY(100px);
                    opacity: 0;
                }
                to {
                    transform: translateY(0);
                    opacity: 1;
                }
            }
        `;
        document.head.appendChild(style);
    }
    
    hideInstallButton() {
        const btn = document.getElementById('pwa-install-btn');
        if (btn) {
            btn.remove();
        }
    }
    
    async promptInstall() {
        if (!this.deferredPrompt) {
            return;
        }
        
        this.deferredPrompt.prompt();
        
        const { outcome } = await this.deferredPrompt.userChoice;
        console.log('[PWA] User choice:', outcome);
        
        this.deferredPrompt = null;
        this.hideInstallButton();
    }
    
    showInstalledMessage() {
        const message = document.createElement('div');
        message.className = 'pwa-message';
        message.innerHTML = `
            <div style="display: flex; align-items: center; gap: 10px;">
                <span style="font-size: 1.5rem;">✅</span>
                <span>App installed successfully!</span>
            </div>
        `;
        
        document.body.appendChild(message);
        
        setTimeout(() => {
            message.remove();
        }, 3000);
        
        const style = document.createElement('style');
        style.textContent = `
            .pwa-message {
                position: fixed;
                top: 20px;
                left: 50%;
                transform: translateX(-50%);
                background: #d1fae5;
                color: #065f46;
                padding: 15px 25px;
                border-radius: 8px;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                z-index: 1001;
                animation: slideInDown 0.5s;
            }
            
            @keyframes slideInDown {
                from {
                    transform: translate(-50%, -100px);
                    opacity: 0;
                }
                to {
                    transform: translate(-50%, 0);
                    opacity: 1;
                }
            }
        `;
        document.head.appendChild(style);
    }
    
    setupConnectivityMonitoring() {
        // Online/Offline status indicator
        const createStatusIndicator = () => {
            const indicator = document.createElement('div');
            indicator.id = 'connection-status';
            indicator.className = 'connection-status';
            return indicator;
        };
        
        const updateStatus = (online) => {
            this.isOnline = online;
            let indicator = document.getElementById('connection-status');
            
            if (!indicator) {
                indicator = createStatusIndicator();
                document.body.appendChild(indicator);
            }
            
            if (online) {
                indicator.className = 'connection-status online';
                indicator.innerHTML = '🟢 Online';
                
                // Sync pending uploads
                this.syncPendingData();
                
                // Hide after 3 seconds
                setTimeout(() => {
                    indicator.remove();
                }, 3000);
            } else {
                indicator.className = 'connection-status offline';
                indicator.innerHTML = '🔴 Offline - Data will sync when online';
            }
        };
        
        // Listen for online/offline events
        window.addEventListener('online', () => {
            console.log('[PWA] Back online');
            updateStatus(true);
        });
        
        window.addEventListener('offline', () => {
            console.log('[PWA] Gone offline');
            updateStatus(false);
        });
        
        // Add styles
        const style = document.createElement('style');
        style.textContent = `
            .connection-status {
                position: fixed;
                top: 70px;
                right: 20px;
                padding: 10px 20px;
                border-radius: 8px;
                font-size: 0.85rem;
                font-weight: 600;
                z-index: 1000;
                box-shadow: 0 2px 8px rgba(0,0,0,0.15);
                animation: slideInRight 0.3s;
            }
            
            .connection-status.online {
                background: #d1fae5;
                color: #065f46;
            }
            
            .connection-status.offline {
                background: #fee2e2;
                color: #dc2626;
            }
            
            @keyframes slideInRight {
                from {
                    transform: translateX(100px);
                    opacity: 0;
                }
                to {
                    transform: translateX(0);
                    opacity: 1;
                }
            }
        `;
        document.head.appendChild(style);
    }
    
    setupUpdateDetection() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                console.log('[PWA] Controller changed, reloading...');
                window.location.reload();
            });
        }
    }
    
    showUpdateNotification() {
        const notification = document.createElement('div');
        notification.className = 'update-notification';
        notification.innerHTML = `
            <div style="flex: 1;">
                <strong>Update Available</strong>
                <p style="margin: 5px 0 0 0; font-size: 0.85rem;">A new version is ready to install</p>
            </div>
            <button onclick="pwaManager.updateApp()" style="background: white; color: #10b981; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 600; cursor: pointer;">
                Update
            </button>
        `;
        
        document.body.appendChild(notification);
        
        const style = document.createElement('style');
        style.textContent = `
            .update-notification {
                position: fixed;
                bottom: 20px;
                left: 50%;
                transform: translateX(-50%);
                background: #10b981;
                color: white;
                padding: 15px 20px;
                border-radius: 8px;
                box-shadow: 0 4px 12px rgba(0,0,0,0.2);
                z-index: 1001;
                display: flex;
                align-items: center;
                gap: 15px;
                max-width: 400px;
                animation: slideInUp 0.5s;
            }
        `;
        document.head.appendChild(style);
    }
    
    async updateApp() {
        if ('serviceWorker' in navigator) {
            const registration = await navigator.serviceWorker.getRegistration();
            if (registration && registration.waiting) {
                registration.waiting.postMessage({ action: 'skipWaiting' });
            }
        }
    }
    
    async setupBackgroundSync() {
        if ('serviceWorker' in navigator) {
            try {
                const registration = await navigator.serviceWorker.ready;
                if ('sync' in registration) {
                    console.log('[PWA] Background sync available');
                } else {
                    console.log('[PWA] Background sync not available');
                }
            } catch (error) {
                console.log('[PWA] Background sync setup failed:', error);
            }
        }
    }
    
    async syncPendingData() {
        console.log('[PWA] Syncing pending data...');
        
        if ('serviceWorker' in navigator) {
            try {
                const registration = await navigator.serviceWorker.ready;
                if ('sync' in registration) {
                    await registration.sync.register('sync-photos');
                    await registration.sync.register('sync-yields');
                    console.log('[PWA] Background sync registered');
                } else {
                    console.log('[PWA] Background sync not supported, using manual sync');
                    // Manual sync fallback can be added here
                }
            } catch (error) {
                console.error('[PWA] Background sync failed:', error);
            }
        }
    }
    
    // Helper method to queue uploads when offline
    queueUpload(type, data) {
        const upload = {
            type,
            data,
            timestamp: Date.now()
        };
        
        this.pendingUploads.push(upload);
        localStorage.setItem('pending_uploads', JSON.stringify(this.pendingUploads));
        
        console.log('[PWA] Upload queued:', type);
    }
    
    // Get app stats
    async getStats() {
        if ('storage' in navigator && 'estimate' in navigator.storage) {
            const estimate = await navigator.storage.estimate();
            return {
                usage: (estimate.usage / 1024 / 1024).toFixed(2) + ' MB',
                quota: (estimate.quota / 1024 / 1024).toFixed(2) + ' MB',
                percentage: ((estimate.usage / estimate.quota) * 100).toFixed(2) + '%'
            };
        }
        return null;
    }
}

// Initialize PWA Manager
let pwaManager;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        pwaManager = new PWAManager();
    });
} else {
    pwaManager = new PWAManager();
}

// Make it globally accessible
window.pwaManager = pwaManager;