// Warden screens for T3 (update a complaint status): S-12, S-13, S-16.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { ApiError, MSG, ago, validNote, type Complaint, type Status, type User } from '../data';
import { Banner, Button, Dialog, EmptyState, Icon, ListCard, LoadProblem, OfflineBanner, Skeleton, Snackbar, StaffBar, clearFlash, go, peekFlash, reportError, useLoad, useOnline } from '../ui';

const rowMeta = (c: Complaint) => `${c.id} · ${c.studentName} · ${c.room} · ${ago(c.createdAt)}`;

// ---------- S-12 Home (pending-work queue) ----------
export function StaffHome({ user, onLogout }: { user: User; onLogout: () => void }) {
  const { data, loading, error, stale, reload } = useLoad('queue', () => api.queue());
  const hour = new Date().getHours();
  const greeting = (hour < 12 ? 'Good morning, ' : hour < 17 ? 'Good afternoon, ' : 'Good evening, ') + user.name;
  return (
    <div className="screen wide">
      <StaffBar active="Home" onLogout={onLogout} userName={user.name} />
      <main className="content">
        {stale && <OfflineBanner />}
        <h1>{greeting}</h1>
        {loading && !data && <Skeleton n={3} />}
        {error && !data && <LoadProblem error={error} what="the pending work" onRetry={reload} home="/staff" />}
        {data && (
          <>
            <div className="stats">
              <div className="card stat"><Icon name="schedule" /><b>{data.pending}</b><span className="caption">Pending complaints</span></div>
              <div className="card stat"><Icon name="autorenew" /><b>{data.inProgress}</b><span className="caption">In progress</span></div>
              <div className="card stat"><Icon name="event" /><b>0</b><span className="caption">Leave requests</span></div>
            </div>
            {data.items.length === 0
              ? <EmptyState icon="task_alt" title="Nothing is waiting" body="New complaints and leave requests will appear here." />
              : <>
                  <h3>Needs action first</h3>
                  <div className="stack">{data.items.slice(0, 3).map((c) => <ListCard key={c.id} title={c.title} meta={rowMeta(c)} status={c.status} onClick={() => go('/staff/complaint/' + c.id)} />)}</div>
                  <Button onClick={() => go('/staff/pending')}>Open Pending Actions</Button>
                </>}
          </>
        )}
      </main>
    </div>
  );
}

// ---------- S-13 Pending Actions ----------
const FILTERS = ['All', 'Complaints', 'Leave'] as const;
type Filter = (typeof FILTERS)[number];
export function PendingActions({ onLogout }: { onLogout: () => void }) {
  const { data, loading, error, stale, reload } = useLoad('queue', () => api.queue());
  const userName = useCachedUserName();
  // The filter is remembered while the warden is signed in, so returning from a complaint keeps his place.
  const [filter, setFilterState] = useState<Filter>(() => (sessionStorage.getItem('filter') as Filter) || 'All');
  const setFilter = (f: Filter) => { sessionStorage.setItem('filter', f); setFilterState(f); };
  const items = data ? (filter === 'Leave' ? [] : data.items) : [];
  return (
    <div className="screen wide">
      <StaffBar active="Pending Actions" onLogout={onLogout} userName={userName} />
      <main className="content">
        {stale && <OfflineBanner />}
        <h1>Pending Actions</h1>
        <div className="filters" role="group" aria-label="Filter by type">
          {FILTERS.map((f) => <button key={f} type="button" className="filter" aria-pressed={f === filter} onClick={() => setFilter(f)}>{f === filter && <Icon name="check" size={16} />}{f}</button>)}
        </div>
        {loading && !data && <Skeleton n={4} />}
        {error && !data && <LoadProblem error={error} what="the pending work" onRetry={reload} home="/staff" />}
        {data && items.length === 0 && (filter === 'Leave'
          ? <EmptyState icon="filter_list" title="No leave requests are waiting" body="Clear the filter to see complaints as well." action="Clear filter" onAction={() => setFilter('All')} />
          : <EmptyState icon="task_alt" title="Nothing is waiting" body="New complaints and leave requests will appear here." />)}
        <div className="stack">{items.map((c) => <ListCard key={c.id} title={c.title} meta={rowMeta(c)} status={c.status} onClick={() => go('/staff/complaint/' + c.id)} />)}</div>
      </main>
    </div>
  );
}

