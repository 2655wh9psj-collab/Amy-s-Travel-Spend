import React, { useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'amys-travel-spend-v1';
const starterAccounts = ['Monzo', 'Starling', 'Cash'];
const currencies = [['THB','Thai baht'],['LAK','Lao kip'],['KHR','Cambodian riel'],['VND','Vietnamese dong'],['USD','US dollar'],['GBP','British pound'],['EUR','Euro'],['MYR','Malaysian ringgit'],['IDR','Indonesian rupiah'],['SGD','Singapore dollar'],['HKD','Hong Kong dollar'],['JPY','Japanese yen'],['AUD','Australian dollar']];
const money = value => new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(Number(value||0));
const localMoney = (value,currency) => new Intl.NumberFormat('en-GB',{style:'currency',currency,maximumFractionDigits:2}).format(Number(value||0));
function loadData(){
  try {
    const saved=JSON.parse(localStorage.getItem(STORAGE_KEY));
    if(saved && Array.isArray(saved.entries) && Array.isArray(saved.accounts)) return {...saved,cash:Array.isArray(saved.cash)?saved.cash:[]};
  } catch {}
  return {entries:[],accounts:starterAccounts,cash:[]};
}
const blankCash = {amount:'',currency:'THB',rate:'',note:''};

export default function App(){
  const [data,setData]=useState(loadData);
  const [showForm,setShowForm]=useState(false);
  const [editingId,setEditingId]=useState(null);
  const [expanded,setExpanded]=useState({});
  const [newAccount,setNewAccount]=useState('');
  const [showAccounts,setShowAccounts]=useState(false);
  const [form,setForm]=useState({country:'',location:'',name:'',total:'',paid:'',account:''});
  const [cashMode,setCashMode]=useState('');
  const [cashForm,setCashForm]=useState(blankCash);
  const [cashSaving,setCashSaving]=useState(false);
  const [cashError,setCashError]=useState('');

  useEffect(()=>{localStorage.setItem(STORAGE_KEY,JSON.stringify(data));},[data]);

  const total=data.entries.reduce((s,x)=>s+Number(x.total||0),0);
  const paid=data.entries.reduce((s,x)=>s+Number(x.paid||0),0);
  const remaining=total-paid;
  const cashEntries=(data.cash||[]);
  const cashIn=cashEntries.filter(x=>x.kind!=='spend').reduce((s,x)=>s+Number(x.gbp||0),0);
  const cashOut=cashEntries.filter(x=>x.kind==='spend').reduce((s,x)=>s+Number(x.gbp||0),0);
  const cashBalance=cashIn-cashOut;
  const countries=useMemo(()=>{
    const grouped=new Map();
    data.entries.forEach(item=>{
      const key=item.country.trim();
      if(!grouped.has(key)) grouped.set(key,{country:key,total:0,paid:0,entries:[]});
      const group=grouped.get(key); group.total+=Number(item.total||0); group.paid+=Number(item.paid||0); group.entries.push(item);
    });
    return [...grouped.values()].sort((a,b)=>a.country.localeCompare(b.country));
  },[data.entries]);

  function openAdd(country=''){
    setEditingId(null);setForm({country,location:'',name:'',total:'',paid:'',account:''});setShowForm(true);
  }
  function openEdit(item){
    setEditingId(item.id);
    setForm({country:item.country,location:item.location||'',name:item.name||'',total:String(item.total),paid:String(item.paid),account:item.account||''});
    setShowForm(true);
  }
  function saveEntry(event){
    event.preventDefault();
    const t=Number(form.total),p=Number(form.paid||0);
    if(!form.country.trim()||!Number.isFinite(t)||t<0||!Number.isFinite(p)||p<0||p>t)return;
    const entry={id:editingId||(crypto.randomUUID?crypto.randomUUID():String(Date.now())),country:form.country.trim(),location:form.location.trim(),name:form.name.trim(),total:t,paid:p,account:p>0?form.account:''};
    setData(current=>({...current,entries:editingId?current.entries.map(x=>x.id===editingId?entry:x):[...current.entries,entry]}));
    setShowForm(false);
  }
  function deleteEntry(id){
    if(!window.confirm('Delete this accommodation entry?'))return;
    setData(current=>({...current,entries:current.entries.filter(x=>x.id!==id)}));
  }
  function addAccount(event){
    event.preventDefault();const name=newAccount.trim();if(!name)return;
    if(!data.accounts.some(x=>x.toLowerCase()===name.toLowerCase()))setData(current=>({...current,accounts:[...current.accounts,name]}));
    setNewAccount('');
  }
  function removeAccount(account){
    if(!window.confirm(`Remove "${account}" from your account list? Existing entries keep their saved payment label.`))return;
    setData(current=>({...current,accounts:current.accounts.filter(x=>x!==account)}));
  }
  function openCash(mode){
    setCashMode(mode);setCashForm(blankCash);setCashError('');
  }
  async function saveCash(event){
    event.preventDefault();
    const amount=Number(cashForm.amount);
    if(!Number.isFinite(amount)||amount<=0)return;
    setCashSaving(true);setCashError('');
    try{
      let rate=cashForm.currency==='GBP'?1:Number(cashForm.rate);
      if(!(rate>0)){
        const response=await fetch('https://open.er-api.com/v6/latest/'+cashForm.currency);
        if(!response.ok)throw new Error('Could not retrieve a live exchange rate. Please enter one manually.');
        const result=await response.json();
        rate=Number(result&&result.rates&&result.rates.GBP);
        if(!(rate>0))throw new Error('Live rate unavailable. Please enter the GBP rate manually.');
      }
      const entry={id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),kind:cashMode,amount,currency:cashForm.currency,rate,gbp:amount*rate,note:cashForm.note.trim(),date:new Date().toISOString()};
      setData(current=>({...current,cash:[...(current.cash||[]),entry]}));
      setCashMode('');setCashForm(blankCash);
    }catch(error){setCashError(error.message||'Conversion failed. Please try again.');}
    finally{setCashSaving(false);}
  }
  function deleteCash(id){
    if(!window.confirm('Remove this cash transaction?'))return;
    setData(current=>({...current,cash:(current.cash||[]).filter(x=>x.id!==id)}));
  }
  const progress=total>0?Math.min(100,Math.round(paid/total*100)):0;

  return <main className="app-shell">
    <header className="topbar"><div className="brand-mark">✿</div><div className="brand-copy"><p className="eyebrow">YOUR TRIP, YOUR MONEY</p><h1>Amy's Travel Spend</h1></div><button className="icon-button" onClick={()=>setShowAccounts(true)} aria-label="Manage accounts">☷</button></header>
    <section className="hero-card"><div className="hero-topline"><span>ACCOMMODATION TOTAL</span><span>✧</span></div><div className="hero-total">{money(total)}</div><div className="hero-progress"><span style={{width:`${progress}%`}}/></div><div className="hero-stats"><div><span>Paid</span><strong>{money(paid)}</strong></div><div><span>Still to pay</span><strong>{money(remaining)}</strong></div><div><span>Countries</span><strong>{countries.length}</strong></div></div></section>

    <section className="cash-card">
      <div className="cash-heading"><div><p className="eyebrow pink">YOUR TRAVEL WALLET</p><h2>Cash tracker</h2></div><strong className="cash-total">{money(cashBalance)}</strong></div>
      <p className="cash-note">Estimated cash remaining, converted to GBP using the rate saved for each transaction.</p>
      <div className="cash-summary"><div><span>Cash added</span><strong>{money(cashIn)}</strong></div><div><span>Cash spent</span><strong>{money(cashOut)}</strong></div></div>
      <div className="cash-actions"><button className="primary-button" onClick={()=>openCash('in')}>＋ Add cash</button><button className="secondary-button" onClick={()=>openCash('spend')}>− Log cash spend</button></div>
      {cashEntries.length>0?<div className="cash-list">{[...cashEntries].reverse().map(item=><div className="cash-row" key={item.id}><div><strong>{item.kind==='spend'?'Cash spent':'Cash added'} · {localMoney(item.amount,item.currency)}</strong><small>{item.note|| (item.kind==='spend'?'Purchase':'Cash withdrawal')} · {new Date(item.date).toLocaleDateString('en-GB')}</small><small>Rate: 1 {item.currency} = {money(item.rate)}</small></div><div className="cash-row-right"><strong className={item.kind==='spend'?'spend-amount':'add-amount'}>{item.kind==='spend'?'−':'+'}{money(item.gbp)}</strong><button className="delete-link" onClick={()=>deleteCash(item.id)}>Remove</button></div></div>)}</div>:<p className="cash-empty">Nothing logged yet. Add the cash you're carrying, then log purchases as you spend it.</p>}
    </section>

    <div className="section-heading"><div><p className="eyebrow pink">THE BIG PICTURE</p><h2>By country</h2></div><button className="text-button" onClick={()=>openAdd()}>＋ Add entry</button></div>
    {countries.length===0?<section className="empty-state"><div className="empty-icon">♡</div><h3>Your trip starts here</h3><p>Add an accommodation cost for a country or a specific location. Your totals will update automatically.</p><button className="primary-button" onClick={()=>openAdd()}>＋ Add your first accommodation</button></section>:<section className="country-list">{countries.map(group=>{
      const isOpen=!!expanded[group.country],left=group.total-group.paid;
      return <article className="country-card" key={group.country}><button className="country-summary" onClick={()=>setExpanded(current=>({...current,[group.country]:!isOpen}))}><span className="country-heart">♡</span><span className="country-name-wrap"><strong>{group.country}</strong><small>{group.entries.length} {group.entries.length===1?'entry':'entries'}</small></span><span className="country-amounts"><strong>{money(group.total)}</strong><small>{money(left)} remaining</small></span><span className={`chevron ${isOpen?'open':''}`}>⌄</span></button><div className="country-progress"><span style={{width:`${group.total?group.paid/group.total*100:0}%`}}/></div>{isOpen&&<div className="entry-list">{group.entries.map(item=><div className="entry-row" key={item.id}><div className="entry-main"><strong>{item.location||'Country total'}{item.name?` · ${item.name}`:''}</strong><span>{item.paid>0?`Paid ${money(item.paid)}${item.account?` · ${item.account}`:''}`:'Not paid yet'}</span></div><div className="entry-right"><strong>{money(item.total)}</strong><div className="entry-actions"><button onClick={()=>openEdit(item)}>Edit</button><button className="delete-link" onClick={()=>deleteEntry(item.id)}>Delete</button></div></div></div>)}<button className="add-location" onClick={()=>openAdd(group.country)}>＋ Add to {group.country}</button></div>}</article>;
    })}</section>}
    <section className="tip-card"><span className="tip-icon">✦</span><div><strong>Keep it as simple as you like</strong><p>Add one country-wide total, or split it into locations and individual bookings. They all roll up into the same totals.</p></div></section>
    <footer>Made for the memories, not the maths. <span>♡</span></footer>

    {showForm&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowForm(false);}}><form className="modal" onSubmit={saveEntry}><div className="modal-heading"><div><p className="eyebrow pink">{editingId?'UPDATE YOUR COST':'ADD TO YOUR TRIP'}</p><h2>{editingId?'Edit accommodation':'New accommodation'}</h2></div><button type="button" className="close-button" onClick={()=>setShowForm(false)}>×</button></div><label>Country<input required list="country-suggestions" value={form.country} onChange={e=>setForm({...form,country:e.target.value})} placeholder="e.g. Thailand"/><datalist id="country-suggestions">{['Thailand','Laos','Cambodia','Vietnam','Malaysia','Indonesia','Singapore'].map(c=><option key={c} value={c}/>)}</datalist></label><label>Location <span className="optional">Optional</span><input value={form.location} onChange={e=>setForm({...form,location:e.target.value})} placeholder="e.g. Chiang Mai"/></label><label>Accommodation name <span className="optional">Optional</span><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Riverside hotel"/></label><div className="form-grid"><label>Total cost (£)<input required type="number" min="0" step="0.01" value={form.total} onChange={e=>setForm({...form,total:e.target.value})}/></label><label>Amount paid (£)<input type="number" min="0" step="0.01" value={form.paid} onChange={e=>setForm({...form,paid:e.target.value})}/></label></div>{Number(form.paid)>0&&<label>Paid using<select value={form.account} onChange={e=>setForm({...form,account:e.target.value})}><option value="">Choose an account</option>{data.accounts.map(x=><option key={x}>{x}</option>)}</select></label>}{Number(form.paid)>Number(form.total)&&<p className="form-error">Amount paid can't be more than the total cost.</p>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Cancel</button><button className="primary-button" type="submit" disabled={!form.country.trim()||form.total===''||Number(form.paid||0)>Number(form.total)}>Save accommodation</button></div></form></div>}

    {cashMode&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!cashSaving)setCashMode('');}}><form className="modal" onSubmit={saveCash}><div className="modal-heading"><div><p className="eyebrow pink">TRAVEL WALLET</p><h2>{cashMode==='spend'?'Log cash spend':'Add cash'}</h2></div><button type="button" className="close-button" onClick={()=>setCashMode('')}>×</button></div><label>{cashMode==='spend'?'Amount spent':'Amount of cash'}<input required type="number" min="0.01" step="0.01" value={cashForm.amount} onChange={e=>setCashForm({...cashForm,amount:e.target.value})} placeholder="e.g. 2500"/></label><label>Currency<select value={cashForm.currency} onChange={e=>setCashForm({...cashForm,currency:e.target.value})}>{currencies.map(([code,name])=><option key={code} value={code}>{code} — {name}</option>)}</select></label><label>Exchange rate <span className="optional">Optional — GBP for 1 {cashForm.currency}. Leave blank for live conversion.</span><input type="number" min="0" step="0.00000001" value={cashForm.rate} onChange={e=>setCashForm({...cashForm,rate:e.target.value})} placeholder="Automatic live rate"/></label><label>{cashMode==='spend'?'What was it for?':'Note'} <span className="optional">Optional</span><input value={cashForm.note} onChange={e=>setCashForm({...cashForm,note:e.target.value})} placeholder={cashMode==='spend'?'e.g. Lunch, taxi, market':'e.g. ATM withdrawal'}/></label><p className="cash-convert-preview">The GBP value and exchange rate are saved with this transaction, so old entries won't change when rates move.</p>{cashError&&<p className="form-error">{cashError}</p>}<div className="modal-footer"><button type="button" className="secondary-button" onClick={()=>setCashMode('')} disabled={cashSaving}>Cancel</button><button className="primary-button" type="submit" disabled={cashSaving||!cashForm.amount||Number(cashForm.amount)<=0}>{cashSaving?'Converting…':cashMode==='spend'?'Save spend':'Add cash'}</button></div></form></div>}

    {showAccounts&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowAccounts(false);}}><section className="modal"><div className="modal-heading"><div><p className="eyebrow pink">PAYMENT METHODS</p><h2>Your accounts</h2></div><button className="close-button" onClick={()=>setShowAccounts(false)}>×</button></div><p className="modal-intro">Choose which account paid for each accommodation entry. These are labels only — the app doesn't connect to your bank.</p><div className="account-list">{data.accounts.map(account=><div className="account-row" key={account}><span>♡</span><strong>{account}</strong><button onClick={()=>removeAccount(account)}>Remove</button></div>)}</div><form className="add-account-form" onSubmit={addAccount}><input value={newAccount} onChange={e=>setNewAccount(e.target.value)} placeholder="Add an account, e.g. Halifax"/><button className="primary-button" type="submit">Add</button></form><div className="modal-footer"><button className="primary-button" onClick={()=>setShowAccounts(false)}>Done</button></div></section></div>}
  </main>;
}
