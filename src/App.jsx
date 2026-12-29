import React, { useEffect, useMemo, useState } from 'react';

const KEY='amys-travel-spend-v1';
const DEFAULT_ACCOUNTS=['Monzo','Starling','Cash'];
const CURRENCIES=['GBP','THB','LAK','KHR','VND','USD','EUR','MYR','IDR','SGD','HKD','JPY','AUD'];
const CATEGORIES=['Flights','Accommodation','Transport','Food & drinks','Activities & excursions','Beauty & treatments','Shopping','SIM & data','Visas & fees','Toiletries & essentials','Health & pharmacy','Other'];
const money=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(Number(n||0));
const localMoney=(n,c)=>{try{return new Intl.NumberFormat('en-GB',{style:'currency',currency:c,maximumFractionDigits:2}).format(Number(n||0))}catch{return `${n} ${c}`}};
const uid=()=>crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random();
const today=()=>new Date().toISOString().slice(0,10);
function load(){
 try{
  const x=JSON.parse(localStorage.getItem(KEY))||{};
  const accounts=Array.isArray(x.accounts)&&x.accounts.length?x.accounts:DEFAULT_ACCOUNTS;
  let wallets=Array.isArray(x.wallets)?x.wallets:[];
  let transactions=Array.isArray(x.transactions)?x.transactions:[];
  const legacyCash=Array.isArray(x.cash)?x.cash:[];
  if(!x.legacyCashMigrated && legacyCash.length){
   const added=legacyCash.filter(v=>v.kind!=='spend').reduce((n,v)=>n+Number(v.gbp||0),0);
   if(added>0)wallets=[...wallets,{id:'legacy-cash-opening',account:'Cash',amount:added,currency:'GBP',rate:1,openingGbp:added,date:today()}];
   transactions=[...transactions,...legacyCash.filter(v=>v.kind==='spend').map(v=>({id:v.id||uid(),date:(v.date||today()).slice(0,10),description:v.note||'Cash purchase',category:'Other',country:'',amount:Number(v.amount||0),currency:v.currency||'GBP',rate:Number(v.rate||1),gbp:Number(v.gbp||0),account:'Cash',type:'expense',notes:'Migrated from previous cash tracker'}))];
  }
  return {...x,accounts,entries:Array.isArray(x.entries)?x.entries:[],cash:legacyCash,wallets,transactions,legacyCashMigrated:true};
 }catch{return {accounts:DEFAULT_ACCOUNTS,entries:[],cash:[],wallets:[],transactions:[]}}
}
const blank={date:today(),description:'',category:'Food & drinks',country:'',amount:'',currency:'GBP',rate:'',account:'Monzo',kind:'expense',notes:''};