// ---------- S-16 Complaint Management ----------
const STATUSES: Status[] = ['Pending', 'In Progress', 'Resolved'];
export function ComplaintManagement({ id, onLogout }: { id: string; onLogout: () => void }) {
  const online = useOnline();
  const { data, loading, error, stale, reload } = useLoad('complaint:' + id, () => api.complaint(id));
  const userName = useCachedUserName();
  const [current, setCurrent] = useState<Complaint | null>(null); // last saved version
  const [status, setStatus] = useState<Status>('Pending');
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ask, setAsk] = useState<'resolved' | 'leave' | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ status: Status; note: string } | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => { if (data) { setCurrent(data); setStatus(data.status); setNote(data.note); } }, [data]);
  useEffect(() => { if (peekFlash()) clearFlash(); }, []);

  const noteError = touched && !validNote(status, note) ? MSG.note : undefined;
  const changed = !!current && (status !== current.status || note.trim() !== current.note);
  const closed = !!current && current.status === 'Resolved' && !undo;
  const closeSnack = useCallback(() => { setSnack(null); setUndo(null); }, []);

  async function save(nextStatus: Status, nextNote: string, isUndo = false) {
    if (!current) return;
    setAsk(null); setBusy(true); setFailed(false); setSavedBanner(false);
    const before = { status: current.status, note: current.note };
    try {
      const c = await api.updateComplaint(current.id, nextStatus, nextNote);
      setCurrent(c); setStatus(c.status); setNote(c.note); setTouched(false);
      setUndo(isUndo ? null : before);
      setSavedBanner(!isUndo);
      setSnack(isUndo ? `Change undone. Status is ${c.status} again.` : `Status changed to ${c.status}.`);
    } catch (err) {
      const e = reportError(err);
      if (e.code === 'VALIDATION') setTouched(true); else setFailed(true);
      // A failed save never changes the status shown as saved (Phase 3 rule): `current` is left untouched.
    } finally { setBusy(false); }
  }
  function submit() {
    setTouched(true);
    if (!validNote(status, note)) return;
    if (status === 'Resolved') setAsk('resolved'); else save(status, note);
  }
  const back = () => (changed ? setAsk('leave') : go('/staff/pending'));
  const missing = error instanceof ApiError && error.code === 'NOT_FOUND';

  return (
    <div className="screen wide">
      <StaffBar active="Pending Actions" onLogout={onLogout} userName={userName} />
      <main className="content">
        {(!online || stale) && <OfflineBanner />}
        {loading && !current && <Skeleton n={3} />}
        {missing && <EmptyState icon="filter_list" title="No matching complaints" body="This complaint was withdrawn by the student or is no longer assigned to you." action="Back to Pending Actions" onAction={() => go('/staff/pending')} />}
        {error && !data && !missing && <LoadProblem error={error} what="this complaint" onRetry={reload} home="/staff" />}
        {current && (
          <>
            <button type="button" className="backlink" onClick={back}><Icon name="arrow_back" size={20} />Back to Pending Actions</button>
            {savedBanner && <Banner kind="success" title="Status saved">{current.id} is now {current.status}. The student can see your note.</Banner>}
            {failed && <Banner kind="error" title="Couldn't save the status">The complaint is still {current.status}. Check your internet and try again.</Banner>}
            <h1>{current.title}</h1>
            {closed && <Banner kind="info" title="This complaint is Resolved">Resolved complaints are closed and cannot be changed here.</Banner>}
            <div className="staff-split">
              <dl className="card kv">
                <div><dt>Complaint</dt><dd>{current.id}</dd></div>
                <div><dt>Student</dt><dd>{current.studentName} · {current.room}</dd></div>
                <div><dt>Category</dt><dd>{current.category}{current.repair ? ' (repair)' : ''}</dd></div>
                <div><dt>Submitted</dt><dd>{ago(current.createdAt)}</dd></div>
                <div><dt>Problem</dt><dd>{current.description}</dd></div>
              </dl>
              <div className="staff-panel">
                <h3 id="status-label">Status</h3>
                <div className="filters" role="radiogroup" aria-labelledby="status-label">
                  {STATUSES.map((s) => <button key={s} type="button" role="radio" className="filter" aria-checked={s === status} aria-pressed={s === status} disabled={closed || busy} onClick={() => setStatus(s)}>{s === status && <Icon name="check" size={16} />}{s}</button>)}
                </div>
                <div className="field">
                  <label htmlFor="note">Resolution note</label>
                  <div className={'field-box area' + (noteError ? ' has-error' : '') + (closed ? ' is-disabled' : '')}>
                    <textarea id="note" value={note} maxLength={300} disabled={closed || busy} aria-invalid={!!noteError} aria-describedby="note-msg" onChange={(e) => setNote(e.target.value)} onBlur={() => setTouched(true)} />
                  </div>
                  <div className="row-between">
                    <p id="note-msg" className={noteError ? 'field-msg is-error' : 'field-msg'} role={noteError ? 'alert' : undefined}>{noteError && <Icon name="error" size={16} />}{noteError || 'Required when you choose Resolved.'}</p>
                    <p className="caption">{note.trim().length} / 300</p>
                  </div>
                </div>
                <Button loading={busy} disabled={closed || !online || (!changed && !failed) || !!noteError} onClick={submit}>{busy ? 'Saving…' : failed ? 'Try again' : 'Save Update'}</Button>
              </div>
            </div>
            <div className="spacer" />
            {snack && <Snackbar message={snack} action={undo ? 'Undo' : undefined} onAction={() => undo && save(undo.status, undo.note, true)} onClose={closeSnack} />}
          </>
        )}
      </main>
      {ask === 'resolved' && <Dialog title="Mark this complaint as Resolved?" body="The student will see it as closed with your note. A resolved complaint cannot be reopened here." cancel="Go back" confirm="Mark as Resolved" onCancel={() => setAsk(null)} onConfirm={() => save(status, note)} />}
      {ask === 'leave' && <Dialog title="Leave without saving?" body="Your changes to this complaint have not been saved." cancel="Keep editing" confirm="Leave" onCancel={() => setAsk(null)} onConfirm={() => go('/staff/pending')} />}
    </div>
  );
}
