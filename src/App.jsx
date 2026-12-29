import React, { useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'amys-travel-spend-v1';
const starterAccounts = ['Monzo', 'Starling', 'Cash'];
const money = (value) => new Intl.NumberFormat('en-GB', {
  style: 'currency', currency: 'GBP'
}).format(Number(value || 0));

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.entries) && Array.isArray(saved.accounts)) return saved;
  } catch {}
  return { entries: [], accounts: starterAccounts };
}

export default function App() {
  const [data, setData] = useState(loadData);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [expanded, setExpanded] = useState({});
  const [newAccount, setNewAccount] = useState('');
  const [showAccounts, setShowAccounts] = useState(false);
  const [form, setForm] = useState({
    country: '', location: '', name: '', total: '', paid: '', account: ''
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  const total = data.entries.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const paid = data.entries.reduce((sum, item) => sum + Number(item.paid || 0), 0);
  const remaining = total - paid;

  const countries = useMemo(() => {
    const grouped = new Map();
    data.entries.forEach(item => {
      const key = item.country.trim();
      if (!grouped.has(key)) grouped.set(key, { country: key, total: 0, paid: 0, entries: [] });
      const group = grouped.get(key);
      group.total += Number(item.total || 0);
      group.paid += Number(item.paid || 0);
      group.entries.push(item);
    });
    return [...grouped.values()].sort((a, b) => a.country.localeCompare(b.country));
  }, [data.entries]);

  function openAdd(country = '') {
    setEditingId(null);
    setForm({ country, location: '', name: '', total: '', paid: '', account: '' });
    setShowForm(true);
  }

  function openEdit(item) {
    setEditingId(item.id);
    setForm({
      country: item.country, location: item.location || '', name: item.name || '',
      total: String(item.total), paid: String(item.paid),
      account: item.account || ''
    });
    setShowForm(true);
  }

  function saveEntry(event) {
    event.preventDefault();
    const totalValue = Number(form.total);
    const paidValue = Number(form.paid || 0);
    if (!form.country.trim() || !Number.isFinite(totalValue) || totalValue < 0 ||
        !Number.isFinite(paidValue) || paidValue < 0 || paidValue > totalValue) return;
    const entry = {
      id: editingId || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
      country: form.country.trim(),
      location: form.location.trim(),
      name: form.name.trim(),
      total: totalValue,
      paid: paidValue,
      account: paidValue > 0 ? form.account : ''
    };
    setData(current => ({
      ...current,
      entries: editingId
        ? current.entries.map(item => item.id === editingId ? entry : item)
        : [...current.entries, entry]
    }));
    setShowForm(false);
  }

  function deleteEntry(id) {
    if (!window.confirm('Delete this accommodation entry?')) return;
    setData(current => ({ ...current, entries: current.entries.filter(item => item.id !== id) }));
  }

  function addAccount(event) {
    event.preventDefault();
    const name = newAccount.trim();
    if (!name) return;
    if (!data.accounts.some(account => account.toLowerCase() === name.toLowerCase())) {
      setData(current => ({ ...current, accounts: [...current.accounts, name] }));
    }
    setNewAccount('');
  }

  function removeAccount(account) {
    if (!window.confirm(`Remove "${account}" from your account list? Existing entries will keep their saved payment label.`)) return;
    setData(current => ({ ...current, accounts: current.accounts.filter(item => item !== account) }));
  }

  const progress = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark" aria-hidden="true">✿</div>
        <div className="brand-copy">
          <p className="eyebrow">YOUR TRIP, YOUR MONEY</p>
          <h1>Amy's Travel Spend</h1>
        </div>
        <button className="icon-button" onClick={() => setShowAccounts(true)} aria-label="Manage accounts" title="Manage accounts">☷</button>
      </header>

      <section className="hero-card">
        <div className="hero-topline"><span>ACCOMMODATION TOTAL</span><span className="sparkle">✧</span></div>
        <div className="hero-total">{money(total)}</div>
        <div className="hero-progress"><span style={{ width: `${progress}%` }} /></div>
        <div className="hero-stats">
          <div><span>Paid</span><strong>{money(paid)}</strong></div>
          <div><span>Still to pay</span><strong>{money(remaining)}</strong></div>
          <div><span>Countries</span><strong>{countries.length}</strong></div>
        </div>
      </section>

      <div className="section-heading">
        <div><p className="eyebrow pink">THE BIG PICTURE</p><h2>By country</h2></div>
        <button className="text-button" onClick={() => openAdd()}>＋ Add entry</button>
      </div>

      {countries.length === 0 ? (
        <section className="empty-state">
          <div className="empty-icon">♡</div>
          <h3>Your trip starts here</h3>
          <p>Add an accommodation cost for a country or a specific location. Your totals will update automatically.</p>
          <button className="primary-button" onClick={() => openAdd()}>＋ Add your first accommodation</button>
        </section>
      ) : (
        <section className="country-list">
          {countries.map(group => {
            const isOpen = !!expanded[group.country];
            const left = group.total - group.paid;
            return (
              <article className="country-card" key={group.country}>
                <button className="country-summary" onClick={() => setExpanded(current => ({ ...current, [group.country]: !isOpen }))}>
                  <span className="country-heart">♡</span>
                  <span className="country-name-wrap"><strong>{group.country}</strong><small>{group.entries.length} {group.entries.length === 1 ? 'entry' : 'entries'}</small></span>
                  <span className="country-amounts"><strong>{money(group.total)}</strong><small>{money(left)} remaining</small></span>
                  <span className={`chevron ${isOpen ? 'open' : ''}`}>⌄</span>
                </button>
                <div className="country-progress"><span style={{ width: `${group.total ? (group.paid / group.total) * 100 : 0}%` }} /></div>
                {isOpen && (
                  <div className="entry-list">
                    {group.entries.map(item => (
                      <div className="entry-row" key={item.id}>
                        <div className="entry-main">
                          <strong>{item.location || 'Country total'}{item.name ? ` · ${item.name}` : ''}</strong>
                          <span>{item.paid > 0 ? `Paid ${money(item.paid)}${item.account ? ` · ${item.account}` : ''}` : 'Not paid yet'}</span>
                        </div>
                        <div className="entry-right">
                          <strong>{money(item.total)}</strong>
                          <div className="entry-actions">
                            <button onClick={() => openEdit(item)}>Edit</button>
                            <button className="delete-link" onClick={() => deleteEntry(item.id)}>Delete</button>
                          </div>
                        </div>
                      </div>
                    ))}
                    <button className="add-location" onClick={() => openAdd(group.country)}>＋ Add to {group.country}</button>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      <section className="tip-card">
        <span className="tip-icon">✦</span>
        <div><strong>Keep it as simple as you like</strong><p>Add one country-wide total, or split it into locations and individual bookings. They all roll up into the same totals.</p></div>
      </section>

      <footer>Made for the memories, not the maths. <span>♡</span></footer>

      {showForm && (
        <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setShowForm(false); }}>
          <form className="modal" onSubmit={saveEntry}>
            <div className="modal-heading"><div><p className="eyebrow pink">{editingId ? 'UPDATE YOUR COST' : 'ADD TO YOUR TRIP'}</p><h2>{editingId ? 'Edit accommodation' : 'New accommodation'}</h2></div><button type="button" className="close-button" onClick={() => setShowForm(false)}>×</button></div>
            <label>Country <input required list="country-suggestions" value={form.country} onChange={e => setForm({ ...form, country: e.target.value })} placeholder="e.g. Thailand" /><datalist id="country-suggestions">{['Thailand', 'Laos', 'Cambodia', 'Vietnam', 'Malaysia', 'Indonesia', 'Singapore'].map(c => <option key={c} value={c} />)}</datalist></label>
            <label>Location <span className="optional">Optional — leave blank for one country total</span><input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="e.g. Chiang Mai" /></label>
            <label>Accommodation name <span className="optional">Optional</span><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Riverside hotel" /></label>
            <div className="form-grid">
              <label>Total cost (£)<input required type="number" min="0" step="0.01" value={form.total} onChange={e => setForm({ ...form, total: e.target.value })} placeholder="0.00" /></label>
              <label>Amount paid (£)<input type="number" min="0" step="0.01" value={form.paid} onChange={e => setForm({ ...form, paid: e.target.value })} placeholder="0.00" /></label>
            </div>
            {Number(form.paid) > 0 && <label>Paid using<select value={form.account} onChange={e => setForm({ ...form, account: e.target.value })}><option value="">Choose an account</option>{data.accounts.map(account => <option key={account}>{account}</option>)}</select><span className="optional">Add or edit your accounts from the top-right menu.</span></label>}
            {Number(form.paid) > Number(form.total) && <p className="form-error">Amount paid can't be more than the total cost.</p>}
            <div className="modal-footer"><button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cancel</button><button className="primary-button" type="submit" disabled={!form.country.trim() || form.total === '' || Number(form.paid || 0) > Number(form.total)}>Save accommodation</button></div>
          </form>
        </div>
      )}

      {showAccounts && (
        <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setShowAccounts(false); }}>
          <section className="modal">
            <div className="modal-heading"><div><p className="eyebrow pink">PAYMENT METHODS</p><h2>Your accounts</h2></div><button className="close-button" onClick={() => setShowAccounts(false)}>×</button></div>
            <p className="modal-intro">Choose which account paid for each accommodation entry. These are labels only — the app doesn't connect to your bank.</p>
            <div className="account-list">{data.accounts.map(account => <div className="account-row" key={account}><span>♡</span><strong>{account}</strong><button onClick={() => removeAccount(account)}>Remove</button></div>)}</div>
            <form className="add-account-form" onSubmit={addAccount}><input value={newAccount} onChange={e => setNewAccount(e.target.value)} placeholder="Add an account, e.g. Halifax" /><button className="primary-button" type="submit">Add</button></form>
            <div className="modal-footer"><button className="primary-button" onClick={() => setShowAccounts(false)}>Done</button></div>
          </section>
        </div>
      )}
    </main>
  );
}