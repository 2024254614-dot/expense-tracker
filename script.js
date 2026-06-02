// js/script.js - Full Supabase version
const SUPABASE_URL = 'https://yourproject.supabase.co';
const SUPABASE_ANON_KEY = 'your-anon-key';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let allExpenses = [];
let categoryChart = null;
let currentFilter = 'all';

document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
        const email = prompt('Email for login:');
        const password = prompt('Password:');
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
            const signup = confirm('No account? Create one?');
            if (signup) {
                await supabase.auth.signUp({ email, password });
                alert('Check your email to confirm! Then log in again.');
            }
            location.reload();
        } else {
            location.reload();
        }
        return;
    }
    document.getElementById('expenseDate').valueAsDate = new Date();
    await fetchExpenses();
    setupEventListeners();
    await populateMonthFilter();
});

async function fetchExpenses() {
    const { data, error } = await supabase.from('expenses').select('*').order('expense_date', { ascending: false });
    if (error) { console.error(error); alert('Load error'); return; }
    allExpenses = data;
    renderTableAndStats();
    updateChart();
}

function setupEventListeners() {
    document.getElementById('expenseForm').addEventListener('submit', addExpense);
    document.getElementById('saveEditBtn').addEventListener('click', updateExpense);
    document.getElementById('monthFilter').addEventListener('change', e => { currentFilter = e.target.value; renderTableAndStats(); });
    document.getElementById('resetFilter').addEventListener('click', () => { document.getElementById('monthFilter').value = 'all'; currentFilter = 'all'; renderTableAndStats(); });
}

async function addExpense(e) {
    e.preventDefault();
    const newExpense = {
        amount: parseFloat(document.getElementById('amount').value),
        description: document.getElementById('description').value,
        category: document.getElementById('category').value,
        expense_date: document.getElementById('expenseDate').value
    };
    const { error } = await supabase.from('expenses').insert([newExpense]);
    if (error) alert(error.message);
    else {
        document.getElementById('expenseForm').reset();
        document.getElementById('expenseDate').valueAsDate = new Date();
        fetchExpenses();
        showToast('Added!', 'success');
    }
}

function openEditModal(id) {
    const exp = allExpenses.find(e => e.id == id);
    if (!exp) return;
    document.getElementById('editId').value = exp.id;
    document.getElementById('editAmount').value = exp.amount;
    document.getElementById('editDescription').value = exp.description;
    document.getElementById('editCategory').value = exp.category;
    document.getElementById('editDate').value = exp.expense_date;
    new bootstrap.Modal(document.getElementById('editModal')).show();
}

async function updateExpense() {
    const id = document.getElementById('editId').value;
    const updated = {
        amount: parseFloat(document.getElementById('editAmount').value),
        description: document.getElementById('editDescription').value,
        category: document.getElementById('editCategory').value,
        expense_date: document.getElementById('editDate').value
    };
    const { error } = await supabase.from('expenses').update(updated).eq('id', id);
    if (error) alert(error.message);
    else {
        bootstrap.Modal.getInstance(document.getElementById('editModal')).hide();
        fetchExpenses();
        showToast('Updated', 'success');
    }
}

async function deleteExpense(id) {
    if (!confirm('Delete?')) return;
    const { error } = await supabase.from('expenses').delete().eq('id', id);
    if (error) alert(error.message);
    else { fetchExpenses(); showToast('Deleted', 'success'); }
}

// Helper functions (keep original implementations)
function renderTableAndStats() {
    const filtered = currentFilter === 'all' ? allExpenses : allExpenses.filter(exp => {
        const d = new Date(exp.expense_date);
        const [year, month] = currentFilter.split('-');
        return d.getFullYear() == year && (d.getMonth() + 1) == month;
    });
    const tbody = document.getElementById('expensesTableBody');
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center">No expenses</td></tr>';
    } else {
        tbody.innerHTML = filtered.map(exp => `
            <tr>
                <td>${formatDate(exp.expense_date)}</td>
                <td>${escapeHtml(exp.description)}</td>
                <td><span class="badge bg-secondary bg-opacity-25 text-dark">${exp.category}</span></td>
                <td class="fw-bold text-primary">$${parseFloat(exp.amount).toFixed(2)}</td>
                <td class="text-center">
                    <button class="btn btn-sm btn-warning me-1 edit-btn" data-id="${exp.id}"><i class="fas fa-edit"></i></button>
                    <button class="btn btn-sm btn-danger delete-btn" data-id="${exp.id}"><i class="fas fa-trash-alt"></i></button>
                </td>
            </tr>
        `).join('');
    }
    document.querySelectorAll('.edit-btn').forEach(btn => btn.addEventListener('click', () => openEditModal(btn.dataset.id)));
    document.querySelectorAll('.delete-btn').forEach(btn => btn.addEventListener('click', () => deleteExpense(btn.dataset.id)));
    const total = filtered.reduce((s, e) => s + parseFloat(e.amount), 0);
    document.getElementById('totalAmount').innerHTML = `$${total.toFixed(2)}`;
}

function updateChart() {
    const filtered = currentFilter === 'all' ? allExpenses : allExpenses.filter(exp => {
        const d = new Date(exp.expense_date);
        const [year, month] = currentFilter.split('-');
        return d.getFullYear() == year && (d.getMonth() + 1) == month;
    });
    const categories = ['Food', 'Transport', 'Bills', 'Entertainment', 'Shopping', 'Health', 'Other'];
    const totals = categories.map(cat => filtered.filter(e => e.category === cat).reduce((s, e) => s + parseFloat(e.amount), 0));
    if (categoryChart) categoryChart.destroy();
    const ctx = document.getElementById('categoryChart').getContext('2d');
    categoryChart = new Chart(ctx, {
        type: 'doughnut',
        data: { labels: categories, datasets: [{ data: totals, backgroundColor: ['#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40', '#B0BEC5'], borderWidth: 0 }] },
        options: { responsive: true, maintainAspectRatio: true, plugins: { legend: { position: 'bottom' } } }
    });
}

async function populateMonthFilter() {
    const monthsSet = new Set();
    allExpenses.forEach(exp => {
        const d = new Date(exp.expense_date);
        monthsSet.add(`${d.getFullYear()}-${d.getMonth()+1}`);
    });
    const select = document.getElementById('monthFilter');
    select.innerHTML = '<option value="all">All Months</option>';
    [...monthsSet].sort().reverse().forEach(monthKey => {
        const [year, month] = monthKey.split('-');
        const option = document.createElement('option');
        option.value = monthKey;
        option.textContent = `${new Date(year, month-1).toLocaleString('default', { month: 'long' })} ${year}`;
        select.appendChild(option);
    });
}

function formatDate(dateString) { return new Date(dateString).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }); }
function escapeHtml(str) { if (!str) return ''; return str.replace(/[&<>]/g, function(m) { if (m === '&') return '&amp;'; if (m === '<') return '&lt;'; if (m === '>') return '&gt;'; return m; }); }
function showToast(message, type) {
    const toastContainer = document.createElement('div');
    toastContainer.className = 'position-fixed bottom-0 end-0 p-3';
    toastContainer.style.zIndex = '1100';
    toastContainer.innerHTML = `<div class="toast align-items-center text-white bg-${type} border-0" role="alert"><div class="d-flex"><div class="toast-body">${message}</div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div></div>`;
    document.body.appendChild(toastContainer);
    const toast = new bootstrap.Toast(toastContainer.querySelector('.toast'), { autohide: true, delay: 2000 });
    toast.show();
    toastContainer.addEventListener('hidden.bs.toast', () => toastContainer.remove());
}