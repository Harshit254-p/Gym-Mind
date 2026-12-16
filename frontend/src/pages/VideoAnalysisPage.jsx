import { useEffect, useMemo, useState } from 'react';
import { api, pollJob } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ConsentBanner from '../components/ConsentBanner';
import { downloadVideoAnalysisPdf } from '../utils/videoPdfReport';

const PROCESSING_STAGES = [
  'Video upload and validation',
  'Extracting video frames',
  'Detecting body landmarks',
  'Calculating joint angles',
  'Analyzing movement phases',
  'Detecting repetitions',
  'Preparing MediaPipe analysis data',
  'Sending data to Groq',
  'Generating AI exercise feedback',
  'Generating the final report',
];

export default function VideoAnalysisPage() {
  const { user, hasHealthConsent } = useAuth();

  // Exercise catalog & mandatory selection
  const [categories, setCategories] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState('');
  const [manualExercise, setManualExercise] = useState('');

  // Video & notes
  const [videoFile, setVideoFile] = useState(null);
  const [localVideoUrl, setLocalVideoUrl] = useState('');
  const [notes, setNotes] = useState('');

  // Live processing popup state
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stageIndex, setStageIndex] = useState(1);
  const [stageLabel, setStageLabel] = useState(PROCESSING_STAGES[0]);
  const [liveMetrics, setLiveMetrics] = useState({});
  const [error, setError] = useState('');

  // Completed analysis state
  const [activeJobId, setActiveJobId] = useState('');
  const [analysisResult, setAnalysisResult] = useState(null);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    api.getExercises()
      .then((res) => setCategories(res?.categories || []))
      .catch(() => setCategories([]));
    api.getVideoAnalyses()
      .then((list) => setHistory(list || []))
      .catch(() => setHistory([]));
  }, []);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories
      .map((cat) => ({
        ...cat,
        exercises: cat.exercises.filter((ex) => ex.toLowerCase().includes(q)),
      }))
      .filter((cat) => cat.exercises.length > 0);
  }, [categories, searchQuery]);

  // If both are provided, explicitly selected exercise takes priority
  const resolvedExerciseName = (selectedExercise || manualExercise).trim();

  const handleVideoChange = (e) => {
    const file = e.target.files?.[0] || null;
    setVideoFile(file);
    if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
    setLocalVideoUrl(file ? URL.createObjectURL(file) : '');
  };

  const startAnalysis = async (e) => {
    if (e) e.preventDefault();
    setError('');

    if (!resolvedExerciseName) {
      setError('Exercise selection is required. Please select an exercise from the dropdown or enter the exercise name manually.');
      return;
    }
    if (!hasHealthConsent) {
      setError('Please click "Grant Health Consent" above before starting video analysis.');
      return;
    }
    if (!videoFile) {
      setError('Please select a workout video file (.mp4, .mov, .webm, .m4v) first.');
      return;
    }

    setBusy(true);
    setModalOpen(true);
    setStageIndex(1);
    setStageLabel(PROCESSING_STAGES[0]);
    setLiveMetrics({ exercise_name: resolvedExerciseName });
    setAnalysisResult(null);

    try {
      const queued = await api.uploadExerciseVideo(videoFile, {
        exercise: resolvedExerciseName,
        notes: notes.trim(),
      });
      setActiveJobId(queued.job_id);

      const job = await pollJob(queued.job_id, (j) => {
        if (j.stage_index) setStageIndex(j.stage_index);
        if (j.stage) setStageLabel(j.stage);
        if (j.live_metrics) setLiveMetrics(j.live_metrics);
      });

      if (job.status === 'failed') {
        setError(job.error || 'Video analysis failed.');
      } else {
        setStageIndex(10);
        setStageLabel('Generating the final report');
        setAnalysisResult(job.result);
        setModalOpen(false);
        api.getVideoAnalyses().then((list) => setHistory(list || [])).catch(() => {});
      }
    } catch (err) {
      setError(err.message || 'Video analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  const report = analysisResult?.report || null;
  const mpSummary = analysisResult?.mediapipe_summary || null;
  const processedVideoUrl = activeJobId ? api.getProcessedVideoUrl(activeJobId) : '';

  const formBadgeStyle = (status) => {
    if (status === 'CORRECT') return 'bg-success-container text-on-success-container border-success/40';
    if (status === 'INCORRECT') return 'bg-error-container text-on-error-container border-error/40';
    return 'bg-warning/20 text-warning border-warning/40';
  };

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-page-margin py-8 sm:py-section flex flex-col gap-gutter-md sm:gap-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          AI Exercise Video Analysis
        </h1>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          Powered by MediaPipe 33-landmark skeletal tracking, OpenCV angle overlays, and Groq biomechanics evaluation.
        </p>
      </div>

      <ConsentBanner />

      {error && !modalOpen && (
        <div className="rounded-md bg-error-container/80 border border-error/40 px-4 py-3 font-body text-body-sm text-on-error-container">
          {error}
        </div>
      )}

      {/* Upload & Mandatory Exercise Selection Form */}
      <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">
            Step 1: Select Exercise &amp; Upload Workout Video
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-1">
            Exercise selection is mandatory so MediaPipe calculates the right joint angles, movement phases, and rep rules.
          </p>
        </div>

        <form onSubmit={startAnalysis} className="flex flex-col gap-gutter-lg">
          {/* Option A & Option B */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {/* Option A: Searchable Categorized Dropdown */}
            <div className="relative flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">
                Option A: Select Exercise (Database)
              </span>
              <button
                type="button"
                onClick={() => setDropdownOpen((o) => !o)}
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-left flex items-center justify-between text-body-md text-on-surface hover:border-outline"
              >
                <span className={selectedExercise ? 'text-on-surface' : 'text-on-surface-variant'}>
                  {selectedExercise || 'Choose from categorized exercise list...'}
                </span>
                <span className="material-symbols-outlined text-title-md text-on-surface-variant">
                  {dropdownOpen ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {dropdownOpen && (
                <div className="absolute left-0 right-0 top-[74px] z-30 rounded-lg bg-surface-container-low border border-outline-variant shadow-2xl p-3 flex flex-col gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search exercises (e.g. Pec Deck Fly, Squat)..."
                    className="w-full rounded bg-surface-container border border-outline-variant px-3 py-2 text-body-sm text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
                  />
                  <div className="max-h-60 overflow-y-auto dark-scroll flex flex-col gap-2">
                    {filteredCategories.length === 0 ? (
                      <p className="font-body text-body-sm text-on-surface-variant px-2 py-2">
                        No matching exercises. Enter it manually in Option B.
                      </p>
                    ) : (
                      filteredCategories.map((cat) => (
                        <div key={cat.category}>
                          <div className="px-2 py-1 font-label text-label-sm uppercase text-accent-text">
                            {cat.category}
                          </div>
                          <div className="flex flex-col">
                            {cat.exercises.map((ex) => (
                              <button
                                key={ex}
                                type="button"
                                onClick={() => {
                                  setSelectedExercise(ex);
                                  setDropdownOpen(false);
                                }}
                                className={`text-left px-3 py-1.5 rounded text-body-sm transition-colors ${
                                  selectedExercise === ex
                                    ? 'bg-primary text-on-primary font-semibold'
                                    : 'text-on-surface hover:bg-surface-container'
                                }`}
                              >
                                {ex}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  {selectedExercise && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedExercise('');
                        setDropdownOpen(false);
                      }}
                      className="text-left px-2 py-1 font-label text-label-sm text-on-surface-variant hover:text-on-surface"
                    >
                      Clear selection
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Option B: Manual Exercise Entry */}
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">
                Option B: Or Enter Exercise Name Manually
              </span>
              <input
                type="text"
                value={manualExercise}
                onChange={(e) => setManualExercise(e.target.value)}
                placeholder="e.g. Jefferson Curl, Zercher Squat"
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>
          </div>

          {/* Active Exercise Display */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-md bg-surface-container border border-outline-variant">
            <span className="font-body text-body-sm text-on-surface-variant">
              Selected Exercise for Analysis:{' '}
              <strong className="text-on-surface">
                {resolvedExerciseName || 'None selected (required)'}
              </strong>
            </span>
            {selectedExercise && manualExercise.trim() && (
              <span className="font-label text-label-sm text-accent-text">
                Using explicitly selected dropdown exercise
              </span>
            )}
          </div>

          {/* Video Dropzone & Notes */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-start">
            <label className="lg:col-span-7 flex flex-col gap-gutter-xs cursor-pointer">
              <span className="font-label text-label-md uppercase text-on-surface-variant">
                Workout Video (.MP4, .MOV, .WEBM, .M4V)
              </span>
              <div className="border-2 border-dashed border-outline-variant hover:border-primary/70 rounded-lg bg-surface-container p-gutter-lg flex flex-col items-center justify-center text-center gap-gutter-sm transition-colors">
                <div className="w-11 h-11 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">video_call</span>
                </div>
                <span className="font-title text-title-md text-on-surface">
                  {videoFile ? videoFile.name : 'Drop your workout clip here, or click to select'}
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Keep full body or working joints visible • Max 100 MB
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm,.m4v"
                  onChange={handleVideoChange}
                  className="sr-only"
                />
              </div>
            </label>

            <label className="lg:col-span-5 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md uppercase text-on-surface-variant">
                Focus / Form Question (Optional)
              </span>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Check squat depth, bar path, or left knee stability"
                className="w-full rounded bg-surface-container border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>
          </div>

          <div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-gutter-sm px-6 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60 transition-opacity"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">analytics</span>
              <span>{busy ? 'Analyzing...' : 'Start MediaPipe + AI Video Analysis'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Final Analysis Dashboard */}
      {report && (
        <section className="flex flex-col gap-gutter-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Analysis Dashboard: {report.exercise_name}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {report.overall_assessment}
              </p>
            </div>
            <div className="flex flex-wrap gap-gutter-sm shrink-0">
              {processedVideoUrl && (
                <a
                  href={processedVideoUrl}
                  download={`gymmind-${report.exercise_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-analyzed.mp4`}
                  className="inline-flex items-center gap-gutter-sm px-4 py-2.5 rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md hover:border-outline"
                >
                  <span className="material-symbols-outlined text-title-md">download</span>
                  <span>Download Processed Video</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => downloadVideoAnalysisPdf({ user, report, mediapipeSummary: mpSummary })}
                className="inline-flex items-center gap-gutter-sm px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90"
              >
                <span className="material-symbols-outlined text-title-md">picture_as_pdf</span>
                <span>Download PDF Report</span>
              </button>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg">
              <span className="font-label text-label-md uppercase text-on-surface-variant block">Total Reps</span>
              <span className="font-metric text-metric-lg text-on-surface tabular-nums">{report.total_reps}</span>
            </div>
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg">
              <span className="font-label text-label-md uppercase text-on-surface-variant block">Overall Score</span>
              <span className="font-metric text-metric-lg text-accent-text tabular-nums">{report.overall_score}/100</span>
            </div>
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg">
              <span className="font-label text-label-md uppercase text-on-surface-variant block mb-2">Form Status</span>
              <span className={`inline-block px-3 py-1 rounded-full border font-label text-label-md ${formBadgeStyle(report.form_status)}`}>
                {report.form_status}
              </span>
            </div>
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg">
              <span className="font-label text-label-md uppercase text-on-surface-variant block">Pose Reliability</span>
              <span className="font-metric text-metric-md text-on-surface tabular-nums">
                {Math.round((mpSummary?.pose_reliability?.detection_rate || 0) * 100)}% Detected
              </span>
              <span className="font-body text-body-sm text-on-surface-variant block">
                Confidence: {report.analysis_confidence}
              </span>
            </div>
          </div>

          {/* Processed Video Playback */}
          {processedVideoUrl && (
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="font-headline text-headline-md text-on-surface">
                  Processed Video (Skeletal Tracking + Live Joint Angles + Status HUD)
                </h3>
                <span className="font-metric text-label-md text-accent-text">
                  {mpSummary?.video_info?.duration_seconds}s • {mpSummary?.video_info?.resolution}
                </span>
              </div>
              <video
                key={processedVideoUrl}
                src={processedVideoUrl}
                controls
                autoPlay
                loop
                playsInline
                className="w-full max-h-[320px] sm:max-h-[520px] rounded-lg bg-black border border-outline-variant"
              />
            </div>
          )}

          {/* Joint Angle Analysis & ROM */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            <div className="lg:col-span-8 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h3 className="font-headline text-headline-md text-on-surface">Joint Angle Analysis</h3>
              <div className="overflow-x-auto dark-scroll">
                <table className="w-full text-left border-collapse text-body-sm">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface-container text-on-surface-variant font-label text-label-md uppercase">
                      <th className="p-3">Joint</th>
                      <th className="p-3">Min</th>
                      <th className="p-3">Max</th>
                      <th className="p-3">Avg</th>
                      <th className="p-3">Reliability</th>
                      <th className="p-3">Interpretation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(report.joint_angle_analysis || []).map((j, idx) => (
                      <tr key={idx} className="border-b border-outline-variant/60">
                        <td className="p-3 font-semibold text-on-surface">{j.joint}</td>
                        <td className="p-3 font-metric text-on-surface">{j.min_angle_deg != null ? `${j.min_angle_deg}°` : '—'}</td>
                        <td className="p-3 font-metric text-on-surface">{j.max_angle_deg != null ? `${j.max_angle_deg}°` : '—'}</td>
                        <td className="p-3 font-metric text-on-surface">{j.avg_angle_deg != null ? `${j.avg_angle_deg}°` : '—'}</td>
                        <td className="p-3 text-on-surface-variant uppercase">{j.reliability}</td>
                        <td className="p-3 text-on-surface-variant">{j.expected_interpretation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <h3 className="font-headline text-headline-md text-on-surface">Range of Motion</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                {report.range_of_motion?.assessment}
              </p>
              {report.range_of_motion?.detected_restrictions?.length > 0 && (
                <div>
                  <span className="font-label text-label-md text-accent-text uppercase block mb-1">Restrictions</span>
                  <ul className="list-disc pl-5 font-body text-body-sm text-on-surface-variant">
                    {report.range_of_motion.detected_restrictions.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              )}
              {report.range_of_motion?.supporting_measurements?.length > 0 && (
                <div>
                  <span className="font-label text-label-md text-on-surface-variant uppercase block mb-1">Measurements</span>
                  <ul className="list-disc pl-5 font-metric text-body-sm text-on-surface-variant">
                    {report.range_of_motion.supporting_measurements.map((m, i) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Repetition-by-Repetition Analysis */}
          {report.repetition_analysis?.length > 0 && (
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h3 className="font-headline text-headline-md text-on-surface">Repetition-by-Repetition Analysis</h3>
              <div className="overflow-x-auto dark-scroll">
                <table className="w-full text-left border-collapse text-body-sm">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface-container text-on-surface-variant font-label text-label-md uppercase">
                      <th className="p-3">Rep</th>
                      <th className="p-3">Time</th>
                      <th className="p-3">Key Angles</th>
                      <th className="p-3">Issues</th>
                      <th className="p-3">Severity</th>
                      <th className="p-3">Correction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.repetition_analysis.map((r) => (
                      <tr key={r.rep_number} className="border-b border-outline-variant/60">
                        <td className="p-3 font-metric text-on-surface font-semibold">#{r.rep_number}</td>
                        <td className="p-3 font-metric text-on-surface-variant">{r.timestamp_range || '—'}</td>
                        <td className="p-3 font-metric text-on-surface-variant">
                          {Object.entries(r.key_joint_angles || {}).map(([k, v]) => `${k}: ${v}`).join(', ') || '—'}
                        </td>
                        <td className="p-3 text-on-surface-variant">
                          {(r.detected_issues || []).join('; ') || 'Clean'}
                        </td>
                        <td className="p-3 uppercase font-label text-label-sm">{r.severity}</td>
                        <td className="p-3 text-on-surface-variant">{r.correction || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Form Mistakes */}
          {report.form_issues?.length > 0 && (
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h3 className="font-headline text-headline-md text-on-surface">Detected Form Mistakes</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                {report.form_issues.map((issue, idx) => (
                  <div key={idx} className="bg-surface-container border border-error/30 rounded-md p-gutter-md flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="font-title text-title-md text-on-surface">{issue.mistake_name}</strong>
                      <span className="font-metric text-label-sm text-accent-text uppercase">
                        {issue.timestamp} • {issue.severity}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">{issue.description}</p>
                    <p className="font-metric text-label-sm text-on-surface">
                      Joint: {issue.body_part_or_joint} ({issue.movement_phase}) • {issue.supporting_measurement}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      <strong className="text-on-surface">Why it matters:</strong> {issue.why_it_matters}
                    </p>
                    <p className="font-body text-body-sm text-on-success-container">
                      <strong>How to fix:</strong> {issue.how_to_correct}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Strengths, Improvement Plan, Final Assessment & Limitations */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <h3 className="font-headline text-headline-md text-on-surface">Strengths</h3>
              <ul className="list-disc pl-5 font-body text-body-sm text-on-surface-variant flex flex-col gap-1">
                {(report.strengths || []).map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>

            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <h3 className="font-headline text-headline-md text-on-surface">Personalized Improvement Plan</h3>
              <ul className="list-disc pl-5 font-body text-body-sm text-on-surface-variant flex flex-col gap-1">
                {(report.improvement_plan || []).map((p, i) => <li key={i}>{p}</li>)}
              </ul>
            </div>
          </div>

          <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
            <h3 className="font-headline text-headline-md text-on-surface">Final Assessment &amp; Limitations</h3>
            <p className="font-body text-body-md text-on-surface">{report.final_recommendations}</p>
            {report.limitations?.length > 0 && (
              <ul className="list-disc pl-5 font-body text-body-sm text-on-surface-variant mt-1">
                {report.limitations.map((l, i) => <li key={i}>{l}</li>)}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* Past Video Analyses */}
      {history.length > 0 && (
        <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <h3 className="font-headline text-headline-md text-on-surface">Recent Video Analyses</h3>
          <div className="flex flex-col gap-gutter-sm">
            {history.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="bg-surface-container border border-outline-variant rounded-md p-3.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <strong className="font-title text-title-md text-on-surface">{item.exercise_name}</strong>
                  <div className="font-body text-body-sm text-on-surface-variant">
                    Score: {item.report?.overall_score ?? '—'}/100 • Reps: {item.report?.total_reps ?? 0} • {item.report?.form_status || 'NEEDS REVIEW'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveJobId(item.job_id);
                    setAnalysisResult({
                      report: item.report,
                      mediapipe_summary: item.mediapipe_summary,
                    });
                  }}
                  className="px-3.5 py-1.5 rounded bg-surface-container-high text-on-surface border border-outline-variant font-label text-label-md hover:border-outline"
                >
                  View Report
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live Processing Popup Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Live MediaPipe video analysis progress"
          className="fixed inset-0 z-50 bg-scrim/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-4xl bg-surface-container-low border border-outline-variant rounded-xl p-gutter-lg shadow-2xl flex flex-col gap-gutter-lg max-h-[92vh] overflow-y-auto dark-scroll">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="font-label text-label-md uppercase text-accent-text">
                  Live MediaPipe + Groq Processing
                </span>
                <h2 className="font-headline text-headline-md text-on-surface">
                  Analyzing: {resolvedExerciseName}
                </h2>
              </div>
              {!busy && (
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-md"
                >
                  Close
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              {/* Video Preview with Live HUD Overlay */}
              <div className="lg:col-span-7 relative rounded-lg overflow-hidden border border-outline-variant bg-black">
                {localVideoUrl && (
                  <video
                    src={localVideoUrl}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="w-full h-48 sm:h-72 object-contain"
                  />
                )}
                <div className="absolute top-2 left-2 bg-surface/85 border border-outline-variant rounded px-2.5 py-1.5 font-metric text-label-sm text-on-surface">
                  <div>EX: {liveMetrics.exercise_name || resolvedExerciseName}</div>
                  <div>PHASE: {liveMetrics.phase || 'SCANNING'}</div>
                  <div>CONF: {liveMetrics.confidence_pct != null ? `${liveMetrics.confidence_pct}%` : '—'}</div>
                </div>
                <div className="absolute top-2 right-2 bg-surface/85 border border-outline-variant rounded px-2.5 py-1.5 font-metric text-label-sm text-on-surface text-right">
                  <div>REPS: {liveMetrics.reps ?? 0}</div>
                  <div>STATUS: {liveMetrics.form_status || 'PROCESSING'}</div>
                </div>
              </div>

              {/* 10-Stage Real Progress Stepper */}
              <div className="lg:col-span-5 flex flex-col gap-1.5">
                {PROCESSING_STAGES.map((label, idx) => {
                  const num = idx + 1;
                  const done = num < stageIndex;
                  const active = num === stageIndex;
                  return (
                    <div
                      key={label}
                      className={`px-3 py-1.5 rounded flex items-center gap-2.5 font-body text-body-sm border ${
                        active
                          ? 'bg-primary-container border-primary/50 text-on-primary-container font-semibold'
                          : done
                          ? 'bg-success-container/50 border-success/30 text-on-success-container'
                          : 'bg-surface-container border-outline-variant/60 text-on-surface-variant'
                      }`}
                    >
                      <span className="font-metric text-label-sm w-5">{done ? '✓' : `${num}.`}</span>
                      <span>{label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {liveMetrics.angles && Object.keys(liveMetrics.angles).length > 0 && (
              <div className="flex flex-wrap gap-2">
                {Object.entries(liveMetrics.angles).map(([k, v]) => (
                  <span
                    key={k}
                    className="px-3 py-1 rounded-full bg-surface-container border border-outline-variant font-metric text-label-md text-on-surface"
                  >
                    {k.replace('_', ' ')}: {Math.round(v)}°
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-4 flex-wrap border-t border-outline-variant pt-3">
              <span className="font-body text-body-sm text-on-surface-variant">
                Current Stage ({stageIndex}/10): <strong className="text-on-surface">{stageLabel}</strong>
              </span>
              {error && (
                <div className="flex items-center gap-3">
                  <span className="font-body text-body-sm text-error">{error}</span>
                  <button
                    type="button"
                    onClick={() => startAnalysis()}
                    className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md"
                  >
                    Retry
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
