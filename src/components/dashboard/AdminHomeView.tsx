import { ArrowUpRight, Newspaper, PackageSearch, Plus, Users } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { WorkspaceHeader } from '../common/WorkspaceUI';

export function AdminHomeView({ onOpenReportItem }: { onOpenReportItem: () => void }) {
  const { setActiveTab, userReports, lostFoundItems, currentUser, settings } = useApp();
  const text = {
    fr: { title: 'Espace de gestion', intro: 'Actualités du collège et objets trouvés, au même endroit.', news: 'Actualités Anwal', newsCopy: 'Rédiger une nouvelle ou une annonce pour le site.', items: 'Objets perdus et trouvés', itemsCopy: 'Consulter les objets et vérifier les signalements.', users: 'Comptes', usersCopy: 'Gérer les accès à cet espace.', add: 'Ajouter un objet', pending: 'Signalements à vérifier', catalog: 'Objets au catalogue' },
    en: { title: 'School workspace', intro: 'School news and lost and found in one place.', news: 'Anwal News', newsCopy: 'Write a news story or announcement for the website.', items: 'Lost and found', itemsCopy: 'Review submitted reports and manage the catalog.', users: 'Accounts', usersCopy: 'Manage access to this workspace.', add: 'Add an item', pending: 'Reports to review', catalog: 'Catalog items' },
    ar: { title: 'فضاء الإدارة', intro: 'أخبار المؤسسة والمفقودات في مكان واحد.', news: 'أخبار أنوال', newsCopy: 'اكتب خبراً أو إعلاناً للموقع.', items: 'المفقودات', itemsCopy: 'راجع البلاغات ونظم قائمة الأشياء.', users: 'الحسابات', usersCopy: 'تحكم في حسابات الإدارة.', add: 'إضافة غرض', pending: 'بلاغات تنتظر المراجعة', catalog: 'أغراض منشورة' },
  }[settings.language];
  const links = [
    { id: 'content', icon: Newspaper, title: text.news, description: text.newsCopy },
    { id: 'lostfound', icon: PackageSearch, title: text.items, description: text.itemsCopy },
    { id: 'users', icon: Users, title: text.users, description: text.usersCopy },
  ];
  return <div className="workspace-page space-y-6">
    <WorkspaceHeader title={text.title} description={text.intro}>
      <button type="button" className="workspace-button workspace-button-primary" onClick={onOpenReportItem}><Plus size={16}/>{text.add}</button>
    </WorkspaceHeader>
    <div className="grid grid-cols-2 gap-3 sm:max-w-xl">
      <div className="workspace-panel p-4"><strong className="block text-2xl">{userReports.filter(report => report.status === 'pending').length}</strong><span className="text-sm text-slate-500">{text.pending}</span></div>
      <div className="workspace-panel p-4"><strong className="block text-2xl">{lostFoundItems.length}</strong><span className="text-sm text-slate-500">{text.catalog}</span></div>
    </div>
    <div className="grid gap-3 md:grid-cols-3">{links.map(({ id, icon: Icon, title, description }) =>
      <button key={id} type="button" className="workspace-panel flex min-h-40 flex-col items-start gap-3 p-5 text-start transition-colors hover:border-emerald-400" onClick={() => setActiveTab(id)}>
        <Icon size={24} className="text-emerald-700"/><strong>{title}</strong><span className="text-sm text-slate-500">{description}</span><ArrowUpRight size={17} className="mt-auto"/>
      </button>)}</div>
    <p className="text-xs text-slate-500">{currentUser?.isSuperAdmin ? 'Super administrator' : 'Administrator'}</p>
  </div>;
}
