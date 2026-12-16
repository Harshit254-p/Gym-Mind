import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ConsentBanner from '../components/ConsentBanner';

function TagListEditor({ label, items, onChange, placeholder, emptyText }) {
  const [draft, setDraft] = useState('');

  const addItem = () => {
    const val = draft.trim();
    if (!val) return;
    if (!items.includes(val)) {
      onChange([...items, val]);
    }
    setDraft('');
  };

  const removeItem = (idx) => {
    onChange(items.filter((_, i) => i !== idx));
  };

  return (
    <div className="flex flex-col gap-gutter-sm">
      <label className="font-label text-label-md uppercase text-on-surface-variant">{label}</label>
      <div className="flex items-center gap-gutter-sm">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
        />
        <button
          type="button"
          onClick={addItem}
          className="px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 shrink-0"
        >
          + Add
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-gutter-sm">
        {items.length === 0 ? (
          <span className="font-body text-body-sm text-on-surface-variant">{emptyText}</span>
        ) : (
          items.map((item, idx) => (
            <span
              key={`${item}-${idx}`}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-high border border-outline-variant font-label text-label-md text-on-surface"
            >
              <span>{item}</span>
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => removeItem(idx)}
                className="text-on-surface-variant hover:text-accent-text font-bold"
              >
                ×
              </button>
            </span>
          ))
        )}
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const { user, profile, profileCompleted, updateProfile, refreshProfile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [age, setAge] = useState('');
  const [activityLevel, setActivityLevel] = useState('');
  const [dietaryPreference, setDietaryPreference] = useState('');
  const [units, setUnits] = useState('metric');
  const [fitnessGoals, setFitnessGoals] = useState([]);
  const [healthProblems, setHealthProblems] = useState([]);
  const [injuries, setInjuries] = useState([]);
  const [physicalLimitations, setPhysicalLimitations] = useState([]);
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    if (!profile) return;
    setWeightKg(profile.weight_kg ?? '');
    setHeightCm(profile.height_cm ?? '');
    setAge(profile.age ?? '');
    setActivityLevel(profile.activity_level ?? '');
    setDietaryPreference(profile.dietary_preference ?? '');
    setUnits(profile.units ?? 'metric');
    setFitnessGoals(profile.fitness_goals || []);
    setHealthProblems(profile.health_problems || []);
    setInjuries(profile.injuries || []);
    setPhysicalLimitations(profile.physical_limitations || []);
    setNotes(profile.notes ?? '');
  }, [profile]);

  const bmi = useMemo(() => {
    const w = Number(weightKg);
    const h = Number(heightCm);
    if (!w || !h || h <= 0) return null;
    return (w / ((h / 100) * (h / 100))).toFixed(1);
  }, [weightKg, heightCm]);

  const initials = (user?.full_name || user?.email || 'GM')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!weightKg || Number(weightKg) <= 0) {
      setError('Current weight is required and must be greater than 0.');
      return;
    }
    if (fitnessGoals.length === 0) {
      setError('Please add at least one fitness goal using the + Add button.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        weight_kg: Number(weightKg),
        units,
        fitness_goals: fitnessGoals,
        health_problems: healthProblems,
        injuries,
        physical_limitations: physicalLimitations,
        notes: notes.trim() || null,
      };
      if (heightCm !== '') payload.height_cm = Number(heightCm);
      if (age !== '') payload.age = Number(age);
      if (activityLevel) payload.activity_level = activityLevel;
      if (dietaryPreference.trim()) payload.dietary_preference = dietaryPreference.trim();

      const updated = await updateProfile(payload);
      setSuccess('Profile saved! All Gymmind features and AI personalization are now unlocked.');

      if (updated?.profile_completed && location.state?.from && location.state.from !== '/profile') {
        setTimeout(() => navigate(location.state.from, { replace: true }), 600);
      }
    } catch (err) {
      setError(err.message || 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-page-margin py-8 sm:py-section flex flex-col gap-gutter-md sm:gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <div className="w-14 h-14 rounded-full bg-primary-container text-on-primary-container border border-outline-variant flex items-center justify-center font-headline text-title-lg shrink-0">
            {initials || 'GM'}
          </div>
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
              Your Fitness Profile
            </h1>
            <p className="font-body text-body-md text-on-surface-variant mt-0.5">
              {user?.full_name ? `${user.full_name} (${user.email})` : user?.email} — Personalize your training, nutrition, and AI coaching.
            </p>
          </div>
        </div>

        {profileCompleted && (
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-gutter-sm px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change self-start md:self-auto shrink-0"
          >
            <span>Go to Dashboard</span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">arrow_forward</span>
          </Link>
        )}
      </div>

      {!profileCompleted && (
        <div className="rounded-md bg-primary-container/80 border border-primary/40 px-gutter-lg py-gutter-md">
          <h2 className="font-title text-title-md text-on-primary-container">Profile Completion Required</h2>
          <p className="font-body text-body-sm text-on-primary-container/85 mt-0.5">
            Enter your current weight and at least one fitness goal (plus any health problems, injuries, or limitations) to unlock Dashboard, Goals, Nutrition, AI Chat, and Video Analysis.
          </p>
        </div>
      )}

      <ConsentBanner />

      {error && (
        <div className="rounded-md bg-error-container/70 border border-error/40 px-4 py-3 font-body text-body-sm text-on-error-container">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-md bg-success-container/70 border border-success/40 px-4 py-3 font-body text-body-sm text-on-success-container">
          {success}
        </div>
      )}

      <form onSubmit={handleSave} className="flex flex-col gap-gutter-lg">
        {/* Card 1: Personal & Body Metrics */}
        <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">Personal &amp; Body Metrics</h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                Used to calculate your daily calorie target, workout intensity, and AI coaching context.
              </p>
            </div>
            {bmi && (
              <span className="px-3 py-1 rounded-full bg-surface-container border border-outline-variant font-metric text-label-md text-on-surface-variant tabular-nums self-start sm:self-auto">
                BMI: {bmi}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">Current Weight (kg) *</span>
              <input
                type="number"
                step="0.1"
                min="1"
                max="700"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="e.g. 77.4"
                required
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 font-metric text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">Height (cm)</span>
              <input
                type="number"
                step="0.1"
                min="50"
                max="300"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                placeholder="e.g. 180"
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 font-metric text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">Age</span>
              <input
                type="number"
                min="13"
                max="120"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="e.g. 23"
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 font-metric text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">Activity Level</span>
              <select
                value={activityLevel}
                onChange={(e) => setActivityLevel(e.target.value)}
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              >
                <option value="">Select activity level</option>
                <option value="sedentary">Sedentary</option>
                <option value="light">Light</option>
                <option value="moderate">Moderate</option>
                <option value="active">Active</option>
                <option value="very_active">Very Active</option>
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">Dietary Preference</span>
              <input
                type="text"
                value={dietaryPreference}
                onChange={(e) => setDietaryPreference(e.target.value)}
                placeholder="e.g. Vegetarian, High protein"
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">Preferred Units</span>
              <select
                value={units}
                onChange={(e) => setUnits(e.target.value)}
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              >
                <option value="metric">Metric (kg / cm)</option>
                <option value="imperial">Imperial (lb / in)</option>
              </select>
            </label>
          </div>
        </section>

        {/* Card 2: Fitness Goals, Health Problems & Limitations */}
        <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Fitness Goals, Health Problems &amp; Limitations
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              Type an item and click + Add (or press Enter). Chat AI and Nutrition AI use these details to tailor every answer.
            </p>
          </div>

          <div className="flex flex-col gap-gutter-lg">
            <TagListEditor
              label="Fitness Goals * (Synced with Goals Page)"
              items={fitnessGoals}
              onChange={setFitnessGoals}
              placeholder="e.g. Lose 5 kg, Build upper-body strength"
              emptyText="No fitness goals added yet. Add at least one goal."
            />

            <TagListEditor
              label="Existing Health Problems"
              items={healthProblems}
              onChange={setHealthProblems}
              placeholder="e.g. Asthma, Mild hypertension (leave empty if none)"
              emptyText="No health conditions listed."
            />

            <TagListEditor
              label="Injuries"
              items={injuries}
              onChange={setInjuries}
              placeholder="e.g. Left knee pain, Right shoulder strain"
              emptyText="No injuries reported."
            />

            <TagListEditor
              label="Physical Limitations"
              items={physicalLimitations}
              onChange={setPhysicalLimitations}
              placeholder="e.g. Avoid deep squats, No overhead pressing"
              emptyText="No physical limitations listed."
            />

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">Additional Notes</span>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Schedule, equipment access, or recovery notes"
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60 transition-opacity duration-state-change"
            >
              {saving ? 'Saving Profile...' : profileCompleted ? 'Update Profile' : 'Save & Unlock App'}
            </button>
          </div>
        </section>
      </form>
    </main>
  );
}
