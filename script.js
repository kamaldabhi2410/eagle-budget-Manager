// API Base URL - Auto-detect environment
const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:5000'
    : window.location.protocol + '//' + window.location.host + '/api'

// Chart instances
let categoryChart = null;
let monthlyChart = null;

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    // Set today's date as default
    document.getElementById('date').valueAsDate = new Date();
    
    // Load existing expenses
    loadExpenses();
    loadSummary();
    
    // Setup form submission
    document.getElementById('expenseForm').addEventListener('submit', handleFormSubmit);
    
    // Setup category change handler for "Other" option
    document.getElementById('category').addEventListener('change', handleCategoryChange);
    
    // Setup AI prediction on description input
    document.getElementById('description').addEventListener('input', handleDescriptionInput);
    
    // Setup budget and income form submissions
    document.getElementById('budgetForm').addEventListener('submit', handleBudgetFormSubmit);
    document.getElementById('incomeForm').addEventListener('submit', handleIncomeFormSubmit);
    
    // Setup navigation between sections
    setupNavigation();
});

async function handleFormSubmit(e) {
    e.preventDefault();
    
    console.log('Form submitted');
    
    const formData = {
        amount: parseFloat(document.getElementById('amount').value),
        description: document.getElementById('description').value,
        category: getSelectedCategory(),
        date: document.getElementById('date').value
    };
    
    console.log('Form data:', formData);
    
    try {
        const response = await fetch(`${API_URL}/add-expense`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify(formData)
        });
        
        console.log('Response status:', response.status);
        const result = await response.json();
        console.log('Response result:', result);
        
        if (result.status === 'success') {
            showMessage('Expense added successfully!', 'success');
            document.getElementById('expenseForm').reset();
            document.getElementById('date').valueAsDate = new Date();
            loadExpenses();
            loadSummary();
        } else {
            showMessage(result.error || 'Error adding expense', 'error');
        }
    } catch (error) {
        showMessage('Error connecting to server', 'error');
        console.error('Error:', error);
    }
}

// Handle category change for "Other" option
function handleCategoryChange(e) {
    const otherCategoryGroup = document.getElementById('otherCategoryGroup');
    const selectedValue = e.target.value;
    
    if (selectedValue === 'Other') {
        otherCategoryGroup.style.display = 'block';
        document.getElementById('otherCategory').required = true;
    } else {
        otherCategoryGroup.style.display = 'none';
        document.getElementById('otherCategory').required = false;
        document.getElementById('otherCategory').value = '';
    }
}

// Get the selected category (including custom "Other" category)
function getSelectedCategory() {
    const categorySelect = document.getElementById('category');
    const selectedValue = categorySelect.value;
    
    if (selectedValue === 'Other') {
        const otherCategory = document.getElementById('otherCategory').value.trim();
        return otherCategory || 'Other';
    }
    
    return selectedValue;
}

// Handle AI category prediction on description input
async function handleDescriptionInput(e) {
    const description = e.target.value.trim();
    const categorySelect = document.getElementById('category');
    const aiPredictionDiv = document.getElementById('aiPrediction');
    
    if (description.length < 3) {
        aiPredictionDiv.style.display = 'none';
        return;
    }
    
    try {
        const response = await fetch(`${API_URL}/predict-category`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify({ description })
        });
        
        const result = await response.json();
        
        if (result.status === 'success' && result.prediction.confidence > 0.5) {
            // Show AI prediction
            document.getElementById('predictedCategory').textContent = 
                `${result.prediction.category} (${Math.round(result.prediction.confidence * 100)}% confidence)`;
            aiPredictionDiv.style.display = 'block';
            
            // Auto-select predicted category if user hasn't selected one
            if (categorySelect.value === '' || categorySelect.value === 'Let AI Predict') {
                // Find matching option
                for (let option of categorySelect.options) {
                    if (option.value.toLowerCase() === result.prediction.category.toLowerCase()) {
                        categorySelect.value = option.value;
                        break;
                    }
                }
            }
        }
    } catch (error) {
        console.error('AI prediction error:', error);
    }
}

