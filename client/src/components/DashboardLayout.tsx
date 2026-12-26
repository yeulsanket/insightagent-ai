import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bot,
  Briefcase,
  Database,
  ExternalLink,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Sparkles,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useAuth } from '../context/AuthContext';

const navItems = [
  { label: 'Overview', to: '/dashboard', icon: LayoutDashboard },
  { label: 'BI Studio', to: '/powerbi', icon: Network, badge: 'PRO' },
  { label: 'Business HQ', to: '/business', icon: Briefcase, badge: '3D' },
  { label: 'Datasets', to: '/datasets', icon: Database },
  { label: 'Agent Studio', to: '/agent-studio', icon: Bot, badge: 'AI' },
  { label: 'Reports', to: '/reports', icon: FileBarChart2 },
  { label: 'Observability', to: '/metrics', icon: Activity },
];

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  '/dashboard': { title: 'Overview', subtitle: 'Workspace summary & live pipeline' },
  '/powerbi': { title: 'BI Studio', subtitle: 'Data modeling, DAX measures & cross-filtering' },
  '/business': { title: 'Business HQ', subtitle: 'Executive metrics, 3D models & strategy' },
  '/datasets': { title: 'Datasets', subtitle: 'Ingestion, GridFS archive & profiling' },
  '/agent-studio': { title: 'Agent Studio', subtitle: 'Multi-agent reasoning & live trace' },
  '/reports': { title: 'Reports', subtitle: 'Executive documents & read-only links' },
  '/metrics': { title: 'Observability', subtitle: 'System metrics & verification telemetry' },
};

export function DashboardLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const initials =
    user?.name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'U';

  const currentMeta =
    PAGE_TITLES[location.pathname] ||
    (location.pathname.startsWith('/datasets/')
      ? { title: 'Dataset Studio', subtitle: 'Profiling, exploration & refinement' }
      : location.pathname.startsWith('/reports/')
        ? { title: 'Executive Report', subtitle: 'Print, export & sharing' }
        : { title: 'InsightAgent', subtitle: 'Intelligence, refined.' });

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/25 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Frosted macOS-style Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[256px] bg-white/80 backdrop-blur-2xl border-r border-[#D2D2D7]/65 flex flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-[68px] px-5 flex items-center justify-between border-b border-[#E5E5EA]/80">
          <Link to="/dashboard" onClick={() => setSidebarOpen(false)}>
            <BrandLogo />
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#E8E8ED]"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto">
          <div className="px-3 pt-1 pb-2 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#86868B]">
            Workspace
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.label}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `group flex items-center justify-between px-3 py-2 rounded-xl text-[13.5px] font-medium transition-all ${
                    isActive
                      ? 'bg-[#E8E8ED]/90 text-[#1D1D1F] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] font-semibold'
                      : 'text-[#6E6E73] hover:bg-[#F2F2F5] hover:text-[#1D1D1F]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-3">
                      <Icon
                        className={`h-4 w-4 transition-colors ${
                          isActive ? 'text-[#0071E3]' : 'text-[#86868B] group-hover:text-[#1D1D1F]'
                        }`}
                      />
                      {item.label}
                    </span>
                    {item.badge && (
                      <span
                        className={`text-[9.5px] font-mono font-semibold px-1.5 py-0.5 rounded-md ${
                          item.badge === '3D'
                            ? 'bg-[#1D1D1F] text-[#F5F5F7]'
                            : 'bg-[#0071E3]/12 text-[#0071E3]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}

          <div className="px-3 pt-6 pb-2 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#86868B]">
            Developer
          </div>
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium text-[#6E6E73] hover:bg-[#F2F2F5] hover:text-[#1D1D1F] transition-colors"
          >
            <ExternalLink className="h-4 w-4 text-[#86868B]" />
            API Reference
          </a>
        </nav>

        <div className="p-3.5 border-t border-[#E5E5EA]/80 space-y-2">
          <div className="rounded-xl bg-[#F5F5F7] border border-[#E5E5EA] p-2.5 flex items-center gap-2.5">
            <div
              className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
              style={{ background: 'linear-gradient(145deg, #636366 0%, #1D1D1F 100%)' }}
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-[#1D1D1F] truncate">{user?.name}</div>
              <div className="text-[11px] text-[#6E6E73] truncate">{user?.email}</div>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#6E6E73] hover:text-[#D93025] hover:bg-[#FDECEC] border border-[#E5E5EA] hover:border-[#F5C6C4] transition-all cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-[68px] px-4 sm:px-7 border-b border-[#D2D2D7]/60 bg-white/75 backdrop-blur-2xl flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#E8E8ED]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-[15px] sm:text-base font-semibold text-[#1D1D1F] truncate">
                {currentMeta.title}
              </h1>
              <p className="text-[11.5px] text-[#86868B] hidden sm:block truncate">
                {currentMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/agent-studio"
              className="btn-yellow hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#0071E3]" />
              Ask Intelligence
            </Link>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#F2F2F5] text-[#1D1D1F] border border-[#D2D2D7]/70">
              <span className="h-1.5 w-1.5 rounded-full bg-[#28CD41] animate-pulse-soft" />
              Ready
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto animate-fade-in-up">
          {children}
        </main>
      </div>
    </div>
  );
}
