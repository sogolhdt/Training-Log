export interface Exercise {
  name: string;
  sets: number;
  /** [min, max] reps, or 'max' for as many as possible */
  reps: [number, number] | 'max';
  eachSide?: boolean;
  /** Big compound lift: longer rest */
  compound?: boolean;
  leftFirst?: boolean;
  cue?: string;
}

export const EXERCISES = {
  hipthrust: { name: 'Barbell hip thrust', sets: 4, reps: [6, 10], compound: true, cue: 'Pause 1 sec at the top, chin tucked, ribs down.' },
  rdl: { name: 'Romanian deadlift', sets: 3, reps: [8, 10], compound: true, cue: 'Push the hips back, slow on the way down.' },
  bss: { name: 'Bulgarian split squat', sets: 3, reps: [8, 12], eachSide: true, compound: true, cue: 'Lean the torso forward a little to bias the glutes.' },
  backext: { name: '45° back extension', sets: 3, reps: [12, 15], cue: 'Round the upper back, squeeze the glutes, toes turned out.' },
  cableabd: { name: 'Cable standing hip abduction', sets: 3, reps: [12, 15], eachSide: true, cue: 'Slow, no swinging. Side glutes.' },
  squat: { name: 'Squat (barbell or hack)', sets: 4, reps: [6, 10], compound: true, cue: 'As deep as you can with a neutral back.' },
  bstance: { name: 'B-stance / single-leg hip thrust', sets: 3, reps: [10, 12], eachSide: true, compound: true, cue: 'Drive through the front heel.' },
  lunge: { name: 'Deficit reverse lunge / high step-up', sets: 3, reps: [10, 10], eachSide: true, cue: 'Don’t push off the back foot.' },
  abdup: { name: 'Machine hip abduction — upright', sets: 2, reps: [15, 20], cue: 'Sit tall.' },
  abdlean: { name: 'Machine hip abduction — leaning forward', sets: 2, reps: [15, 20], cue: 'Leaning shifts the work to the upper/side glutes.' },
  hamcurl: { name: 'Lying hamstring curl', sets: 3, reps: [10, 12], cue: 'Control the lowering.' },
  bander: { name: 'Band external rotation (towel under arm)', sets: 3, reps: [15, 15], leftFirst: true, cue: 'Elbow pinned to the towel, rotate out slowly.' },
  sler: { name: 'Side-lying dumbbell external rotation', sets: 2, reps: [12, 15], leftFirst: true, cue: '1–3 kg. Slow and strict.' },
  ytraise: { name: 'Prone Y + T raise (incline bench)', sets: 2, reps: [10, 10], cue: 'Very light or no weight. 10 Y then 10 T.' },
  pushplus: { name: 'Push-up plus / serratus wall slide', sets: 2, reps: [10, 12], cue: 'Push the shoulder blades apart at the top.' },
  facepull: { name: 'Face pull', sets: 3, reps: [15, 15], cue: 'Pull to the forehead, thumbs back.' },
  facepullb: { name: 'Band face pull / pull-apart', sets: 3, reps: [15, 15], cue: 'Light band, squeeze between the shoulder blades.' },
  pulldown: { name: 'Lat pulldown', sets: 3, reps: [8, 12], compound: true, cue: 'Chest up, elbows to the back pockets.' },
  csrow: { name: 'Chest-supported row', sets: 3, reps: [10, 10], compound: true, cue: 'Pause with the blades squeezed.' },
  incdb: { name: 'Incline DB press, neutral grip', sets: 3, reps: [8, 12], compound: true, leftFirst: true, cue: 'Palms facing. Pain-free range only on the left.' },
  cablerow: { name: 'Seated cable row', sets: 2, reps: [12, 12], cue: 'Tall chest, no rocking.' },
  triceps: { name: 'Triceps (pushdown or similar)', sets: 2, reps: [12, 12] },
  biceps: { name: 'Biceps curl', sets: 2, reps: [12, 12] },
  slabd: { name: 'Side-lying hip abduction', sets: 3, reps: [15, 20], eachSide: true, cue: 'Leg slightly behind you, toes pointing slightly down. Glute minimus.' },
  sideplank: { name: 'Side plank + top-leg raise', sets: 2, reps: [8, 10], eachSide: true, cue: 'Hips high, lift the top leg slowly.' },
  pullup: { name: 'Assisted pull-up or pulldown', sets: 3, reps: [8, 10], compound: true },
  sarow: { name: 'Single-arm cable row', sets: 3, reps: [12, 12], eachSide: true, leftFirst: true },
  pushup: { name: 'Push-ups', sets: 3, reps: 'max', cue: 'As many clean reps as you can.' },
  reardelt: { name: 'Rear-delt fly', sets: 2, reps: [15, 15], cue: 'Light, lead with the elbows.' },
  kickback: { name: 'Cable kickback', sets: 3, reps: [12, 15], eachSide: true, cue: 'Squeeze at the top, don’t arch the low back.' },
  bandbridge: { name: 'Banded glute bridge', sets: 2, reps: [20, 25], cue: 'High reps, knees out against the band.' },
} satisfies Record<string, Exercise>;

