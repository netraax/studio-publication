import { Metadata } from 'next';
import { StudioStatisticsComponent } from '@gitroom/frontend/components/social-studio/studio-statistics.component';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Statistiques — Studio Publication',
  description: 'Statistiques avancées des publications sociales réelles',
};

export default function StudioStatisticsPage() {
  return <StudioStatisticsComponent />;
}
