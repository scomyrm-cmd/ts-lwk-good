import { useEffect, useRef, useState } from 'react';
import { PackageSearch, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { WorkspaceDialog } from '../common/WorkspaceDialog';

export function GlobalSearchModal() {
  const { globalSearchOpen, setGlobalSearchOpen, lostFoundItems, setActiveTab, settings } = useApp();
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setGlobalSearchOpen(!globalSearchOpen); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [globalSearchOpen, setGlobalSearchOpen]);
  useEffect(() => { if (globalSearchOpen) input.current?.focus(); else setQuery(''); }, [globalSearchOpen]);
  if (!globalSearchOpen) return null;
  const results = lostFoundItems.filter(item => [item.itemName, item.description, item.location, item.category]
    .some(value => value?.toLowerCase().includes(query.trim().toLowerCase()))).slice(0, 15);
  const label = { fr: 'Rechercher des objets', ar: 'البحث عن الأشياء', en: 'Search lost and found' }[settings.language];
  return <WorkspaceDialog label={label} onClose={() => setGlobalSearchOpen(false)} className="max-w-xl">
    <div className="workspace-panel p-5"><label className="flex items-center gap-2"><Search size={18}/><input ref={input} className="workspace-field" value={query} onChange={event => setQuery(event.target.value)} placeholder={label}/></label>
      <div className="mt-4 max-h-96 space-y-2 overflow-auto">{query.trim() && results.map(item => <button key={item.id} type="button" className="workspace-button flex w-full items-center gap-2 text-start" onClick={() => { setActiveTab('lostfound'); setGlobalSearchOpen(false); }}><PackageSearch size={17}/><span>{item.itemName} · {item.location}</span></button>)}</div>
    </div>
  </WorkspaceDialog>;
}
