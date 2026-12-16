import { useState } from 'react';
import { api, pollJob } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ConsentBanner from '../components/ConsentBanner';

const QUICK_TAGS = ['Post-workout dinner', 'High-protein lunch', 'Pre-workout snack'];

export default function NutritionPage() {
  const { hasHealthConsent, profile } = useAuth();
  const [error, setError] = useState('');

  const [foodFile, setFoodFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [foodContext, setFoodContext] = useState('');
  const [aiStatus, setAiStatus] = useState('');
  const [aiResult, setAiResult] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setFoodFile(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(file ? URL.createObjectURL(file) : '');
  };

  const handleAnalyzeImage = async (e) => {
    e.preventDefault();
    setError('');
    if (!hasHealthConsent) {
      setError('Please click "Grant Health Consent" above before analyzing food images.');
      return;
    }
    if (!foodFile) {
      setError('Please select a meal photo first.');
      return;
    }
    setAiResult(null);
    setAiBusy(true);
    setAiStatus('Uploading meal image...');
    try {
      const queued = await api.uploadFoodImage(foodFile, { note: foodContext.trim() });
      const job = await pollJob(queued.job_id, (j) => {
        setAiStatus(`Analysis status: ${j.status}...`);
      });
      if (job.status === 'failed') {
        setAiStatus('');
        setError(job.error || 'Food image analysis failed.');
      } else {
        setAiStatus('Analysis complete.');
        setAiResult(job.result);
      }
    } catch (err) {
      setAiStatus('');
      setError(err.message);
    } finally {
      setAiBusy(false);
    }
  };

  const resultText =
    typeof aiResult === 'string'
      ? aiResult
      : aiResult?.text || (aiResult ? JSON.stringify(aiResult, null, 2) : '');

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-page-margin py-8 sm:py-section flex flex-col gap-gutter-md sm:gap-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Nutrition &amp; Food Photo AI
        </h1>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          Upload a meal photo for personalized AI calorie, macro, and nutrition feedback
          {profile?.dietary_preference ? ` (${profile.dietary_preference})` : ''}.
        </p>
      </div>

      <ConsentBanner />

      {error && (
        <div className="rounded-md bg-error-container/70 border border-error/40 px-4 py-3 font-body text-body-sm text-on-error-container">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left: AI Food Image Analysis Form */}
        <section className="lg:col-span-7 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">AI Food Image Analysis</h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              {profile?.weight_kg ? `Profile Weight: ${profile.weight_kg} kg` : 'Tailored to your profile'}
              {profile?.fitness_goals?.length ? ` • Goal: ${profile.fitness_goals[0]}` : ''}
            </p>
          </div>

          <form onSubmit={handleAnalyzeImage} className="flex flex-col gap-gutter-lg">
            <label className="flex flex-col gap-gutter-xs cursor-pointer">
              <span className="font-label text-label-md uppercase text-on-surface-variant">
                Meal Photo (.JPG, .JPEG, .PNG, .WEBP)
              </span>
              <div className="border-2 border-dashed border-outline-variant hover:border-primary/70 rounded-lg bg-surface-container p-6 sm:p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-sm transition-colors duration-state-change">
                <div className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">add_a_photo</span>
                </div>
                <span className="font-title text-title-md text-on-surface">
                  {foodFile ? foodFile.name : 'Drop your meal photo here, or click to browse'}
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Top-down angle in good lighting gives the most accurate portion estimate
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </div>
            </label>

            <div className="flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md uppercase text-on-surface-variant">Context Note</span>
                <input
                  type="text"
                  value={foodContext}
                  onChange={(e) => setFoodContext(e.target.value)}
                  placeholder="e.g. Post-workout dinner, 150g paneer + 1 cup rice"
                  className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <span className="font-label text-label-md text-on-surface-variant">Quick tags:</span>
                {QUICK_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setFoodContext(tag)}
                    className="px-3 py-1 rounded-full bg-surface-container border border-outline-variant font-label text-label-md text-on-surface-variant hover:text-on-surface hover:border-outline transition-colors"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-gutter-md flex-wrap">
              <button
                type="submit"
                disabled={aiBusy}
                className="inline-flex items-center gap-gutter-sm px-6 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60 transition-opacity duration-state-change"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">auto_awesome</span>
                <span>{aiBusy ? 'Analyzing...' : 'Analyze Food Image'}</span>
              </button>
              {aiStatus && <span className="font-body text-body-sm text-on-surface-variant">{aiStatus}</span>}
            </div>
          </form>
        </section>

        {/* Right: AI Output / Uploaded Meal Preview */}
        <aside className="lg:col-span-5 bg-surface-container-low border border-outline-variant rounded-lg overflow-hidden flex flex-col">
          <div className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between">
            <span className="font-label text-label-md uppercase text-on-surface-variant">
              {resultText ? 'AI Meal Analysis' : 'Meal Preview'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-md">
              Profile Synced
            </span>
          </div>

          {previewUrl && (
            <img src={previewUrl} alt="Uploaded meal preview" className="w-full h-52 object-cover border-b border-outline-variant" />
          )}

          <div className="p-gutter-lg flex flex-col gap-gutter-md">
            {resultText ? (
              <div className="bg-surface-container border border-outline-variant rounded p-4 font-body text-body-sm text-on-surface whitespace-pre-wrap leading-relaxed max-h-[420px] overflow-y-auto dark-scroll">
                {resultText}
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                <h3 className="font-title text-title-lg text-on-surface">Personalized Macro Breakdown</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Upload any meal photo on the left and click <strong>Analyze Food Image</strong>. Gymmind AI estimates calories, protein, carbs, and fats while factoring in your weight, dietary preference, health conditions, and active goals.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