export type ExerciseId = keyof typeof EXERCISES;
export const ex = (id: string): Exercise => (EXERCISES as Record<string, Exercise>)[id];

/** An exercise slot in a day, optionally overriding the set count. */
export interface Slot {
  id: ExerciseId;
  sets?: number;
}
export interface Block {
  title: string;
  slots: Slot[];
}
export interface Day {
  key: string;
  /** 0 = Sunday … 6 = Saturday; null for an any-day session */
  weekday: number | null;
  name: string;
  sub: string;
  bonus?: boolean;
  shoulderCheck?: boolean;
  blocks: Block[];
}

const s = (...ids: (ExerciseId | [ExerciseId, number])[]): Slot[] =>
  ids.map((i) => (Array.isArray(i) ? { id: i[0], sets: i[1] } : { id: i }));

const REHAB: Block = { title: 'Shoulder rehab — first, left side first', slots: s('bander', 'sler', 'ytraise', 'pushplus', 'facepull') };

export const DAYS: Day[] = [
  { key: 'sun', weekday: 0, name: 'Lower A', sub: 'Heavy glutes & hamstrings', blocks: [{ title: 'Main work', slots: s('hipthrust', 'rdl', 'bss', 'backext', 'cableabd') }] },
  {
    key: 'tue', weekday: 2, name: 'Upper A', sub: 'Shoulder rehab + upper + side glutes', shoulderCheck: true,
    blocks: [REHAB, { title: 'Upper A', slots: s('pulldown', 'csrow', 'incdb', 'cablerow', 'triceps', 'biceps') }, { title: 'Side-glute finisher', slots: s('slabd', ['sideplank', 2]) }],
  },
  { key: 'thu', weekday: 4, name: 'Lower B', sub: 'Quads & side glutes', blocks: [{ title: 'Main work', slots: s('squat', 'bstance', 'lunge', 'abdup', 'abdlean', 'hamcurl') }] },
  {
    key: 'fri', weekday: 5, name: 'Upper B + pump', sub: 'Bonus day: glute work stays light', bonus: true, shoulderCheck: true,
    blocks: [REHAB, { title: 'Upper B', slots: s('pullup', 'sarow', 'pushup', 'reardelt') }, { title: 'Glute pump — light, 2–3 reps left', slots: s('slabd', 'kickback', ['sideplank', 3], 'bandbridge') }],
  },
  { key: 'home', weekday: null, name: 'Home shoulder', sub: '10 min with a band, on 3-day weeks', shoulderCheck: true, blocks: [{ title: 'Band work', slots: s('bander', 'facepullb') }] },
];

export const dayByKey = (k: string) => DAYS.find((d) => d.key === k) ?? DAYS[0];
export const slotsOf = (d: Day) => d.blocks.flatMap((b) => b.slots).map((sl) => ({ id: sl.id, sets: sl.sets ?? ex(sl.id).sets }));
export const repsLabel = (e: Exercise, sets: number) =>
  `${sets} × ${e.reps === 'max' ? 'max' : e.reps[0] === e.reps[1] ? e.reps[0] : `${e.reps[0]}–${e.reps[1]}`}${e.eachSide ? ' each' : ''}`;
export const restSeconds = (e: Exercise) => (e.compound ? 150 : 75);
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dayLabel = (d: Day) => (d.weekday === null ? 'Extra' : WD[d.weekday]) + (d.bonus ? ' · bonus' : '');

export function defaultDayKey(now = new Date()): string {
  const wd = now.getDay();
  for (let i = 0; i < 7; i++) {
    const d = DAYS.find((x) => x.weekday === (wd + i) % 7);
    if (d) return d.key;
  }
  return DAYS[0].key;
}

export function phaseFor(week: number): string {
  if (week <= 3) return 'Stop every set with 2–3 good reps left. Tendons are catching up.';
  if (week <= 8) return 'Stop 1–2 reps short. Top of the range on every set → add weight next time.';
  return 'Block done. Time to review the plan and set new targets.';
}