// Setup navigation between sections
function setupNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const sections = document.querySelectorAll('.content-section');
    
    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            
            // Remove active class from all items and sections
            navItems.forEach(nav => nav.classList.remove('active'));
            sections.forEach(section => section.classList.remove('active'));
            
            // Add active class to clicked item and corresponding section
            item.classList.add('active');
            const targetSection = item.getAttribute('data-section');
            document.getElementById(targetSection).classList.add('active');
            
            // Load data when switching to sections
            if (targetSection === 'recent-expenses') {
                loadExpenses();
            } else if (targetSection === 'analytics') {
                loadSummary();
                loadAIInsights();
            } else if (targetSection === 'budget') {
                loadBudgetData();
                loadAIRecommendations();
            }
        });
    });
}

// Show message function
function showMessage(message, type) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${type}-message`;
    messageDiv.textContent = message;
    messageDiv.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 20px;
        border-radius: 8px;
        z-index: 1000;
        font-weight: 600;
    `;
    
    if (type === 'success') {
        messageDiv.style.background = '#d4edda';
        messageDiv.style.color = '#155724';
        messageDiv.style.border = '1px solid #c3e6cb';
    } else {
        messageDiv.style.background = '#f8d7da';
        messageDiv.style.color = '#721c24';
        messageDiv.style.border = '1px solid #f5c6cb';
    }
    
    document.body.appendChild(messageDiv);
    
    setTimeout(() => {
        document.body.removeChild(messageDiv);
    }, 3000);
}

// Load budget data
async function loadBudgetData() {
    loadCategories();
    loadBudgetOverview();
}

// Load categories for budget setup
async function loadCategories() {
    try {
        const response = await fetch(`${API_URL}/categories`);
        const result = await response.json();
        
        if (result.status === 'success') {
            const categorySelect = document.getElementById('budgetCategory');
            categorySelect.innerHTML = '<option value="">Select Category</option>';
            
            result.categories.forEach(category => {
                const option = document.createElement('option');
                option.value = category;
                option.textContent = category;
                categorySelect.appendChild(option);
            });
        }
    } catch (error) {
        console.error('Error loading categories:', error);
    }
}

// Load budget overview with income
async function loadBudgetOverview() {
    try {
        const month = document.getElementById('budgetMonth').value || new Date().toISOString().slice(0, 7);
        const response = await fetch(`${API_URL}/budget-overview?month=${month}`);
        const result = await response.json();
        
        if (result.status === 'success') {
            displayBudgetOverview(result);
        }
    } catch (error) {
        console.error('Error loading budget overview:', error);
    }
}

