import React, { useEffect, useMemo, useState } from 'react';
import './styles.css';

const KEY = 'amys-travel-spend-v1';
const DEFAULT_ACCOUNTS = [{name:'Monzo',currency:'GBP'},{name:'Starling',currency:'GBP'},{name:'Cash',currency:'THB'}];
const CURRENCIES = ['GBP','THB','LAK','KHR','VND','USD','EUR','MYR','IDR','SGD','HKD','JPY','AUD'];
const CATEGORIES = ['Flights','Accommodation','Transport','Food & drinks','Activities & excursions','Beauty & treatments','Shopping','SIM & data','Visas & fees','Toiletries & essentials','Health & pharmacy','Other'];
const money = n => new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(Number(n||0));
const fmt = (n,c) => { try { return new Intl.NumberFormat('en-GB',{style:'currency',currency:c,maximumFractionDigits:2}).format(Number(n||0)); } catch { return `${Number(n||0).toFixed(2)} ${c}`; } };
const uid = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`);
const today = () => new Date().toISOString().slice(0,10);

function loadData() {
  try {
    const old = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (old.simpleVersion === 2) return {...old, accounts: old.accounts?.length ? old.accounts : DEFAULT_ACCOUNTS};
    // Preserve accommodation bookings and account names, but don't trust old converted balances.
    const names = Array.isArray(old.accounts) && old.accounts.length ? old.accounts : DEFAULT_ACCOUNTS.map(a=>a.name);
    const accounts = names.map(n => typeof n === 'string' ? {name:n,currency:n.toLowerCase().includes('cash')?'THB':'GBP'} : n);
    return {simpleVersion:2, accounts: accounts.length ? accounts : DEFAULT_ACCOUNTS, openings:[], transactions:[], bookings:Array.isArray(old.entries)?old.entries:[]};
  } catch { return {simpleVersion:2,accounts:DEFAULT_ACCOUNTS,openings:[],transactions:[],bookings:[]}; }
}

export default function App() {
  const [data,setData] = useState(loadData);
  const [modal,setModal] = useState('');
  const [error,setError] = useState('');
  const [account,setAccount] = useState({name:'Monzo',currency:'GBP',amount:'',gbp:''});
  const [tx,setTx] = useState({date:today(),description:'',category:'Food & drinks',account:'Cash',amount:'',currency:'THB',gbp:'',country:'',notes:''});
  const [move,setMove] = useState({from:'Monzo',to:'Cash',fromAmount:'478',toAmount:'20060',gbp:'478',date:today(),description:'Exchange / cash withdrawal'});
  const [newAccount,setNewAccount] = useState({name:'',currency:'GBP'});
  const [booking,setBooking] = useState({country:'',location:'',name:'',total:'',paid:''});
  const [filter,setFilter] = useState('All');
  const [query,setQuery] = useState('');
  const [editId,setEditId] = useState(null);
  const [balanceEdit,setBalanceEdit] = useState({name:'',amount:'',gbp:''});

  useEffect(()=>{ localStorage.setItem(KEY,JSON.stringify(data)); },[data]);
  const balances = useMemo(()=>{
    const b={}; data.accounts.forEach(a=>b[a.name]={currency:a.currency,amount:0,gbp:0});
    data.openings.forEach(o=>{ if(!b[o.account]) b[o.account]={currency:o.currency,amount:0,gbp:0}; b[o.account].amount+=Number(o.amount); b[o.account].gbp+=Number(o.gbp); });
    data.transactions.forEach(t=>{
      if(!b[t.account]) b[t.account]={currency:t.currency,amount:0,gbp:0};
      const sign=t.type==='income'?1:-1;
      b[t.account].amount+=sign*Number(t.amount); b[t.account].gbp+=sign*Number(t.gbp);
      if(t.type==='transfer' && t.toAccount){ if(!b[t.toAccount]) b[t.toAccount]={currency:t.toCurrency,amount:0,gbp:0}; b[t.toAccount].amount+=Number(t.toAmount); b[t.toAccount].gbp+=Number(t.gbp); }
    });
    return b;
  },[data]);
  const total = Object.values(balances).reduce((s,b)=>s+b.gbp,0);
  const spent = data.transactions.filter(t=>t.type==='expense').reduce((s,t)=>s+Number(t.gbp),0);
  const visibleTx = data.transactions.filter(t=>(filter==='All'||t.category===filter)&&(`${t.description} ${t.country} ${t.notes} ${t.account}`).toLowerCase().includes(query.toLowerCase())).slice().sort((a,b)=>b.date.localeCompare(a.date));
  const catTotals = CATEGORIES.map(c=>({name:c,total:data.transactions.filter(t=>t.type==='expense'&&t.category===c).reduce((s,t)=>s+Number(t.gbp),0)})).filter(x=>x.total>0).sort((a,b)=>b.total-a.total);
  const show = name => {setError('');setModal(name);};
  const accountCurrency = name => data.accounts.find(a=>a.name===name)?.currency || 'GBP';

  function saveOpening(e){
    e.preventDefault();
    const amount=Number(account.amount), gbp=Number(account.gbp);
    if(!(amount>0)||!(gbp>=0)){setError('Enter the balance and its GBP equivalent.');return;}
    setData(d=>({...d,openings:[...d.openings,{id:uid(),account:account.name,currency:account.currency,amount,gbp,date:today()}]}));
    setAccount({...account,amount:'',gbp:''}); setModal('');
  }
  function openBalanceEdit(name){
    const b=balances[name]||{amount:0,gbp:0};
    setBalanceEdit({name,amount:String(b.amount),gbp:String(b.gbp)});
    show('editBalance');
  }
  function saveBalanceEdit(e){
    e.preventDefault();
    const name=balanceEdit.name, amount=Number(balanceEdit.amount), gbp=Number(balanceEdit.gbp);
    if(!name || !Number.isFinite(amount) || !Number.isFinite(gbp) || amount<0 || gbp<0){setError('Enter valid balances.');return;}
    // Rebuild this account's opening balance so the entered figure is its current balance,
    // while preserving all recorded spending and transfers.
    let movement=0, movementGBP=0;
    data.transactions.forEach(t=>{
      if(t.account===name){
        const sign=t.type==='income'?1:-1;
        movement+=sign*Number(t.amount||0);
        movementGBP+=sign*Number(t.gbp||0);
      }
      if(t.type==='transfer' && t.toAccount===name){
        movement+=Number(t.toAmount||0);
        movementGBP+=Number(t.gbp||0);
      }
    });
    const opening={id:uid(),account:name,currency:accountCurrency(name),amount:amount-movement,gbp:gbp-movementGBP,date:today()};
    setData(d=>({...d,openings:[...d.openings.filter(o=>o.account!==name),opening]}));
    setModal('');
  }
  function saveTransaction(e){
    e.preventDefault();
    const amount=Number(tx.amount), gbp=Number(tx.gbp);
    if(!(amount>0)||!(gbp>=0)){setError('Enter the amount and its GBP equivalent.');return;}
    const item={...tx,id:editId||uid(),amount,gbp,type:'expense'};
    setData(d=>({...d,transactions:editId?d.transactions.map(t=>t.id===editId?item:t):[...d.transactions,item]}));
    setEditId(null);setModal('');
  }
  function editTransaction(t){setTx({...t,amount:String(t.amount),gbp:String(t.gbp)});setEditId(t.id);show('spend');}
  function deleteTransaction(id){if(confirm('Delete this transaction?'))setData(d=>({...d,transactions:d.transactions.filter(t=>t.id!==id)}));}
  function saveTransfer(e){
    e.preventDefault();
    const fromAmount=Number(move.fromAmount),toAmount=Number(move.toAmount),gbp=Number(move.gbp);
    if(!(fromAmount>0&&toAmount>0&&gbp>0)||move.from===move.to){setError('Enter both amounts, the GBP equivalent, and two different accounts.');return;}
    const item={id:uid(),date:move.date,description:move.description||`Transfer: ${move.from} to ${move.to}`,category:'Transfer',account:move.from,currency:accountCurrency(move.from),amount:fromAmount,gbp,toAccount:move.to,toCurrency:accountCurrency(move.to),toAmount,type:'transfer',notes:'Internal transfer — not spending'};
    setData(d=>({...d,transactions:[...d.transactions,item]}));setModal('');
  }
  function addAccount(e){e.preventDefault();const name=newAccount.name.trim();if(!name)return;if(data.accounts.some(a=>a.name.toLowerCase()===name.toLowerCase())){setError('That account already exists.');return;}setData(d=>({...d,accounts:[...d.accounts,{name,currency:newAccount.currency}]}));setNewAccount({name:'',currency:'GBP'});}
  function addBooking(e){e.preventDefault();setData(d=>({...d,bookings:[...d.bookings,{id:uid(),...booking,total:Number(booking.total),paid:Number(booking.paid||0)}]}));setBooking({country:'',location:'',name:'',total:'',paid:''});setModal('');}
  function deleteBooking(id){if(confirm('Delete this booking?'))setData(d=>({...d,bookings:d.bookings.filter(b=>b.id!==id)}));}

  return <main className="app-shell">
    <header className="topbar"><div className="brand-mark">✿</div><div className="brand-copy"><p className="eyebrow">YOUR TRIP, YOUR MONEY</p><h1>Amy's Travel Spend</h1></div><button className="icon-button" onClick={()=>show('settings')}>⚙</button></header>
    <section className="hero-card"><div className="hero-topline"><span>AVAILABLE TRAVEL MONEY · GBP ESTIMATE</span><span>✧</span></div><div className="hero-total">{money(total)}</div><div className="hero-stats"><div><span>Total spent</span><strong>{money(spent)}</strong></div><div><span>Accounts</span><strong>{data.accounts.length}</strong></div><div><span>Transactions</span><strong>{data.transactions.length}</strong></div></div><p className="hero-foot">You enter the GBP equivalent yourself. No automatic exchange rates.</p></section>
    <div className="quick-actions"><button className="primary-button" onClick={()=>{setEditId(null);setTx({...tx,date:today(),description:'',amount:'',gbp:'',account:data.accounts[0]?.name||'Monzo',currency:accountCurrency(data.accounts[0]?.name||'Monzo')});show('spend');}}>＋ Add spend</button><button className="secondary-button" onClick={()=>{setAccount({name:data.accounts[0]?.name||'Monzo',currency:accountCurrency(data.accounts[0]?.name||'Monzo'),amount:'',gbp:''});show('opening');}}>＋ Starting money</button><button className="secondary-button" onClick={()=>{setMove({from:'Monzo',to:'Cash',fromAmount:'',toAmount:'',gbp:'',date:today(),description:'Exchange / cash withdrawal'});show('transfer');}}>⇄ Move money</button></div>
    <section className="panel"><div className="section-heading"><div><p className="eyebrow pink">WHERE YOUR MONEY IS</p><h2>Account balances</h2></div><span className="subtle">GBP estimate beside actual balance</span></div>
      <div className="account-balances">{data.accounts.map(a=>{const b=balances[a.name]||{amount:0,gbp:0,currency:a.currency};return <div className="balance-row" key={a.name}><span className="account-dot">{a.currency==='THB'?'฿':'♡'}</span><strong>{a.name}<small className="account-currency">{a.currency}</small></strong><div className="balance-values"><b>{fmt(b.amount,a.currency)}</b><small>{money(b.gbp)}</small><button className="text-button" onClick={()=>openBalanceEdit(a.name)}>Edit</button></div></div>})}</div>
      <p className="helper">Balances in the account's own currency are the source of truth. GBP figures are the equivalents you enter.</p>
    </section>
    <section className="panel"><div className="section-heading"><div><p className="eyebrow pink">THE BIG PICTURE</p><h2>Spending breakdown</h2></div></div>{catTotals.length?catTotals.map(c=><div className="category-row" key={c.name}><div><span>{c.name}</span><b>{money(c.total)}</b></div><div className="bar"><i style={{width:`${Math.max(2,c.total/Math.max(1,spent)*100)}%`}}/></div></div>):<p className="empty-copy">Your spending categories will appear here as you log expenses.</p>}</section>
    <section className="panel"><div className="section-heading"><div><p className="eyebrow pink">YOUR RECORD</p><h2>Transactions</h2></div></div><input className="search-input" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search transactions"/><select className="filter-select" value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select>
      {visibleTx.length?visibleTx.map(t=><article className="transaction" key={t.id}><div className="transaction-icon">{t.type==='transfer'?'⇄':'♡'}</div><div className="transaction-info"><strong>{t.description}</strong><span>{t.category} · {t.account}{t.toAccount?` → ${t.toAccount}`:''}{t.country?` · ${t.country}`:''}</span><small>{t.date} · {fmt(t.amount,t.currency)}{t.toAmount?` → ${fmt(t.toAmount,t.toCurrency)}`:''} · GBP value {money(t.gbp)}</small></div><div className="transaction-right"><b className={t.type==='transfer'?'positive':''}>{t.type==='transfer'?'⇄':`−${money(t.gbp)}`}</b><div><button onClick={()=>editTransaction(t)}>Edit</button><button onClick={()=>deleteTransaction(t.id)}>Delete</button></div></div></article>):<p className="empty-copy">No transactions yet.</p>}
    </section>
    <section className="panel"><div className="section-heading"><div><p className="eyebrow pink">UPCOMING & BOOKED COSTS</p><h2>Accommodation bookings</h2></div><button className="text-button" onClick={()=>show('booking')}>＋ Add booking</button></div><div className="booking-stats"><div><span>Booked total</span><b>{money(data.bookings.reduce((s,b)=>s+Number(b.total||0),0))}</b></div><div><span>Paid so far</span><b>{money(data.bookings.reduce((s,b)=>s+Number(b.paid||0),0))}</b></div><div><span>Still due</span><b>{money(data.bookings.reduce((s,b)=>s+Number(b.total||0)-Number(b.paid||0),0))}</b></div></div>{data.bookings.map(b=><div className="booking-row" key={b.id}><div><strong>{b.name||b.location||b.country}</strong><small>{[b.location,b.country].filter(Boolean).join(' · ')}</small></div><div><b>{money(b.total)}</b><small>{money(b.paid)} paid</small><button onClick={()=>deleteBooking(b.id)}>Delete</button></div></div>)}</section>
    <footer>Made for the memories, not the maths. ♡</footer>

    {modal==='opening'&&<div className="modal-backdrop"><form className="modal" onSubmit={saveOpening}><div className="modal-heading"><div><p className="eyebrow pink">STARTING MONEY</p><h2>Add account balance</h2></div><button type="button" className="close-button" onClick={()=>setModal('')}>×</button></div><label>Account<select value={account.name} onChange={e=>{const a=data.accounts.find(x=>x.name===e.target.value);setAccount({...account,name:e.target.value,currency:a?.currency||'GBP'});}}>{data.accounts.map(a=><option key={a.name}>{a.name}</option>)}</select></label><label>Currency<select value={account.currency} onChange={e=>setAccount({...account,currency:e.target.value})}>{CURRENCIES.map(c=><option key={c}>{c}</option>)}</select></label><label>Actual balance ({account.currency})<input required type="number" min="0.01" step="any" value={account.amount} onChange={e=>setAccount({...account,amount:e.target.value})} placeholder="e.g. 20060"/></label><label>GBP equivalent<input required type="number" min="0" step="0.01" value={account.gbp} onChange={e=>setAccount({...account,gbp:e.target.value})} placeholder="e.g. 478"/></label><p className="helper">Enter the real balance and what it cost in pounds. Nothing is converted automatically.</p>{error&&<p className="form-error">{error}</p>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal('')}>Cancel</button><button className="primary-button">Save balance</button></div></form></div>}
    {modal==='editBalance'&&<div className="modal-backdrop"><form className="modal" onSubmit={saveBalanceEdit}><div className="modal-heading"><div><p className="eyebrow pink">ACCOUNT BALANCE</p><h2>Edit {balanceEdit.name}</h2></div><button type="button" className="close-button" onClick={()=>setModal('')}>×</button></div><p className="helper">Enter what you actually have in this account now. Your transaction history will stay in place.</p><label>Actual balance ({accountCurrency(balanceEdit.name)})<input required type="number" min="0" step="any" value={balanceEdit.amount} onChange={e=>setBalanceEdit({...balanceEdit,amount:e.target.value})}/></label><label>GBP equivalent<input required type="number" min="0" step="0.01" value={balanceEdit.gbp} onChange={e=>setBalanceEdit({...balanceEdit,gbp:e.target.value})}/></label>{error&&<p className="form-error">{error}</p>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal('')}>Cancel</button><button className="primary-button">Save balance</button></div></form></div>}
    {modal==='spend'&&<div className="modal-backdrop"><form className="modal" onSubmit={saveTransaction}><div className="modal-heading"><div><p className="eyebrow pink">LIVE SPEND TRACKER</p><h2>{editId?'Edit spend':'Add spending'}</h2></div><button type="button" className="close-button" onClick={()=>setModal('')}>×</button></div><label>What was it for?<input required value={tx.description} onChange={e=>setTx({...tx,description:e.target.value})} placeholder="e.g. Lunch, taxi, massage"/></label><div className="form-grid"><label>Paid from<select value={tx.account} onChange={e=>{const c=accountCurrency(e.target.value);setTx({...tx,account:e.target.value,currency:c});}}>{data.accounts.map(a=><option key={a.name}>{a.name}</option>)}</select></label><label>Category<select value={tx.category} onChange={e=>setTx({...tx,category:e.target.value})}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label></div><label>Amount spent ({tx.currency})<input required type="number" min="0.01" step="any" value={tx.amount} onChange={e=>setTx({...tx,amount:e.target.value})} placeholder="e.g. 1000"/></label><label>GBP equivalent<input required type="number" min="0" step="0.01" value={tx.gbp} onChange={e=>setTx({...tx,gbp:e.target.value})} placeholder="e.g. 23.85"/></label><div className="form-grid"><label>Date<input type="date" value={tx.date} onChange={e=>setTx({...tx,date:e.target.value})}/></label><label>Country<input value={tx.country} onChange={e=>setTx({...tx,country:e.target.value})} placeholder="Thailand"/></label></div><label>Notes <span className="optional">Optional</span><input value={tx.notes} onChange={e=>setTx({...tx,notes:e.target.value})}/></label>{error&&<p className="form-error">{error}</p>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal('')}>Cancel</button><button className="primary-button">Save spending</button></div></form></div>}
    {modal==='transfer'&&<div className="modal-backdrop"><form className="modal" onSubmit={saveTransfer}><div className="modal-heading"><div><p className="eyebrow pink">MOVE YOUR MONEY</p><h2>Transfer / exchange</h2></div><button type="button" className="close-button" onClick={()=>setModal('')}>×</button></div><p className="helper">Enter what leaves the first account, what arrives in the second account, and the GBP value. The overall total stays the same.</p><div className="form-grid"><label>From<select value={move.from} onChange={e=>setMove({...move,from:e.target.value})}>{data.accounts.map(a=><option key={a.name}>{a.name}</option>)}</select></label><label>To<select value={move.to} onChange={e=>setMove({...move,to:e.target.value})}>{data.accounts.map(a=><option key={a.name}>{a.name}</option>)}</select></label></div><label>Amount leaving ({accountCurrency(move.from)})<input required type="number" min="0.01" step="any" value={move.fromAmount} onChange={e=>setMove({...move,fromAmount:e.target.value})}/></label><label>Amount arriving ({accountCurrency(move.to)})<input required type="number" min="0.01" step="any" value={move.toAmount} onChange={e=>setMove({...move,toAmount:e.target.value})}/></label><label>GBP value of transfer<input required type="number" min="0.01" step="0.01" value={move.gbp} onChange={e=>setMove({...move,gbp:e.target.value})}/></label><label>Date<input type="date" value={move.date} onChange={e=>setMove({...move,date:e.target.value})}/></label><label>Description<input value={move.description} onChange={e=>setMove({...move,description:e.target.value})}/></label>{error&&<p className="form-error">{error}</p>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal('')}>Cancel</button><button className="primary-button">Save transfer</button></div></form></div>}
    {modal==='booking'&&<div className="modal-backdrop"><form className="modal" onSubmit={addBooking}><div className="modal-heading"><div><p className="eyebrow pink">BOOKING PLANNER</p><h2>Add accommodation</h2></div><button type="button" className="close-button" onClick={()=>setModal('')}>×</button></div>{[['country','Country'],['location','Location'],['name','Hotel / booking name'],['total','Total cost (£)'],['paid','Already paid (£)']].map(([k,l])=><label key={k}>{l}<input required={k==='country'||k==='total'} type={k==='total'||k==='paid'?'number':'text'} min={k==='total'||k==='paid'?'0':undefined} step="0.01" value={booking[k]} onChange={e=>setBooking({...booking,[k]:e.target.value})}/></label>)}{error&&<p className="form-error">{error}</p>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal('')}>Cancel</button><button className="primary-button">Save booking</button></div></form></div>}
    {modal==='settings'&&<div className="modal-backdrop"><section className="modal"><div className="modal-heading"><div><p className="eyebrow pink">SETUP</p><h2>Accounts</h2></div><button className="close-button" onClick={()=>setModal('')}>×</button></div><form onSubmit={addAccount}><label>Account name<input value={newAccount.name} onChange={e=>setNewAccount({...newAccount,name:e.target.value})} placeholder="e.g. Wise"/></label><label>Account currency<select value={newAccount.currency} onChange={e=>setNewAccount({...newAccount,currency:e.target.value})}>{CURRENCIES.map(c=><option key={c}>{c}</option>)}</select></label><button className="primary-button">Add account</button></form>{error&&<p className="form-error">{error}</p>}<div className="account-list">{data.accounts.map(a=><div className="account-row" key={a.name}><strong>{a.name} · {a.currency}</strong><b>{fmt(balances[a.name]?.amount||0,a.currency)}</b></div>)}</div><div className="modal-footer"><button className="primary-button" onClick={()=>setModal('')}>Done</button></div></section></div>}
  </main>;
}
