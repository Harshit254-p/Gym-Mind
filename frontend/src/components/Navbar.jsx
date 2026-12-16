import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/goals', label: 'Goals' },
  { to: '/nutrition', label: 'Nutrition' },
  { to: '/chat', label: 'AI Chat' },
  { to: '/video-analysis', label: 'Video Analysis' },
  { to: '/profile', label: 'Profile' },
];

export default function Navbar() {
  const { user, profileCompleted, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  const closeMenu = () => setMenuOpen(false);

  const initials = (user?.full_name || user?.email || 'GM')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-md border-b border-outline-variant">
      <div className="max-w-7xl mx-auto px-4 sm:px-page-margin h-[72px] flex items-center justify-between gap-gutter-md lg:gap-gutter-lg">
        <Link
          to="/"
          onClick={closeMenu}
          aria-label="Gymmind home"
          className="flex items-center gap-2 sm:gap-gutter-sm shrink-0"
        >
          <img
            src="/assets/gymmind-nav-logo.jpg"
            alt="Gymmind logo"
            className="h-8 sm:h-10 w-auto object-contain"
            style={{ mixBlendMode: 'screen' }}
          />
          <span className="font-headline text-title-md sm:text-title-lg text-on-surface tracking-tight">
            Gymmind
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-gutter-lg">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `py-1.5 border-b-2 font-label text-label-lg transition-colors duration-state-change whitespace-nowrap ${
                  isActive
                    ? 'border-primary text-on-surface'
                    : 'border-transparent text-on-surface-variant hover:text-on-surface'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-gutter-sm shrink-0">
          {user ? (
            <>
              {!profileCompleted && (
                <Link
                  to="/profile"
                  onClick={closeMenu}
                  className="hidden sm:inline-flex px-3.5 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90 transition-opacity duration-state-change"
                >
                  Complete Profile
                </Link>
              )}
              <Link
                to="/profile"
                title={user.email}
                className="hidden sm:flex items-center gap-gutter-sm pl-1.5 pr-3.5 py-1 rounded-full bg-surface-container border border-outline-variant hover:border-outline transition-colors"
              >
                <span className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-label-sm">
                  {initials || 'GM'}
                </span>
                <span className="font-label text-label-md text-on-surface max-w-[130px] truncate">
                  {user.full_name || user.email}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="hidden sm:inline-flex px-3.5 py-2 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:border-outline transition-colors duration-state-change"
              >
                Log Out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                onClick={closeMenu}
                className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:border-outline transition-colors duration-state-change"
              >
                Log In
              </Link>
              <Link
                to="/login?mode=signup"
                onClick={closeMenu}
                className="px-3 sm:px-4 py-1.5 sm:py-2 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90 transition-opacity duration-state-change"
              >
                Sign Up
              </Link>
            </>
          )}

          <button
            type="button"
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            className="lg:hidden p-2 rounded bg-surface-container border border-outline-variant text-on-surface"
          >
            <span className="material-symbols-outlined text-title-lg">
              {menuOpen ? 'close' : 'menu'}
            </span>
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="lg:hidden border-t border-outline-variant bg-surface-container-low px-4 py-3 flex flex-col gap-1">
          {user && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 mb-1 rounded bg-surface-container border border-outline-variant">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-label-sm shrink-0">
                  {initials || 'GM'}
                </span>
                <span className="font-label text-label-md text-on-surface truncate">
                  {user.full_name || user.email}
                </span>
              </div>
              {!profileCompleted && (
                <Link
                  to="/profile"
                  onClick={closeMenu}
                  className="px-2.5 py-1 rounded bg-primary text-on-primary font-label text-label-sm shrink-0"
                >
                  Setup
                </Link>
              )}
            </div>
          )}
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={closeMenu}
              className={({ isActive }) =>
                `px-3 py-2.5 rounded font-label text-label-lg ${
                  isActive
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          {user && (
            <button
              type="button"
              onClick={handleLogout}
              className="mt-2 px-3 py-2.5 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-lg text-left"
            >
              Log Out
            </button>
          )}
        </div>
      )}
    </header>
  );
}