// Display complete budget overview
function displayBudgetOverview(data) {
    const budgetOverview = document.getElementById('budgetOverview');
    
    let overviewHTML = `
        <div class="overview-summary">
            <h3>📊 Monthly Summary</h3>
            <div class="summary-grid">
                <div class="summary-item income">
                    <h4>💵 Total Income</h4>
                    <p>₹${data.total_income.toFixed(2)}</p>
                </div>
                <div class="summary-item spent">
                    <h4>💸 Total Spent</h4>
                    <p>₹${data.total_spent.toFixed(2)}</p>
                </div>
                <div class="summary-item remaining ${data.remaining_income < 0 ? 'negative' : 'positive'}">
                    <h4>💰 Remaining</h4>
                    <p>₹${data.remaining_income.toFixed(2)}</p>
                </div>
            </div>
        </div>
    `;
    
    if (data.budgets.length > 0) {
        overviewHTML += '<div class="budget-breakdown"><h3>📋 Category Breakdown</h3>';
        
        data.budgets.forEach(budget => {
            let statusColor = '#28a745'; // Green for good
            let statusText = 'On Track';
            
            if (budget.status === 'warning') {
                statusColor = '#ffc107'; // Yellow for warning
                statusText = 'Warning';
            } else if (budget.status === 'over') {
                statusColor = '#dc3545'; // Red for over
                statusText = 'Over Budget';
            }
            
            overviewHTML += `
                <div class="budget-item">
                    <div class="budget-header">
                        <h4>${budget.category}</h4>
                        <span class="budget-status" style="color: ${statusColor}; font-weight: bold;">${statusText}</span>
                    </div>
                    <div class="budget-details">
                        <div class="budget-progress">
                            <div class="progress-bar">
                                <div class="progress-fill" style="width: ${Math.min(budget.percentage_used, 100)}%; background-color: ${statusColor};"></div>
                            </div>
                            <span>${budget.percentage_used.toFixed(1)}% used</span>
                        </div>
                        <div class="budget-amounts">
                            <div>
                                <strong>Budget:</strong> ₹${budget.budget.toFixed(2)}
                            </div>
                            <div>
                                <strong>Spent:</strong> ₹${budget.spent.toFixed(2)}
                            </div>
                            <div>
                                <strong>Remaining:</strong> ₹${budget.remaining.toFixed(2)}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        });
        
        overviewHTML += '</div>';
    }
    
    budgetOverview.innerHTML = overviewHTML;
}

// Handle budget form submission
document.addEventListener('DOMContentLoaded', function() {
    // Setup income form
    const incomeForm = document.getElementById('incomeForm');
    if (incomeForm) {
        incomeForm.addEventListener('submit', handleIncomeSubmit);
    }
    
    // Setup budget form
    const budgetForm = document.getElementById('budgetForm');
    if (budgetForm) {
        budgetForm.addEventListener('submit', handleBudgetSubmit);
    }
    
    // Set default month to current month
    const currentMonth = new Date().toISOString().slice(0, 7);
    const budgetMonth = document.getElementById('budgetMonth');
    const incomeMonth = document.getElementById('incomeMonth');
    
    if (budgetMonth) budgetMonth.value = currentMonth;
    if (incomeMonth) incomeMonth.value = currentMonth;
});

// Handle income form submission
async function handleIncomeSubmit(e) {
    e.preventDefault();
    
    const incomeData = {
        month: document.getElementById('incomeMonth').value,
        source: document.getElementById('incomeSource').value,
        amount: parseFloat(document.getElementById('incomeAmount').value)
    };
    
    try {
        const response = await fetch(`${API_URL}/set-income`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(incomeData)
        });
        
        const result = await response.json();
        
        if (result.status === 'success') {
            showMessage('Income set successfully!', 'success');
            document.getElementById('incomeForm').reset();
            document.getElementById('incomeMonth').value = new Date().toISOString().slice(0, 7);
            loadBudgetOverview();
        } else {
            showMessage(result.error || 'Error setting income', 'error');
        }
    } catch (error) {
        showMessage('Error connecting to server', 'error');
        console.error('Error:', error);
    }
}

// Handle budget form submission
async function handleBudgetSubmit(e) {
    e.preventDefault();
    
    const budgetData = {
        month: document.getElementById('budgetMonth').value,
        category: document.getElementById('budgetCategory').value,
        amount: parseFloat(document.getElementById('budgetAmount').value)
    };
    
    try {
        const response = await fetch(`${API_URL}/set-budget`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(budgetData)
        });
        
        const result = await response.json();
        
        if (result.status === 'success') {
            showMessage('Budget set successfully!', 'success');
            document.getElementById('budgetForm').reset();
            document.getElementById('budgetMonth').value = new Date().toISOString().slice(0, 7);
            loadBudgetOverview();
        } else {
            showMessage(result.error || 'Error setting budget', 'error');
        }
    } catch (error) {
        showMessage('Error connecting to server', 'error');
        console.error('Error:', error);
    }
}

// Load expenses from server
async function loadExpenses() {
    try {
        const response = await fetch(`${API_URL}/get-expenses`, {
            credentials: 'include'
        });
        const result = await response.json();
        
        if (result.status === 'success') {
            displayExpenses(result.expenses);
        } else {
            showMessage('Error loading expenses', 'error');
        }
    } catch (error) {
        showMessage('Error connecting to server', 'error');
        console.error('Error:', error);
    }
}

// Display expenses in table
function displayExpenses(expenses) {
    const tbody = document.getElementById('expensesBody');
    tbody.innerHTML = '';
    
    if (expenses.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center;">No expenses found</td></tr>';
        return;
    }
    
    expenses.forEach(expense => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${expense.date}</td>
            <td>${expense.description}</td>
            <td><span class="category-badge">${expense.category}</span></td>
            <td>₹${expense.amount.toFixed(2)}</td>
            <td><button class="delete-btn" onclick="deleteExpense(${expense.id})">Delete</button></td>
        `;
        tbody.appendChild(row);
    });
}

// Load summary data and update charts
async function loadSummary() {
    try {
        const response = await fetch(`${API_URL}/summary`, {
            credentials: 'include'
        });
        const result = await response.json();
        
        if (result.status === 'success') {
            updateSummaryCards(result);
            updateCharts(result);
        } else {
            showMessage('Error loading summary', 'error');
        }
    } catch (error) {
        showMessage('Error connecting to server', 'error');
        console.error('Error:', error);
    }
}

// Update summary cards
function updateSummaryCards(data) {
    // Calculate total expenses
    const total = data.category_summary.reduce((sum, cat) => sum + cat.total, 0);
    document.getElementById('totalExpenses').textContent = `₹${total.toFixed(2)}`;
    
    // Calculate today's expenses
    const today = new Date().toISOString().slice(0, 10);
    // Note: We'll need to modify the backend to get today's expenses separately
    // For now, using a placeholder or calculating from all expenses
    document.getElementById('todayExpenses').textContent = `₹${total.toFixed(2)}`;
    
    // Calculate current month expenses
    const currentMonth = new Date().toISOString().slice(0, 7);
    const currentMonthData = data.monthly_summary.find(m => m.month === currentMonth);
    const monthlyTotal = currentMonthData ? currentMonthData.total : 0;
    document.getElementById('monthlyAverage').textContent = `₹${monthlyTotal.toFixed(2)}`;
    
    // Calculate average expense
    const totalCount = data.category_summary.reduce((sum, cat) => sum + cat.count, 0);
    const average = totalCount > 0 ? total / totalCount : 0;
}

// Update charts
function updateCharts(data) {
    // Category pie chart
    const categoryCtx = document.getElementById('categoryChart').getContext('2d');
    
    if (categoryChart) {
        categoryChart.destroy();
    }
    
    categoryChart = new Chart(categoryCtx, {
        type: 'pie',
        data: {
            labels: data.category_summary.map(cat => cat.category),
            datasets: [{
                data: data.category_summary.map(cat => cat.total),
                backgroundColor: [
                    '#FF6384',
                    '#36A2EB',
                    '#FFCE56',
                    '#4BC0C0',
                    '#9966FF',
                    '#FF9F40',
                    '#FF6384',
                    '#C9CBCF'
                ]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.label + ': ₹' + context.parsed.toFixed(2);
                        }
                    }
                }
            }
        }
    });

    // Monthly line chart
    const monthlyCtx = document.getElementById('monthlyChart').getContext('2d');
    
    if (monthlyChart) {
        monthlyChart.destroy();
    }
    
    monthlyChart = new Chart(monthlyCtx, {
        type: 'line',
        data: {
            labels: data.monthly_summary.map(m => m.month),
            datasets: [{
                label: 'Monthly Expenses',
                data: data.monthly_summary.map(m => m.total),
                borderColor: '#667eea',
                backgroundColor: 'rgba(102, 126, 234, 0.1)',
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return 'Expenses: ₹' + context.parsed.y.toFixed(2);
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return '₹' + value.toFixed(0);
                        }
                    }
                }
            }
        }
    });
}

