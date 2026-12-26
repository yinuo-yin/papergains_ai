import type { TabId } from '../../engine/layout';
import type { IconName } from '../ui/Icon';

export const TABS: { id: TabId; icon: IconName }[] = [
  { id: 'portfolio', icon: 'grid' },
  { id: 'earnings', icon: 'calendar' },
  { id: 'analytics', icon: 'chart' },
  { id: 'playground', icon: 'flask' },
];
