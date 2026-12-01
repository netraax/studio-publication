export const dynamic = 'force-dynamic';
import { SocialStudioComponent } from '@gitroom/frontend/components/social-studio/social-studio.component';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Vintalyze Social Media Studio',
  description: 'Configuration et pilotage des publications sociales Vintalyze',
};

export default async function Index() {
  return <SocialStudioComponent />;
}