// Delete expense
async function deleteExpense(id) {
    if (!confirm('Are you sure you want to delete this expense?')) {
        return;
    }
    
    try {
        const response = await fetch(`${API_URL}/delete-expense/${id}`, {
            method: 'DELETE',
            credentials: 'include'
        });
        
        const result = await response.json();
        
        if (result.status === 'success') {
            showMessage('Expense deleted successfully!', 'success');
            loadExpenses();
            loadSummary();
        } else {
            showMessage(result.error || 'Error deleting expense', 'error');
        }
    } catch (error) {
        showMessage('Error connecting to server', 'error');
        console.error('Error:', error);
    }
}

// Show message to user
function showMessage(message, type) {
    // Remove existing messages
    const existingMessages = document.querySelectorAll('.success-message, .error-message');
    existingMessages.forEach(msg => msg.remove());
    
    // Create new message
    const messageDiv = document.createElement('div');
    messageDiv.className = type === 'success' ? 'success-message' : 'error-message';
    messageDiv.textContent = message;
    
    // Insert at the top of the container
    const container = document.querySelector('.container');
    container.insertBefore(messageDiv, container.firstChild);
    
    // Remove after 5 seconds
    setTimeout(() => {
        messageDiv.remove();
    }, 5000);
}

// Add category badge styles
const style = document.createElement('style');
style.textContent = `
    .category-badge {
        background: #667eea;
        color: white;
        padding: 4px 8px;
        border-radius: 12px;
        font-size: 12px;
        font-weight: 500;
    }
`;
document.head.appendChild(style);

