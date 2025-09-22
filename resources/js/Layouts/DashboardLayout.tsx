// resources/js/Layouts/DashboardLayout.tsx
import { useState, ReactNode, useEffect } from 'react';
import Sidebar from '@/Components/Dashboard/Sidebar';
import Header from '@/Components/Dashboard/Header';

interface DashboardLayoutProps {
  children: ReactNode;
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);

  useEffect(() => {
    try {
      const v = localStorage.getItem('sidebar_collapsed');
      setSidebarCollapsed(v ? JSON.parse(v) : false);
    } catch (e) {
      setSidebarCollapsed(false);
    }
  }, []);

  return (
    <div className="flex h-screen bg-gray-100 font-sans">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onCollapseChange={(c) => setSidebarCollapsed(c)}
      />

      <div className="flex-1 flex flex-col overflow-hidden">
        <Header toggleSidebar={() => setSidebarOpen(v => !v)} />

        <main className={`flex-1 overflow-x-hidden overflow-y-auto p-6 ${sidebarCollapsed ? 'lg:pl-24' : 'lg:pl-80'} content-smooth`}>
          {children}
        </main>
      </div>
    </div>
  );
}