import { Metadata } from 'next';
import { StudioPublicationsComponent } from '@gitroom/frontend/components/social-studio/studio-publications.component';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Publications — Studio Publication',
  description: 'Liste, recherche et analyse des publications sociales réelles',
};

export default function StudioPublicationsPage() {
  return <StudioPublicationsComponent />;
}
