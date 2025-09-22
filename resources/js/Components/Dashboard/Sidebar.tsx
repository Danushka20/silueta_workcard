// resources/js/Components/Dashboard/Sidebar.tsx
import { Link } from '@inertiajs/react';
import React, { useState, useEffect } from 'react';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onCollapseChange?: (collapsed: boolean) => void;
}

export default function Sidebar({ isOpen, onClose, onCollapseChange }: SidebarProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('sidebar_collapsed');
      return v ? JSON.parse(v) : false;
    } catch (e) {
      return false;
    }
  });

  useEffect(() => {
    const checkIsMobile = () => {
      setIsMobile(window.innerWidth < 1024);
    };

    // Initial check
    checkIsMobile();

    // Add event listener for window resize
    window.addEventListener('resize', checkIsMobile);

    // Cleanup
    return () => {
      window.removeEventListener('resize', checkIsMobile);
    };
  }, []);

  useEffect(() => {
    try { localStorage.setItem('sidebar_collapsed', JSON.stringify(collapsed)); } catch(e) {}
  }, [collapsed]);

  const menu = [
    { name: 'Dashboard', icon: 'fas fa-tachometer-alt', href: '/' },
    { name: 'Day jobs', icon: 'fas fa-briefcase', href: '/jobs' },
    { name: 'Daily Plan', icon: 'fas fa-calendar-day', href: '/daily_plan' },
    { name: 'Monthly Plan', icon: 'fas fa-upload', href: '/monthly_job' },
    { name: 'Report', icon: 'fas fa-file-alt', href: '/reports' },
  ];

  const Icons: Record<string, React.ReactNode> = {
    Dashboard: (
      <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M13 5v6h6" />
      </svg>
    ),
    'Day jobs': (
      <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M7 8v10a1 1 0 001 1h8a1 1 0 001-1V8M9 8V6a3 3 0 116 0v2" />
      </svg>
    ),
    'Daily Plan': (
      <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3M3 11h18M5 21h14a2 2 0 002-2V7H3v12a2 2 0 002 2z" />
      </svg>
    ),
    'Monthly Plan': (
      <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v12m9-6l-3 3m0 0l-3-3m3 3V3" />
      </svg>
    ),
    Report: (
      <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-6a2 2 0 012-2h2a2 2 0 012 2v6M9 17a3 3 0 006 0M5 3h14v4H5z" />
      </svg>
    ),
  };

  return (
    <>
      {/* Mobile overlay (only visible on small screens when sidebar is open) */}
      <div
        className={`fixed inset-0 z-20 bg-black transition-opacity duration-200 lg:hidden ${isOpen ? 'opacity-50 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
        aria-hidden={!isOpen}
      />

      {/* Sidebar (full height on desktop, drawer on mobile) */}
      <aside
  className={`fixed top-0 bottom-0 left-0 z-30 ${collapsed ? 'w-20' : 'w-72'} bg-white/95 backdrop-blur-sm border-r border-gray-100 shadow-lg transform transition-all duration-300 ease-in-out ${isOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 lg:mr-16`}
        aria-label="Primary navigation"
        aria-expanded={!collapsed}
        aria-hidden={!isOpen && typeof window !== 'undefined' && window.innerWidth < 1024}
      >
          <div className="flex flex-col h-full">
            <div className="p-4 border-b border-gray-100 flex items-center gap-3">
              <div className={`${collapsed ? 'w-10 h-10' : 'w-12 h-12'} bg-gradient-to-br from-indigo-600 to-blue-500 rounded-lg flex items-center justify-center text-white font-semibold shadow flex-shrink-0`}> 
                {/* Silueta logo SVG placeholder, replace src with your logo file if needed */}
                <img 
                  src="https://www.silueta.com/images/siltitle.gif" 
                  alt="Silueta Magazine Logo" 
                  className={collapsed ? 'w-6 h-6' : 'w-8 h-8'} 
                  style={{ objectFit: 'contain' }} 
                />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className={`text-sm ${collapsed ? 'sr-only' : 'text-base'} font-semibold text-gray-900 truncate`}>WorkCard Management</h2>
                <p className={`text-xs text-gray-500 mt-0.5 ${collapsed ? 'sr-only' : 'block'}`}>Plan, track and report</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCollapsed(c => {
                    const next = !c;
                    try { if (onCollapseChange) onCollapseChange(next); } catch(e) {}
                    return next;
                  })}
                  aria-pressed={collapsed}
                  aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                  className="p-1 rounded hover:bg-gray-100 text-gray-600"
                >
                  <svg className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
                    {collapsed ? (
                      <path fillRule="evenodd" d="M6 4a1 1 0 011.707-.707l6 6a1 1 0 010 1.414l-6 6A1 1 0 016 16.293L11.586 11 6 5.414A1 1 0 016 4z" clipRule="evenodd" />
                    ) : (
                      <path fillRule="evenodd" d="M14 4a1 1 0 00-1.707-.707l-6 6a1 1 0 000 1.414l6 6A1 1 0 0014 16.293L8.414 11 14 5.414A1 1 0 0014 4z" clipRule="evenodd" />
                    )}
                  </svg>
                </button>
                <button onClick={onClose} aria-label="Close sidebar" className="text-gray-400 hover:text-gray-600 hidden lg:inline-flex">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <nav className="p-4 flex-1 overflow-y-auto" aria-label="Main navigation">
              <div className="mb-6">
                <p className="text-xs uppercase mb-3 font-semibold tracking-wider text-gray-400">Quick Actions</p>
                <div className="space-y-2">
                  <Link
                    href="/monthly_job/create"
                    className={`flex items-center gap-3 px-3 py-2 ${collapsed ? 'justify-center' : ''} bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-sm font-medium transition-shadow shadow-sm`}
                    onClick={isMobile ? onClose : undefined}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                    <span className={`${collapsed ? 'sr-only' : 'truncate'}`}>Upload Monthly</span>
                  </Link>
                </div>
              </div>

              <div>
                <p className="text-xs uppercase mb-3 font-semibold tracking-wider text-gray-400">Main Navigation</p>
                <ul className="space-y-1" role="menu" aria-label="Sidebar links">
                  {menu.map((item) => {
                    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
                    const isActive = item.href === '/' ? currentPath === '/' : currentPath.startsWith(item.href);
                    return (
                      <li key={item.name} role="none">
                        <Link
                          href={item.href}
                          role="menuitem"
                          title={collapsed ? item.name : undefined}
                          className={`flex items-center gap-3 p-2 rounded-md transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-200 ${collapsed ? 'justify-center' : ''} ${isActive ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-100' : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'}`}
                          onClick={isMobile ? onClose : undefined}
                        >
                          <div className="w-9 h-9 flex items-center justify-center bg-gray-100 rounded-md">
                            {Icons[item.name] ?? <span className="w-5 h-5" />}
                          </div>
                          <span className={`font-medium truncate ${collapsed ? 'sr-only' : 'block'}`}>{item.name}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </nav>

            <div className="p-4 border-t border-gray-100 mt-auto bg-white">
              <div className="mb-3 p-3 bg-gray-50 rounded-md">
                <div className="flex items-center gap-3">
      
                  <div className="min-w-0">
                    
                  </div>
                </div>
              </div>
              
            </div>
          </div>

          {/* Mobile close button */}
          <button
            onClick={onClose}
            className="lg:hidden absolute -right-3 top-4 w-7 h-7 bg-white rounded-full shadow flex items-center justify-center text-gray-700 hover:text-red-500 transition-colors"
            aria-label="Close sidebar"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </aside>
    </>
  );
}