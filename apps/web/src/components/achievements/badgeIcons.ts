import { HUD, weaponIcon } from '../../lib/cs2/assets';
import type { BadgeId } from '../../lib/gamification';

/** Decorative CS2 icon per achievement (registry assets, aria-hidden). */
export const BADGE_ICON: Record<BadgeId, string> = {
  first_lesson: weaponIcon('deagle'),
  ten_lessons: weaponIcon('ak47'),
  first_quiz: weaponIcon('flashbang'),
  perfect_quiz: HUD.headshot,
  first_course: weaponIcon('awp'),
  three_courses: weaponIcon('m4a1_silencer'),
  certified: HUD.bomb,
  regular: HUD.timer,
};
