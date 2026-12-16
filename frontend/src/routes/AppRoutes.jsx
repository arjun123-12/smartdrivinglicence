import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Layouts
import PublicLayout from '../layouts/PublicLayout';
import CustomerLayout from '../layouts/CustomerLayout';
import AdminLayout from '../layouts/AdminLayout';

// Route Guards
import ProtectedRoute from './ProtectedRoute';
import AdminRoute from './AdminRoute';

// Development Mode & Preview Pages
import UnderDevelopment from '../pages/UnderDevelopment';
import SecureLogin from '../pages/SecureLogin';

// Public Pages
import Home from '../pages/Home';
import BookTest from '../pages/BookTest';
import BookLesson from '../pages/BookLesson';
import MockTest from '../pages/MockTest';
import LessonPackages from '../pages/LessonPackages';
import HowItWorks from '../pages/HowItWorks';
import Locations from '../pages/Locations';
import Instructors from '../pages/Instructors';
import About from '../pages/About';
import Contact from '../pages/Contact';
import FAQs from '../pages/FAQs';
import PrivacyPolicy from '../pages/PrivacyPolicy';
import Terms from '../pages/Terms';
import BookingConfirmed from '../pages/booking/BookingConfirmed';
import BookingCancelled from '../pages/booking/BookingCancelled';
import Login from '../pages/Login';
import Register from '../pages/Register';
import ForgotPassword from '../pages/ForgotPassword';
import SetPassword from '../pages/SetPassword';

// Instructor Portal Pages
import InstructorSignup from '../pages/instructor/InstructorSignup';
import InstructorLogin from '../pages/instructor/InstructorLogin';
import InstructorVerifyPhone from '../pages/instructor/InstructorVerifyPhone';
import InstructorStatus from '../pages/instructor/InstructorStatus';

// Customer Pages
import CustomerDashboard from '../pages/customer/Dashboard';
import CustomerBookings from '../pages/customer/Bookings';
import CustomerProfile from '../pages/customer/Profile';

// Admin Pages
import AdminDashboard from '../pages/admin/Dashboard';
import AdminBookings from '../pages/admin/Bookings';
import AdminInstructors from '../pages/admin/Instructors';
import AdminPackages from '../pages/admin/Packages';
import PassedWallAdmin from '../pages/admin/PassedWall';
import AdminCustomers from '../pages/admin/Customers';
import AdminServices from '../pages/admin/Services';
import AdminLocations from '../pages/admin/Locations';
import AdminAvailability from '../pages/admin/Availability';
import AdminPayments from '../pages/admin/Payments';
import AdminFaqs from '../pages/admin/FAQs';
import AdminTestimonials from '../pages/admin/Testimonials';
import AdminSettings from '../pages/admin/Settings';

export default function AppRoutes() {
  const { isDevelopmentMode, hasPreviewAccess, siteStatusLoaded } = useAuth();

  // If initial site status check is loading, show clean loader to avoid layout flash
  if (!siteStatusLoaded) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a' }}>
        <div className="loading-spinner" />
      </div>
    );
  }

  // 1. When development mode is active and the visitor is NOT an authorized previewer:
  // Show "Website Under Development" at / and send unauthenticated visitors from other public pages to /
  // /securelogin remains accessible as the private preview entry
  if (isDevelopmentMode && !hasPreviewAccess) {
    return (
      <Routes>
        <Route path="/" element={<UnderDevelopment />} />
        <Route path="/securelogin" element={<SecureLogin />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  // 2. Normal site routes (when development mode is off OR when visitor is an authorized previewer)
  return (
    <Routes>
      <Route path="/admin/login" element={<Login admin />} />
      {/* Public Pages with PublicLayout */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/securelogin" element={isDevelopmentMode ? <SecureLogin /> : <Navigate to="/admin/login" replace />} />
        <Route path="/book-test" element={<BookTest />} />
        <Route path="/book-lesson" element={<BookLesson />} />
        <Route path="/first-lesson" element={<Navigate to="/book-lesson" replace />} />
        <Route path="/mock-test" element={<MockTest />} />
        <Route path="/lesson-packages" element={<LessonPackages />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/locations" element={<Locations />} />
        <Route path="/instructors" element={<Instructors />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/faqs" element={<FAQs />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/terms-and-conditions" element={<Terms />} />
        <Route path="/booking-terms" element={<Terms />} />
        <Route path="/instructor-terms" element={<Terms />} />
        <Route path="/booking/confirmed" element={<BookingConfirmed />} />
        <Route path="/booking/cancelled" element={<BookingCancelled />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/setup-password" element={<SetPassword />} />
        <Route path="/reset-password" element={<SetPassword />} />

        {/* Instructor Portal Routes */}
        <Route path="/instructor/signup" element={<InstructorSignup key="instructor" />} />
        <Route path="/examiner/signup" element={<InstructorSignup key="examiner" examiner />} />
        <Route path="/instructor/login" element={<InstructorLogin />} />
        <Route path="/examiner/login" element={<InstructorLogin />} />
        <Route path="/instructor/verify-phone" element={<InstructorVerifyPhone />} />
        <Route path="/instructor/status" element={<InstructorStatus />} />
      </Route>

      {/* Customer Protected Pages with CustomerLayout */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <CustomerLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<CustomerDashboard />} />
        <Route path="bookings" element={<CustomerBookings />} />
        <Route path="profile" element={<CustomerProfile />} />
      </Route>

      {/* Admin Protected Pages with AdminLayout */}
      <Route
        path="/admin"
        element={
          <AdminRoute>
            <AdminLayout />
          </AdminRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="bookings" element={<AdminBookings />} />
        <Route path="bookings/lessons" element={<AdminBookings key="lessons" type="lesson" />} />
        <Route path="bookings/vort" element={<AdminBookings key="vort" type="vort" />} />
        <Route path="instructors" element={<AdminInstructors key="instructors" />} />
        <Route path="examiners" element={<AdminInstructors key="examiners" examinerModule />} />
        <Route path="packages" element={<AdminPackages />} />
        <Route path="passed-wall" element={<PassedWallAdmin />} />
        <Route path="customers" element={<AdminCustomers />} />
        <Route path="services" element={<AdminServices />} />
        <Route path="locations" element={<AdminLocations />} />
        <Route path="availability" element={<AdminAvailability />} />
        <Route path="payments" element={<AdminPayments />} />
        <Route path="faqs" element={<AdminFaqs />} />
        <Route path="testimonials" element={<AdminTestimonials />} />
        <Route path="settings" element={<AdminSettings />} />
      </Route>

      {/* Fallback route */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
