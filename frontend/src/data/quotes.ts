export const FITNESS_QUOTES: readonly string[] = [
  "Your body can stand almost anything. It's your mind that you have to convince. Believe in your strength.",
  'Discipline weighs ounces, while regret weighs tons.',
  'Strength is built in the reps nobody sees.',
  'Show up when motivation disappears; that is where change begins.',
  'Consistency beats intensity when intensity cannot be repeated.',
  'Master the basics long enough and they become your superpower.',
  'Every hard rep is a quiet vote for the athlete you are becoming.',
  'Form first, ego last, progress forever.',
  'You do not have to be extreme, just relentlessly consistent.',
  'Sweat is the ink that rewrites what you think is possible.',
  'Control the tempo and you control the lift.',
  'The bar never lies about the work you put in.',
  'Small daily improvements compound into undeniable strength.',
  'Comfort is the quiet rival of potential.',
  'Respect the warm-up; it protects every PR ahead of you.',
  'Pain of effort fades in minutes; pride of discipline lasts all day.',
  'Fall in love with the process and the physique will follow.',
  'Strong habits outlast fleeting goals.',
  'Chase clean technique before chasing heavy plates.',
  'Your future self is watching what you choose to do today.',
  'Momentum starts the moment you refuse to hit snooze.',
  'Train your weaknesses until they stop deciding your limits.',
  'Energy creates energy; start moving and watch the fog clear.',
  'One focused hour beats three distracted ones.',
  'Progress is rarely linear, but effort is always cumulative.',
  'Breathing steady under pressure is a skill forged under load.',
  'Do the next right rep, not the whole workout in your head.',
  'Recovery is not laziness; it is where adaptation happens.',
  'Mobility turns raw strength into usable athleticism.',
  'Your floor today is the ceiling you used to chase.',
  'Stop negotiating with the voice that wants to quit early.',
  'Great athletes repeat ordinary habits with extraordinary focus.',
  'Earned confidence hits differently than borrowed motivation.',
  'Push past discomfort, never past integrity of movement.',
  'Gravity keeps you honest; patience makes you strong.',
  'When the set gets loud, make your focus louder.',
  'Build a body that performs as well as it looks.',
  'Every drop of effort deposits strength into tomorrow.',
  'You cannot cheat the grind; the scoreboard keeps receipts.',
  'Finish the set you promised yourself before you racked up.',
  'Strength grows outside the rep range that feels easy.',
  'A calm mind lifts heavier than a frantic one.',
  'Do not wait to feel ready; action builds readiness.',
  'Respect your joints and they will carry you for decades.',
  'The hardest weight to lift is often the first step through the door.',
  'Good sleep is the strongest legal recovery tool on earth.',
  'Fuel your training like the goal actually matters to you.',
  'Slow eccentrics expose truth fast and build iron fast.',
  'Be stubborn about your standards and flexible about your path.',
  'Every missed rep teaches you something a flawless one cannot.',
  'Hydrate, brace, drive, repeat.',
  'Comparison steals focus from the only competition that counts: yesterday.',
  'You are one workout away from shifting your entire mood.',
  'Make excuses quieter and execution louder.',
  'Power begins with stability; lock down the core first.',
  'Excellence is a stack of well-executed fundamentals.',
  'The clock moves anyway—spend the hour building yourself.',
  'Hold the pose when every muscle asks you to drop.',
  'Real endurance is staying composed when your lungs burn.',
  'Don’t rush the rep; own every inch of the range.',
  'Strong legs anchor strong willpower.',
  'Tension is a weapon when you know where to place it.',
  'Show your ambition through your calendar, not your captions.',
  'A bad workout still beats a zero workout every single time.',
  'Quality reps today prevent forced rest weeks tomorrow.',
  'Stay humble enough to learn and hungry enough to climb.',
  'Let your consistency make the noise for you.',
  'Balance turns force into grace.',
  'The mirror lags behind the work by weeks—keep going anyway.',
  'You only fail the lift when you stop believing you can move it.',
  'Train smart enough to be dangerous at seventy.',
  'Grit is deciding the answer before the fatigue arrives.',
  'Clean movement feels effortless because it took effort to learn.',
  'Protect your streak like it protects your identity.',
  'Focus on depth, alignment, and control; the numbers will obey.',
  'Every sprint teaches your lungs there is one more gear.',
  'Strong backs carry more than iron.',
  'Never trade long-term health for a short-term rush.',
  'Track your numbers so progress stops being a guess.',
  'Breathe out the doubt and brace for the pull.',
  'Athleticism is strength paired with coordination and curiosity.',
  'Your standards define your ceiling more than your genetics.',
  'Keep the promises you make to yourself when nobody is clapping.',
  'Tired is a feeling, not a final verdict.',
  'Build routines so strong that bad days cannot break them.',
  'Intensity sparks growth; consistency cements it.',
  'Lift with purpose, stretch with patience, live with power.',
  'Each rep is a conversation between willpower and gravity.',
  'Master your bodyweight before asking the world to respect your strength.',
  'Great posture is silent power you carry into every room.',
  'Leave the gym knowing you left honesty on the floor.',
  'Soreness fades; capability stays.',
  'Choose progress over perfection on every single training day.',
  'The grind respects the people who keep returning.',
  'Focus narrows the noise until only the movement remains.',
  'Build stamina for the days life tests your pace.',
  'Trust the reps you banked when doubt knocks at the door.',
  'Strength is quiet composure when the bar feels heavy.',
  'Start where you are, lift what you can, improve every week.',
  'Believe in the work, honor the form, earn the result.',
];

/**
 * Generates a Fisher-Yates shuffled queue of indices in [0, length - 1].
 * When `excludeFirst` is provided (and length > 1), guarantees the first
 * popped index is not equal to `excludeFirst` so consecutive cycles never repeat.
 */
export function createShuffledQueue(length: number, excludeFirst?: number): number[] {
  const indices = Array.from({ length }, (_, idx) => idx);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }

  if (length > 1 && excludeFirst !== undefined && indices[0] === excludeFirst) {
    const swapIdx = 1 + Math.floor(Math.random() * (length - 1));
    const tmp = indices[0];
    indices[0] = indices[swapIdx];
    indices[swapIdx] = tmp;
  }

  return indices;
}