// AI Functions
async function loadAIInsights() {
    try {
        const response = await fetch(`${API_URL}/ai/spending-insights`, {
            credentials: 'include'
        });
        const result = await response.json();
        
        if (result.status === 'success') {
            displayAIInsights(result.insights);
        }
    } catch (error) {
        console.error('Error loading AI insights:', error);
    }
}

function displayAIInsights(insights) {
    const analyticsContainer = document.querySelector('.analytics-container');
    
    // Add AI insights section
    let aiInsightsHTML = `
        <div class="ai-insights-section" style="margin-top: 30px;">
            <h3>🤖 AI-Powered Insights</h3>
            <div class="insights-grid">
    `;
    
    insights.insights.forEach(insight => {
        if (insight.type === 'trend') {
            aiInsightsHTML += `
                <div class="insight-card ${insight.direction}">
                    <h4>📈 ${insight.title}</h4>
                    <p>${insight.description}</p>
                    <div class="insight-value">₹${Math.abs(insight.value).toFixed(2)}</div>
                </div>
            `;
        } else if (insight.type === 'top_categories') {
            aiInsightsHTML += `
                <div class="insight-card">
                    <h4>🏆 ${insight.title}</h4>
                    <div class="top-categories">
                        ${insight.categories.map(cat => `
                            <div class="category-item">
                                <span>${cat.category}</span>
                                <span>₹${cat.amount.toFixed(2)}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        } else if (insight.type === 'frequency') {
            aiInsightsHTML += `
                <div class="insight-card">
                    <h4>📊 ${insight.title}</h4>
                    <p>${insight.description}</p>
                </div>
            `;
        }
    });
    
    aiInsightsHTML += `
            </div>
        </div>
        
        <div class="ai-prediction-section" style="margin-top: 30px;">
            <h3>🔮 AI Spending Predictions</h3>
            <button onclick="loadSpendingPrediction()" class="ai-btn">Get 30-Day Spending Forecast</button>
            <div id="spendingPrediction" class="prediction-result"></div>
        </div>
    `;
    
    // Append to analytics container
    const existingAISection = document.querySelector('.ai-insights-section');
    if (existingAISection) {
        existingAISection.remove();
    }
    
    analyticsContainer.insertAdjacentHTML('beforeend', aiInsightsHTML);
}

async function loadSpendingPrediction() {
    const predictionDiv = document.getElementById('spendingPrediction');
    predictionDiv.innerHTML = '<div class="loading">🤖 AI is calculating your spending forecast...</div>';
    
    try {
        const response = await fetch(`${API_URL}/ai/spending-prediction`, {
            credentials: 'include'
        });
        const result = await response.json();
        
        if (result.status === 'success') {
            displaySpendingPrediction(result.prediction);
        } else {
            predictionDiv.innerHTML = `<div class="error">❌ ${result.message}</div>`;
        }
    } catch (error) {
        predictionDiv.innerHTML = '<div class="error">❌ Error getting prediction</div>';
    }
}

function displaySpendingPrediction(prediction) {
    const predictionDiv = document.getElementById('spendingPrediction');
    
    predictionDiv.innerHTML = `
        <div class="prediction-success">
            <h4>📊 30-Day Spending Forecast</h4>
            <div class="prediction-summary">
                <div class="prediction-total">
                    <span>Predicted Total:</span>
                    <strong>₹${prediction.total_predicted.toFixed(2)}</strong>
                </div>
                <div class="prediction-daily">
                    <span>Daily Average:</span>
                    <strong>₹${(prediction.total_predicted / 30).toFixed(2)}</strong>
                </div>
            </div>
            <div class="prediction-chart">
                <canvas id="predictionChart"></canvas>
            </div>
        </div>
    `;
    
    // Create prediction chart
    createPredictionChart(prediction.daily_predictions);
}

