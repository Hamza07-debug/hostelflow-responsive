// Shared components. Each one matches a component in the Figma Design System page.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ICONS, type IconName } from './icons';
import { ApiError, type Status } from './data';

export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 -960 960 960" aria-hidden="true" focusable="false">
      <path fill="currentColor" d={ICONS[name]} />
    </svg>
  );
}

// ---------- navigation helpers (hash router) ----------
export function go(path: string) { window.location.hash = path; }
export function useRoute(): string {
  const read = () => window.location.hash.replace(/^#/, '') || '/';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOnline(true), down = () => setOnline(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  return online;
}

// ---------- data loading with a saved copy for offline use ----------
export interface Loaded<T> { data: T | null; loading: boolean; error: ApiError | null; stale: boolean; reload: () => void; }
let sessionExpiredHandler: () => void = () => {};
export function onSessionExpired(fn: () => void) { sessionExpiredHandler = fn; }
export function reportError(e: unknown): ApiError {
  const err = e instanceof ApiError ? e : new ApiError('SERVER', 'The hostel system did not answer.');
  if (err.code === 'SESSION') sessionExpiredHandler();
  return err;
}

export function useLoad<T>(key: string, fn: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: ApiError | null; stale: boolean }>({ data: null, loading: true, error: null, stale: false });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then((data) => {
      if (!alive) return;
      try { sessionStorage.setItem('cache:' + key, JSON.stringify(data)); } catch { /* ignore */ }
      setState({ data, loading: false, error: null, stale: false });
    }).catch((e) => {
      if (!alive) return;
      const error = reportError(e);
      let saved: T | null = null;
      if (error.code === 'OFFLINE') { try { const raw = sessionStorage.getItem('cache:' + key); saved = raw ? (JSON.parse(raw) as T) : null; } catch { saved = null; } }
      setState({ data: saved, loading: false, error, stale: saved !== null });
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

// ---------- flash message shown on the next screen ----------
let flash: string | null = null;
export function setFlash(message: string) { flash = message; }
export function peekFlash(): string | null { return flash; }
export function clearFlash() { flash = null; }

// ---------- components ----------
export function Button({ kind = 'primary', loading, disabled, full = true, onClick, children, type = 'button' }: {
  kind?: 'primary' | 'secondary' | 'text'; loading?: boolean; disabled?: boolean; full?: boolean; onClick?: () => void; children: ReactNode; type?: 'button' | 'submit';
}) {
  return (
    <button type={type} className={`btn btn-${kind}${full ? ' btn-full' : ''}`} disabled={disabled || loading} aria-busy={loading || undefined} onClick={onClick}>
      {loading && <span className="spinner spinner-sm" aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}

export function Field({ id, label, value, onChange, onBlur, error, helper, type = 'text', placeholder, disabled, autoComplete, trailing }: {
  id: string; label: string; value: string; onChange: (v: string) => void; onBlur?: () => void; error?: string; helper?: string;
  type?: string; placeholder?: string; disabled?: boolean; autoComplete?: string; trailing?: ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={`field-box${error ? ' has-error' : ''}${disabled ? ' is-disabled' : ''}`}>
        <input id={id} type={type} value={value} placeholder={placeholder} disabled={disabled} autoComplete={autoComplete}
          aria-invalid={!!error} aria-describedby={id + '-msg'} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
        {error ? <Icon name="error" className="c-error" /> : trailing}
      </div>
      <p id={id + '-msg'} className={error ? 'field-msg is-error' : 'field-msg'} role={error ? 'alert' : undefined}>
        {error && <Icon name="error" size={16} />}{error || helper}
      </p>
    </div>
  );
}

const BANNER_ICON: Record<string, IconName> = { info: 'info', warn: 'schedule', error: 'error', success: 'check_circle', offline: 'wifi_off' };
export function Banner({ kind, title, children }: { kind: 'info' | 'warn' | 'error' | 'success' | 'offline'; title: string; children?: ReactNode }) {
  return (
    <div className={`banner banner-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon name={BANNER_ICON[kind]} />
      <div><p className="banner-title">{title}</p>{children && <p className="banner-body">{children}</p>}</div>
    </div>
  );
}
export function OfflineBanner() {
  return <Banner kind="offline" title="No internet connection">You are seeing saved information. It may be out of date.</Banner>;
}

const STATUS_ICON: Record<Status, IconName> = { Pending: 'schedule', 'In Progress': 'autorenew', Resolved: 'task_alt' };
export function StatusChip({ status }: { status: Status }) {
  return <span className={`chip chip-${status.replace(' ', '').toLowerCase()}`}><Icon name={STATUS_ICON[status]} size={16} />{status}</span>;
}

export function ListCard({ title, meta, status, onClick }: { title: string; meta: string; status?: Status; onClick?: () => void }) {
  return (
    <button type="button" className="card list-card" onClick={onClick}>
      <span className="list-card-text">
        <span className="list-card-title">{title}</span>
        <span className="list-card-meta">{meta}</span>
        {status && <StatusChip status={status} />}
      </span>
      <Icon name="chevron_right" className="c-text2" />
    </button>
  );
}

export function Snackbar({ kind = 'success', message, action, onAction, onClose }: { kind?: 'success' | 'error'; message: string; action?: string; onAction?: () => void; onClose: () => void }) {
  useEffect(() => { const t = setTimeout(onClose, 5000); return () => clearTimeout(t); }, [message, onClose]);
  return (
    <div className="snackbar" role="status">
      <Icon name={kind === 'success' ? 'check_circle' : 'error'} />
      <span className="snackbar-msg">{message}</span>
      {action && <button type="button" className="snackbar-action" onClick={onAction}>{action}</button>}
    </div>
  );
}

export function Dialog({ title, body, cancel, confirm, onCancel, onConfirm }: { title: string; body: string; cancel?: string; confirm: string; onCancel?: () => void; onConfirm: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);

  // Focus trap
  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    const focusable = el.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    first?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      if (e.shiftKey) { if (document.activeElement === first) { e.preventDefault(); last?.focus(); } }
      else { if (document.activeElement === last) { e.preventDefault(); first?.focus(); } }
    };
    el.addEventListener('keydown', trap);
    return () => el.removeEventListener('keydown', trap);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && onCancel) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="scrim" onClick={onCancel} role="presentation">
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-title" aria-describedby="dlg-body"
        ref={dialogRef} onClick={(e) => e.stopPropagation()}>
        <h2 id="dlg-title">{title}</h2>
        <p id="dlg-body">{body}</p>
        <div className="dialog-actions">
          {cancel && <Button kind="text" full={false} onClick={onCancel}>{cancel}</Button>}
          <Button full={false} onClick={onConfirm}>{confirm}</Button>
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, body, action, onAction, problem, children }: { icon: IconName; title: string; body: string; action?: string; onAction?: () => void; problem?: boolean; children?: ReactNode }) {
  return (
    <div className="empty">
      <span className={`empty-icon${problem ? ' is-problem' : ''}`} aria-hidden="true"><Icon name={icon} size={36} /></span>
      <h2>{title}</h2>
      <p>{body}</p>
      {action && <Button full={false} onClick={onAction}>{action}</Button>}
      {children}
    </div>
  );
}

// The shared S-24 / S-25 pattern: what to show when loading failed.
export function LoadProblem({ error, what, onRetry, home }: { error: ApiError; what: string; onRetry: () => void; home: string }) {
  if (error.code === 'OFFLINE') {
    return <EmptyState problem icon="wifi_off" title="No internet connection" body="Check Wi-Fi or mobile data, then try again." action="Try again" onAction={onRetry} />;
  }
  return (
    <EmptyState problem icon="cloud_off" title={"Couldn't load " + what} body="Check your internet connection and try again." action="Try again" onAction={onRetry}>
      <Button kind="text" full={false} onClick={() => go(home)}>Go to Home</Button>
    </EmptyState>
  );
}

export function Skeleton({ n = 3 }: { n?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: n }).map((_, i) => (
        <div className="card skeleton" key={i}>
          <span style={{ width: '60%', height: 16 }} />
          <span style={{ width: '40%', height: 12 }} />
          <span style={{ width: 84, height: 24, borderRadius: 12 }} />
        </div>
      ))}
    </div>
  );
}

export function AppBar({ title, back }: { title: string; back?: () => void }) {
  return (
    <header className="appbar">
      {back && <button type="button" className="icon-btn" aria-label="Back" onClick={back}><Icon name="arrow_back" /></button>}
      <h1 className={back ? '' : 'appbar-root'}>{title}</h1>
    </header>
  );
}

const TABS: Array<[string, string, IconName]> = [
  ['Home', '/home', 'home'],
  ['Mess', '/mess', 'restaurant'],
  ['Notices', '/notices', 'campaign'],
  ['Requests', '/requests', 'assignment'],
  ['Profile', '/profile', 'person'],
];

export function TabBar({ active, unread = 0 }: { active: string; unread?: number }) {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map(([label, path, icon]) => (
        <a key={label} href={'#' + path} className={label === active ? 'tab is-active' : 'tab'} aria-current={label === active ? 'page' : undefined}>
          <span className="tab-pill">
            <Icon name={icon} />
            {label === 'Notices' && unread > 0 && <span className="badge" aria-label={`${unread} unread`}>{unread}</span>}
          </span>
          <span>{label}</span>
        </a>
      ))}
    </nav>
  );
}

const STAFF_TABS: Array<[string, string, IconName]> = [
  ['Home', '/staff', 'home'],
  ['Pending Actions', '/staff/pending', 'pending_actions'],
  ['Mess Report', '/staff/report', 'bar_chart'],
  ['Announce', '/staff/announce', 'campaign'],
];

export function StaffBar({ active, onLogout, userName }: { active: string; onLogout: () => void; userName?: string }) {
  return (
    <>
      <header className="staffbar">
        <span className="brand">
          <Icon name="bed" size={22} />
          HostelFlow
        </span>
        <nav aria-label="Main">
          {STAFF_TABS.map(([label, path, icon]) => (
            <a key={label} href={'#' + path} className={label === active ? 'stab is-active' : 'stab'} aria-current={label === active ? 'page' : undefined}>
              <Icon name={icon} size={20} />
              {label}
            </a>
          ))}
        </nav>
        {userName && <span className="staffbar-user">{userName}</span>}
        <button type="button" className="icon-btn" aria-label="Log out" title="Log out" onClick={onLogout}><Icon name="logout" /></button>
      </header>
      <div className="desktop-topbar" aria-hidden="true">
        <p className="desktop-topbar-title">{active}</p>
      </div>
    </>
  );
}
