import React, { useState } from 'react';

interface HeaderProps {
  toggleSidebar: () => void;
}

export default function Header({ toggleSidebar }: HeaderProps) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  return (
    <header className="bg-white shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center">
            <button
              className="text-gray-600 mr-3 p-2 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-200 lg:hidden"
              onClick={toggleSidebar}
              aria-label="Open sidebar"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            {/* Desktop search */}
            
          </div>

          <div className="flex items-center gap-3">
            {/* Mobile search toggle */}
       

            {/* Notifications */}
            <button className="p-2 rounded-md text-gray-600 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-200" aria-label="Notifications">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 10-12 0v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
            </button>

            {/* Profile placeholder */}
            <div className="relative">
              <button className="flex items-center gap-2 p-1 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-200" aria-haspopup="true">
                <div className="w-8 h-8 rounded-full bg-indigo-500 text-white flex items-center justify-center font-medium">A</div>
                <span className="hidden sm:block text-sm text-gray-700">Admin</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Search Overlay */}
      {mobileSearchOpen && (
        <div className="lg:hidden px-4 pt-2 pb-4 border-t border-gray-100 bg-white">
          <div className="relative">
            <svg className="w-5 h-5 absolute left-3 top-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
            </svg>
            <input
              type="search"
              className="pl-10 pr-4 py-2 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-200 w-full"
              placeholder="Search jobs, refs, departments..."
            />
          </div>
        </div>
      )}
    </header>
  );
}
