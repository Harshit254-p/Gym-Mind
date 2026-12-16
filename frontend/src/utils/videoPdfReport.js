import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function downloadVideoAnalysisPdf({ user, report, mediapipeSummary }) {
  if (!report) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFillColor(11, 13, 18);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(229, 25, 55);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('GYMMIND', 40, 38);

  doc.setTextColor(244, 245, 247);
  doc.setFontSize(12);
  doc.text('AI Biomechanics & Form Analysis Report', 40, 58);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(180, 185, 195);
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth - 40, 38, { align: 'right' });
  doc.text(user?.email || '', pageWidth - 40, 56, { align: 'right' });

  let y = 104;
  doc.setTextColor(20, 20, 20);

  // 1. Exercise Overview
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Exercise Overview', 40, y);
  y += 8;

  const reliability = mediapipeSummary?.pose_reliability || {};
  autoTable(doc, {
    startY: y,
    theme: 'grid',
    headStyles: { fillColor: [229, 25, 55], textColor: 255 },
    styles: { fontSize: 9, cellPadding: 5 },
    head: [['Metric', 'Value']],
    body: [
      ['Exercise Name', report.exercise_name],
      ['Total Completed Repetitions', String(report.total_reps)],
      ['Overall Form Score', `${report.overall_score} / 100`],
      ['Form Status', report.form_status],
      ['Analysis Confidence', String(report.analysis_confidence).toUpperCase()],
      [
        'MediaPipe Pose Reliability',
        `Detection: ${Math.round((reliability.detection_rate || 0) * 100)}% | Avg Landmark Conf: ${Math.round((reliability.avg_landmark_confidence || 0) * 100)}%`,
      ],
    ],
  });

  y = doc.lastAutoTable.finalY + 16;
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  const assessLines = doc.splitTextToSize(report.overall_assessment || '', pageWidth - 80);
  doc.text(assessLines, 40, y);
  y += assessLines.length * 12 + 14;

  // 2. Joint Angle Analysis
  if (report.joint_angle_analysis?.length) {
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('2. Joint Angle Analysis', 40, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      theme: 'striped',
      headStyles: { fillColor: [24, 28, 38], textColor: 255 },
      styles: { fontSize: 8.5, cellPadding: 4 },
      head: [['Joint', 'Min', 'Max', 'Avg', 'Reliability', 'Interpretation']],
      body: report.joint_angle_analysis.map((j) => [
        j.joint,
        j.min_angle_deg != null ? `${j.min_angle_deg} deg` : '—',
        j.max_angle_deg != null ? `${j.max_angle_deg} deg` : '—',
        j.avg_angle_deg != null ? `${j.avg_angle_deg} deg` : '—',
        j.reliability,
        j.expected_interpretation,
      ]),
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  // 3. Repetition-by-Repetition Analysis
  if (report.repetition_analysis?.length) {
    if (y > 650) {
      doc.addPage();
      y = 44;
    }
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('3. Repetition-by-Repetition Analysis', 40, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      theme: 'striped',
      headStyles: { fillColor: [24, 28, 38], textColor: 255 },
      styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak' },
      head: [['Rep', 'Time', 'Severity', 'Angles', 'Issues', 'Correction']],
      body: report.repetition_analysis.map((r) => [
        `#${r.rep_number}`,
        r.timestamp_range || '—',
        r.severity,
        Object.entries(r.key_joint_angles || {}).map(([k, v]) => `${k}: ${v}`).join(', ') || '—',
        (r.detected_issues || []).join('; ') || 'Clean',
        r.correction || '—',
      ]),
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  // 4. Form Mistakes & Corrections
  if (report.form_issues?.length) {
    if (y > 640) {
      doc.addPage();
      y = 44;
    }
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('4. Detected Form Mistakes & Corrections', 40, y);
    y += 6;
    autoTable(doc, {
      startY: y,
      theme: 'grid',
      headStyles: { fillColor: [229, 25, 55], textColor: 255 },
      styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak' },
      head: [['Mistake', 'Joint / Phase', 'Time', 'Measurement', 'Why & How to Correct']],
      body: report.form_issues.map((f) => [
        `${f.mistake_name} (${f.severity})`,
        `${f.body_part_or_joint}\n${f.movement_phase}`,
        f.timestamp,
        f.supporting_measurement,
        `${f.why_it_matters}\nFix: ${f.how_to_correct}`,
      ]),
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  // 5. ROM, Strengths, Improvement Plan & Limitations
  if (y > 640) {
    doc.addPage();
    y = 44;
  }
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('5. Range of Motion, Strengths & Improvement Plan', 40, y);
  y += 6;

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    headStyles: { fillColor: [24, 28, 38], textColor: 255 },
    styles: { fontSize: 8.5, cellPadding: 5, overflow: 'linebreak' },
    head: [['Section', 'Details']],
    body: [
      ['Range of Motion', report.range_of_motion?.assessment || '—'],
      ['Strengths', (report.strengths || []).join('\n• ') ? `• ${(report.strengths || []).join('\n• ')}` : '—'],
      ['Personalized Improvement Plan', (report.improvement_plan || []).join('\n• ') ? `• ${(report.improvement_plan || []).join('\n• ')}` : '—'],
      ['Final Recommendations', report.final_recommendations || '—'],
      ['Analysis Limitations', (report.limitations || []).join('\n• ') ? `• ${(report.limitations || []).join('\n• ')}` : 'None'],
    ],
  });

  const safeName = (report.exercise_name || 'workout').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`gymmind-${safeName}-video-analysis.pdf`);
}
