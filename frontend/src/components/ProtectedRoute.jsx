import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, requireCompleteProfile = true }) {
  const { user, loading, profile, profileCompleted } = useAuth();
  const location = useLocation();

  if (loading || (user && profile === null)) {
    return (
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-page-margin py-section">
        <div className="bg-surface-container-low border border-outline-variant rounded-lg p-12 text-center">
          <p className="font-body text-body-md text-on-surface-variant">
            Verifying your Gymmind session...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireCompleteProfile && !profileCompleted) {
    return (
      <Navigate
        to="/profile"
        state={{ needsProfile: true, from: location.pathname }}
        replace
      />
    );
  }

  return children;
}
