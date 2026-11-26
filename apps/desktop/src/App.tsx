import { useEffect } from 'react';
import { HomeScreen } from './screens/HomeScreen';
import { ModuleScreen } from './screens/ModuleScreen';
import { ProfilesScreen } from './screens/ProfilesScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { useApp } from './shared/app-store';
import { Layout } from './shared/Layout';

export function App() {
  const { ready, theme, route, activeProfileId, hydrate } = useApp();

  useEffect(() => {
    hydrate().catch((e: unknown) => console.error('Failed to load settings', e));
  }, [hydrate]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  if (!ready) return null;

  // Every attempt belongs to a learner, so pick a profile before anything else.
  if (!activeProfileId) {
    return (
      <Layout>
        <ProfilesScreen />
      </Layout>
    );
  }

  return (
    <Layout>
      {route.screen === 'home' && <HomeScreen />}
      {route.screen === 'module' && <ModuleScreen key={route.moduleId} moduleId={route.moduleId} />}
      {route.screen === 'progress' && <ProgressScreen />}
      {route.screen === 'profiles' && <ProfilesScreen />}
    </Layout>
  );
}
