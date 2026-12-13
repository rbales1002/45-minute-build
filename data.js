// Program data for the 45-Minute Build. Edit here to change the plan.
// est = conservative starting weight (lb), estimated from 2024-25 PRs
// (squat 196, bench 195, deadlift 207, OHP 77 / 65x10, barbell curl 55x10, 20 pull-ups).
// null est = pick your weight on the first session.

const EX = {
  hack_squat:       { name: 'Hack squat',             range: [6, 10],  inc: 10, est: 90,   unit: 'lb plates added' },
  goblet_squat:     { name: 'Goblet squat',           range: [6, 10],  inc: 5,  est: 55,   unit: 'lb dumbbell' },
  incline_db_press: { name: 'Incline dumbbell press', range: [8, 12],  inc: 5,  est: 50,   unit: 'lb per dumbbell' },
  cs_row:           { name: 'Chest-supported row',    range: [8, 12],  inc: 5,  est: 45,   unit: 'lb per dumbbell' },
  lateral_raise:    { name: 'Lateral raise',          range: [12, 20], inc: 5,  est: 15,   unit: 'lb per dumbbell' },
  db_curl:          { name: 'Dumbbell curl',          range: [10, 15], inc: 5,  est: 20,   unit: 'lb per dumbbell' },
  cable_crunch:     { name: 'Cable crunch',           range: [10, 15], inc: 5,  est: null, unit: 'lb stack' },
  leg_press:        { name: 'Leg press',              range: [8, 12],  inc: 20, est: 180,  unit: 'lb plates added' },
  split_squat:      { name: 'Split squat',            range: [8, 12],  inc: 5,  est: 25,   unit: 'lb per dumbbell' },
  pullup:           { name: 'Pull-ups',               range: [6, 10],  inc: 5,  est: 20,   unit: 'lb added' },
  pulldown:         { name: 'Lat pulldown',           range: [6, 10],  inc: 10, est: 130,  unit: 'lb stack' },
  chest_press:      { name: 'Dumbbell chest press',   range: [8, 12],  inc: 5,  est: 55,   unit: 'lb per dumbbell' },
  ohp:              { name: 'Overhead press',         range: [8, 12],  inc: 5,  est: 60,   unit: 'lb barbell' },
  rdl:              { name: 'Romanian deadlift',      range: [8, 10],  inc: 10, est: 135,  unit: 'lb barbell' },
  pushdown:         { name: 'Triceps pushdown',       range: [10, 15], inc: 5,  est: null, unit: 'lb stack' },
  hanging_leg_raise:{ name: 'Hanging leg raise',      range: [10, 20], inc: 0,  repsOnly: true },
  // add-ons
  leg_curl:         { name: 'Leg curl',               range: [10, 15], inc: 10, est: null, unit: 'lb stack', addon: 'Hamstrings' },
  calf_raise:       { name: 'Calf raise',             range: [10, 15], inc: 10, est: null, unit: 'lb', addon: 'Calves' },
  reverse_pec_deck: { name: 'Reverse pec deck',       range: [12, 20], inc: 5,  est: null, unit: 'lb stack', addon: 'Rear delts' },
  side_bend:        { name: 'Side bend',              range: [12, 15], inc: 5,  est: null, unit: 'lb dumbbell', addon: 'Obliques' },
  back_extension:   { name: 'Back extension',         range: [10, 15], inc: 5,  est: 0,    unit: 'lb added', addon: 'Lower back, glutes' },
};

const WORKOUTS = {
  A: { label: 'Workout A', focus: 'Squat · Push · Pull · Arms · Core', items: [
    { slot: '1',  opts: ['hack_squat', 'goblet_squat'], rest: 90 },
    { slot: '2a', opts: ['incline_db_press'] },
    { slot: '2b', opts: ['cs_row'], rest: 90 },
    { slot: '3a', opts: ['lateral_raise'] },
    { slot: '3b', opts: ['db_curl'], rest: 90 },
    { slot: '4',  opts: ['cable_crunch'], rest: 60 },
  ]},
  B: { label: 'Workout B', focus: 'Legs · Pull · Press · Hinge · Core', items: [
    { slot: '1',  opts: ['leg_press', 'split_squat'], rest: 90 },
    { slot: '2a', opts: ['pullup', 'pulldown'] },
    { slot: '2b', opts: ['chest_press', 'ohp'], rest: 90 },
    { slot: '3a', opts: ['rdl'] },
    { slot: '3b', opts: ['pushdown'], rest: 90 },
    { slot: '4',  opts: ['hanging_leg_raise'], rest: 60 },
  ]},
};
const ADDONS = ['leg_curl', 'calf_raise', 'reverse_pec_deck', 'side_bend', 'back_extension'];

