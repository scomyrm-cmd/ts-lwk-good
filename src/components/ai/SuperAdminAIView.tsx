import { useState } from 'react';
import { ArrowUp, Check, LoaderCircle, Sparkles, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { text3, type ContentItem } from '../../types/cms';
import type { LostFoundItem } from '../../types';

type Action =
  | {kind:'report';id:string;status:'pending'|'reviewed'|'found'|'resolved';publish:boolean;adminNotes:string}
  | {kind:'item';id:string;status:'lost'|'found'|'claimed'|'archived';claimNotes:string}
  | {kind:'news_create'|'news_update';id:string;contentKind:'news'|'announcement';title:string;summary:string;body:string;status:'draft'|'published'}
  | {kind:'account';id:string;displayName?:string;role?:'admin'|'user';isSuperAdmin?:boolean};
type Message = { role:'user'|'assistant'; text:string; action?:Action|null; applied?:boolean };
function isNews(action:Action): action is Extract<Action,{kind:'news_create'|'news_update'}> {
  return action.kind === 'news_create' || action.kind === 'news_update';
}

async function api(path:string, method:string, body?:unknown) {
  const response = await fetch('/api/' + path, {method, credentials:'include', cache:'no-store',
    ...(body != null && {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || 'Server request failed');
  return result;
}

export function SuperAdminAIView() {
  const { settings, fetchAdminReports, fetchLostFoundFromServer, fetchAdminUsers, currentUser } = useApp();
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [rights, setRights] = useState(false);
  const copy = {
    fr:{hint:'Posez une question sur les actualités, les objets perdus ou les comptes.',send:'Envoyer',review:'Vérifier la modification',apply:'Confirmer et enregistrer',cancel:'Ignorer',rights:'Je confirme les droits et autorisations nécessaires à la publication.',suggestions:['Résume les signalements en attente','Quelles actualités sont publiées ?','Quels objets perdus sont encore ouverts ?']},
    ar:{hint:'اسأل عن الأخبار أو المفقودات أو الحسابات.',send:'إرسال',review:'راجع التغيير',apply:'تأكيد وحفظ',cancel:'تجاهل',rights:'أؤكد أن لدي الحقوق والموافقات اللازمة للنشر.',suggestions:['لخص البلاغات المعلقة','ما الأخبار المنشورة؟','ما الأشياء المفقودة المفتوحة؟']},
    en:{hint:'Ask about news, lost and found, or accounts.',send:'Send',review:'Review change',apply:'Confirm and save',cancel:'Dismiss',rights:'I confirm the rights and consent needed to publish.',suggestions:['Summarize pending reports','What news is published?','Which lost items are still open?']},
  }[settings.language];

  if (!currentUser?.isSuperAdmin) return <p className="workspace-panel p-6">Super administrator permission required.</p>;

  async function send(value = prompt) {
    const text = value.trim(); if (!text || busy || applying) return;
    setError(''); setPrompt(''); setBusy(true);
    const history = messages.slice(-8).map(({role,text}) => ({role,text}));
    setMessages(prev => [...prev, {role:'user',text}]);
    try {
      const response = await api('campus-ai', 'POST', {prompt:text,language:settings.language,history});
      setMessages(prev => [...prev, {role:'assistant',text:response.text,action:response.action}]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Campus AI is unavailable'); }
    finally { setBusy(false); }
  }

  async function apply(action:Action, index:number) {
    if (applying || (isNews(action) && action.status === 'published' && !rights)) return;
    setApplying(true);setError('');
    try {
      if (action.kind === 'report') {
        if (action.status === 'found') {
          const response = await api('admin/reports/found','POST',{id:action.id});
          if (response.notice?.status !== 'sent') setError(`Item found. Email status: ${response.notice?.status || 'unavailable'}. Check EmailJS history.`);
        } else await api('admin/reports','PATCH',action);
        await fetchAdminReports(); await fetchLostFoundFromServer();
      } else if (action.kind === 'item') {
        const snapshot = await api('admin/lost-found','GET');
        const item:LostFoundItem|undefined = snapshot.items.find((i:LostFoundItem) => i.id === action.id);
        if (!item) throw new Error('This item no longer exists');
        const items = snapshot.items.map((i:LostFoundItem) => i.id === action.id ? {...i,status:action.status,claimNotes:action.claimNotes || i.claimNotes} : i);
        await api('admin/lost-found','POST',{items,version:snapshot.version}); await fetchLostFoundFromServer();
      } else if (action.kind === 'account') {
        const { displayName, role, isSuperAdmin } = action;
        await api('admin/users/' + encodeURIComponent(action.id),'PATCH',{
          ...(displayName && {displayName}), ...(role && {role}), ...(isSuperAdmin != null && {isSuperAdmin}),
        });
        await fetchAdminUsers();
      } else {
        const snapshot = await api('cms/state','GET');
        const previous:ContentItem|undefined = action.kind === 'news_update' ? snapshot.items.find((i:ContentItem) => i.id === action.id) : undefined;
        if (action.kind === 'news_update' && !previous) throw new Error('This publication no longer exists');
        const lang = settings.language;
        const title = {...(previous?.title || text3()),[lang]:action.title};
        const summary = {...(previous?.summary || text3()),[lang]:action.summary};
        const body = {...(previous?.body || text3()),[lang]:action.body};
        const slugBase = action.title.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,90).replace(/-$/,'') || 'anwal';
        const item = previous ? {...previous,kind:action.contentKind,title,summary,body,status:action.status,
          consent:action.status === 'published' ? rights : previous.consent} : {
          id:'',slug:slugBase + '-' + Date.now().toString(36),kind:action.contentKind,status:action.status,
          title,summary,body,category:'',alt:text3(),cover:'',media:'',source:'',credit:'',author:currentUser?.displayName || 'Administrator',
          clubId:'',albumId:'',grade:'',subject:'',location:'',startsAt:'',endsAt:'',publishedAt:'',expiresAt:'',
          featured:false,priority:'normal',consent:action.status === 'published' && rights,seoTitle:title,seoDescription:summary,
        };
        await api('cms/content','POST',{version:snapshot.version,item});
      }
      setMessages(prev => prev.map((message,i) => i === index ? {...message,applied:true} : message));
      setRights(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save change'); }
    finally {setApplying(false);}
  }

  return <section className="mx-auto flex min-h-[calc(100svh-10rem)] max-w-3xl flex-col gap-5 px-4 py-6 md:py-9">
    <header className="border-b border-slate-200 pb-5 dark:border-slate-800">
      <div className="flex items-center gap-2"><Sparkles size={20} className="text-emerald-700 dark:text-emerald-400"/><h1 className="text-xl font-semibold tracking-tight">Campus AI</h1></div>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{copy.hint}</p>
    </header>
    <div className="flex-1 space-y-5" role="log" aria-live="polite">
      {!messages.length && <div className="flex flex-wrap gap-2">{copy.suggestions.map(s => <button key={s} type="button" onClick={() => void send(s)} className="workspace-button text-sm">{s}</button>)}</div>}
      {messages.map((message,index) => <div key={index} className={message.role === 'user' ? 'ml-auto max-w-[90%] rounded-2xl bg-emerald-800 px-4 py-3 text-sm text-white' : 'max-w-[95%] rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900'}>
        <p className="whitespace-pre-wrap break-words leading-relaxed">{message.text}</p>
        {message.action && !message.applied && <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-700">
          <p className="font-semibold">{copy.review}</p>
          <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">{JSON.stringify(message.action,null,2)}</pre>
          {isNews(message.action) && message.action.status === 'published' && <label className="mt-3 flex items-start gap-2 text-xs"><input type="checkbox" checked={rights} onChange={event => setRights(event.target.checked)} />{copy.rights}</label>}
          <div className="mt-3 flex gap-2"><button type="button" className="workspace-button workspace-button-primary" disabled={applying || (isNews(message.action) && message.action.status === 'published' && !rights)} onClick={() => void apply(message.action!,index)}>{applying ? <LoaderCircle size={15} className="animate-spin"/> : <Check size={15}/>} {copy.apply}</button>
            <button type="button" className="workspace-button" onClick={() => setMessages(prev => prev.map((m,i) => i === index ? {...m,action:null} : m))}><X size={15}/> {copy.cancel}</button></div>
        </div>}
        {message.applied && <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">✓ Saved</p>}
      </div>)}
      {busy && <p role="status" className="text-sm text-slate-500"><LoaderCircle className="mr-2 inline animate-spin" size={16}/>Campus AI…</p>}
    </div>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">{error}</p>}
    <form className="sticky bottom-20 flex gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-700 dark:bg-slate-900 md:bottom-4" onSubmit={event => {event.preventDefault();void send();}}>
      <label htmlFor="campus-ai-prompt" className="sr-only">{copy.hint}</label>
      <input id="campus-ai-prompt" className="min-w-0 flex-1 bg-transparent px-2 text-sm outline-none" value={prompt} onChange={event=>setPrompt(event.target.value)} placeholder={copy.hint} maxLength={3000}/>
      <button type="submit" className="workspace-button workspace-button-primary" disabled={busy || !prompt.trim()} aria-label={copy.send}><ArrowUp size={18}/></button>
    </form>
  </section>;
}
