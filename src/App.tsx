// Routing, session handling and the app-wide states (session expired, not-built placeholder).
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import type { User } from './data';
import { AppBar, Button, Dialog, EmptyState, StaffBar, TabBar, go, onSessionExpired, useRoute } from './ui';
import { Home, Login, Mess, Requests, SubmitComplaint, Tracker } from './screens/student';
import { ComplaintManagement, PendingActions, StaffHome } from './screens/staff';

const homeOf = (u: User) => (u.role === 'student' ? '/home' : '/staff');

export default function App() {
  const route = useRoute();
  const [user, setUser] = useState<User | null | undefined>(undefined); // undefined = still checking
  const [expired, setExpired] = useState(false);
  const [askLogout, setAskLogout] = useState(false);

  useEffect(() => { api.currentUser().then(setUser); }, []);
  useEffect(() => { onSessionExpired(() => setExpired(true)); }, []);

  const logout = useCallback(async () => { await api.logout(); setUser(null); setAskLogout(false); go('/login'); }, []);

  // Route guard: signed-out users see Login; each role stays in its own section (FR-02).
  useEffect(() => {
    if (user === undefined) return;
    if (!user && route !== '/login') go('/login');
    else if (user && (route === '/' || route === '/login')) go(homeOf(user));
    else if (user && user.role === 'student' && route.startsWith('/staff')) go('/home');
    else if (user && user.role !== 'student' && !route.startsWith('/staff')) go('/staff');
  }, [user, route]);

  if (user === undefined) return (
    <div className="screen">
      <div className="center-load" role="status" aria-label="Loading HostelFlow">
        <span className="spinner" aria-hidden="true" />
        <p>Opening HostelFlow…</p>
      </div>
    </div>
  );

  let screen;
  if (!user) screen = <Login onDone={(u) => { setUser(u); setExpired(false); const back = sessionStorage.getItem('returnTo'); sessionStorage.removeItem('returnTo'); go(back && back !== '/login' ? back : homeOf(u)); }} />;
  else if (route === '/home') screen = <Home user={user} />;
  else if (route === '/mess') screen = <Mess />;
  else if (route === '/requests') screen = <Requests />;
  else if (route === '/requests/new') screen = <SubmitComplaint />;
  else if (route.startsWith('/requests/')) screen = <Tracker id={decodeURIComponent(route.slice('/requests/'.length))} />;
  else if (route === '/staff') screen = <StaffHome user={user} onLogout={() => setAskLogout(true)} />;
  else if (route === '/staff/pending') screen = <PendingActions user={user} onLogout={() => setAskLogout(true)} />;
  else if (route.startsWith('/staff/complaint/')) screen = <ComplaintManagement id={decodeURIComponent(route.slice('/staff/complaint/'.length))} user={user} onLogout={() => setAskLogout(true)} />;
  else screen = <NotBuilt user={user} route={route} onLogout={() => setAskLogout(true)} />;

  return (
    <>
      {screen}
      {askLogout && <Dialog title="Log out of HostelFlow?" body="You will need your roll number and password to log in again." cancel="Stay logged in" confirm="Log out" onCancel={() => setAskLogout(false)} onConfirm={logout} />}
      {expired && user && (
        <Dialog title="You have been logged out" body="For your security, HostelFlow logs out after a long time without use. Log in again to continue where you were." confirm="Log in again"
          onConfirm={() => { sessionStorage.setItem('returnTo', route); setExpired(false); setUser(null); go('/login'); }} />
      )}
    </>
  );
}

// Screens that are designed in Figma but outside the three core tasks.
const NAMES: Record<string, [string, string]> = {
  '/notices': ['Announcements', 'Notices'], '/profile': ['My Profile', 'Profile'], '/leave': ['Leave Request', 'Requests'],
  '/staff/report': ['Mess Report', 'Mess Report'], '/staff/announce': ['Announce', 'Announce'],
};
function NotBuilt({ user, route, onLogout }: { user: User; route: string; onLogout: () => void }) {
  const [title, tab] = NAMES[route] || ['Page not found', ''];
  const known = !!NAMES[route];
  const body = known ? 'This screen is designed in Figma. It is not part of the three core tasks, so it is not built in this version.' : 'This address does not match a HostelFlow screen.';
  const block = (
    <EmptyState icon="info" title={known ? title + ' is not built yet' : 'Page not found'} body={body} action="Go to Home" onAction={() => go(homeOf(user))}>
      {user.role === 'student' && route === '/profile' && <Button kind="text" full={false} onClick={onLogout}>Log out</Button>}
    </EmptyState>
  );
  if (user.role !== 'student') return <div className="screen wide"><StaffBar active={tab} onLogout={onLogout} userName={user.name} /><main className="content"><h1>{title}</h1>{block}</main></div>;
  return <div className="screen"><AppBar title={title} back={route === '/leave' ? () => history.back() : undefined} /><main className="content">{block}</main><TabBar active={tab} /></div>;
}