// No-gym workout: each movement climbs a ladder of harder variations.
// Start levels reflect 42 push-ups / 20 pull-ups / 3:03 plank PRs, minus some detraining.
const BW = {
  bw_push:  { name: 'Push', range: [8, 15], start: 2, levels: ['Incline push-up', 'Push-up', 'Deficit push-up', 'Feet-elevated push-up', 'Archer push-up (each side)'] },
  bw_legs:  { name: 'Legs', range: [8, 15], start: 1, levels: ['Split squat (each leg)', 'Rear-foot-elevated split squat', 'RFE split squat, backpack', 'Shrimp squat (each leg)'] },
  bw_row:   { name: 'Row',  range: [8, 15], start: 1, levels: ['Towel door row', 'Inverted row, knees bent', 'Inverted row, legs straight', 'Feet-elevated inverted row'] },
  bw_pull:  { name: 'Pull', range: [6, 12], start: 1, levels: ['Negative pull-up (5 sec down)', 'Pull-up', 'Pull-up, loaded backpack'] },
  bw_hinge: { name: 'Hinge', range: [10, 15], start: 2, levels: ['Glute bridge', 'Single-leg glute bridge', 'Single-leg RDL', 'Single-leg RDL, backpack'] },
  bw_core:  { name: 'Core', range: [30, 60], secs: true, start: 1, levels: ['Plank', 'Side plank (each side)', 'Long-lever plank', 'Body saw'] },
};
const BW_ORDER = ['bw_push', 'bw_legs', 'bw_row', 'bw_pull', 'bw_hinge', 'bw_core'];

// Guided runs, general fitness: easy aerobic work that supports lifting.
// Advance a step when a run felt 6/10 or easier; repeat if 8+.
const RUNS = [
  { title: 'Easy 20',            mins: 20, desc: 'Conversational pace the whole way. If you can\'t speak in full sentences, slow down or walk briefly.' },
  { title: 'Easy 22',            mins: 22, desc: 'Same easy pace. Finish feeling like you could keep going.' },
  { title: 'Easy 24',            mins: 24, desc: 'Easy pace. Relaxed shoulders, short quick steps.' },
  { title: 'Easy 22 + 4 strides',mins: 25, desc: '22 min easy, then 4 × 20 sec strides: build to fast-but-relaxed, walk 60 sec between.' },
  { title: 'Easy 26',            mins: 26, desc: 'Easy pace throughout.' },
  { title: 'Easy 28',            mins: 28, desc: 'Easy pace throughout.' },
  { title: 'Easy 30',            mins: 30, desc: 'You\'ve reached the target. Easy, conversational, 30 min.' },
  { title: 'Easy 24 + 6 strides',mins: 30, desc: '24 min easy, then 6 × 20 sec strides with 60 sec walks.' },
];
// After the ladder, rotate through these.
const RUNS_MAINTAIN = [
  { title: 'Easy 30',            mins: 30, desc: 'Easy, conversational, 30 min.' },
  { title: 'Easy 24 + 6 strides',mins: 30, desc: '24 min easy, then 6 × 20 sec strides with 60 sec walks.' },
  { title: 'Steady finish',      mins: 30, desc: '25 min easy, last 5 min at a steady pace (7/10, short sentences only).' },
];

const MOBILITY = {
  hips: { name: 'Hips & hamstrings', steps: [
    ['90/90 hip switches', 60, 'Sit tall, rotate knees side to side slowly.'],
    ['Couch stretch, left', 45, 'Squeeze glute, tuck pelvis.'], ['Couch stretch, right', 45, 'Squeeze glute, tuck pelvis.'],
    ['Pigeon, left', 45, 'Hips square, breathe into the stretch.'], ['Pigeon, right', 45, 'Hips square, breathe into the stretch.'],
    ['Hamstring floss, left', 45, 'On back, straighten and bend the raised leg.'], ['Hamstring floss, right', 45, 'On back, straighten and bend the raised leg.'],
    ['Deep squat hold', 60, 'Heels down, elbows push knees out.'],
  ]},
  upper: { name: 'Upper back & shoulders', steps: [
    ['Cat-cow', 45, 'Move one vertebra at a time.'],
    ['Thread the needle, left', 45, 'Reach through, rotate from mid-back.'], ['Thread the needle, right', 45, 'Reach through, rotate from mid-back.'],
    ['Open book, left', 45, 'Knees stacked, follow the hand with your eyes.'], ['Open book, right', 45, 'Knees stacked, follow the hand with your eyes.'],
    ['Doorway pec stretch', 45, 'Elbow at shoulder height, step through.'],
    ['Child\'s pose with lat reach', 60, 'Walk hands to one side, then the other.'],
    ['Wall slides', 45, 'Back flat on wall, slide arms up slowly.'],
  ]},
  full: { name: 'Quick full body', steps: [
    ['Cat-cow', 40, 'Slow and controlled.'],
    ['World\'s greatest stretch, left', 40, 'Lunge, elbow to instep, rotate open.'], ['World\'s greatest stretch, right', 40, 'Lunge, elbow to instep, rotate open.'],
    ['Couch stretch, left', 40, 'Squeeze glute.'], ['Couch stretch, right', 40, 'Squeeze glute.'],
    ['Thread the needle, left', 40, 'Rotate from mid-back.'], ['Thread the needle, right', 40, 'Rotate from mid-back.'],
    ['Deep squat hold', 60, 'Heels down, chest up.'],
  ]},
};

const ACTIVITIES = ['Tennis', 'Pickleball', 'Basketball', 'Walk', 'Hike', 'Bike', 'Swim', 'Sports', 'Other'];

// Weekday plan (0 = Sun). Gym days alternate A/B by what you did last.
const WEEK = { 0: 'rest', 1: 'gym', 2: 'rest', 3: 'gym', 4: 'rest', 5: 'gym', 6: 'run' };
