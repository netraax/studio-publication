import { Metadata } from 'next';
import { StudioAccountsComponent } from '@gitroom/frontend/components/social-studio/studio-accounts.component';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Comptes et connexions — Studio Publication',
  description: 'Gestion des projets, comptes sociaux et connexions',
};

export default function StudioAccountsPage() {
  return <StudioAccountsComponent />;
}
