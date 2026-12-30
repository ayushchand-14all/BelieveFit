import calisthenicsImg from '../assets/images/disciplines/calisthenics.webp';
import powerliftingImg from '../assets/images/disciplines/powerlifting.webp';
import cardioImg from '../assets/images/disciplines/cardio.webp';
import yogaImg from '../assets/images/disciplines/yoga.webp';
import bodybuildingImg from '../assets/images/disciplines/bodybuilding.webp';
import gymnasticsImg from '../assets/images/disciplines/gymnastics.webp';

export interface DisciplineItem {
  id: 'calisthenics' | 'powerlifting' | 'cardio' | 'yoga' | 'bodybuilding' | 'gymnastics';
  title: string;
  badge: string;
  imageUrl: string;
  imageAlt: string;
  keywords: readonly string[];
}

export const DISCIPLINES: readonly DisciplineItem[] = [
  {
    id: 'calisthenics',
    title: 'CALISTHENICS',
    badge: 'BODYWEIGHT MASTERY',
    imageUrl: calisthenicsImg,
    imageAlt: 'Calisthenics athlete holding a full horizontal planche on outdoor parallel bars at dusk',
    keywords: ['calisthenics', 'bodyweight', 'planche', 'bars', 'pullup', 'pushup', 'dip', 'street workout'],
  },
  {
    id: 'powerlifting',
    title: 'POWERLIFTING',
    badge: 'FEATURED / HIGH INTENSITY',
    imageUrl: powerliftingImg,
    imageAlt: 'Powerlifter chalked up and gripping a loaded barbell before a heavy deadlift in an iron gym',
    keywords: ['powerlifting', 'deadlift', 'squat', 'bench', 'barbell', 'strength', 'heavy', 'lift'],
  },
  {
    id: 'cardio',
    title: 'CARDIO',
    badge: 'SPEED / ENDURANCE',
    imageUrl: cardioImg,
    imageAlt: 'Sprinter driving hard down a red athletic running track under golden-hour stadium lights',
    keywords: ['cardio', 'sprint', 'running', 'track', 'endurance', 'conditioning', 'hiit', 'speed', 'stamina'],
  },
  {
    id: 'yoga',
    title: 'YOGA',
    badge: 'MOBILITY / BALANCE',
    imageUrl: yogaImg,
    imageAlt: 'Athlete holding a dancer yoga pose on a dark mat in a warm sunlit minimalist studio',
    keywords: ['yoga', 'mobility', 'balance', 'flexibility', 'stretch', 'flow', 'mindfulness', 'recovery'],
  },
  {
    id: 'bodybuilding',
    title: 'BODYBUILDING',
    badge: 'HYPERTROPHY / STRENGTH',
    imageUrl: bodybuildingImg,
    imageAlt: 'Bodybuilder performing dumbbell curls under warm amber rim lighting in a dark gym',
    keywords: ['bodybuilding', 'hypertrophy', 'muscle', 'dumbbell', 'physique', 'curl', 'volume', 'aesthetics'],
  },
  {
    id: 'gymnastics',
    title: 'GYMNASTICS',
    badge: 'CONTROL / AGILITY',
    imageUrl: gymnasticsImg,
    imageAlt: 'Gymnast holding a strict iron cross on wooden rings beneath a warm arena spotlight',
    keywords: ['gymnastics', 'rings', 'iron cross', 'control', 'agility', 'handstand', 'acrobatics', 'core'],
  },
];
