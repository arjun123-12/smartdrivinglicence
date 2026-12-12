import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import AdminSidebar from '../components/layout/AdminSidebar';
import '../styles/admin-licencemate.css';

export default function AdminLayout() {
  return (
    <div className="lm-admin-shell">
      <Navbar />
      <div className="lm-admin-body">
        <AdminSidebar />
        <main className="lm-admin-main">
          <div className="lm-page">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