function createPredictionChart(data) {
    const ctx = document.getElementById('predictionChart').getContext('2d');
    new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.map(d => new Date(d.date).toLocaleDateString()),
            datasets: [{
                label: 'Predicted Daily Spending',
                data: data.map(d => d.predicted_amount),
                borderColor: '#ff6b6b',
                backgroundColor: 'rgba(255, 107, 107, 0.1)',
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return '₹' + value.toFixed(0);
                        }
                    }
                }
            }
        }
    });
}

async function loadAIRecommendations() {
    try {
        const response = await fetch(`${API_URL}/ai/budget-recommendations`, {
            credentials: 'include'
        });
        const result = await response.json();
        
        if (result.status === 'success') {
            displayAIRecommendations(result.recommendations);
        }
    } catch (error) {
        console.error('Error loading AI recommendations:', error);
    }
}

function displayAIRecommendations(recommendations) {
    const budgetOverview = document.getElementById('budgetOverview');
    
    let recommendationsHTML = `
        <div class="ai-recommendations">
            <h3>🤖 AI Budget Recommendations</h3>
            <div class="recommendations-grid">
    `;
    
    recommendations.recommendations.forEach(rec => {
        if (rec.type === 'overall') {
            recommendationsHTML += `
                <div class="recommendation-card overall">
                    <h4>💡 ${rec.title}</h4>
                    <p>${rec.description}</p>
                    <div class="budget-breakdown">
                        <div class="budget-item">
                            <span>Needs (50%):</span>
                            <strong>₹${rec.needs_budget.toFixed(2)}</strong>
                        </div>
                        <div class="budget-item">
                            <span>Wants (30%):</span>
                            <strong>₹${rec.wants_budget.toFixed(2)}</strong>
                        </div>
                        <div class="budget-item">
                            <span>Savings (20%):</span>
                            <strong>₹${rec.savings_budget.toFixed(2)}</strong>
                        </div>
                    </div>
                </div>
            `;
        } else if (rec.type === 'category') {
            const statusClass = rec.adjustment === 'reduce' ? 'warning' : 
                               rec.adjustment === 'increase' ? 'success' : 'info';
            
            recommendationsHTML += `
                <div class="recommendation-card category ${statusClass}">
                    <h4>📊 ${rec.category}</h4>
                    <p>${rec.message}</p>
                    <div class="budget-comparison">
                        <div class="budget-item">
                            <span>Current:</span>
                            <strong>₹${rec.current_spending.toFixed(2)}</strong>
                        </div>
                        <div class="budget-item">
                            <span>Recommended:</span>
                            <strong>₹${rec.recommended_budget.toFixed(2)}</strong>
                        </div>
                    </div>
                </div>
            `;
        }
    });
    
    recommendationsHTML += `
            </div>
        </div>
    `;
    
    budgetOverview.innerHTML = recommendationsHTML;
}

// Budget form handling
async function handleBudgetFormSubmit(e) {
    e.preventDefault();
    
    const formData = {
        category: document.getElementById('budgetCategory').value,
        amount: parseFloat(document.getElementById('budgetAmount').value),
        month: document.getElementById('budgetMonth').value
    };
    
    try {
        const response = await fetch(`${API_URL}/budget`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify(formData)
        });
        
        const result = await response.json();
        
        if (result.status === 'success') {
            showMessage('Budget set successfully!', 'success');
            document.getElementById('budgetForm').reset();
            loadBudgetData();
        } else {
            showMessage(result.error || 'Error setting budget', 'error');
        }
    } catch (error) {
        showMessage('Error connecting to server', 'error');
    }
}

// Income form handling
async function handleIncomeFormSubmit(e) {
    e.preventDefault();
    
    const formData = {
        source: document.getElementById('incomeSource').value,
        amount: parseFloat(document.getElementById('incomeAmount').value),
        month: document.getElementById('incomeMonth').value
    };
    
    try {
        const response = await fetch(`${API_URL}/income`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify(formData)
        });
        
        const result = await response.json();
        
        if (result.status === 'success') {
            showMessage('Income set successfully!', 'success');
            document.getElementById('incomeForm').reset();
            loadAIRecommendations(); // Refresh recommendations
        } else {
            showMessage(result.error || 'Error setting income', 'error');
        }
    } catch (error) {
        showMessage('Error connecting to server', 'error');
    }
}

