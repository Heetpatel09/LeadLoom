import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
export function ProtectedRoute({ roles }) { const { user, loading } = useAuth(); if (loading) return <p className="p-8">Loading…</p>; if (!user) return <Navigate to="/login" replace />; if (roles && !roles.includes(user.role)) return <Navigate to="/profile" replace />; return <Outlet />; }
