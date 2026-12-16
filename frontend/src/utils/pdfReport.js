import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function downloadFitnessReportPdf({ user, profile, goal, plan }) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 46;

  // Title Header
  doc.setFillColor(12, 15, 20);
  doc.rect(0, 0, pageWidth, 86, 'F');
  doc.setTextColor(241, 13, 34);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('GYMMIND', 40, 40);

  doc.setTextColor(245, 245, 246);
  doc.setFontSize(13);
  doc.text('Personalized 30-Day Fitness & Nutrition Report', 40, 62);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(190, 195, 205);
  doc.text(`Generated: ${new Date().toLocaleDateString()}`, pageWidth - 40, 40, { align: 'right' });
  doc.text(user?.email || '', pageWidth - 40, 58, { align: 'right' });

  y = 110;
  doc.setTextColor(20, 20, 20);

  // 1. User Profile Details
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('1. User Profile Details', 40, y);
  y += 8;

  const listOrNone = (arr) => (arr && arr.length ? arr.join(', ') : 'None reported');

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    headStyles: { fillColor: [241, 13, 34], textColor: 255 },
    styles: { fontSize: 9, cellPadding: 5 },
    head: [['Field', 'Details']],
    body: [
      ['Name', user?.full_name || 'N/A'],
      ['Current Weight', profile?.weight_kg != null ? `${profile.weight_kg} kg` : 'N/A'],
      ['Height / Age', `${profile?.height_cm ? `${profile.height_cm} cm` : 'N/A'} / ${profile?.age || 'N/A'}`],
      ['Activity Level', profile?.activity_level || 'N/A'],
      ['Dietary Preference', profile?.dietary_preference || 'None specified'],
      ['Fitness Goals', listOrNone(profile?.fitness_goals)],
      ['Existing Health Problems', listOrNone(profile?.health_problems)],
      ['Injuries', listOrNone(profile?.injuries)],
      ['Physical Limitations', listOrNone(profile?.physical_limitations)],
    ],
  });

  y = doc.lastAutoTable.finalY + 22;

  // 2. Active Goal & Target
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Current Active Goal & Progress', 40, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    headStyles: { fillColor: [24, 28, 36], textColor: 255 },
    styles: { fontSize: 9, cellPadding: 5 },
    head: [['Goal', 'Category', 'Current', 'Target', 'Status', 'Target Date']],
    body: [[
      goal?.title || 'N/A',
      goal?.category || 'N/A',
      goal?.current_value != null ? `${goal.current_value} ${goal.unit || ''}` : `${profile?.weight_kg ?? '—'} kg`,
      goal?.target_value != null ? `${goal.target_value} ${goal.unit || ''}` : '—',
      (goal?.status || 'active').toUpperCase(),
      goal?.target_date || '—',
    ]],
  });

  y = doc.lastAutoTable.finalY + 22;

  // 3. Summary, Recommendations & Precautions
  if (plan) {
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('3. Plan Summary, Recommendations & Precautions', 40, y);
    y += 14;

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    const summaryLines = doc.splitTextToSize(plan.summary || '', pageWidth - 80);
    doc.text(summaryLines, 40, y);
    y += summaryLines.length * 12 + 8;

    const macros = plan.macro_targets || {};
    doc.setFont('helvetica', 'bold');
    doc.text(
      `Daily Targets: ${plan.daily_calorie_target || '—'} kcal  |  Protein: ${macros.protein_g || '—'}g  |  Carbs: ${macros.carbs_g || '—'}g  |  Fats: ${macros.fats_g || '—'}g`,
      40,
      y
    );
    y += 14;

    autoTable(doc, {
      startY: y,
      theme: 'grid',
      headStyles: { fillColor: [241, 13, 34], textColor: 255 },
      styles: { fontSize: 9, cellPadding: 5 },
      head: [['Recommendations & Safety Precautions']],
      body: [
        ...(plan.recommendations || []).map((r) => [`Recommendation: ${r}`]),
        ...(plan.precautions || []).map((p) => [`Precaution: ${p}`]),
      ],
    });

    // 4. Complete 30-Day Workout Plan
    doc.addPage();
    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('4. Complete 30-Day Workout Plan', 40, 42);

    const workoutRows = (plan.workout_days || []).map((d) => {
      const exText = (d.exercises || [])
        .map((ex) => `${ex.name} (${ex.sets}x${ex.reps}, rest ${ex.rest_seconds}s)${ex.notes ? ` - ${ex.notes}` : ''}`)
        .join('\n');
      return [
        `Day ${d.day}`,
        d.is_rest_day ? `${d.title} (Recovery)` : d.title,
        d.focus || '',
        d.duration_minutes ? `${d.duration_minutes} min` : '—',
        exText || 'Rest / Mobility',
      ];
    });

    autoTable(doc, {
      startY: 54,
      theme: 'striped',
      headStyles: { fillColor: [24, 28, 36], textColor: 255 },
      styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak' },
      columnStyles: { 0: { cellWidth: 46 }, 1: { cellWidth: 95 }, 2: { cellWidth: 85 }, 3: { cellWidth: 46 } },
      head: [['Day', 'Session', 'Focus', 'Duration', 'Exercises (Sets x Reps / Rest)']],
      body: workoutRows,
    });

    // 5. Complete 30-Day Diet Plan
    doc.addPage();
    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('5. Complete 30-Day Diet Plan', 40, 42);

    const dietRows = (plan.diet_days || []).map((d) => {
      const mealsText = (d.meals || [])
        .map((m) => `${m.meal_type}: ${m.food_items} (${m.quantity}) - ${m.calories} kcal [P:${m.protein_g}g C:${m.carbs_g}g F:${m.fats_g}g]`)
        .join('\n');
      return [
        `Day ${d.day}`,
        `${d.total_calories || '—'} kcal\nP:${d.protein_g || '—'}g C:${d.carbs_g || '—'}g F:${d.fats_g || '—'}g`,
        mealsText,
      ];
    });

    autoTable(doc, {
      startY: 54,
      theme: 'striped',
      headStyles: { fillColor: [241, 13, 34], textColor: 255 },
      styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak' },
      columnStyles: { 0: { cellWidth: 46 }, 1: { cellWidth: 92 } },
      head: [['Day', 'Daily Totals', 'Meals, Quantities & Nutrition']],
      body: dietRows,
    });
  }

  const safeTitle = (goal?.title || 'fitness-plan').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`gymmind-${safeTitle}-30-day-report.pdf`);
}
