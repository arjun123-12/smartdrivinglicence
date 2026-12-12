import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  LayoutGrid,
  CalendarCheck,
  Users,
  CalendarClock,
  DollarSign,
  MapPin,
  Settings,
  Package,
  UserCheck,
  Briefcase,
  HelpCircle,
  MessageSquareQuote,
  Trophy,
  LogOut,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export default function AdminSidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <aside className={`lm-sidebar ${collapsed ? 'is-collapsed' : ''}`} aria-label="Admin Navigation">
      <div className="lm-sidebar-top">
        {!collapsed && (
          <div className="lm-sidebar-identity">
            <span className="lm-sidebar-role-badge">ADMIN CONSOLE</span>
            <div className="lm-sidebar-name">{user?.name || 'Administrator'}</div>
          </div>
        )}
        <button
          type="button"
          className="lm-rail-toggle"
          onClick={() => setCollapsed((prev) => !prev)}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      <nav className="lm-nav-scroll">
        <div className="lm-nav-group-label">Operations</div>
        <ul className="lm-nav-list">
          <li>
            <NavLink to="/admin" end title="Dashboard" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <LayoutGrid size={18} />
              <span>Dashboard</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/bookings" title="Bookings" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <CalendarCheck size={18} />
              <span>Bookings</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/customers" title="Students" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <Users size={18} />
              <span>Students</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/availability" title="Availability & Calendar" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <CalendarClock size={18} />
              <span>Availability</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/payments" title="Payouts & Payments" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <DollarSign size={18} />
              <span>Payouts &amp; Payments</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/locations" title="Locations & Hubs" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <MapPin size={18} />
              <span>Locations</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/settings" title="Business Settings" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <Settings size={18} />
              <span>Settings &amp; Sync</span>
            </NavLink>
          </li>
        </ul>

        <div className="lm-nav-group-label">Instructors &amp; Catalog</div>
        <ul className="lm-nav-list">
          <li>
            <NavLink to="/admin/instructors" title="Driving Instructors" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <UserCheck size={18} />
              <span>Instructors</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/examiners" title="VORT Examiners" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <UserCheck size={18} />
              <span>VORT Examiners</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/packages" title="Lesson Packages" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <Package size={18} />
              <span>Lesson Packages</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/services" title="Services" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <Briefcase size={18} />
              <span>Services</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/passed-wall" title="Passed Wall" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <Trophy size={18} />
              <span>Passed Wall</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/faqs" title="FAQs" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <HelpCircle size={18} />
              <span>FAQs</span>
            </NavLink>
          </li>
          <li>
            <NavLink to="/admin/testimonials" title="Testimonials" className={({ isActive }) => `lm-nav-link ${isActive ? 'active' : ''}`}>
              <MessageSquareQuote size={18} />
              <span>Testimonials</span>
            </NavLink>
          </li>
        </ul>
      </nav>

      <div className="lm-sidebar-foot">
        {!collapsed && (
          <NavLink to="/" target="_blank" className="lm-nav-link" title="View Public Site">
            <ExternalLink size={16} />
            <span>View Public Site</span>
          </NavLink>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="lm-nav-link"
          style={{ border: 'none', background: 'transparent', width: '100%', cursor: 'pointer', textAlign: 'left', color: '#b91c1c' }}
          title="Admin Logout"
        >
          <LogOut size={17} />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>
  );
}
