import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon';
import { Avatar, IconButton, Logo } from './ui';
import { isDark, toggleTheme } from '../theme';

const ThemeToggle = () => {
  const [dark, setDark] = useState(isDark);
  return <IconButton icon={dark ? 'sun' : 'moon'} label={dark ? 'Use the light theme' : 'Use the dark theme'} onClick={() => setDark(toggleTheme())} />;
};

/**
 * The frame around every signed-in page: navigation on the left (a drawer on phones),
 * search and account on top.
 *  groups: [{ title, items: [{ id, label, icon, count }] }]
 */
const AppShell = ({ user, role, groups, active, onNavigate, onLogout, search, onSearch, searchPlaceholder, unread = 0, bare = false, children }) => {
  const [open, setOpen] = useState(false);
  const go = (id) => { setOpen(false); onNavigate(id); };

  return (
    <div className="min-h-screen flex">
      {open && <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`w-60 bg-sidebar border-r border-line flex-col shrink-0 h-screen z-40 fixed lg:sticky top-0 ${open ? 'flex shadow-dialog' : 'hidden lg:flex'}`}>
        <div className="h-16 px-5 flex items-center"><Logo /></div>

        <nav className="flex-1 px-3 pt-2 pb-4 space-y-6 overflow-y-auto" aria-label="Main">
          {groups.map((group) => (
            <div key={group.title || 'main'}>
              {group.title && <p className="px-2.5 mb-1.5 text-xs font-medium text-gray-500">{group.title}</p>}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const current = active === item.id;
                  return (
                    <li key={item.id}>
                      <button onClick={() => go(item.id)} aria-current={current ? 'page' : undefined}
                        className={`w-full h-9 flex items-center gap-3 px-2.5 rounded-lg text-sm transition-colors ${current ? 'bg-gray-200/70 text-gray-900 font-medium' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'}`}>
                        <Icon name={item.icon} className={`w-[18px] h-[18px] ${current ? 'text-brand-600' : 'text-gray-400'}`} strokeWidth={1.6} />
                        <span className="flex-1 text-left truncate">{item.label}</span>
                        {item.count > 0 && <span className="text-xs font-medium text-gray-500 tabular-nums">{item.count}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-line">
          <Link to="/profile" className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-100 transition-colors">
            <Avatar name={user?.name} size="sm" />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-gray-900 truncate">{user?.name}</span>
              <span className="block text-xs text-gray-500 truncate">{role}</span>
            </span>
          </Link>
          <button onClick={onLogout} className="w-full h-9 mt-1 flex items-center gap-3 px-2.5 rounded-lg text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors">
            <Icon name="logout" className="w-[18px] h-[18px] text-gray-400" strokeWidth={1.6} /> Log out
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-canvas/95 backdrop-blur-sm border-b border-line flex items-center gap-2 px-4 sm:px-8 sticky top-0 z-20">
          <IconButton icon="menu" label="Open menu" onClick={() => setOpen(true)} className="lg:hidden -ml-2" />
          <div className="relative flex-1 max-w-md">
            <Icon name="search" className="w-[18px] h-[18px] text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder={searchPlaceholder} aria-label="Search"
              className="w-full h-9 pl-10 pr-3 bg-gray-100 border border-transparent text-sm text-gray-900 rounded-lg transition-colors focus:bg-surface focus:border-brand-500 focus:ring-2 focus:ring-brand-100" />
          </div>
          <div className="flex items-center gap-1 ml-auto">
            <ThemeToggle />
            <IconButton icon="bell" label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onClick={() => go('notifications')}>
              {unread > 0 && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-500 ring-2 ring-canvas" />}
            </IconButton>
          </div>
        </header>

        <main className={bare ? 'flex-1' : 'flex-1 px-4 sm:px-8 py-8 sm:py-10'}>
          {bare ? children : <div className="max-w-[1120px] mx-auto page-in" key={search ? 'search' : active}>{children}</div>}
        </main>
      </div>
    </div>
  );
};

export default AppShell;
