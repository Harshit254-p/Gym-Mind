import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const CATEGORIES = [
  'muscle_gain',
  'weight_loss',
  'weight_gain',
  'strength',
  'stamina',
  'consistency',
  'nutrition',
  'mobility',
  'custom',
];

function calcProgress(g) {
  if (g.status === 'completed') return 100;
  if (g.current_value == null || g.target_value == null || Number(g.target_value) <= 0) return null;
  if (g.category === 'weight_loss' && Number(g.current_value) > Number(g.target_value)) {
    return Math.max(5, Math.min(95, Math.round((Number(g.target_value) / Number(g.current_value)) * 100)));
  }
  return Math.max(5, Math.min(100, Math.round((Number(g.current_value) / Number(g.target_value)) * 100)));
}

export default function GoalsPage() {
  const { refreshProfile } = useAuth();
  const [goals, setGoals] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    category: 'muscle_gain',
    title: '',
    description: '',
    current_value: '',
    target_value: '',
    unit: 'kg',
    start_date: new Date().toISOString().slice(0, 10),
    target_date: '',
    priority: 1,
  });

  const loadGoals = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getGoals(statusFilter || undefined);
      setGoals(data);
    } catch (err) {
      setError(err.message || 'Failed to load goals.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGoals();
  }, [statusFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.createGoal({
        category: form.category,
        title: form.title.trim(),
        description: form.description.trim() || null,
        current_value: form.current_value !== '' ? Number(form.current_value) : null,
        target_value: form.target_value !== '' ? Number(form.target_value) : null,
        unit: form.unit.trim() || null,
        start_date: form.start_date,
        target_date: form.target_date || null,
        priority: Number(form.priority),
      });
      setForm((prev) => ({
        ...prev,
        title: '',
        description: '',
        current_value: '',
        target_value: '',
      }));
      await Promise.all([loadGoals(), refreshProfile()]);
    } catch (err) {
      setError(err.message || 'Could not create goal.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id, nextStatus) => {
    try {
      await api.patchGoal(id, { status: nextStatus });
      await Promise.all([loadGoals(), refreshProfile()]);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleArchive = async (id) => {
    try {
      await api.archiveGoal(id);
      await Promise.all([loadGoals(), refreshProfile()]);
    } catch (err) {
      setError(err.message);
    }
  };

  const statusBadgeClass = (st) => {
    if (st === 'active') return 'bg-success-container text-on-success-container border-success/30';
    if (st === 'completed') return 'bg-primary-container text-on-primary-container border-primary/30';
    if (st === 'paused') return 'bg-warning/20 text-warning border-warning/30';
    return 'bg-surface-container-high text-on-surface-variant border-outline-variant';
  };

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-page-margin py-8 sm:py-section flex flex-col gap-gutter-md sm:gap-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">Goals</h1>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          Create, prioritize, complete, or archive your fitness targets. New goals sync with your Profile and AI coaches.
        </p>
      </div>

      {error && (
        <div className="rounded-md bg-error-container/70 border border-error/40 px-4 py-3 font-body text-body-sm text-on-error-container">
          {error}
        </div>
      )}

      {/* Create New Goal Card */}
      <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="font-headline text-headline-md text-on-surface">Create New Goal</h2>
          <span className="font-body text-body-sm text-on-surface-variant">
            Priority 1 becomes your active Dashboard focus
          </span>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md uppercase text-on-surface-variant">Category</span>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c.replace('_', ' ')}</option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md uppercase text-on-surface-variant">Goal Title *</span>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Squat 140 kg"
              required
              className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md uppercase text-on-surface-variant">Current Value</span>
            <input
              type="number"
              step="0.1"
              value={form.current_value}
              onChange={(e) => setForm({ ...form, current_value: e.target.value })}
              placeholder="100"
              className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 font-metric text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md uppercase text-on-surface-variant">Target Value</span>
            <input
              type="number"
              step="0.1"
              value={form.target_value}
              onChange={(e) => setForm({ ...form, target_value: e.target.value })}
              placeholder="140"
              className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 font-metric text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md uppercase text-on-surface-variant">Unit</span>
            <input
              type="text"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              placeholder="kg"
              className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md uppercase text-on-surface-variant">Start Date</span>
            <input
              type="date"
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              required
              className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 font-metric text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md uppercase text-on-surface-variant">Target Date</span>
            <input
              type="date"
              value={form.target_date}
              onChange={(e) => setForm({ ...form, target_date: e.target.value })}
              className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 font-metric text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md uppercase text-on-surface-variant">Priority (1–5)</span>
            <input
              type="number"
              min={1}
              max={5}
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
              className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 font-metric text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs md:col-span-2">
            <span className="font-label text-label-md uppercase text-on-surface-variant">Description &amp; Milestones</span>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Optional notes or intermediate milestones"
              className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
          </label>

          <div className="lg:col-span-5 flex justify-start pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-gutter-sm px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60 transition-opacity duration-state-change"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>
              <span>{saving ? 'Adding...' : 'Add Goal'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Your Goals List */}
      <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <h2 className="font-headline text-headline-md text-on-surface">Your Goals</h2>

          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded bg-surface-container border border-outline-variant"
            role="tablist"
            aria-label="Filter goals by status"
          >
            {[
              { value: '', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'completed', label: 'Completed' },
              { value: 'paused', label: 'Paused' },
              { value: 'archived', label: 'Archived' },
            ].map((tab) => (
              <button
                key={tab.value || 'all'}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`px-3.5 py-1.5 rounded-sm font-label text-label-md transition-colors ${
                  statusFilter === tab.value
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="font-body text-body-md text-on-surface-variant">Loading goals...</p>
        ) : goals.length === 0 ? (
          <p className="font-body text-body-md text-on-surface-variant">
            No goals found for this filter.
          </p>
        ) : (
          <div className="flex flex-col gap-gutter-sm">
            {goals.map((g) => {
              const pct = calcProgress(g);
              return (
                <div
                  key={g.id}
                  className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-gutter-xs flex-1">
                    <div className="flex items-center gap-gutter-sm flex-wrap">
                      <h3 className="font-title text-title-lg text-on-surface">{g.title}</h3>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-label text-label-md ${statusBadgeClass(g.status)}`}
                      >
                        {g.status.toUpperCase()}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      {g.category.replace('_', ' ')} • Priority {g.priority}
                      {g.current_value != null ? ` • Current: ${g.current_value} ${g.unit || ''}` : ''}
                      {g.target_value != null ? ` • Target: ${g.target_value} ${g.unit || ''}` : ''}
                      {g.target_date ? ` • Due: ${g.target_date}` : ''}
                    </p>
                    {g.description && (
                      <p className="font-body text-body-sm text-on-surface-variant">{g.description}</p>
                    )}
                    {pct != null && (
                      <div className="flex items-center gap-gutter-sm mt-1 max-w-md">
                        <div className="flex-1 h-2 rounded-full bg-surface-container-highest overflow-hidden">
                          <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="font-metric text-label-md text-on-surface tabular-nums">{pct}%</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
                    {g.status !== 'completed' && g.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(g.id, 'completed')}
                        className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90"
                      >
                        Complete
                      </button>
                    )}
                    {g.status === 'active' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(g.id, 'paused')}
                        className="px-3.5 py-2 rounded bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-md hover:border-outline"
                      >
                        Pause
                      </button>
                    )}
                    {g.status === 'paused' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(g.id, 'active')}
                        className="px-3.5 py-2 rounded bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-md hover:border-outline"
                      >
                        Resume
                      </button>
                    )}
                    {g.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={() => handleArchive(g.id)}
                        className="px-3.5 py-2 rounded bg-surface-container-high text-on-surface-variant border border-outline-variant font-label text-label-md hover:text-on-surface hover:border-outline"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