export default function App(){
 const [data,setData]=useState(load);
 const [modal,setModal]=useState('');
 const [form,setForm]=useState(blank);
 const [editId,setEditId]=useState(null);
 const [accountName,setAccountName]=useState('');
 const [starting,setStarting]=useState({account:'Monzo',amount:'',currency:'GBP',rate:''});
 const [transfer,setTransfer]=useState({from:'Monzo',to:'Cash',amount:'',currency:'GBP',rate:''});
 const [filter,setFilter]=useState('All');
 const [query,setQuery]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 useEffect(()=>{localStorage.setItem(KEY,JSON.stringify(data))},[data]);

 const tx=data.transactions||[];
 const totals=useMemo(()=>{
  const spent=tx.filter(t=>t.type==='expense').reduce((s,t)=>s+Number(t.gbp||0),0);
  const income=tx.filter(t=>t.type==='income').reduce((s,t)=>s+Number(t.gbp||0),0);
  const startingTotal=(data.wallets||[]).reduce((s,w)=>s+Number(w.openingGbp||0),0);
  return {spent,income,startingTotal,available:startingTotal+income-spent};
 },[tx,data.wallets]);
 const balances=useMemo(()=>{
  const out={}; data.accounts.forEach(a=>out[a]=0);
  (data.wallets||[]).forEach(w=>out[w.account]=(out[w.account]||0)+Number(w.openingGbp||0));
  tx.forEach(t=>{const v=Number(t.gbp||0);if(t.type==='expense')out[t.account]=(out[t.account]||0)-v;else if(t.type==='income')out[t.account]=(out[t.account]||0)+v;else if(t.type==='transfer'){out[t.account]=(out[t.account]||0)-v;out[t.toAccount]=(out[t.toAccount]||0)+v}});
  return out;
 },[data.accounts,data.wallets,tx]);
 const filtered=useMemo(()=>tx.filter(t=>(filter==='All'||t.category===filter)&&(`${t.description} ${t.country} ${t.notes} ${t.account}`).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>(b.date||'').localeCompare(a.date||'')),[tx,filter,query]);
 const categoryTotals=useMemo(()=>CATEGORIES.map(c=>({name:c,total:tx.filter(t=>t.type==='expense'&&t.category===c).reduce((s,t)=>s+Number(t.gbp||0),0)})).filter(x=>x.total>0).sort((a,b)=>b.total-a.total),[tx]);
 const bookings=data.entries||[];
 const accommodationTotal=bookings.reduce((s,x)=>s+Number(x.total||0),0);
 const accommodationPaid=bookings.reduce((s,x)=>s+Number(x.paid||0),0);

 function openExpense(){setEditId(null);setForm({...blank,account:data.accounts[0]||'Monzo'});setError('');setModal('transaction')}
 function openEdit(t){setEditId(t.id);setForm({...blank,...t,kind:t.type==='income'?'income':'expense',amount:String(t.amount),rate:String(t.rate||'')});setError('');setModal('transaction')}
 async function rateFor(currency,manual){
  if(currency==='GBP')return 1;
  if(Number(manual)>0)return Number(manual);
  const r=await fetch('https://open.er-api.com/v6/latest/'+currency);
  if(!r.ok)throw new Error('Could not get a live exchange rate. Enter the GBP rate manually.');
  const j=await r.json();const v=Number(j?.rates?.GBP);if(!(v>0))throw new Error('Rate unavailable. Please enter it manually.');return v;
 }
 async function saveTransaction(e){
  e.preventDefault();setBusy(true);setError('');
  try{
   const amount=Number(form.amount);if(!(amount>0))throw new Error('Enter an amount greater than zero.');
   const rate=await rateFor(form.currency,form.rate);
   const item={...form,id:editId||uid(),amount,rate,gbp:amount*rate,type:form.kind==='income'?'income':'expense'};
   delete item.kind;
   setData(d=>({...d,transactions:editId?d.transactions.map(x=>x.id===editId?item:x):[...d.transactions,item]}));
   setModal('');
  }catch(err){setError(err.message||'Could not save this entry.')}finally{setBusy(false)}
 }
 function removeTransaction(id){if(confirm('Delete this transaction?'))setData(d=>({...d,transactions:d.transactions.filter(x=>x.id!==id)}))}
 async function addOpening(e){
  e.preventDefault();setBusy(true);setError('');
  try{const amount=Number(starting.amount);if(!(amount>0))throw new Error('Enter a starting balance.');const rate=await rateFor(starting.currency,starting.rate);
   setData(d=>({...d,wallets:[...d.wallets,{id:uid(),account:starting.account,amount,currency:starting.currency,rate,openingGbp:amount*rate,date:today()}]}));
   setStarting({...starting,amount:'',rate:''});setModal('');
  }catch(err){setError(err.message)}finally{setBusy(false)}
 }
 async function addTransfer(e){
  e.preventDefault();setBusy(true);setError('');
  try{const amount=Number(transfer.amount);if(!(amount>0)||transfer.from===transfer.to)throw new Error('Enter an amount and choose two different accounts.');const rate=await rateFor(transfer.currency,transfer.rate);
   setData(d=>({...d,transactions:[...d.transactions,{id:uid(),date:today(),description:`Transfer: ${transfer.from} → ${transfer.to}`,category:'Transfer',country:'',amount,currency:transfer.currency,rate,gbp:amount*rate,account:transfer.from,toAccount:transfer.to,type:'transfer',notes:'Internal transfer — not counted as spending'}]}));
   setTransfer({...transfer,amount:'',rate:''});setModal('');
  }catch(err){setError(err.message)}finally{setBusy(false)}
 }
 function addAccount(e){e.preventDefault();const n=accountName.trim();if(n&&!data.accounts.includes(n))setData(d=>({...d,accounts:[...d.accounts,n]}));setAccountName('')}
 function deleteBooking(id){if(confirm('Delete this accommodation booking?'))setData(d=>({...d,entries:d.entries.filter(x=>x.id!==id)}))}

 return <main className="app-shell">
  <header className="topbar"><div className="brand-mark">✿</div><div className="brand-copy"><p className="eyebrow">YOUR TRIP, YOUR MONEY</p><h1>Amy's Travel Spend</h1></div><button className="icon-button" onClick={()=>setModal('settings')}>⚙</button></header>
  <section className="hero-card"><div className="hero-topline"><span>YOUR AVAILABLE TRAVEL MONEY</span><span>✧</span></div><div className="hero-total">{money(totals.available)}</div><div className="hero-stats"><div><span>Starting balances</span><strong>{money(totals.startingTotal)}</strong></div><div><span>Total spent</span><strong>{money(totals.spent)}</strong></div><div><span>Income / added</span><strong>{money(totals.income)}</strong></div></div><p className="hero-foot">Calculated from the starting balances you enter, plus money added, minus expenses.</p></section>

  <div className="quick-actions"><button className="primary-button" onClick={openExpense}>＋ Add spend</button><button className="secondary-button" onClick={()=>{setError('');setModal('opening')}}>＋ Add money</button><button className="secondary-button" onClick={()=>{setError('');setModal('transfer')}}>⇄ Transfer</button></div>

  <section className="panel"><div className="section-heading"><div><p className="eyebrow pink">WHERE YOUR MONEY IS</p><h2>Account balances</h2></div><span className="subtle">GBP estimate</span></div>
   <div className="account-balances">{data.accounts.map(a=><div className="balance-row" key={a}><span className="account-dot">{a.toLowerCase().includes('cash')?'＄':'♡'}</span><strong>{a}</strong><b>{money(balances[a]||0)}</b></div>)}</div>
   <p className="helper">Set each account's starting balance when you begin. Transfers move money between accounts without counting as spending.</p>
  </section>

  <section className="panel"><div className="section-heading"><div><p className="eyebrow pink">THE BIG PICTURE</p><h2>Spending breakdown</h2></div></div>
   {categoryTotals.length?categoryTotals.map(c=><div className="category-row" key={c.name}><div><span>{c.name}</span><b>{money(c.total)}</b></div><div className="bar"><i style={{width:`${Math.max(2,c.total/Math.max(1,totals.spent)*100)}%`}}/></div></div>):<p className="empty-copy">Your spending categories will appear here as you log expenses.</p>}
  </section>

  <section className="panel"><div className="section-heading"><div><p className="eyebrow pink">EVERY PENNY, IN ONE PLACE</p><h2>Transactions</h2></div><span className="subtle">{filtered.length} entries</span></div>
   <input className="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search purchases, countries, accounts…"/>
   <select className="filter" value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select>
   {filtered.length?filtered.map(t=><article className="transaction" key={t.id}><div className="transaction-icon">{t.type==='income'?'＋':t.type==='transfer'?'⇄':'♡'}</div><div className="transaction-info"><strong>{t.description||t.category}</strong><span>{t.category}{t.country?` · ${t.country}`:''} · {t.account}</span><small>{t.date}{t.notes?` · ${t.notes}`:''}</small><small>{localMoney(t.amount,t.currency)} · rate 1 {t.currency} = {money(t.rate)}</small></div><div className="transaction-right"><b className={t.type==='income'?'positive':''}>{t.type==='expense'?'−':t.type==='income'?'+':''}{money(t.gbp)}</b><div><button onClick={()=>openEdit(t)}>Edit</button><button onClick={()=>removeTransaction(t.id)}>Delete</button></div></div></article>):<p className="empty-copy">No transactions yet. Add your first expense above.</p>}
  </section>

  <section className="panel"><div className="section-heading"><div><p className="eyebrow pink">UPCOMING & BOOKED COSTS</p><h2>Accommodation bookings</h2></div><button className="text-button" onClick={()=>setModal('booking')}>＋ Add booking</button></div>
   <div className="booking-stats"><div><span>Booked total</span><b>{money(accommodationTotal)}</b></div><div><span>Paid so far</span><b>{money(accommodationPaid)}</b></div><div><span>Still due</span><b>{money(accommodationTotal-accommodationPaid)}</b></div></div>
   {bookings.length?bookings.map(b=><div className="booking-row" key={b.id}><div><strong>{b.name||b.location||b.country}</strong><small>{[b.location,b.country].filter(Boolean).join(' · ')}</small></div><div><b>{money(b.total)}</b><small>{money(b.paid)} paid</small><button onClick={()=>deleteBooking(b.id)}>Delete</button></div></div>):<p className="empty-copy">Add accommodation bookings here to keep track of the total cost and what's still due. Log each actual payment in Transactions so your account balance stays accurate.</p>}
  </section>

  <section className="tip-card"><span>✦</span><div><strong>A useful rule</strong><p>Record a booking here to remember the full cost and payment schedule. Record the actual payment as a transaction when money leaves your account. This keeps your balance accurate and avoids double-counting.</p></div></section>
  <footer>Made for the memories, not the maths. ♡</footer>

  {modal==='transaction'&&<div className="modal-backdrop"><form className="modal" onSubmit={saveTransaction}><div className="modal-heading"><div><p className="eyebrow pink">LIVE SPEND TRACKER</p><h2>{editId?'Edit transaction':'Add a transaction'}</h2></div><button type="button" className="close-button" onClick={()=>setModal('')}>×</button></div>
   <label>Type<select value={form.kind|| (form.type==='income'?'income':'expense')} onChange={e=>setForm({...form,kind:e.target.value})}><option value="expense">Money spent</option><option value="income">Money added / income</option></select></label>
   <label>What was it for?<input required value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="e.g. Flight to Bangkok, massage, lunch"/></label>
   <div className="form-grid"><label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label><label>Date<input type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></label></div>
   <div className="form-grid"><label>Amount<input required type="number" min="0.01" step="any" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})} placeholder="0.00"/></label><label>Currency<select value={form.currency} onChange={e=>setForm({...form,currency:e.target.value,rate:''})}>{CURRENCIES.map(c=><option key={c}>{c}</option>)}</select></label></div>
   <label>Exchange rate <span className="optional">GBP for 1 {form.currency}; leave blank for live rate</span><input type="number" min="0" step="any" value={form.rate} onChange={e=>setForm({...form,rate:e.target.value})} placeholder="Automatic"/></label>
   <label>Paid from<select value={form.account} onChange={e=>setForm({...form,account:e.target.value})}>{data.accounts.map(a=><option key={a}>{a}</option>)}</select></label>
   <label>Country <span className="optional">Optional</span><input value={form.country} onChange={e=>setForm({...form,country:e.target.value})} placeholder="e.g. Thailand"/></label>
   <label>Notes <span className="optional">Optional</span><input value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Any extra detail"/></label>
   {error&&<p className="form-error">{error}</p>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal('')}>Cancel</button><button className="primary-button" disabled={busy}>{busy?'Saving…':'Save transaction'}</button></div>
  </form></div>}

  {modal==='opening'&&<div className="modal-backdrop"><form className="modal" onSubmit={addOpening}><div className="modal-heading"><div><p className="eyebrow pink">YOUR STARTING MONEY</p><h2>Add account balance</h2></div><button type="button" className="close-button" onClick={()=>setModal('')}>×</button></div><p className="helper">Enter how much money you currently have in this account. Add each account separately.</p>
   <label>Account<select value={starting.account} onChange={e=>setStarting({...starting,account:e.target.value})}>{data.accounts.map(a=><option key={a}>{a}</option>)}</select></label>
   <div className="form-grid"><label>Balance<input required type="number" min="0.01" step="any" value={starting.amount} onChange={e=>setStarting({...starting,amount:e.target.value})}/></label><label>Currency<select value={starting.currency} onChange={e=>setStarting({...starting,currency:e.target.value,rate:''})}>{CURRENCIES.map(c=><option key={c}>{c}</option>)}</select></label></div>
   <label>Exchange rate <span className="optional">GBP for 1 {starting.currency}; leave blank for live rate</span><input type="number" min="0" step="any" value={starting.rate} onChange={e=>setStarting({...starting,rate:e.target.value})} placeholder="Automatic"/></label>
   {error&&<p className="form-error">{error}</p>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal('')}>Cancel</button><button className="primary-button" disabled={busy}>{busy?'Converting…':'Save starting balance'}</button></div>
  </form></div>}

  {modal==='transfer'&&<div className="modal-backdrop"><form className="modal" onSubmit={addTransfer}><div className="modal-heading"><div><p className="eyebrow pink">MOVE YOUR MONEY</p><h2>Transfer between accounts</h2></div><button type="button" className="close-button" onClick={()=>setModal('')}>×</button></div><p className="helper">For example, when you withdraw cash from an ATM. Transfers change where your money is, but don't count as spending.</p>
   <div className="form-grid"><label>From<select value={transfer.from} onChange={e=>setTransfer({...transfer,from:e.target.value})}>{data.accounts.map(a=><option key={a}>{a}</option>)}</select></label><label>To<select value={transfer.to} onChange={e=>setTransfer({...transfer,to:e.target.value})}>{data.accounts.map(a=><option key={a}>{a}</option>)}</select></label></div>
   <div className="form-grid"><label>Amount<input required type="number" min="0.01" step="any" value={transfer.amount} onChange={e=>setTransfer({...transfer,amount:e.target.value})}/></label><label>Currency<select value={transfer.currency} onChange={e=>setTransfer({...transfer,currency:e.target.value,rate:''})}>{CURRENCIES.map(c=><option key={c}>{c}</option>)}</select></label></div>
   <label>Exchange rate <span className="optional">GBP for 1 {transfer.currency}</span><input type="number" min="0" step="any" value={transfer.rate} onChange={e=>setTransfer({...transfer,rate:e.target.value})} placeholder="Automatic"/></label>
   {error&&<p className="form-error">{error}</p>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal('')}>Cancel</button><button className="primary-button" disabled={busy}>{busy?'Saving…':'Save transfer'}</button></div>
  </form></div>}

  {modal==='booking'&&<div className="modal-backdrop"><form className="modal" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);const item={id:uid(),country:f.get('country'),location:f.get('location'),name:f.get('name'),total:Number(f.get('total')),paid:Number(f.get('paid')||0)};setData(d=>({...d,entries:[...d.entries,item]}));setModal('')}}><div className="modal-heading"><div><p className="eyebrow pink">BOOKING PLANNER</p><h2>Add accommodation</h2></div><button type="button" className="close-button" onClick={()=>setModal('')}>×</button></div><label>Country<input name="country" required placeholder="Thailand"/></label><label>Location<input name="location" placeholder="Chiang Mai"/></label><label>Hotel / booking name<input name="name" placeholder="Hotel name"/></label><div className="form-grid"><label>Total cost (£)<input name="total" required type="number" min="0" step="0.01"/></label><label>Already paid (£)<input name="paid" type="number" min="0" step="0.01" defaultValue="0"/></label></div><p className="helper">Log payments separately as transactions when you actually pay them.</p><div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setModal('')}>Cancel</button><button className="primary-button">Save booking</button></div></form></div>}

  {modal==='settings'&&<div className="modal-backdrop"><section className="modal"><div className="modal-heading"><div><p className="eyebrow pink">SETUP</p><h2>Accounts & settings</h2></div><button className="close-button" onClick={()=>setModal('')}>×</button></div><p className="helper">Add every place you keep travel money: bank accounts, cards, cash, or a savings pot. Then add a starting balance for each one.</p><div className="account-list">{data.accounts.map(a=><div className="account-row" key={a}><strong>{a}</strong><b>{money(balances[a]||0)}</b></div>)}</div><form className="add-account-form" onSubmit={addAccount}><input value={accountName} onChange={e=>setAccountName(e.target.value)} placeholder="e.g. Halifax, Wise, travel cash"/><button className="primary-button">Add</button></form><div className="modal-footer"><button className="primary-button" onClick={()=>setModal('')}>Done</button></div></section></div>}
 </main>
}
