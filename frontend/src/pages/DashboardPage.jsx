import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ConsentBanner from '../components/ConsentBanner';
import { downloadFitnessReportPdf } from '../utils/pdfReport';

function computeGoalProgress(goal, profile) {
  if (!goal) return 0;
  if (goal.status === 'completed') return 100;
  const current = goal.current_value ?? profile?.weight_kg;
  const target = goal.target_value;
  if (current == null || target == null || Number(target) <= 0) return 15;
  const ratio = Number(current) / Number(target);
  if (goal.category === 'weight_loss' && Number(current) > Number(target)) {
    return Math.max(5, Math.min(95, Math.round((Number(target) / Number(current)) * 100)));
  }
  return Math.max(5, Math.min(100, Math.round(ratio * 100)));
}

export default function DashboardPage() {
  const { user, profile, refreshProfile } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [activeGoals, setActiveGoals] = useState([]);
  const [selectedGoalId, setSelectedGoalId] = useState('');
  const [plan, setPlan] = useState(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planTab, setPlanTab] = useState('workout');
  const [selectedDay, setSelectedDay] = useState(1);
  const [viewAllDays, setViewAllDays] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const selectedGoal = useMemo(
    () => activeGoals.find((g) => g.id === selectedGoalId) || activeGoals[0] || null,
    [activeGoals, selectedGoalId]
  );

  const loadPlanForGoal = useCallback(async (goal, forceRegenerate = false) => {
    if (!goal?.id) {
      setPlan(null);
      return;
    }
    setPlanLoading(true);
    setError('');
    try {
      let saved = forceRegenerate ? null : await api.getGoalPlan(goal.id);
      if (!saved) {
        saved = await api.generateGoalPlan(goal.id);
      }
      setPlan(saved);
    } catch (err) {
      setError(err.message || 'Failed to load or generate 30-day plan.');
    } finally {
      setPlanLoading(false);
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dash, goals] = await Promise.all([
        api.getDashboard(),
        api.getGoals('active'),
      ]);
      setDashboard(dash);
      setActiveGoals(goals);
      if (goals.length > 0) {
        const nextGoal = goals.find((g) => g.id === selectedGoalId) || goals[0];
        setSelectedGoalId(nextGoal.id);
        await loadPlanForGoal(nextGoal, false);
      } else {
        setPlan(null);
      }
    } catch (err) {
      setError(err.message || 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [loadPlanForGoal, selectedGoalId]);

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleSelectGoal = async (goalId) => {
    setSelectedGoalId(goalId);
    const found = activeGoals.find((g) => g.id === goalId);
    if (found) {
      setSelectedDay(1);
      await loadPlanForGoal(found, false);
    }
  };

  const handleMarkCompleted = async () => {
    if (!selectedGoal) return;
    setError('');
    try {
      await api.patchGoal(selectedGoal.id, { status: 'completed' });
      await refreshProfile();
      await loadDashboard();
    } catch (err) {
      setError(err.message || 'Could not update goal status.');
    }
  };

  const handleQuickCreateFromProfile = async () => {
    const title = profile?.fitness_goals?.[0] || 'Improve overall fitness';
    setError('');
    try {
      await api.createGoal({
        category: 'custom',
        title,
        current_value: profile?.weight_kg ?? null,
        unit: 'kg',
        start_date: new Date().toISOString().slice(0, 10),
        priority: 1,
      });
      await refreshProfile();
      await loadDashboard();
    } catch (err) {
      setError(err.message || 'Could not create active goal.');
    }
  };

  const progressPct = computeGoalProgress(selectedGoal, profile);
  const workoutDays = plan?.workout_days || [];
  const dietDays = plan?.diet_days || [];
  const currentWorkoutDay = workoutDays.find((d) => d.day === selectedDay) || workoutDays[0];
  const currentDietDay = dietDays.find((d) => d.day === selectedDay) || dietDays[0];

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-page-margin py-8 sm:py-section flex flex-col gap-gutter-md sm:gap-gutter-lg">
      {/* Page Title & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Welcome back, {user?.full_name || 'Athlete'}
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            Your active fitness goal, personalized 30-day workout &amp; diet plans, and progress report.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          {selectedGoal && plan && (
            <button
              type="button"
              onClick={() => downloadFitnessReportPdf({ user, profile, goal: selectedGoal, plan })}
              className="inline-flex items-center gap-gutter-sm px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">picture_as_pdf</span>
              <span>Download 30-Day PDF Report</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-gutter-sm px-4 py-2.5 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-lg hover:border-outline transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">refresh</span>
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <ConsentBanner onChanged={loadDashboard} />

      {error && (
        <div className="rounded-md bg-error-container/70 border border-error/40 px-4 py-3 font-body text-body-sm text-on-error-container">
          {error}
        </div>
      )}

      {/* Top 4 KPI Cards */}
      <section aria-label="Key fitness metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
        <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
          <span className="font-label text-label-md uppercase text-on-surface-variant">Active Goals</span>
          <span className="font-metric text-metric-lg text-on-surface tabular-nums">
            {loading ? '...' : dashboard?.active_goals ?? activeGoals.length}
          </span>
          <span className="font-body text-body-sm text-on-surface-variant truncate">
            {selectedGoal ? `Priority ${selectedGoal.priority}: ${selectedGoal.title}` : 'No active goal'}
          </span>
        </article>

        <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
          <span className="font-label text-label-md uppercase text-on-surface-variant">Current Weight</span>
          <span className="font-metric text-metric-lg text-on-surface tabular-nums">
            {profile?.weight_kg != null ? `${profile.weight_kg} kg` : '—'}
          </span>
          <span className="font-body text-body-sm text-on-surface-variant">Updated from profile</span>
        </article>

        <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
          <span className="font-label text-label-md uppercase text-on-surface-variant">Daily Calorie Target</span>
          <span className="font-metric text-metric-lg text-on-surface tabular-nums">
            {plan?.daily_calorie_target ? `${plan.daily_calorie_target} kcal` : '—'}
          </span>
          <span className="font-body text-body-sm text-on-surface-variant truncate">
            {profile?.dietary_preference || 'Balanced nutrition'}
          </span>
        </article>

        <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-sm h-full">
          <span className="font-label text-label-md uppercase text-on-surface-variant">Nutrition Logs (30D)</span>
          <div className="flex items-center justify-between gap-2">
            <span className="font-metric text-metric-lg text-on-surface tabular-nums">
              {loading ? '...' : dashboard?.nutrition_logs_last_30_days ?? 0}
            </span>
            <Link to="/nutrition" className="font-label text-label-md text-accent-text hover:underline">
              Analyze meal
            </Link>
          </div>
          <span className="font-body text-body-sm text-on-surface-variant">Snap a meal photo to analyze</span>
        </article>
      </section>

      {/* Current Active Goal */}
      <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
          <div>
            <div className="flex items-center gap-gutter-sm flex-wrap">
              <h2 className="font-headline text-headline-md text-on-surface">Current Active Goal</h2>
              {selectedGoal && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container border border-success/30 font-label text-label-md">
                  <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
                  <span>{selectedGoal.status.toUpperCase()}</span>
                </span>
              )}
              {activeGoals.length > 1 && (
                <select
                  value={selectedGoal?.id || ''}
                  onChange={(e) => handleSelectGoal(e.target.value)}
                  className="rounded bg-surface-container border border-outline-variant px-3 py-1.5 text-body-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  {activeGoals.map((g) => (
                    <option key={g.id} value={g.id}>{g.title}</option>
                  ))}
                </select>
              )}
            </div>
            {selectedGoal && (
              <>
                <p className="font-title text-title-md text-on-surface mt-2">{selectedGoal.title}</p>
                <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  Category: {selectedGoal.category.replace('_', ' ')} • Priority: {selectedGoal.priority}
                  {selectedGoal.target_date ? ` • Target Date: ${selectedGoal.target_date}` : ''}
                </p>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <Link
              to="/goals"
              className="px-3.5 py-2 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:border-outline"
            >
              Manage Goals
            </Link>
            {selectedGoal && (
              <>
                <button
                  type="button"
                  onClick={handleMarkCompleted}
                  className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90"
                >
                  Mark Goal Completed
                </button>
                <button
                  type="button"
                  disabled={planLoading}
                  onClick={() => loadPlanForGoal(selectedGoal, true)}
                  className="px-3.5 py-2 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:border-outline disabled:opacity-60"
                >
                  {planLoading ? 'Generating...' : 'Regenerate Plan'}
                </button>
              </>
            )}
          </div>
        </div>

        {loading ? (
          <p className="font-body text-body-md text-on-surface-variant">Loading your active goal...</p>
        ) : !selectedGoal ? (
          <div className="flex flex-col gap-gutter-md">
            <p className="font-body text-body-md text-on-surface-variant">
              You don&apos;t have an active goal record yet. Create one to generate your personalized 30-day workout and diet plan.
            </p>
            <div className="flex flex-wrap gap-gutter-sm">
              {profile?.fitness_goals?.length > 0 && (
                <button
                  type="button"
                  onClick={handleQuickCreateFromProfile}
                  className="px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90"
                >
                  Activate Goal: &ldquo;{profile.fitness_goals[0]}&rdquo;
                </button>
              )}
              <Link
                to="/goals"
                className="px-4 py-2.5 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:border-outline"
              >
                Create New Goal
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
            <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md">
              <span className="font-label text-label-md uppercase text-on-surface-variant block">
                Current Weight / Value
              </span>
              <span className="font-metric text-metric-md text-on-surface tabular-nums mt-1 block">
                {selectedGoal.current_value != null
                  ? `${selectedGoal.current_value} ${selectedGoal.unit || ''}`
                  : profile?.weight_kg != null
                  ? `${profile.weight_kg} kg`
                  : '—'}
              </span>
            </div>
            <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md">
              <span className="font-label text-label-md uppercase text-on-surface-variant block">
                Target Weight / Value
              </span>
              <span className="font-metric text-metric-md text-on-surface tabular-nums mt-1 block">
                {selectedGoal.target_value != null
                  ? `${selectedGoal.target_value} ${selectedGoal.unit || ''}`
                  : 'Not set'}
              </span>
            </div>
            <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md uppercase text-on-surface-variant">Progress</span>
                <span className="font-metric text-title-md text-accent-text tabular-nums">{progressPct}%</span>
              </div>
              <div
                className="w-full h-2.5 rounded-full bg-surface-container-highest overflow-hidden mt-2"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Personalized 30-Day Plan */}
      {selectedGoal && (
        <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg">
          {planLoading ? (
            <div className="py-12 text-center">
              <p className="font-title text-title-md text-on-surface">
                Generating your personalized 30-day workout &amp; diet plan...
              </p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                Tailoring exercises, sets, reps, meals, and safety precautions to your profile and active goal.
              </p>
            </div>
          ) : plan ? (
            <>
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
                <div>
                  <h2 className="font-headline text-headline-md text-on-surface">Personalized 30-Day Plan</h2>
                  <p className="font-body text-body-sm text-on-surface-variant mt-1 max-w-2xl">
                    {plan.summary}
                  </p>
                </div>

                <div role="tablist" aria-label="30-Day Plan Views" className="inline-flex items-center gap-1 p-1 rounded bg-surface-container border border-outline-variant self-start lg:self-auto">
                  <button
                    role="tab"
                    type="button"
                    aria-selected={planTab === 'workout'}
                    onClick={() => setPlanTab('workout')}
                    className={`px-4 py-2 rounded-sm font-label text-label-lg transition-colors duration-state-change ${
                      planTab === 'workout'
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    30-Day Workout Plan
                  </button>
                  <button
                    role="tab"
                    type="button"
                    aria-selected={planTab === 'diet'}
                    onClick={() => setPlanTab('diet')}
                    className={`px-4 py-2 rounded-sm font-label text-label-lg transition-colors duration-state-change ${
                      planTab === 'diet'
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    30-Day Diet Plan
                  </button>
                </div>
              </div>

              {/* Macro Targets Row */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md">
                  <span className="font-label text-label-md uppercase text-on-surface-variant block">Protein Target</span>
                  <span className="font-metric text-metric-md text-on-surface tabular-nums mt-1 block">
                    {plan.macro_targets?.protein_g ?? '—'} g/day
                  </span>
                </div>
                <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md">
                  <span className="font-label text-label-md uppercase text-on-surface-variant block">Carbs Target</span>
                  <span className="font-metric text-metric-md text-on-surface tabular-nums mt-1 block">
                    {plan.macro_targets?.carbs_g ?? '—'} g/day
                  </span>
                </div>
                <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md">
                  <span className="font-label text-label-md uppercase text-on-surface-variant block">Fats Target</span>
                  <span className="font-metric text-metric-md text-on-surface tabular-nums mt-1 block">
                    {plan.macro_targets?.fats_g ?? '—'} g/day
                  </span>
                </div>
              </div>

              {/* Recommendations & Precautions */}
              {(plan.recommendations?.length > 0 || plan.precautions?.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  {plan.recommendations?.length > 0 && (
                    <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md">
                      <span className="font-label text-label-md uppercase text-accent-text block mb-2">
                        Key Recommendations
                      </span>
                      <ul className="list-disc pl-5 flex flex-col gap-1 font-body text-body-sm text-on-surface-variant">
                        {plan.recommendations.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    </div>
                  )}
                  {plan.precautions?.length > 0 && (
                    <div className="bg-surface-container border border-primary/40 rounded-md p-gutter-md">
                      <span className="font-label text-label-md uppercase text-accent-text block mb-2">
                        Safety Precautions (Profile-Based)
                      </span>
                      <ul className="list-disc pl-5 flex flex-col gap-1 font-body text-body-sm text-on-surface-variant">
                        {plan.precautions.map((p, i) => <li key={i}>{p}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Day Selector & Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="font-title text-title-md text-on-surface">
                  {viewAllDays ? 'All 30 Days' : `Day ${selectedDay} of 30`}
                </span>
                <button
                  type="button"
                  onClick={() => setViewAllDays((v) => !v)}
                  className="px-3.5 py-2 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:border-outline"
                >
                  {viewAllDays ? 'Switch to Single-Day View' : 'View All 30 Days'}
                </button>
              </div>

              {!viewAllDays && (
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                  {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => {
                    const wDay = workoutDays.find((x) => x.day === d);
                    const isSelected = selectedDay === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSelectedDay(d)}
                        title={wDay?.is_rest_day ? `Day ${d}: Recovery` : `Day ${d}`}
                        className={`py-2 rounded-sm font-metric text-label-md border transition-colors ${
                          isSelected
                            ? 'bg-primary text-on-primary border-primary'
                            : wDay?.is_rest_day
                            ? 'bg-success-container/40 text-on-success-container border-success/30 hover:border-success'
                            : 'bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface'
                        }`}
                      >
                        D{d}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Workout / Diet Content */}
              {planTab === 'workout' ? (
                viewAllDays ? (
                  <div className="overflow-x-auto dark-scroll">
                    <table className="w-full text-left border-collapse text-body-sm">
                      <thead>
                        <tr className="border-b border-outline-variant bg-surface-container text-on-surface-variant font-label text-label-md uppercase">
                          <th className="p-3">Day</th>
                          <th className="p-3">Session</th>
                          <th className="p-3">Focus</th>
                          <th className="p-3">Duration</th>
                          <th className="p-3">Exercises</th>
                        </tr>
                      </thead>
                      <tbody>
                        {workoutDays.map((d) => (
                          <tr key={d.day} className="border-b border-outline-variant/60">
                            <td className="p-3 font-metric text-on-surface">Day {d.day}</td>
                            <td className="p-3 text-on-surface font-medium">
                              {d.title}{' '}
                              {d.is_rest_day && (
                                <span className="ml-1 px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-label-sm">
                                  Recovery
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-on-surface-variant">{d.focus}</td>
                            <td className="p-3 font-metric text-on-surface-variant">{d.duration_minutes ? `${d.duration_minutes} min` : '—'}</td>
                            <td className="p-3 text-on-surface-variant">
                              {(d.exercises || []).map((ex, idx) => (
                                <div key={idx} className="mb-1">
                                  <strong className="text-on-surface">{ex.name}</strong>: {ex.sets} × {ex.reps} (Rest {ex.rest_seconds}s)
                                  {ex.notes ? ` — ${ex.notes}` : ''}
                                </div>
                              ))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : currentWorkoutDay ? (
                  <div className="flex flex-col gap-gutter-md">
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <h3 className="font-title text-title-lg text-on-surface">
                        Day {currentWorkoutDay.day}: {currentWorkoutDay.title}
                      </h3>
                      {currentWorkoutDay.is_rest_day && (
                        <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                          Recovery Day
                        </span>
                      )}
                      <span className="font-body text-body-sm text-on-surface-variant">
                        {currentWorkoutDay.focus} • {currentWorkoutDay.duration_minutes || 30} min
                      </span>
                    </div>

                    <div className="block sm:hidden flex flex-col gap-2">
                      {(currentWorkoutDay.exercises || []).map((ex, idx) => (
                        <div key={idx} className="bg-surface-container border border-outline-variant rounded-md p-3 flex flex-col gap-1">
                          <strong className="font-title text-title-md text-on-surface">{ex.name}</strong>
                          <div className="font-metric text-label-md text-accent-text">
                            {ex.sets} sets × {ex.reps} {ex.rest_seconds ? `• Rest ${ex.rest_seconds}s` : ''}
                          </div>
                          {ex.notes && <div className="font-body text-body-sm text-on-surface-variant">{ex.notes}</div>}
                        </div>
                      ))}
                    </div>

                    <div className="hidden sm:block overflow-x-auto dark-scroll">
                      <table className="w-full text-left border-collapse text-body-sm">
                        <thead>
                          <tr className="border-b border-outline-variant bg-surface-container text-on-surface-variant font-label text-label-md uppercase">
                            <th className="p-3">Exercise</th>
                            <th className="p-3">Sets</th>
                            <th className="p-3">Reps / Duration</th>
                            <th className="p-3">Rest</th>
                            <th className="p-3">Coaching Notes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(currentWorkoutDay.exercises || []).map((ex, idx) => (
                            <tr key={idx} className="border-b border-outline-variant/60">
                              <td className="p-3 font-semibold text-on-surface">{ex.name}</td>
                              <td className="p-3 font-metric text-on-surface">{ex.sets}</td>
                              <td className="p-3 font-metric text-on-surface">{ex.reps}</td>
                              <td className="p-3 font-metric text-on-surface-variant">{ex.rest_seconds ? `${ex.rest_seconds}s` : '—'}</td>
                              <td className="p-3 text-on-surface-variant">{ex.notes || 'Controlled form'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null
              ) : viewAllDays ? (
                <div className="overflow-x-auto dark-scroll">
                  <table className="w-full text-left border-collapse text-body-sm">
                    <thead>
                      <tr className="border-b border-outline-variant bg-surface-container text-on-surface-variant font-label text-label-md uppercase">
                        <th className="p-3">Day</th>
                        <th className="p-3">Daily Totals</th>
                        <th className="p-3">Meals, Quantities &amp; Macros</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dietDays.map((d) => (
                        <tr key={d.day} className="border-b border-outline-variant/60">
                          <td className="p-3 font-metric text-on-surface">Day {d.day}</td>
                          <td className="p-3">
                            <div className="font-metric text-on-surface font-semibold">{d.total_calories} kcal</div>
                            <div className="font-metric text-label-sm text-on-surface-variant">
                              P:{d.protein_g}g • C:{d.carbs_g}g • F:{d.fats_g}g
                            </div>
                          </td>
                          <td className="p-3 text-on-surface-variant">
                            {(d.meals || []).map((m, idx) => (
                              <div key={idx} className="mb-1">
                                <strong className="text-on-surface">{m.meal_type}:</strong> {m.food_items} ({m.quantity}) — {m.calories} kcal [P:{m.protein_g}g C:{m.carbs_g}g F:{m.fats_g}g]
                              </div>
                            ))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : currentDietDay ? (
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <h3 className="font-title text-title-lg text-on-surface">Day {currentDietDay.day} Meal Plan</h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-metric text-label-md">
                      {currentDietDay.total_calories} kcal
                    </span>
                    <span className="font-metric text-body-sm text-on-surface-variant">
                      P: {currentDietDay.protein_g}g • C: {currentDietDay.carbs_g}g • F: {currentDietDay.fats_g}g
                    </span>
                  </div>

                  <div className="block sm:hidden flex flex-col gap-2">
                    {(currentDietDay.meals || []).map((m, idx) => (
                      <div key={idx} className="bg-surface-container border border-outline-variant rounded-md p-3 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="font-title text-title-md text-on-surface">{m.meal_type}</strong>
                          <span className="font-metric text-label-md text-accent-text">{m.calories} kcal</span>
                        </div>
                        <div className="font-body text-body-sm text-on-surface">{m.food_items} ({m.quantity})</div>
                        <div className="font-metric text-label-sm text-on-surface-variant">
                          P: {m.protein_g}g • C: {m.carbs_g}g • F: {m.fats_g}g
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden sm:block overflow-x-auto dark-scroll">
                    <table className="w-full text-left border-collapse text-body-sm">
                      <thead>
                        <tr className="border-b border-outline-variant bg-surface-container text-on-surface-variant font-label text-label-md uppercase">
                          <th className="p-3">Meal</th>
                          <th className="p-3">Food Items</th>
                          <th className="p-3">Quantity</th>
                          <th className="p-3">Calories</th>
                          <th className="p-3">Macros (P / C / F)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(currentDietDay.meals || []).map((m, idx) => (
                          <tr key={idx} className="border-b border-outline-variant/60">
                            <td className="p-3 font-semibold text-on-surface">{m.meal_type}</td>
                            <td className="p-3 text-on-surface">{m.food_items}</td>
                            <td className="p-3 text-on-surface-variant">{m.quantity}</td>
                            <td className="p-3 font-metric text-on-surface">{m.calories} kcal</td>
                            <td className="p-3 font-metric text-on-surface-variant">
                              {m.protein_g}g / {m.carbs_g}g / {m.fats_g}g
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </section>
      )}
    </main>
  );
}
