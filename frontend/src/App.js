import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import CompanyDashboard from './pages/CompanyDashboard';
import CandidateDashboard from './pages/CandidateDashboard';
import CompanyProfile from './pages/CompanyProfile';
import CandidateProfile from './pages/CandidateProfile';
import CreateInterview from './pages/CreateInterview';
import EditInterview from './pages/EditInterview';
import AddQuestions from './pages/AddQuestions';
import InterviewInterface from './pages/InterviewInterface';
import InterviewResults from './pages/InterviewResults';
import BulkImport from './pages/BulkImport';
import './App.css';

const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  // Handle first login redirects
  if (user.isFirstLogin) {
    if (user.role === 'company') {
      return <Navigate to="/company/profile" replace />;
    } else if (user.role === 'candidate') {
      return <Navigate to="/candidate/profile" replace />;
    }
  }

  return children;
};

const AppRoutes = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading application...</p>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      {/* Public Routes */}
      <Route 
        path="/login" 
        element={user ? <Navigate to="/" replace /> : <Login />} 
      />
      
      {/* Admin Routes */}
      <Route 
        path="/admin" 
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminDashboard />
          </ProtectedRoute>
        } 
      />
      
      {/* Company Routes */}
      <Route 
        path="/company" 
        element={
          <ProtectedRoute allowedRoles={['company']}>
            <CompanyDashboard />
          </ProtectedRoute>
        } 
      />
      <Route 
        path="/company/profile" 
        element={
          <ProtectedRoute allowedRoles={['company']}>
            <CompanyProfile />
          </ProtectedRoute>
        } 
      />
      <Route 
        path="/company/create-interview" 
        element={
          <ProtectedRoute allowedRoles={['company']}>
            <CreateInterview />
          </ProtectedRoute>
        } 
      />
      <Route 
        path="/company/edit-interview/:interviewId" 
        element={
          <ProtectedRoute allowedRoles={['company']}>
            <EditInterview />
          </ProtectedRoute>
        } 
      />
      <Route 
        path="/company/interviews/:interviewId/results" 
        element={
          <ProtectedRoute allowedRoles={['company']}>
            <InterviewResults />
          </ProtectedRoute>
        } 
      />
      <Route 
        path="/company/bulk-import" 
        element={
          <ProtectedRoute allowedRoles={['company']}>
            <BulkImport />
          </ProtectedRoute>
        } 
      />
      <Route 
        path="/company/add-questions/:roundId" 
        element={
          <ProtectedRoute allowedRoles={['company']}>
            <AddQuestions />
          </ProtectedRoute>
        } 
      />
      
      {/* Candidate Routes */}
      <Route 
        path="/candidate" 
        element={
          <ProtectedRoute allowedRoles={['candidate']}>
            <CandidateDashboard />
          </ProtectedRoute>
        } 
      />
      <Route 
        path="/candidate/profile" 
        element={
          <ProtectedRoute allowedRoles={['candidate']}>
            <CandidateProfile />
          </ProtectedRoute>
        } 
      />
      <Route 
        path="/interview/:interviewId/round/:roundId" 
        element={
          <ProtectedRoute allowedRoles={['candidate']}>
            <InterviewInterface />
          </ProtectedRoute>
        } 
      />
      
      {/* Root redirect */}
      <Route 
        path="/" 
        element={
          user ? (
            user.isFirstLogin ? (
              user.role === 'company' ? <Navigate to="/company/profile" replace /> :
              user.role === 'candidate' ? <Navigate to="/candidate/profile" replace /> :
              <Navigate to={`/${user.role}`} replace />
            ) : (
              <Navigate to={`/${user.role}`} replace />
            )
          ) : (
            <Navigate to="/login" replace />
          )
        } 
      />
      
      {/* Error Routes */}
      <Route 
        path="/unauthorized" 
        element={
          <div className="flex items-center justify-center h-screen">
            <div className="text-center">
              <svg className="w-16 h-16 mx-auto mb-4 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
              <h1 className="text-2xl font-bold text-red-600 mb-2">Access Denied</h1>
              <p className="text-gray-600 mb-4">You don't have permission to access this page.</p>
              <button
                onClick={() => window.history.back()}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Go Back
              </button>
            </div>
          </div>
        } 
      />
      
      {/* 404 Route */}
      <Route 
        path="*" 
        element={
          <div className="flex items-center justify-center h-screen">
            <div className="text-center">
              <h1 className="text-4xl font-bold text-gray-900 mb-2">404</h1>
              <p className="text-gray-600 mb-4">Page not found</p>
              <button
                onClick={() => window.location.href = '/'}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Go Home
              </button>
            </div>
          </div>
        } 
      />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="App">
          <AppRoutes />
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;