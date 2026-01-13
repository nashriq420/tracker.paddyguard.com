const API_BASE =  'http://localhost:8080/api';

document.getElementById('login-btn').addEventListener('click', login);

document.getElementById('password').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') login();
});

async function login() {
    const phone = document.getElementById('phone').value.trim();
    const password = document.getElementById('password').value;
    const errorDiv = document.getElementById('error-message');
    const loginBtn = document.getElementById('login-btn');
    
    // Validation
    if (!phone || !password) {
        showError('Please enter both phone and password');
        return;
    }
    
    // Disable button
    loginBtn.disabled = true;
    loginBtn.innerHTML = '<span class="spinner"></span> Logging in...';
    
    try {
        const response = await fetch(`${API_BASE}/auth/login.php`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ phone, password })
        });
        
        console.log('Response status:', response.status);
        console.log('Response headers:', response.headers);
        
        // Get response as text first to see what's returned
        const text = await response.text();
        console.log('Response text:', text);
        
        // Try to parse JSON
        let data;
        try {
            data = JSON.parse(text);
        } catch (e) {
            console.error('JSON parse error:', e);
            showError('Server returned invalid response: ' + text.substring(0, 100));
            loginBtn.disabled = false;
            loginBtn.textContent = 'Login';
            return;
        }
        
        console.log('Parsed data:', data);
        
        if (data.success) {
            // Store token and user info
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            
            // Redirect based on role
            switch (data.user.role) {
                case 'admin':
                    window.location.href = 'admin.html';
                    break;
                case 'region_manager':
                    window.location.href = 'region.html';
                    break;
                case 'farmer':
                    window.location.href = 'farmer.html';
                    break;
            }
        } else {
            showError(data.error || 'Login failed');
            loginBtn.disabled = false;
            loginBtn.textContent = 'Login';
        }
    } catch (error) {
        console.error('Full error:', error);
        console.error('Error stack:', error.stack);
        showError('Connection error: ' + error.message);
        loginBtn.disabled = false;
        loginBtn.textContent = 'Login';
    }
}

function showError(message) {
    const errorDiv = document.getElementById('error-message');
    errorDiv.textContent = message;
    errorDiv.style.display = 'block';
    
    setTimeout(() => {
        errorDiv.style.display = 'none';
    }, 5000);
}