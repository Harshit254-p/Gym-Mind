import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function ConsentBanner({ onChanged }) {
  const { hasHealthConsent, grantConsent, withdrawConsent } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleGrant = async () => {
    setBusy(true);
    setError('');
    try {
      await grantConsent();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message || 'Could not save consent.');
    } finally {
      setBusy(false);
    }
  };

  const handleWithdraw = async () => {
    setBusy(true);
    setError('');
    try {
      await withdrawConsent();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message || 'Could not withdraw consent.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`rounded-md px-gutter-lg py-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md border ${
        hasHealthConsent
          ? 'bg-success-container/70 border-success/30'
          : 'bg-primary-container/80 border-primary/40'
      }`}
    >
      <div className="flex items-start sm:items-center gap-gutter-md">
        <span
          className={`material-symbols-outlined text-title-lg shrink-0 ${
            hasHealthConsent ? 'text-success' : 'text-on-primary-container'
          }`}
          aria-hidden="true"
        >
          {hasHealthConsent ? 'verified_user' : 'shield'}
        </span>
        <div>
          <h2
            className={`font-title text-title-md ${
              hasHealthConsent ? 'text-on-success-container' : 'text-on-primary-container'
            }`}
          >
            {hasHealthConsent ? 'Health-Data Consent Active' : 'Health-Data Consent Required'}
          </h2>
          <p
            className={`font-body text-body-sm ${
              hasHealthConsent ? 'text-on-success-container/80' : 'text-on-primary-container/85'
            }`}
          >
            {hasHealthConsent
              ? 'Nutrition logs, health assessments, and AI food/video analysis are enabled.'
              : 'Explicit consent is required by the backend before running AI food/video analysis.'}
          </p>
          {error && <p className="font-body text-body-sm text-error mt-1">{error}</p>}
        </div>
      </div>

      <div className="shrink-0">
        {!hasHealthConsent ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleGrant}
            className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            {busy ? 'Saving...' : 'Grant Health Consent'}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={handleWithdraw}
            className="px-3.5 py-2 rounded bg-surface-container-low/80 text-on-surface border border-outline-variant font-label text-label-md hover:border-outline disabled:opacity-60 transition-colors"
          >
            {busy ? 'Updating...' : 'Withdraw Consent'}
          </button>
        )}
      </div>
    </div>
  );
}
