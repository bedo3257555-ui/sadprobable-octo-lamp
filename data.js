/* ==========================================================================
   PROGRAM DATA
   Source: Belghamdi Splits — Anterior x Posterior (uploaded workbook)
   Every exercise, set/rep scheme, rest window, substitute and coaching note
   below was read directly out of the spreadsheet. Muscle tags were added so
   the app can drive the heat map, filters and volume stats.
   ========================================================================== */

const MUSCLES = {
  chest:      { label: 'Chest',        labelAr: 'الصدر',        view: 'front' },
  shoulders:  { label: 'Shoulders',    labelAr: 'الكتف',        view: 'front' },
  triceps:    { label: 'Triceps',      labelAr: 'الترايسبس',    view: 'back'  },
  biceps:     { label: 'Biceps',       labelAr: 'البايسبس',     view: 'front' },
  forearms:   { label: 'Forearms',     labelAr: 'الساعد',       view: 'front' },
  quads:      { label: 'Quads',        labelAr: 'الفخذ الأمامي', view: 'front' },
  adductors:  { label: 'Adductors',    labelAr: 'الفخذ الداخلي', view: 'front' },
  core:       { label: 'Core',         labelAr: 'الكور',        view: 'front' },
  back:       { label: 'Back',         labelAr: 'الظهر',        view: 'back'  },
  rearDelts:  { label: 'Rear Delts',   labelAr: 'كتف خلفي',     view: 'back'  },
  traps:      { label: 'Traps',        labelAr: 'الترابس',      view: 'back'  },
  hamstrings: { label: 'Hamstrings',   labelAr: 'الفخذ الخلفي', view: 'back'  },
  glutes:     { label: 'Glutes',       labelAr: 'الجلوتس',      view: 'back'  },
  calves:     { label: 'Calves',       labelAr: 'الساق',        view: 'back'  },
};

const WARMUP = {
  intro: 'In under 10 minutes, run through these — they aren\'t hypertrophy lifts, they prep the joints and nervous system you\'ll rely on all session. Get a little better at them over time, but never chase fatigue here.',
  introAr: 'في اقل من 10 دقايق تقدر تعمل التمارين دي، مش بتتعمل عشان بناء عضلي وهتحتاجها لتحسين وظايف جسمك. حاول تتحسن فيها بس متجهدش نفسك ف الشده.',
  general: [
    { name: 'Pallof Press',      reps: '10 reps per side' },
    { name: 'Pallof Rotation',   reps: '10 reps per side' },
    { name: 'External Rotation', reps: '10 reps' },
    { name: 'Scapula Push Plus', reps: '10 reps' },
  ],
  protocols: [
    { level: 'Light exercise',    levelAr: 'تمرين مش تقيل',      sets: '1 warm-up set',     detail: 'Use ~60% of your working weight for 3–6 reps to groove the movement and raise body temperature.' },
    { level: 'Moderate exercise', levelAr: 'تمرين متوسط الشده',  sets: '2 warm-up sets',    detail: 'Set 1: ~50% of working weight, 3–6 reps. Set 2: 75–80% of working weight, 3 reps.' },
    { level: 'Heavy exercise',    levelAr: 'تمرين تقيل',         sets: '2–4 warm-up sets',  detail: 'Set 1: ~50%, 3–6 reps. Set 2: 75–80%, 3 reps. Set 3: 85–90%, 1–3 reps.' },
  ],
};

/* helper to keep exercise objects short below */
function ex(name, warmupSets, sets, reps, rest, alt1, alt2, note, video, muscles) {
  return { name, warmupSets: String(warmupSets), sets, reps, rest: rest || '—', alt1: alt1 || '—', alt2: alt2 || '—', note: note || '', video: video || null, muscles };
}

