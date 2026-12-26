import { LayoutDashboard, Menu, PackageSearch, Newspaper, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../../context/AppContext';

export function MobileNavigation({ onOpenMore }: { onOpenMore: () => void }) {
  const { activeTab, setActiveTab, t, settings, currentUser } = useApp();
  const moreLabel = { en: 'More', fr: 'Plus', ar: 'المزيد' }[settings.language];
  const tabs = [
    { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
    { id: 'content', label: {fr:'Actualités', ar:'الأخبار', en:'News'}[settings.language], icon: Newspaper },
    { id: 'lostfound', label: t.navLostFound, icon: PackageSearch },
    ...(currentUser?.isSuperAdmin ? [{ id: 'campus-ai', label: 'Campus AI', icon: Sparkles }] : []),
  ];
  return (
    <nav className="mobile-navigation md:hidden" aria-label={t.schoolOperations}>
      {tabs.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={activeTab === id ? 'page' : undefined}
          onClick={() => setActiveTab(id)}
        >
          {activeTab === id && (
            <motion.span
              layoutId="mobile-nav-active"
              className="mobile-nav-active"
              transition={{ type: 'spring', bounce: 0, visualDuration: 0.3 }}
            />
          )}
          <Icon size={20} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
      <button
        type="button"
        onClick={onOpenMore}
        aria-label={t.openNavigation}
        aria-controls="workspace-navigation"
      >
        <Menu size={20} aria-hidden="true" />
        <span>{moreLabel}</span>
      </button>
    </nav>
  );
}
