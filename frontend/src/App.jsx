import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/RouteGuards.jsx';
import Layout from './components/Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import UserManagementPage from './pages/UserManagementPage.jsx';
import CompaniesPage from './pages/CompaniesPage.jsx';
import CompanyDetailsPage from './pages/CompanyDetailsPage.jsx';
import ContactsPage from './pages/ContactsPage.jsx';
import LeadsPage from './pages/LeadsPage.jsx';
import DemoErpPage from './pages/DemoErpPage.jsx';
import LeadAssignmentRequestsPage from './pages/LeadAssignmentRequestsPage.jsx';
import CampaignsPage from './pages/CampaignsPage.jsx';
import CampaignDetailsPage from './pages/CampaignDetailsPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import TasksPage from './pages/TasksPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';

export default function App() {
  return <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/demo-erp" element={<DemoErpPage />} />
    <Route element={<ProtectedRoute />}>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/companies" element={<CompaniesPage />} />
        <Route path="/companies/:id" element={<CompanyDetailsPage />} />
        <Route path="/contact" element={<Navigate to="/contacts" replace />} />
        <Route path="/contacts" element={<ContactsPage />} />
        <Route path="/leads" element={<LeadsPage />} />
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/campaigns" element={<CampaignsPage />} />
        <Route path="/campaigns/:id" element={<CampaignDetailsPage />} />
        <Route element={<ProtectedRoute roles={['Admin', 'Sales Manager']} />}>
          <Route path="/users" element={<UserManagementPage />} />
          <Route path="/requests" element={<LeadAssignmentRequestsPage />} />
          <Route path="/assignment-requests" element={<LeadAssignmentRequestsPage />} />
        </Route>
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/dashboard" replace />} />
  </Routes>;
}
