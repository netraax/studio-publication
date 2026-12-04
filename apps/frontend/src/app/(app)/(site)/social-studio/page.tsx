export const dynamic = 'force-dynamic';
import { SocialStudioComponent } from '@gitroom/frontend/components/social-studio/social-studio.component';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Studio Publication',
  description: 'Pilotage éditorial, publications et analytics sociaux',
};

export default async function Index() {
  return <SocialStudioComponent />;
}
