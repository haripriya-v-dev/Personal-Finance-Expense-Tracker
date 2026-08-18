// Global State
const API_BASE_URL = 'http://localhost:5000/api';
let expenseChart = null;

// Initialize Dashboard on Page Load
document.addEventListener('DOMContentLoaded', () => {
  // Check Token and update Header Auth Buttons
  const token = localStorage.getItem('token');
  const loginBtn = document.getElementById('login-btn');
  const logoutBtn = document.getElementById('logout-btn');

  if (token) {
    if (loginBtn) loginBtn.style.display = 'none';
    if (logoutBtn) logoutBtn.style.display = 'inline-block';
  } else {
    if (loginBtn) loginBtn.style.display = 'inline-block';
    if (logoutBtn) logoutBtn.style.display = 'none';
  }

  // Set default filter to current month (YYYY-MM)
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  
  const monthFilter = document.getElementById('month-filter');
  if (monthFilter) {
    monthFilter.value = `${year}-${month}`;
  }

  // Load initial data
  loadCategories();
  loadDashboardData();
});

// Helper: Get Auth Headers with JWT Token
function getAuthHeaders() {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    'Authorization': token ? `Bearer ${token}` : ''
  };
}

// 1. Fetch Summary & Category Breakdown for Dashboard
async function loadDashboardData() {
  const monthFilter = document.getElementById('month-filter').value;
  let queryParams = '';

  if (monthFilter) {
    const [year, month] = monthFilter.split('-');
    queryParams = `?month=${parseInt(month, 10)}&year=${year}`;
  }

  try {
    // Fetch Financial Summary (Income, Expense, Savings)
    const summaryRes = await fetch(`${API_BASE_URL}/analytics/summary${queryParams}`, {
      headers: getAuthHeaders()
    });
    const summary = await summaryRes.json();

    document.getElementById('total-income').textContent = `₹${summary.total_income || 0}`;
    document.getElementById('total-expense').textContent = `₹${summary.total_expense || 0}`;
    document.getElementById('net-balance').textContent = `₹${summary.net_balance || 0}`;

    // Fetch Category Breakdown for Pie Chart & List
    const breakdownRes = await fetch(`${API_BASE_URL}/analytics/category-breakdown${queryParams}`, {
      headers: getAuthHeaders()
    });
    const breakdownData = await breakdownRes.json();

    renderBreakdownList(breakdownData.breakdown || []);
    renderPieChart(breakdownData.breakdown || []);

    // Load Recent Transactions
    loadTransactions(queryParams);

  } catch (error) {
    console.error('Error loading dashboard data:', error);
  }
}

// 2. Render Expense Pie Chart using Chart.js
function renderPieChart(breakdown) {
  const ctx = document.getElementById('expensePieChart').getContext('2d');

  const labels = breakdown.map(item => item.category);
  const data = breakdown.map(item => item.total_amount);

  if (expenseChart) {
    expenseChart.destroy();
  }

  expenseChart = new Chart(ctx, {
    type: 'pie',
    data: {
      labels: labels.length ? labels : ['No Data'],
      datasets: [{
        data: data.length ? data : [1],
        backgroundColor: [
          '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40'
        ]
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom'
        }
      }
    }
  });
}

