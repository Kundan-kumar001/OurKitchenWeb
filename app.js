const INITIAL_STATE = {
      currency: '$',
      members: [
        { id: 'm1', name: 'Member A' },
        { id: 'm2', name: 'Member B' },
        { id: 'm3', name: 'Member C' },
        { id: 'm4', name: 'Member D' }
      ],
      contributions: [],
      expenses: []
    };

    let state = JSON.parse(localStorage.getItem('kitchen_fund_data')) || JSON.parse(JSON.stringify(INITIAL_STATE));
    let selectedMonth = null; // set during render, format 'YYYY-MM'

    function saveData() {
      localStorage.setItem('kitchen_fund_data', JSON.stringify(state));
      render();
    }

    function clearAllData() {
      const typed = prompt('This permanently erases every contribution and expense record. This cannot be undone.\n\nType DELETE (all caps) to confirm:');
      if (typed === 'DELETE') {
        const membersOnly = JSON.parse(JSON.stringify(state.members));
        state = { currency: state.currency, members: membersOnly, contributions: [], expenses: [] };
        selectedMonth = null;
        saveData();
      } else if (typed !== null) {
        alert('Text did not match "DELETE". Nothing was erased.');
      }
    }

    // ---- Backup / Restore ----
    function exportBackup() {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `kitchen-fund-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }

    function handleRestoreFile(event) {
      const file = event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed = JSON.parse(e.target.result);
          if (!parsed.members || !Array.isArray(parsed.contributions) || !Array.isArray(parsed.expenses)) {
            throw new Error('This file is missing members, contributions, or expenses.');
          }
          if (confirm('Restore from this backup? This will replace all data currently in the app.')) {
            state = parsed;
            if (!state.currency) state.currency = '$';
            selectedMonth = null;
            saveData();
          }
        } catch (err) {
          alert('Could not read this backup file: ' + err.message);
        } finally {
          event.target.value = '';
        }
      };
      reader.readAsText(file);
    }

    // ---- Month helpers ----
    function getMonthKey(dateStr) {
      return (dateStr || '').slice(0, 7); // 'YYYY-MM'
    }

    function formatMonthLabel(monthKey) {
      const [y, m] = monthKey.split('-').map(Number);
      const d = new Date(y, m - 1, 1);
      return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }

    function getAllMonths() {
      const keys = new Set();
      state.contributions.forEach(c => keys.add(getMonthKey(c.date)));
      state.expenses.forEach(e => keys.add(getMonthKey(e.date)));
      keys.add(getMonthKey(new Date().toISOString().slice(0, 10)));
      return Array.from(keys).filter(Boolean).sort().reverse(); // newest first
    }

    function changeMonth(monthKey) {
      selectedMonth = monthKey;
      renderMonthlyLedger();
    }

    // months[] is sorted newest-first; delta=+1 steps to an older month, delta=-1 to a newer one
    function stepMonth(delta) {
      const months = getAllMonths();
      let idx = months.indexOf(selectedMonth);
      if (idx === -1) idx = 0;
      idx = Math.min(Math.max(idx + delta, 0), months.length - 1);
      selectedMonth = months[idx];
      renderMonthlyLedger();
    }

    function changeCurrency(symbol) {
      state.currency = symbol;
      saveData();
    }

    function formatMoney(val) {
      const num = Number(val) || 0;
      const formatted = Math.abs(num).toFixed(2);
      return (num < 0 ? '-' : '') + state.currency + formatted;
    }

    // CALCULATIONS
    function getTotalContributions() {
      return state.contributions.reduce((sum, c) => sum + Number(c.amount), 0);
    }

    function getTotalExpenses() {
      return state.expenses.reduce((sum, e) => sum + Number(e.amount), 0);
    }

    function getMemberContrib(memberId) {
      return state.contributions
        .filter(c => c.memberId === memberId)
        .reduce((sum, c) => sum + Number(c.amount), 0);
    }

    function getMemberBalance(memberId) {
      const contrib = getMemberContrib(memberId);
      const totalExp = getTotalExpenses();
      return contrib - (totalExp / 4);
    }

    // RENDER FUNCTIONS
    function render() {
      document.getElementById('currencySelect').value = state.currency;

      // Stats
      const totalContrib = getTotalContributions();
      const totalSpent = getTotalExpenses();
      const currentFund = totalContrib - totalSpent;

      document.getElementById('statTotalFund').innerText = formatMoney(currentFund);
      document.getElementById('statTotalContrib').innerText = formatMoney(totalContrib);
      document.getElementById('statTotalSpent').innerText = formatMoney(totalSpent);
      document.getElementById('statExpenseCount').innerText = state.expenses.length;

      // Member Cards
      const membersGrid = document.getElementById('membersGrid');
      membersGrid.innerHTML = state.members.map(m => {
        const balance = getMemberBalance(m.id);
        const contrib = getMemberContrib(m.id);
        const spent = totalSpent / 4;
        const contribCount = state.contributions.filter(c => c.memberId === m.id).length;
        const isPos = balance >= 0;

        return `
          <div class="bg-slate-800/90 p-5 rounded-xl border border-slate-700/80 shadow-md relative overflow-hidden flex flex-col justify-between">
            <div class="flex justify-between items-start mb-3">
              <span class="font-bold text-white text-lg">${m.name}</span>
              <span class="px-2.5 py-1 rounded-full text-xs font-extrabold ${isPos ? 'badge-pos' : 'badge-neg'}">
                ${formatMoney(balance)}
              </span>
            </div>
            <div class="space-y-1.5 text-xs text-slate-400 border-t border-slate-700/60 pt-3">
              <div class="flex justify-between">
                <span>Contributed:</span>
                <span class="font-semibold text-slate-200">${formatMoney(contrib)} (${contribCount})</span>
              </div>
              <div class="flex justify-between">
                <span>Equal Share Spent:</span>
                <span class="font-semibold text-slate-200">${formatMoney(spent)}</span>
              </div>
            </div>
          </div>
        `;
      }).join('');

      // Populate Select Dropdowns
      const contribSelect = document.getElementById('contribMember');
      contribSelect.innerHTML = state.members.map(m => `<option value="${m.id}">${m.name}</option>`).join('');

      if (!selectedMonth || !getAllMonths().includes(selectedMonth)) {
        const months = getAllMonths();
        selectedMonth = months[0];
      }
      renderMonthlyLedger();
    }

    function renderMonthlyLedger() {
      const months = getAllMonths();
      const monthSelect = document.getElementById('monthSelect');
      monthSelect.innerHTML = months.map(mk => `<option value="${mk}">${formatMonthLabel(mk)}</option>`).join('');
      monthSelect.value = selectedMonth;

      const monthContribs = state.contributions
        .filter(c => getMonthKey(c.date) === selectedMonth)
        .sort((a, b) => new Date(b.date) - new Date(a.date));
      const monthExpenses = state.expenses
        .filter(e => getMonthKey(e.date) === selectedMonth)
        .sort((a, b) => new Date(b.date) - new Date(a.date));

      const contribTotal = monthContribs.reduce((s, c) => s + Number(c.amount), 0);
      const expenseTotal = monthExpenses.reduce((s, e) => s + Number(e.amount), 0);
      document.getElementById('monthContribTotal').innerText = formatMoney(contribTotal);
      document.getElementById('monthExpenseTotal').innerText = formatMoney(expenseTotal);

      const contribList = document.getElementById('monthContribList');
      if (monthContribs.length === 0) {
        contribList.innerHTML = `<div class="p-6 text-center text-slate-500 text-sm">No contributions logged this month.</div>`;
      } else {
        contribList.innerHTML = monthContribs.map(c => {
          const member = state.members.find(m => m.id === c.memberId);
          return `
            <div class="p-3 flex items-center justify-between gap-2 hover:bg-slate-700/30 transition">
              <div class="min-w-0">
                <div class="text-sm font-semibold text-slate-200 truncate">${member ? member.name : 'Unknown'}</div>
                <div class="text-xs text-slate-500">${c.date}${c.note ? ' · ' + c.note : ''}</div>
              </div>
              <div class="flex items-center gap-3 shrink-0">
                <span class="text-sm font-bold text-emerald-400">+${formatMoney(c.amount)}</span>
                <button onclick="editContrib('${c.id}')" class="text-xs text-indigo-400 hover:underline">Edit</button>
                <button onclick="deleteContrib('${c.id}')" class="text-xs text-rose-400 hover:underline">Del</button>
              </div>
            </div>
          `;
        }).join('');
      }

      const expenseList = document.getElementById('monthExpenseList');
      if (monthExpenses.length === 0) {
        expenseList.innerHTML = `<div class="p-6 text-center text-slate-500 text-sm">No expenses logged this month.</div>`;
      } else {
        expenseList.innerHTML = monthExpenses.map(e => `
            <div class="p-3 flex items-center justify-between gap-2 hover:bg-slate-700/30 transition">
              <div class="min-w-0">
                <div class="text-sm font-semibold text-slate-200 truncate">${e.description}</div>
                <div class="text-xs text-slate-500">${e.date} · ${formatMoney(e.amount / 4)} each</div>
              </div>
              <div class="flex items-center gap-3 shrink-0">
                <span class="text-sm font-bold text-rose-400">-${formatMoney(e.amount)}</span>
                <button onclick="editExpense('${e.id}')" class="text-xs text-indigo-400 hover:underline">Edit</button>
                <button onclick="deleteExpense('${e.id}')" class="text-xs text-rose-400 hover:underline">Del</button>
              </div>
            </div>
          `).join('');
      }
    }

    // MODAL HANDLERS
    function openContribModal() {
      document.getElementById('contribModalTitle').innerText = 'Add Contribution';
      document.getElementById('contribId').value = '';
      document.getElementById('contribAmount').value = '';
      document.getElementById('contribNote').value = '';
      document.getElementById('contribDate').value = new Date().toISOString().split('T')[0];
      showModal('contribModal');
    }

    function editContrib(id) {
      const c = state.contributions.find(x => x.id === id);
      if (!c) return;
      document.getElementById('contribModalTitle').innerText = 'Edit Contribution';
      document.getElementById('contribId').value = c.id;
      document.getElementById('contribMember').value = c.memberId;
      document.getElementById('contribAmount').value = c.amount;
      document.getElementById('contribDate').value = c.date;
      document.getElementById('contribNote').value = c.note || '';
      showModal('contribModal');
    }

    function handleContribSubmit(e) {
      e.preventDefault();
      const id = document.getElementById('contribId').value;
      const memberId = document.getElementById('contribMember').value;
      const amount = parseFloat(document.getElementById('contribAmount').value);
      const date = document.getElementById('contribDate').value;
      const note = document.getElementById('contribNote').value;

      if (id) {
        const c = state.contributions.find(x => x.id === id);
        if (c) { Object.assign(c, { memberId, amount, date, note }); }
      } else {
        state.contributions.push({ id: 'c_' + Date.now(), memberId, amount, date, note });
      }

      closeModals();
      saveData();
    }

    function deleteContrib(id) {
      if (confirm("Delete this contribution?")) {
        state.contributions = state.contributions.filter(c => c.id !== id);
        saveData();
      }
    }

    function openExpenseModal() {
      document.getElementById('expenseModalTitle').innerText = 'Add Expense (4-Way Equal Split)';
      document.getElementById('expenseId').value = '';
      document.getElementById('expenseAmount').value = '';
      document.getElementById('expenseDesc').value = '';
      document.getElementById('expenseDate').value = new Date().toISOString().split('T')[0];
      showModal('expenseModal');
    }

    function editExpense(id) {
      const e = state.expenses.find(x => x.id === id);
      if (!e) return;
      document.getElementById('expenseModalTitle').innerText = 'Edit Expense';
      document.getElementById('expenseId').value = e.id;
      document.getElementById('expenseAmount').value = e.amount;
      document.getElementById('expenseCategory').value = e.category;
      document.getElementById('expenseDesc').value = e.description;
      document.getElementById('expenseDate').value = e.date;
      showModal('expenseModal');
    }

    function handleExpenseSubmit(e) {
      e.preventDefault();
      const id = document.getElementById('expenseId').value;
      const amount = parseFloat(document.getElementById('expenseAmount').value);
      const category = document.getElementById('expenseCategory').value;
      const description = document.getElementById('expenseDesc').value;
      const date = document.getElementById('expenseDate').value;

      if (id) {
        const exp = state.expenses.find(x => x.id === id);
        if (exp) { Object.assign(exp, { amount, category, description, date }); }
      } else {
        state.expenses.push({ id: 'e_' + Date.now(), amount, category, description, date });
      }

      closeModals();
      saveData();
    }

    function deleteExpense(id) {
      if (confirm("Delete this expense?")) {
        state.expenses = state.expenses.filter(e => e.id !== id);
        saveData();
      }
    }

    function openRenameModal() {
      document.getElementById('nameM1').value = state.members[0].name;
      document.getElementById('nameM2').value = state.members[1].name;
      document.getElementById('nameM3').value = state.members[2].name;
      document.getElementById('nameM4').value = state.members[3].name;
      showModal('renameModal');
    }

    function handleRenameSubmit(e) {
      e.preventDefault();
      state.members[0].name = document.getElementById('nameM1').value;
      state.members[1].name = document.getElementById('nameM2').value;
      state.members[2].name = document.getElementById('nameM3').value;
      state.members[3].name = document.getElementById('nameM4').value;
      closeModals();
      saveData();
    }

    function openSettlementModal() {
      const resultsDiv = document.getElementById('settlementResults');
      const balances = state.members.map(m => ({
        ...m,
        balance: getMemberBalance(m.id)
      }));

      const debtors = balances.filter(b => b.balance < -0.01);
      const creditors = balances.filter(b => b.balance > 0.01);

      let html = '';

      if (debtors.length === 0 && creditors.length === 0) {
        html = `<div class="p-4 bg-emerald-950/80 text-emerald-300 border border-emerald-800 rounded-lg text-sm font-semibold text-center">🎉 Everyone is completely settled up! No transfers needed.</div>`;
      } else {
        html += `<div class="p-3 bg-amber-950/50 border border-amber-800/80 rounded-lg text-xs text-amber-300 font-medium space-y-1">`;
        html += `<span class="font-bold uppercase tracking-wider text-amber-200">Step 1: Deficit Covers</span><br>`;
        debtors.forEach(d => {
          html += `• <b>${d.name}</b> pays <b>${formatMoney(Math.abs(d.balance))}</b> into the Common Kitchen Fund.<br>`;
        });
        html += `</div>`;

        html += `<div class="p-3 bg-indigo-950/50 border border-indigo-800/80 rounded-lg text-xs text-indigo-300 font-medium space-y-1">`;
        html += `<span class="font-bold uppercase tracking-wider text-indigo-200">Step 2: Creditor Reimbursements</span><br>`;
        creditors.forEach(c => {
          html += `• Reimburse <b>${c.name}</b> <b>${formatMoney(c.balance)}</b> from the Kitchen Fund.<br>`;
        });
        html += `</div>`;
      }

      resultsDiv.innerHTML = html;
      showModal('settlementModal');
    }

    function showModal(modalId) {
      document.getElementById('modalOverlay').classList.remove('hidden');
      document.querySelectorAll('#modalOverlay > div').forEach(el => el.classList.add('hidden'));
      document.getElementById(modalId).classList.remove('hidden');
    }

    function closeModals() {
      document.getElementById('modalOverlay').classList.add('hidden');
    }

    // INITIALIZE
    render();
