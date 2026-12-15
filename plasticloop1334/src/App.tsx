import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import Layout from './components/Layout';
import { Spinner, ToastProvider } from './components/ui';
import { useAuth } from './lib/auth';
import type { Role } from './lib/types';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import ResetPassword from './pages/ResetPassword';
import Dashboard from './pages/Dashboard';
import ReportWaste from './pages/ReportWaste';
import MyReports from './pages/MyReports';
import CollectionPoints from './pages/CollectionPoints';
import Campaigns from './pages/Campaigns';
import Community from './pages/Community';
import Impact from './pages/Impact';
import Notifications from './pages/Notifications';
import ProfilePage from './pages/Profile';
import Settings from './pages/Settings';
import Admin from './pages/Admin';
import CentreConsole from './pages/CentreConsole';
import NotFound from './pages/NotFound';

function RequireAuth({ children }: { children: ReactNode }) {
  const { profile, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="grid min-h-screen place-items-center bg-bg"><Spinner label="Checking your session…" /></div>;
  if (!profile) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return <>{children}</>;
}

function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { profile } = useAuth();
  if (!profile) return <Navigate to="/login" replace />;
  if (!roles.includes(profile.role)) {
    return (
      <div className="card card-pad mx-auto mt-10 max-w-lg text-center">
        <h1 className="text-lg font-bold text-ink">You do not have access to this page</h1>
        <p className="mt-2 text-sm text-ink2">
          This area is for {roles.map((r) => r.replace('_', ' ')).join(' and ')} accounts. Ask an administrator if you need access.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/reset" element={<ResetPassword />} />

        <Route
          path="/app"
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="report" element={<ReportWaste />} />
          <Route path="reports" element={<MyReports />} />
          <Route path="map" element={<CollectionPoints />} />
          <Route path="campaigns" element={<Campaigns />} />
          <Route path="community" element={<Community />} />
          <Route path="impact" element={<Impact />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<Settings />} />
          <Route
            path="admin"
            element={
              <RequireRole roles={['admin']}>
                <Admin />
              </RequireRole>
            }
          />
          <Route
            path="centre"
            element={
              <RequireRole roles={['admin', 'centre_manager']}>
                <CentreConsole />
              </RequireRole>
            }
          />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </ToastProvider>
  );
}