async function loadBudgetData() {
    try {
        const month = document.getElementById('budgetMonth')?.value || 
                     new Date().toISOString().slice(0, 7);
        
        const response = await fetch(`${API_URL}/budget?month=${month}`, {
            credentials: 'include'
        });
        const result = await response.json();
        
        if (result.status === 'success') {
            displayBudgets(result.budgets);
        }
    } catch (error) {
        console.error('Error loading budgets:', error);
    }
}

function displayBudgets(budgets) {
    // Update budget category dropdown
    const categorySelect = document.getElementById('budgetCategory');
    if (categorySelect) {
        categorySelect.innerHTML = '<option value="">Select Category</option>';
        
        const categories = ['Food', 'Transport', 'Entertainment', 'Shopping', 'Bills', 'Healthcare', 'Education', 'Other'];
        categories.forEach(cat => {
            const option = document.createElement('option');
            option.value = cat;
            option.textContent = cat;
            categorySelect.appendChild(option);
        });
    }
}

// Add AI styles
const aiStyles = document.createElement('style');
aiStyles.textContent = `
    .ai-insights-section, .ai-prediction-section {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        border-radius: 15px;
        padding: 25px;
        color: white;
        margin: 20px 0;
    }
    
    .insights-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
        gap: 20px;
        margin-top: 20px;
    }
    
    .insight-card {
        background: rgba(255, 255, 255, 0.1);
        backdrop-filter: blur(10px);
        border-radius: 10px;
        padding: 20px;
        border: 1px solid rgba(255, 255, 255, 0.2);
    }
    
    .insight-card.increasing {
        border-left: 4px solid #ff6b6b;
    }
    
    .insight-card.decreasing {
        border-left: 4px solid #51cf66;
    }
    
    .ai-btn {
        background: rgba(255, 255, 255, 0.2);
        border: 1px solid rgba(255, 255, 255, 0.3);
        color: white;
        padding: 12px 24px;
        border-radius: 8px;
        cursor: pointer;
        font-weight: 600;
        transition: all 0.3s ease;
    }
    
    .ai-btn:hover {
        background: rgba(255, 255, 255, 0.3);
        transform: translateY(-2px);
    }
    
    .prediction-success {
        background: rgba(255, 255, 255, 0.1);
        border-radius: 10px;
        padding: 20px;
        margin-top: 15px;
    }
    
    .prediction-summary {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 20px;
        margin-bottom: 20px;
    }
    
    .prediction-total, .prediction-daily {
        text-align: center;
    }
    
    .ai-recommendations {
        background: #f8f9fa;
        border-radius: 15px;
        padding: 25px;
        margin: 20px 0;
    }
    
    .recommendations-grid {
        display: grid;
        gap: 20px;
        margin-top: 20px;
    }
    
    .recommendation-card {
        background: white;
        border-radius: 10px;
        padding: 20px;
        border-left: 4px solid #667eea;
        box-shadow: 0 2px 10px rgba(0,0,0,0.1);
    }
    
    .recommendation-card.warning {
        border-left-color: #ff6b6b;
    }
    
    .recommendation-card.success {
        border-left-color: #51cf66;
    }
    
    .budget-breakdown, .budget-comparison {
        margin-top: 15px;
    }
    
    .budget-item {
        display: flex;
        justify-content: space-between;
        padding: 8px 0;
        border-bottom: 1px solid #eee;
    }
    
    .budget-item:last-child {
        border-bottom: none;
    }
    
    .top-categories {
        margin-top: 10px;
    }
    
    .category-item {
        display: flex;
        justify-content: space-between;
        padding: 5px 0;
    }
    
    .loading {
        text-align: center;
        padding: 20px;
        color: #666;
    }
    
    .error {
        background: #f8d7da;
        color: #721c24;
        padding: 15px;
        border-radius: 8px;
        margin: 10px 0;
    }
`;
document.head.appendChild(aiStyles);
