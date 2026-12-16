import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

function computeGoalPct(goal, profile) {
  if (!goal) return null;
  if (goal.status === 'completed') return 100;
  const current = goal.current_value ?? profile?.weight_kg;
  const target = goal.target_value;
  if (current == null || target == null || Number(target) <= 0) return null;
  if (goal.category === 'weight_loss' && Number(current) > Number(target)) {
    return Math.max(5, Math.min(95, Math.round((Number(target) / Number(current)) * 100)));
  }
  return Math.max(5, Math.min(100, Math.round((Number(current) / Number(target)) * 100)));
}

export default function LandingPage() {
  const { user, profile, profileCompleted, hasHealthConsent } = useAuth();
  const [apiOnline, setApiOnline] = useState(true);
  const [activeGoal, setActiveGoal] = useState(null);
  const [plan, setPlan] = useState(null);

  useEffect(() => {
    api.health()
      .then(() => setApiOnline(true))
      .catch(() => setApiOnline(false));
  }, []);

  useEffect(() => {
    if (!user) {
      setActiveGoal(null);
      setPlan(null);
      return;
    }
    api.getGoals('active')
      .then(async (list) => {
        const topGoal = list?.[0] || null;
        setActiveGoal(topGoal);
        if (topGoal?.id) {
          const savedPlan = await api.getGoalPlan(topGoal.id).catch(() => null);
          setPlan(savedPlan);
        } else {
          setPlan(null);
        }
      })
      .catch(() => {
        setActiveGoal(null);
        setPlan(null);
      });
  }, [user]);

  const showOnboarding = Boolean(user && !profileCompleted);

  const hasMetrics = Boolean(profile?.weight_kg && Number(profile.weight_kg) > 0);
  const hasGoal = Boolean((profile?.fitness_goals?.length || 0) > 0 || activeGoal);
  const doneCount = (hasMetrics ? 1 : 0) + (hasGoal ? 1 : 0) + (profileCompleted ? 1 : 0);

  const macros = plan?.macro_targets || {};
  const proteinTarget = macros.protein_g ?? (profile?.weight_kg ? Math.round(Number(profile.weight_kg) * 2) : 155);
  const carbsTarget = macros.carbs_g ?? 320;
  const fatsTarget = macros.fats_g ?? 85;
  const calorieTarget = plan?.daily_calorie_target ?? 2650;
  const goalPct = computeGoalPct(activeGoal, profile);

  return (
    <div className="flex-1 flex flex-col">
      {showOnboarding && (
        <div className="bg-primary-container border-b border-primary/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-page-margin py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-on-primary-container text-title-lg shrink-0" aria-hidden="true">
                person_add
              </span>
              <p className="font-body text-body-sm text-on-primary-container">
                <strong className="font-semibold">Profile not set up yet:</strong> Add your weight, goals, and health notes in 2 minutes to unlock your 30-day workout &amp; diet plan.
              </p>
            </div>
            <Link to="/profile" className="font-label text-label-md text-on-primary-container underline hover:opacity-80 shrink-0">
              Create Profile Now →
            </Link>
          </div>
        </div>
      )}

      <main className="flex-1">
        {/* Section 1: Hero Fold */}
        <section className="relative overflow-hidden border-b border-outline-variant">
          <div className="absolute inset-0">
            <img
              src="/assets/hero-deadlift.jpg"
              alt="Athlete preparing for a barbell deadlift"
              className="w-full h-full object-cover opacity-40"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/85 to-surface/65" />
          </div>

          <div className="relative max-w-7xl mx-auto px-4 sm:px-page-margin py-10 sm:py-section-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg lg:gap-gutter-xl items-center">
            <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
              <div className="flex items-center gap-gutter-sm">
                <span className="w-6 h-0.5 bg-primary inline-block" aria-hidden="true" />
                <span className="font-label text-label-md uppercase tracking-widest text-on-surface-variant">
                  {showOnboarding ? 'Welcome to Gymmind' : 'Your Training. Your Evolution.'}
                </span>
              </div>

              <h1 className="font-display text-display-lg-mobile lg:text-display-lg uppercase text-on-surface text-balance">
                <span>Train Hard.</span>
                <span className="block text-primary">Think Stronger.</span>
              </h1>

              <p className="font-body text-body-lg text-on-surface-variant max-w-prose text-pretty">
                {showOnboarding
                  ? 'Start by setting up your fitness profile. Once we know your body metrics, diet preference, and primary goal, Gymmind builds your personalized 30-day plan automatically.'
                  : 'Bring your fitness journey into focus. Get smarter training support, AI meal macro guidance, and movement form insights — all in one unified workspace.'}
              </p>

              <div className="flex flex-wrap items-center gap-gutter-md">
                {showOnboarding ? (
                  <>
                    <Link
                      to="/profile"
                      className="inline-flex items-center justify-center gap-gutter-sm px-6 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change"
                    >
                      <span>Create Your Profile</span>
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">arrow_forward</span>
                    </Link>
                    <a
                      href="#how-it-works"
                      className="inline-flex items-center justify-center gap-gutter-sm px-6 py-3 rounded bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-lg hover:border-outline transition-colors duration-state-change"
                    >
                      <span>See How It Works</span>
                    </a>
                  </>
                ) : user ? (
                  <>
                    <Link
                      to="/dashboard"
                      className="inline-flex items-center justify-center gap-gutter-sm px-6 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change"
                    >
                      <span>Open Dashboard</span>
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">north_east</span>
                    </Link>
                    <Link
                      to="/chat"
                      className="inline-flex items-center justify-center gap-gutter-sm px-6 py-3 rounded bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-lg hover:border-outline transition-colors duration-state-change"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">forum</span>
                      <span>AI Fitness Chat</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      to="/login?mode=signup"
                      className="inline-flex items-center justify-center gap-gutter-sm px-6 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change"
                    >
                      <span>Get Started</span>
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">north_east</span>
                    </Link>
                    <Link
                      to="/login"
                      className="inline-flex items-center justify-center gap-gutter-sm px-6 py-3 rounded bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-lg hover:border-outline transition-colors duration-state-change"
                    >
                      <span>Log In</span>
                    </Link>
                  </>
                )}
              </div>

              <div className="flex items-center gap-gutter-sm pt-2">
                <span className="w-6 h-0.5 bg-primary/60 inline-block" aria-hidden="true" />
                <span className="font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
                  {showOnboarding ? 'Takes 2 minutes • Personalized to your body' : 'Built for consistency. Made for progress.'}
                </span>
              </div>
            </div>

            {/* Right Panel: Setup Checklist (Onboarding) OR The Gymmind Edge */}
            <div className="lg:col-span-5">
              {showOnboarding ? (
                <aside className="bg-surface-container-low/95 border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-md uppercase tracking-wider text-on-surface-variant">
                      Your Setup Checklist
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high border border-outline-variant font-metric text-label-md text-on-surface-variant tabular-nums">
                      {doneCount} / 3 Done
                    </span>
                  </div>

                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface">Unlock your AI workspace.</h2>
                    <p className="font-body text-body-sm text-on-surface-variant mt-1">
                      Complete these steps to activate your Dashboard and 30-day plans.
                    </p>
                  </div>

                  <div className="flex flex-col gap-gutter-sm">
                    <Link
                      to="/profile"
                      className="bg-surface-container border border-outline-variant rounded-md p-3.5 flex items-center gap-gutter-md hover:border-primary/70 transition-colors"
                    >
                      <div className={`w-9 h-9 rounded flex items-center justify-center font-metric text-label-lg shrink-0 ${hasMetrics ? 'bg-success text-on-success' : 'bg-primary text-on-primary'}`}>
                        {hasMetrics ? '✓' : '1'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-title text-title-md text-on-surface">Add Body Metrics &amp; Diet</h3>
                        <p className="font-body text-body-sm text-on-surface-variant">Weight, height, age &amp; health notes</p>
                      </div>
                      <span className="material-symbols-outlined text-accent-text" aria-hidden="true">arrow_forward</span>
                    </Link>

                    <Link
                      to="/profile"
                      className="bg-surface-container border border-outline-variant rounded-md p-3.5 flex items-center gap-gutter-md hover:border-primary/70 transition-colors"
                    >
                      <div className={`w-9 h-9 rounded flex items-center justify-center font-metric text-label-lg shrink-0 ${hasGoal ? 'bg-success text-on-success' : 'bg-surface-container-high text-on-surface-variant'}`}>
                        {hasGoal ? '✓' : '2'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-title text-title-md text-on-surface">Set Your First Fitness Goal</h3>
                        <p className="font-body text-body-sm text-on-surface-variant">Target lift, muscle gain, or fat loss</p>
                      </div>
                      <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">chevron_right</span>
                    </Link>

                    <div className="bg-surface-container/60 border border-outline-variant rounded-md p-3.5 flex items-center gap-gutter-md">
                      <div className="w-9 h-9 rounded bg-surface-container-high text-on-surface-variant flex items-center justify-center font-metric text-label-lg shrink-0">
                        3
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-title text-title-md text-on-surface-variant">Generate 30-Day Plan</h3>
                        <p className="font-body text-body-sm text-on-surface-variant">Unlocks automatically after Step 1 &amp; 2</p>
                      </div>
                      <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">lock</span>
                    </div>
                  </div>
                </aside>
              ) : (
                <aside className="bg-surface-container-low/95 border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-md uppercase tracking-wider text-on-surface-variant">
                      The Gymmind Edge
                    </span>
                    <span
                      role="status"
                      title={apiOnline ? 'AI Coach & API Online' : 'Backend API Offline'}
                      aria-label={apiOnline ? 'AI Coach online' : 'API Offline'}
                      className={`w-2.5 h-2.5 rounded-full ${apiOnline ? 'bg-success' : 'bg-error'}`}
                    />
                  </div>

                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface text-balance">Make every rep count.</h2>
                    <p className="font-body text-body-sm text-on-surface-variant mt-1 text-pretty">
                      Jump straight into the tool you need for today&apos;s session.
                    </p>
                  </div>

                  <div className="flex flex-col gap-gutter-sm">
                    <Link
                      to="/video-analysis"
                      className="bg-surface-container border border-outline-variant rounded-md p-3.5 flex items-center gap-gutter-md hover:bg-surface-container-high hover:border-outline transition-colors duration-state-change"
                    >
                      <div className="w-10 h-10 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">videocam</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-title text-title-md text-on-surface">Video Analysis</h3>
                        <p className="font-body text-body-sm text-on-surface-variant">Review bar path, depth &amp; posture</p>
                      </div>
                      <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">chevron_right</span>
                    </Link>

                    <Link
                      to="/nutrition"
                      className="bg-surface-container border border-outline-variant rounded-md p-3.5 flex items-center gap-gutter-md hover:bg-surface-container-high hover:border-outline transition-colors duration-state-change"
                    >
                      <div className="w-10 h-10 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">restaurant</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-title text-title-md text-on-surface">Nutrition Guidance</h3>
                        <p className="font-body text-body-sm text-on-surface-variant">Analyze food photos &amp; macros</p>
                      </div>
                      <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">chevron_right</span>
                    </Link>

                    <Link
                      to="/chat"
                      className="bg-surface-container border border-outline-variant rounded-md p-3.5 flex items-center gap-gutter-md hover:bg-surface-container-high hover:border-outline transition-colors duration-state-change"
                    >
                      <div className="w-10 h-10 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">smart_toy</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-title text-title-md text-on-surface">AI Fitness Chat</h3>
                        <p className="font-body text-body-sm text-on-surface-variant">Get coaching tailored to your profile</p>
                      </div>
                      <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">chevron_right</span>
                    </Link>

                    <Link
                      to="/goals"
                      className="bg-surface-container border border-outline-variant rounded-md p-3.5 flex items-center gap-gutter-md hover:bg-surface-container-high hover:border-outline transition-colors duration-state-change"
                    >
                      <div className="w-10 h-10 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">flag</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-title text-title-md text-on-surface">Fitness Goals</h3>
                        <p className="font-body text-body-sm text-on-surface-variant">Set, prioritize &amp; track strength targets</p>
                      </div>
                      <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">chevron_right</span>
                    </Link>
                  </div>
                </aside>
              )}
            </div>
          </div>
        </section>

        {/* Section 2: How Gymmind Works (Clear 4-Step Training Loop) */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-page-margin py-section-lg border-b border-outline-variant">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md mb-10">
            <div>
              <span className="font-label text-label-md uppercase tracking-wider text-accent-text">Simple 4-Step Loop</span>
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface mt-1">
                Everything connected in one rhythm
              </h2>
            </div>
            <p className="font-body text-body-md text-on-surface-variant max-w-md">
              No scattered spreadsheets. Your goals automatically shape your 30-day plan, daily macros, and AI coaching advice.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
            <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md h-full">
              <div className="w-10 h-10 rounded bg-surface-container-high text-accent-text flex items-center justify-center font-metric text-title-md tabular-nums">
                01
              </div>
              <h3 className="font-title text-title-lg text-on-surface">Define Your Target</h3>
              <p className="font-body text-body-sm text-on-surface-variant flex-1">
                Set a concrete lift or body goal—like pushing Bench Press from 80 kg to 120 kg or reaching your target weight.
              </p>
              <Link to="/goals" className="font-label text-label-md text-accent-text hover:underline inline-flex items-center gap-1">
                Manage Goals <span className="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
              </Link>
            </article>

            <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md h-full">
              <div className="w-10 h-10 rounded bg-surface-container-high text-accent-text flex items-center justify-center font-metric text-title-md tabular-nums">
                02
              </div>
              <h3 className="font-title text-title-lg text-on-surface">30-Day Training Plan</h3>
              <p className="font-body text-body-sm text-on-surface-variant flex-1">
                Get a personalized 30-day workout split and macro targets built around your weight, diet, and limitations.
              </p>
              <Link to="/dashboard" className="font-label text-label-md text-accent-text hover:underline inline-flex items-center gap-1">
                View Dashboard <span className="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
              </Link>
            </article>

            <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md h-full">
              <div className="w-10 h-10 rounded bg-surface-container-high text-accent-text flex items-center justify-center font-metric text-title-md tabular-nums">
                03
              </div>
              <h3 className="font-title text-title-lg text-on-surface">Snap Meals &amp; Lifts</h3>
              <p className="font-body text-body-sm text-on-surface-variant flex-1">
                Upload a quick meal photo for instant calorie/protein estimates, or a lift clip for form feedback.
              </p>
              <Link to="/nutrition" className="font-label text-label-md text-accent-text hover:underline inline-flex items-center gap-1">
                Try Food AI <span className="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
              </Link>
            </article>

            <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md h-full">
              <div className="w-10 h-10 rounded bg-surface-container-high text-accent-text flex items-center justify-center font-metric text-title-md tabular-nums">
                04
              </div>
              <h3 className="font-title text-title-lg text-on-surface">Ask Your AI Coach</h3>
              <p className="font-body text-body-sm text-on-surface-variant flex-1">
                Troubleshoot plateaus, swap exercises, or adjust recovery anytime with full context of your stats.
              </p>
              <Link to="/chat" className="font-label text-label-md text-accent-text hover:underline inline-flex items-center gap-1">
                Open AI Chat <span className="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
              </Link>
            </article>
          </div>
        </section>

        {/* Section 3: Visual Feature Showcase (Video Form + Food Photo AI) */}
        <section className="max-w-7xl mx-auto px-4 sm:px-page-margin py-section-lg border-b border-outline-variant flex flex-col gap-section">
          {/* Feature A: Exercise Video Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 relative rounded-lg overflow-hidden border border-outline-variant bg-surface-container-low">
              <video
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                aria-label="Annotated barbell back squat form analysis demo"
                className="w-full h-56 sm:h-80 object-cover"
              >
                <source src="/assets/squat-demo.mp4" type="video/mp4" />
              </video>
              <div className="p-gutter-md bg-surface-container flex flex-wrap items-center justify-between gap-gutter-sm border-t border-outline-variant">
                <div className="flex items-center gap-gutter-sm">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                    Depth: Parallel
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-high text-on-surface font-label text-label-md">
                    Bar Path: Vertical
                  </span>
                </div>
                <span className="font-metric text-label-md text-on-surface-variant tabular-nums">Form Score: 92/100</span>
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col gap-gutter-md">
              <span className="font-label text-label-md uppercase tracking-wider text-accent-text">Biomechanical Form Check</span>
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface text-balance">
                See what your form looks like under load
              </h2>
              <p className="font-body text-body-lg text-on-surface-variant text-pretty">
                Upload a short clip of your squat, bench press, or deadlift. Gymmind AI breaks down bar path stability, joint angles, and tempo so you lift heavier with lower injury risk.
              </p>
              <ul className="flex flex-col gap-gutter-sm text-body-md text-on-surface">
                <li className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-success" aria-hidden="true">check_circle</span>
                  <span>Supports .mp4, .mov, .webm, and .m4v clips</span>
                </li>
                <li className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-success" aria-hidden="true">check_circle</span>
                  <span>Actionable cues tailored to your specific question</span>
                </li>
              </ul>
              <div className="pt-2">
                <Link
                  to="/video-analysis"
                  className="inline-flex items-center gap-gutter-sm px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
                >
                  <span>Analyze a Workout Video</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Feature B: Nutrition & Food Photo AI */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 order-2 lg:order-1 flex flex-col gap-gutter-md">
              <span className="font-label text-label-md uppercase tracking-wider text-accent-text">Instant Meal Analysis</span>
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface text-balance">
                Turn any meal photo into clear macros
              </h2>
              <p className="font-body text-body-lg text-on-surface-variant text-pretty">
                Skip tedious barcode scanning. Snap your plate, add an optional note like &ldquo;Post-workout dinner&rdquo;, and see how it fits your {calorieTarget.toLocaleString()} kcal and {proteinTarget} g protein target.
              </p>
              <div className="grid grid-cols-3 gap-gutter-md pt-1">
                <div className="bg-surface-container-low border border-outline-variant rounded p-3">
                  <span className="font-label text-label-md text-on-surface-variant block">Protein</span>
                  <span className="font-metric text-metric-md text-on-surface tabular-nums">{proteinTarget} g</span>
                </div>
                <div className="bg-surface-container-low border border-outline-variant rounded p-3">
                  <span className="font-label text-label-md text-on-surface-variant block">Carbs</span>
                  <span className="font-metric text-metric-md text-on-surface tabular-nums">{carbsTarget} g</span>
                </div>
                <div className="bg-surface-container-low border border-outline-variant rounded p-3">
                  <span className="font-label text-label-md text-on-surface-variant block">Fats</span>
                  <span className="font-metric text-metric-md text-on-surface tabular-nums">{fatsTarget} g</span>
                </div>
              </div>
              <div className="pt-2">
                <Link
                  to="/nutrition"
                  className="inline-flex items-center gap-gutter-sm px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
                >
                  <span>Analyze a Meal Photo</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 order-1 lg:order-2 relative rounded-lg overflow-hidden border border-outline-variant bg-surface-container-low">
              <img
                src="/assets/power-bowl.jpg"
                alt="High-protein paneer and quinoa bowl"
                className="w-full h-56 sm:h-80 object-cover"
              />
              <div className="p-gutter-md bg-surface-container flex flex-wrap items-center justify-between gap-gutter-sm border-t border-outline-variant">
                <span className="font-title text-title-md text-on-surface">Nourish Bowl</span>
                <span className="font-metric text-label-lg text-accent-text tabular-nums">640 kcal • 44g Protein</span>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Personalized AI Coach & 30-Day Plan Preview */}
        <section className="max-w-7xl mx-auto px-4 sm:px-page-margin py-section-lg border-b border-outline-variant">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md mb-10">
            <div>
              <span className="font-label text-label-md uppercase tracking-wider text-accent-text">Context-Aware Coaching</span>
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface mt-1">
                Coaching that knows your body &amp; diet
              </h2>
            </div>
            <p className="font-body text-body-md text-on-surface-variant max-w-md">
              Every answer adapts to your weight, dietary preference, active goals, and any injury notes—never generic copy-paste advice.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
            <div className="lg:col-span-6 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <span className="font-title text-title-md text-on-surface">AI Fitness Chat Preview</span>
                <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                  {profileCompleted ? 'Profile Synced' : 'Ready to Sync'}
                </span>
              </div>
              <div className="self-end bg-primary-container border border-primary/40 text-on-primary-container rounded-lg px-4 py-2.5 max-w-md">
                <p className="font-body text-body-sm">
                  {activeGoal ? `How should I structure my week for "${activeGoal.title}"?` : 'How do I push my bench press from 80 kg to 120 kg?'}
                </p>
              </div>
              <div className="bg-surface-container border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm flex-1">
                <p className="font-body text-body-sm text-on-surface">
                  {profile?.weight_kg
                    ? `At ${profile.weight_kg} kg${profile.dietary_preference ? ` on a ${profile.dietary_preference} plan` : ''}, train consistently with progressive overload and aim for ${proteinTarget} g protein/day.`
                    : 'Pair structured progressive overload with recovery days and consistent daily protein targets tailored to your body weight.'}
                </p>
                <div className="mt-auto pt-2 flex items-center justify-between border-t border-outline-variant">
                  <span className="font-body text-body-sm text-on-surface-variant">Ask follow-ups anytime</span>
                  <Link to="/chat" className="font-label text-label-md text-accent-text hover:underline">
                    Open AI Chat →
                  </Link>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <span className="font-title text-title-md text-on-surface">30-Day Plan &amp; PDF Report</span>
                <span className="font-metric text-label-md text-accent-text tabular-nums">30-Day Cycle</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm flex-1">
                <div className="bg-surface-container border border-outline-variant rounded p-3.5 flex flex-col gap-1">
                  <span className="font-label text-label-md text-accent-text uppercase">Workout Split</span>
                  <span className="font-title text-title-md text-on-surface">
                    {plan?.workout_days?.[0]?.title || '30-Day Structured Plan'}
                  </span>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Exercises, sets, reps, rest periods &amp; recovery days.
                  </p>
                </div>
                <div className="bg-surface-container border border-outline-variant rounded p-3.5 flex flex-col gap-1">
                  <span className="font-label text-label-md text-accent-text uppercase">Exportable Summary</span>
                  <span className="font-title text-title-md text-on-surface">30-Day PDF Report</span>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Download your workouts, macros &amp; precautions.
                  </p>
                </div>
              </div>
              <div className="pt-2 flex items-center justify-between border-t border-outline-variant">
                <span className="font-body text-body-sm text-on-surface-variant">Saved per active goal in MongoDB</span>
                <Link to="/dashboard" className="font-label text-label-md text-accent-text hover:underline">
                  View 30-Day Plan →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Common Questions & Health-Data Privacy */}
        <section className="max-w-7xl mx-auto px-4 sm:px-page-margin py-section-lg border-b border-outline-variant">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md mb-10">
            <div>
              <span className="font-label text-label-md uppercase tracking-wider text-accent-text">Clear Answers</span>
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface mt-1">
                Frequently asked questions
              </h2>
            </div>
            <div className="inline-flex items-center gap-gutter-sm px-3.5 py-2 rounded-full bg-success-container border border-success/30">
              <span className="material-symbols-outlined text-success text-title-md" aria-hidden="true">verified_user</span>
              <span className="font-label text-label-md text-on-success-container">
                {hasHealthConsent ? 'Health-Data Consent Active' : 'You control Health-Data Consent anytime'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-on-surface">How accurate is Food Photo AI?</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                It identifies ingredients and portion sizes from a single photo. Adding a short note like &ldquo;150g paneer&rdquo; makes calorie and protein estimates even tighter.
              </p>
            </article>

            <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-on-surface">What camera angle works best for Video Analysis?</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Record 3–5 reps from a 45° side angle in steady lighting so bar path, hip depth, and knee alignment stay visible throughout the set.
              </p>
            </article>

            <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-on-surface">What happens if I update my weight or goal?</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Your Dashboard calorie target, 30-day workout split, and AI Coach context update automatically—or click Regenerate Plan anytime.
              </p>
            </article>

            <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-on-surface">Can I withdraw health-data consent later?</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Yes. Every Dashboard, Nutrition, Video Analysis, and Profile page includes a one-click Withdraw Consent button that pauses AI health processing.
              </p>
            </article>
          </div>
        </section>

        {/* Section 6: Live Athlete Snapshot & Bottom CTA */}
        <section id="athlete-snapshot" className="max-w-7xl mx-auto px-4 sm:px-page-margin py-section-lg">
          <div className="bg-surface-container-low border border-outline-variant rounded-xl p-5 sm:p-gutter-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-gutter-lg lg:gap-gutter-xl">
            <div className="flex flex-col gap-gutter-sm">
              {user && profileCompleted ? (
                <>
                  <div className="flex items-center gap-gutter-sm flex-wrap">
                    <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                      Active Cycle
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {user.full_name} • {profile?.weight_kg} kg
                      {profile?.dietary_preference ? ` • ${profile.dietary_preference}` : ''}
                    </span>
                  </div>
                  <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
                    {activeGoal
                      ? `${activeGoal.title}${activeGoal.target_value != null ? `: ${activeGoal.current_value ?? profile?.weight_kg ?? '—'} ${activeGoal.unit || ''} → ${activeGoal.target_value} ${activeGoal.unit || ''}` : ''}${goalPct != null ? ` (${goalPct}%)` : ''}`
                      : profile?.fitness_goals?.[0] || 'Your 30-day plan is ready'}
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant max-w-xl">
                    Your 30-day strength &amp; nutrition plan is ready. Review today&apos;s session or ask your AI coach for warm-up weights.
                  </p>
                </>
              ) : (
                <>
                  <span className="font-label text-label-md uppercase tracking-wider text-accent-text">
                    Ready to Start?
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
                    {user ? 'Set up your profile in 2 minutes' : 'Create your free Gymmind account'}
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant max-w-xl">
                    Enter your weight, dietary preference, and fitness goals to unlock your personalized Dashboard and 30-day plan.
                  </p>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-gutter-md shrink-0">
              {user && profileCompleted ? (
                <>
                  <Link
                    to="/dashboard"
                    className="px-6 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
                  >
                    Go to Dashboard
                  </Link>
                  <Link
                    to="/goals"
                    className="px-6 py-3 rounded bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-lg hover:border-outline"
                  >
                    Review Goals
                  </Link>
                </>
              ) : (
                <Link
                  to={user ? '/profile' : '/login?mode=signup'}
                  className="px-6 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90"
                >
                  {user ? 'Create Your Profile →' : 'Get Started Free →'}
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Shared Footer */}
      <footer className="border-t border-outline-variant bg-surface-dim">
        <div className="max-w-7xl mx-auto px-4 sm:px-page-margin py-6 flex flex-wrap items-center justify-between gap-gutter-md">
          <span className="font-body text-body-sm text-on-surface-variant">
            Gymmind AI Training Platform • Built for consistency.
          </span>
          <div className="flex items-center gap-gutter-lg">
            <Link to="/dashboard" className="font-body text-body-sm text-on-surface-variant hover:text-on-surface">Dashboard</Link>
            <Link to="/goals" className="font-body text-body-sm text-on-surface-variant hover:text-on-surface">Goals</Link>
            <Link to="/nutrition" className="font-body text-body-sm text-on-surface-variant hover:text-on-surface">Nutrition</Link>
            <Link to="/video-analysis" className="font-body text-body-sm text-on-surface-variant hover:text-on-surface">Video Analysis</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