const DAYS = [
  {
    id: 'anterior-a', type: 'workout', label: 'Anterior A', labelAr: 'جزء امامي أ',
    exercises: [
      ex('Machine Shoulder Press', '1~2', 1, '6~8', '3~5', 'DB Shoulder Press', 'Smith Shoulder Press',
        'Keep it press-dominant — don\'t let it drift into an incline chest press.', 'https://youtube.com/shorts/DtJY_WLvH7Q', ['shoulders']),
      ex('Chest Press Machine', '1~2', 3, '6~10', '3~5', 'DB Flat Press', 'Smith Flat Press', '',
        'https://youtube.com/shorts/dnp30xZH2UI', ['chest', 'triceps']),
      ex('Hack Squat', '1~3', 2, '5~8', '3~5', 'Smith Squat', 'Leg Press',
        'About 120° of knee flexion is enough to hit the quads — but try to sit as deep as you comfortably can.', 'https://youtube.com/shorts/UzXKN92fujQ', ['quads', 'glutes']),
      ex('Machine Lateral Raises', '1~2', 3, '6~8', '3~5', 'Cable Lateral Raises', 'DB Lateral Raises',
        'As much as you can, drive the motion from the shoulder alone — not your whole torso.', 'https://youtube.com/shorts/ay-KscqBbd8', ['shoulders']),
      ex('Overhead Extension', 0, 2, '6~10', '3~5', 'DB Skull Crusher', '*',
        'Elbow bothering you? Swap in a plain pushdown, no issue at all.', 'https://youtube.com/shorts/0sNnjugunwo', ['triceps']),
      ex('Butterfly', '1~2', 1, '6~10', '—', '*', '*', '', null, ['chest']),
      ex('Lat Pulldown Crunches', 0, 2, '6~10', '3~5', 'Cable Crunch', '*',
        'The movement should come from flexing and extending your spine — not swinging your whole back.', 'https://youtube.com/shorts/PoJb1yOd6Y4', ['core']),
      ex('Leg Extension', '1~2', 1, '8~12', '3~5', '*', '*',
        'No machine available? Do banded leg extensions instead.', 'https://youtube.com/shorts/feQt2tJe_ks', ['quads']),
    ],
  },
  {
    id: 'posterior-a', type: 'workout', label: 'Posterior A', labelAr: 'جزء خلفي أ',
    exercises: [
      ex('T Bar Row', '1~2', 2, '5~7', '3~5', 'Incline DB Row', 'Cable Row',
        'Flare your elbows out as far as feels right, aiming toward 90° depending on your shoulder mobility.', 'https://youtube.com/shorts/d0n2wyqP_0U', ['back']),
      ex('Machine Wide Grip Lat Pulldown', '1~3', 3, '6~8', '3~5', 'Cable Wide Grip Lat Pulldown', '*',
        'Focus on your elbow path and pulling your shoulder blades together — not on pulling into your upper back.', 'https://youtube.com/shorts/z9qcfPgQ4x0', ['back']),
      ex('RDL', '1~3', 1, '5~8', '3~5', 'Hip Extension', 'Hip Thrust', '', 'https://youtube.com/shorts/Nc14nw0tRGw', ['hamstrings', 'glutes']),
      ex('SA Rear Delt Flies', 0, 1, '6~10', '3~5', 'Reverse Pec Dec', '*',
        'Open your shoulder blades before you start the rep, and stay focused on the rear delt.', 'https://youtube.com/shorts/-FNusuPYDkM', ['rearDelts']),
      ex('Seated Leg Curl', '1~2', 2, '8~12', '3~5', 'Lying Leg Curl', '*',
        'Neither machine available? Do SLDLs instead.', 'https://youtube.com/shorts/j1nMlG_e79c', ['hamstrings']),
      ex('Preacher Curl Machine', 0, 2, '6~10', '3~5', 'Face In Curls', '*',
        'Don\'t add extra range from the shoulder and don\'t rock your body — keep it all coming from the elbow.', 'https://www.youtube.com/shorts/Lphh3LsNTwk', ['biceps']),
      ex('Leg Press Calf Raises', '1~2', 2, '5~7', '3~5', 'Smith Calf Raises', '*',
        'Keep the knee straight on every rep, even if you\'re holding a dumbbell against the working leg on a step.', 'https://youtube.com/shorts/wfFMMCjSDDg', ['calves']),
      ex('Wrist Curls', 0, 2, '6~10', '3~5', '*', '*',
        'Let your fingers open at full stretch and pick a weight that lets you fully close your grip.', 'https://youtube.com/shorts/2jGS_GuSA90', ['forearms']),
    ],
  },
  { id: 'rest-1', type: 'rest', label: 'Rest Day', labelAr: 'يوم راحه' },
  {
    id: 'anterior-b', type: 'workout', label: 'Anterior B', labelAr: 'جزء امامي ب',
    exercises: [
      ex('Incline Chest Press Machine', '1~2', 2, '6~10', '3~5', 'DB Incline Press', 'Smith Incline Press',
        'If your gym allows it, use the cable version instead if the machine isn\'t in good shape.', 'https://youtube.com/shorts/Z5SvP3R_Szg', ['chest', 'shoulders']),
      ex('Machine Shoulder Press', '1~2', 2, '6~8', '3~5', 'DB Shoulder Press', 'Smith Shoulder Press',
        'Keep it press-dominant — don\'t let it drift into an incline chest press.', 'https://youtube.com/shorts/DtJY_WLvH7Q', ['shoulders']),
      ex('Leg Extension', '1~2', 3, '8~12', '3~5', '*', '*',
        'No machine available? Do banded leg extensions instead.', 'https://youtube.com/shorts/feQt2tJe_ks', ['quads']),
      ex('Cable Lateral Raises', '1~2', 2, '6~8', '3~5', 'DB Lateral Raises', '*',
        'Best kept on the cable — try not to swap this one out.', 'https://youtube.com/shorts/WF9oZyEHnU4', ['shoulders']),
      ex('SA Tricep Pushdown', 0, 3, '6~10', '3~5', 'Double Rope Pushdown', '*',
        'Don\'t recruit the core and swing, and don\'t move your shoulder — this is elbow extension only.', 'https://www.youtube.com/shorts/Uliit9B7Xpg', ['triceps']),
      ex('Butterfly', '1~2', 1, '6~10', '—', 'Cable Fly', '*',
        'Bringing the weight closer to your elbow can feel better, but it isn\'t required.', null, ['chest']),
      ex('Hip Adduction', '1~2', 1, '6~8', '3~5', 'Cable Hip Adduction', '*',
        'Brace yourself firmly on the handles and don\'t let your body shift on the machine.', 'https://youtube.com/shorts/qfiyJLkQC3s', ['adductors']),
      ex('Reverse Grip Curls', 0, 2, '6~10', '3~5', 'DB Reverse Curl', 'Barbell Reverse Curl',
        'Feel free to change grips to whatever\'s comfortable — the performance is what matters.', 'https://youtube.com/shorts/DhRUGDH2NRw', ['biceps', 'forearms']),
    ],
  },
  {
    id: 'posterior-b', type: 'workout', label: 'Posterior B', labelAr: 'جزء خلفي ب',
    exercises: [
      ex('T Bar Row', '1~2', 2, '5~7', '3~5', 'Incline DB Row', 'Cable Row',
        'Flare your elbows out as far as feels right, aiming toward 90° depending on your shoulder mobility.', 'https://youtube.com/shorts/d0n2wyqP_0U', ['back']),
      ex('SA Lat Row', '1~3', 2, '6~8', '3~5', 'Cable SA Lat Row', 'DB SA Lat Row',
        'Don\'t rotate around yourself — keep your torso locked throughout the rep.', 'https://youtube.com/shorts/nXwinX8Mf0Y', ['back']),
      ex('Face Away Curl', 0, 2, '6~10', '3~5', 'DB Curls', '*',
        'Don\'t add extra range from the shoulder and don\'t rock your body — keep it all coming from the elbow.', 'https://youtube.com/shorts/ydM2_VRtEes', ['biceps']),
      ex('RDL', '1~3', 1, '5~8', '3~5', 'Hip Extension', 'Hip Thrust', '', 'https://youtube.com/shorts/Nc14nw0tRGw', ['hamstrings', 'glutes']),
      ex('SA Rear Delt Flies', 0, 1, '6~10', '3~5', 'Reverse Pec Dec', '*',
        'Open your shoulder blades before you start the rep, and stay focused on the rear delt.', 'https://youtube.com/shorts/-FNusuPYDkM', ['rearDelts']),
      ex('Cable Shrugs', 1, 1, '6~10', '—', '*', '*',
        'Swap freely — dumbbell, Smith machine, whatever you\'ve got works just as well.', 'https://www.youtube.com/shorts/S9OXkqZB_uc', ['traps']),
      ex('Seated Leg Curl', '1~2', 2, '8~12', '3~5', 'Lying Leg Curl', '*',
        'Neither machine available? Do SLDLs instead.', 'https://youtube.com/shorts/j1nMlG_e79c', ['hamstrings']),
      ex('Leg Press Calf Raises', '1~2', 2, '5~7', '3~5', 'Smith Calf Raises', '*',
        'Keep the knee straight on every rep, even if you\'re holding a dumbbell against the working leg on a step.', 'https://youtube.com/shorts/wfFMMCjSDDg', ['calves']),
    ],
  },
  { id: 'rest-2', type: 'rest', label: 'Rest Day', labelAr: 'يوم راحه' },
  { id: 'rest-3', type: 'rest', label: 'Rest Day', labelAr: 'يوم راحه', note: 'Training more than 4x/week? Repeat the cycle after just one rest day instead.' },
];

const PROGRAM = {
  title: 'Belghamdi Splits',
  subtitle: 'Anterior × Posterior',
  credit: 'Program by Bassam El Ghamdi',
  warmup: WARMUP,
  days: DAYS,
  rules: [
    'Warm up properly before every session — it\'s how you train at full efficiency.',
    'Muscular failure means you can no longer complete a rep through a full, controlled range — close to how your first rep looked. If you know the next rep won\'t be clean, don\'t grind it out.',
    'Every exercise is linked to a form video — watch it between rest sets so you know exactly what you\'re walking into.',
    'Don\'t add anything, change anything, or reorder anything for the first 12 weeks. The only thing to progress is load — more reps or more weight, gradually.',
  ],
};