// 3. Render Category Breakdown Summary List
function renderBreakdownList(breakdown) {
  const listElement = document.getElementById('breakdown-list');
  listElement.innerHTML = '';

  if (!breakdown || breakdown.length === 0) {
    listElement.innerHTML = '<li>No expenses recorded for this period.</li>';
    return;
  }

  breakdown.forEach(item => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${item.category}</span> <strong>₹${item.total_amount}</strong>`;
    listElement.appendChild(li);
  });
}

// 4. Fetch & Populate Category Dropdown
async function loadCategories() {
  try {
    const res = await fetch(`${API_BASE_URL}/categories`, {
      headers: getAuthHeaders()
    });
    const categories = await res.json();

    const select = document.getElementById('category-select');
    select.innerHTML = '<option value="">Select Category</option>';

    if (Array.isArray(categories)) {
      categories.forEach(cat => {
        const option = document.createElement('option');
        option.value = cat.id;
        option.textContent = `${cat.name} (${cat.type})`;
        select.appendChild(option);
      });
    }
  } catch (error) {
    console.error('Error fetching categories:', error);
  }
}

// 5. Fetch & Render Transaction History Table
async function loadTransactions(queryParams = '') {
  try {
    const res = await fetch(`${API_BASE_URL}/transactions${queryParams}`, {
      headers: getAuthHeaders()
    });
    const data = await res.json();
    const transactions = data.transactions || [];

    const tbody = document.getElementById('transaction-rows');
    tbody.innerHTML = '';

    transactions.forEach(tx => {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${tx.transaction_date}</td>
        <td>${tx.categories ? tx.categories.name : 'N/A'}</td>
        <td class="${tx.categories?.type}">${tx.categories?.type ? tx.categories.type.toUpperCase() : '-'}</td>
        <td>${tx.notes || '-'}</td>
        <td class="amount-${tx.categories?.type}">₹${tx.amount}</td>
      `;
      tbody.appendChild(row);
    });
  } catch (error) {
    console.error('Error loading transactions:', error);
  }
}

// 6. Handle Adding New Transaction
async function addTransaction(event) {
  event.preventDefault();

  const category_id = document.getElementById('category-select').value;
  const amount = parseFloat(document.getElementById('tx-amount').value);
  const transaction_date = document.getElementById('tx-date').value;
  const notes = document.getElementById('tx-notes').value;

  try {
    const res = await fetch(`${API_BASE_URL}/transactions`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ category_id, amount, transaction_date, notes })
    });

    if (res.ok) {
      document.getElementById('transaction-form').reset();
      loadDashboardData();
    } else {
      const err = await res.json();
      alert(`Failed to add transaction: ${err.message || 'Error occurred'}`);
    }
  } catch (error) {
    console.error('Error submitting transaction:', error);
  }
}

// 7. Add a new Category dynamically
async function addCategory(event) {
  event.preventDefault();

  const name = document.getElementById('new-cat-name').value.trim();
  const type = document.getElementById('new-cat-type').value;

  try {
    const res = await fetch(`${API_BASE_URL}/categories`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ name, type })
    });

    if (res.ok) {
      document.getElementById('category-form').reset();
      await loadCategories();
      alert(`Category "${name}" added successfully!`);
    } else {
      const err = await res.json();
      alert(`Failed to create category: ${err.message || 'Error occurred'}`);
    }
  } catch (error) {
    console.error('Error creating category:', error);
  }
}

// 8. Auth UI Modal Handlers
function showAuthModal() {
  document.getElementById('auth-modal').style.display = 'flex';
}

function hideAuthModal() {
  document.getElementById('auth-modal').style.display = 'none';
}

function switchAuthTab(tab) {
  const loginForm = document.getElementById('login-form');
  const regForm = document.getElementById('register-form');
  const tabLogin = document.getElementById('tab-login');
  const tabReg = document.getElementById('tab-register');

  if (tab === 'login') {
    loginForm.style.display = 'block';
    regForm.style.display = 'none';
    tabLogin.classList.add('active');
    tabReg.classList.remove('active');
  } else {
    loginForm.style.display = 'none';
    regForm.style.display = 'block';
    tabLogin.classList.remove('active');
    tabReg.classList.add('active');
  }
}

// 9. Auth API Calls
async function handleLogin(event) {
  event.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;

  try {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();
    if (res.ok && data.token) {
      localStorage.setItem('token', data.token);
      hideAuthModal();
      location.reload();
    } else {
      alert(`Login failed: ${data.message || 'Invalid credentials'}`);
    }
  } catch (err) {
    console.error('Login error:', err);
  }
}

async function handleRegister(event) {
  event.preventDefault();
  const email = document.getElementById('reg-email').value;
  const password = document.getElementById('reg-password').value;

  try {
    const res = await fetch(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();
    if (res.ok) {
      alert('Registration successful! Please login.');
      switchAuthTab('login');
    } else {
      alert(`Registration failed: ${data.message || 'Error creating account'}`);
    }
  } catch (err) {
    console.error('Registration error:', err);
  }
}

function logout() {
  localStorage.removeItem('token');
  window.location.reload();
}