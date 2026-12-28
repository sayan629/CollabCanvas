import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowUpRight, Check, Clock, FolderOpen, KeyRound, LayoutGrid, LogOut, Menu, MoreHorizontal, Plus, Search, Star, Users, X } from 'lucide-react'
import { Brand } from '../Landing'
import { UserAvatar } from '../../components/UserAvatar'
import { ThemeToggle } from '../../components/ui'
import { useAuth } from '../../store/auth'
import { boardRepository } from './repository'
import { boardPermissions } from './permissions'
import { BoardArtwork } from './BoardArtwork'
import { WelcomeCanvas } from './WelcomeCanvas'
import { BoardDialog, type BoardDialogMode } from './BoardDialog'
import { JoinCodeDialog } from './JoinCodeDialog'
import type { Board, BoardFilter, BoardInput, BoardSort } from './types'
import '../../boards.css'

const filters: BoardFilter[] = ['All boards', 'Recent boards', 'My boards', 'Shared with me', 'Favorites']
const navIcons = [LayoutGrid, Clock, FolderOpen, Users, Star]
const date = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value))

function BoardCard({ board, open, action }: { board: Board; open: () => void; action: (type: 'rename' | 'delete' | 'duplicate' | 'favorite', board: Board) => void }) {
  const reduced = useReducedMotion()
  const permissions = boardPermissions(board.role)
  return <motion.article className="board-card" layout={!reduced} whileHover={reduced ? undefined : { y: -3 }} transition={{ duration: .18 }}>
    <button className="board-art-button" onClick={open} aria-label={`Open ${board.title}`}><BoardArtwork board={board}/></button>
    <button className="favorite-button" aria-label={`${board.favorite ? 'Remove from' : 'Add to'} favorites: ${board.title}`}
      aria-pressed={board.favorite} onClick={() => action('favorite', board)}><Star size={17} fill={board.favorite ? 'currentColor' : 'none'}/></button>
    <div className="board-card-body">
      <div className="board-card-heading"><button onClick={open} className="board-title">{board.title}</button>
        <details className="board-menu"><summary aria-label={`Actions for ${board.title}`}><MoreHorizontal size={20}/></summary>
          <div onClick={event => event.currentTarget.closest('details')?.removeAttribute('open')}>{permissions.rename && <button onClick={() => action('rename', board)}>Rename</button>}
            {permissions.duplicate && <button onClick={() => action('duplicate', board)}>Duplicate</button>}
            {permissions.delete && <button className="menu-danger" onClick={() => action('delete', board)}>Delete</button>}
            {!permissions.duplicate && <span>View only</span>}
          </div>
        </details>
      </div>
      <p>{board.description || 'No description'}</p>
      <div className="board-meta"><span>{board.role === 'owner' ? 'My board' : `Shared · ${board.role}`}</span><span>{date(board.updatedAt)}</span></div>
      <div className="board-people"><span className="mini-avatar">{board.ownerName[0]?.toUpperCase()}</span><span>{board.ownerName}</span>
        {board.collaborators.length > 0 && <span className="collab-count">+{board.collaborators.length}</span>}</div>
    </div>
  </motion.article>
}

export function Dashboard() {
  const user = useAuth(s => s.user)!
  const logout = useAuth(s => s.logout)
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const rawView = params.get('view')
  const view: BoardFilter = filters.find(f => f === rawView) ?? 'All boards'
  const overview = !rawView
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<BoardSort>('Recently modified')
  const [boards, setBoards] = useState<Board[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [dialog, setDialog] = useState<BoardDialogMode | null>(null)
  const [joining, setJoining] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const sidebar = useRef<HTMLElement>(null)
  const [toast, setToast] = useState<string>((location.state as { notice?: string } | null)?.notice ?? '')
  const reduced = useReducedMotion()
  useEffect(() => {
    if (!drawer) return
    const previous = document.activeElement as HTMLElement | null
    const panel = sidebar.current
    const controls = () => Array.from(panel?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)') ?? [])
    const focusClose = () => { if (panel && !panel.contains(document.activeElement)) panel.querySelector<HTMLElement>('.drawer-close')?.focus() }
    focusClose()
    const frame = requestAnimationFrame(focusClose)
    const retry = window.setTimeout(focusClose, 230)
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') { setDrawer(false); return }
      if (event.key !== 'Tab') return
      const items = controls()
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus() }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => { cancelAnimationFrame(frame); window.clearTimeout(retry); document.removeEventListener('keydown', onKey); previous?.focus() }
  }, [drawer])
  const refresh = useCallback(async () => {
    try { setBoards(await boardRepository.getBoards(user)); setError('') }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load boards.') }
    setLoading(false)
  }, [user])
  useEffect(() => {
    const onStorage = () => { void refresh() }
    const frame = requestAnimationFrame(onStorage)
    const timer = window.setInterval(() => { if (!document.hidden) onStorage() }, 15000)
    window.addEventListener('storage', onStorage)
    return () => { cancelAnimationFrame(frame); clearInterval(timer); window.removeEventListener('storage', onStorage) }
  }, [refresh])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3500)
    return () => window.clearTimeout(timer)
  }, [toast])
  function selectView(next: BoardFilter | 'Overview') {
    setParams(next === 'Overview' ? {} : { view: next })
    setQuery(''); setDrawer(false)
  }
  async function open(board: Board) {
    try { await boardRepository.markOpened(user, board.id); navigate('/boards/' + board.id) }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not open board.') }
  }
  async function action(type: 'rename' | 'delete' | 'duplicate' | 'favorite', board: Board) {
    if (type === 'rename' || type === 'delete') { setDialog({ type, board }); return }
    try {
      if (type === 'duplicate') { await boardRepository.duplicateBoard(user, board.id); setToast('Board duplicated.') }
      else { await boardRepository.toggleFavorite(user, board.id, !board.favorite); setToast(board.favorite ? 'Removed from favorites.' : 'Added to favorites.') }
      await refresh()
    } catch (err) { setError(err instanceof Error ? err.message : 'Board action failed.') }
  }
  async function submit(input: BoardInput) {
    if (!dialog) return
    if (dialog.type === 'create') {
      const board = await boardRepository.createBoard(user, input)
      setDialog(null); navigate('/boards/' + board.id, { state: { notice: 'Board created.', showJoinCode: true } }); return
    }
    if (dialog.type === 'rename') await boardRepository.renameBoard(user, dialog.board.id, input.title)
    else await boardRepository.deleteBoard(user, dialog.board.id)
    setToast(dialog.type === 'rename' ? 'Board renamed.' : 'Board deleted.')
    setDialog(null); await refresh()
  }
  const visible = boardRepository.searchBoards(boards, query, view, sort)
  const recent = boardRepository.searchBoards(boards, '', 'Recent boards', 'Recently modified').slice(0, 3)
  const nav = <><button aria-label="Overview" title="Overview" className={overview ? 'dash-nav-active' : ''} onClick={() => selectView('Overview')}><LayoutGrid size={18}/><span>Overview</span></button>
    {filters.slice(1).map((item, i) => { const Icon = navIcons[i + 1]; return <button key={item} aria-label={item} title={item} className={!overview && view === item ? 'dash-nav-active' : ''}
      onClick={() => selectView(item)}><Icon size={18}/><span>{item}</span></button> })}</>
  async function signOut() {
    try { await logout(); navigate('/', { replace: true }) }
    catch { setError('Log out failed. Check your connection and retry.') }
  }
  const cards = (items: Board[]) => <div className="board-grid">{items.map(board => <BoardCard key={board.id} board={board} open={() => open(board)} action={action}/>)}</div>
  return <div className="dashboard">
    {drawer && <div className="drawer-scrim" onClick={() => setDrawer(false)} />}
    <aside ref={sidebar} className={`dash-sidebar ${drawer ? 'drawer-open' : ''}`}>
      <Link to="/" className="dash-brand" aria-label="CollabCanvas home"><Brand/></Link>
      <button className="drawer-close" aria-label="Close navigation" onClick={() => setDrawer(false)}><X size={20}/></button>
      <div className="dash-nav-label">WORKSPACE</div><nav className="dash-nav" aria-label="Workspace navigation">{nav}</nav>
      <div className="sidebar-bottom"><div className="sidebar-user"><UserAvatar user={user}/>
        <div className="sidebar-identity"><strong>{user.name}</strong><small>{user.email}</small></div>
        <button className="dash-logout" aria-label="Log out" title="Log out" onClick={signOut}><LogOut size={16}/></button>
      </div></div>
    </aside>
    <main className="dash-main">
      <header className="dash-header"><button className="drawer-trigger" aria-label="Open navigation" onClick={() => setDrawer(true)}><Menu size={20}/></button>
        <div className="dash-breadcrumb">Workspace <span>/</span> <strong>{overview ? 'Overview' : view}</strong></div>
        <div className="dash-header-actions"><label className="dash-search"><Search size={17}/><input aria-label="Search boards" placeholder="Search boards" value={query} onChange={e => setQuery(e.target.value)}/></label>
          <div className="dash-theme"><ThemeToggle/></div>
          <button className="dash-secondary join-board-button" onClick={() => setJoining(true)}><KeyRound size={16}/> Join board</button>
          <button className="landing-cta small" onClick={() => setDialog({ type: 'create' })}><Plus size={17}/> <span>Create board</span></button>
          <UserAvatar user={user}/></div>
      </header>
      <motion.div className="dash-content" initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .25 }}>
        {overview && !query && <section className="dash-welcome"><div><div className="landing-kicker">YOUR CREATIVE WORKSPACE</div><h1>Welcome, {user.name}.</h1><p>Pick up an idea or start a fresh board.</p></div>
          <div className="welcome-art" aria-hidden="true"><WelcomeCanvas/></div></section>}
        {error && <div className="dash-error" role="alert">{error} <button onClick={() => void refresh()}>Retry</button></div>}
        {loading ? <p role="status">Loading boards…</p> : <>
          {overview && !query && recent.length > 0 && <section className="dash-section"><div className="dash-section-title"><h2>Recently opened</h2><button onClick={() => selectView('Recent boards')}>View all <ArrowUpRight size={15}/></button></div>{cards(recent)}</section>}
          <section className="dash-section"><div className="dash-section-title"><h2>{query ? 'Search results' : overview ? 'All boards' : view}</h2>
            <select aria-label="Sort boards" value={sort} onChange={e => setSort(e.target.value as BoardSort)}><option>Recently modified</option><option>Alphabetical</option></select></div>
            <div className="filter-strip" aria-label="Board filters">{filters.map(f => <button key={f} aria-pressed={view === f} onClick={() => selectView(f)}>{f}</button>)}</div>
            {visible.length ? cards(visible) : !error && <div className="dash-empty"><FolderOpen size={32}/><h3>{query ? 'No matching boards' : 'Nothing here yet'}</h3>
              <p>{query ? 'Try a different title, description or owner.' : 'Create a board or choose another view to explore your workspace.'}</p>
              <button className="dash-secondary" onClick={() => query ? setQuery('') : setDialog({ type: 'create' })}>{query ? 'Clear search' : 'Create board'}</button></div>}
          </section>
        </>}
      </motion.div>
    </main>
    {dialog && <BoardDialog key={dialog.type + ('board' in dialog ? dialog.board.id : '')} mode={dialog} close={() => setDialog(null)} submit={submit}/>}
    {joining && <JoinCodeDialog close={() => setJoining(false)} joined={id => { setJoining(false); navigate('/boards/' + id) }}/>}
    {toast && <motion.div className="dash-toast" role="status" initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}><Check size={16}/>{toast}<button aria-label="Dismiss notification" onClick={() => setToast('')}><X size={15}/></button></motion.div>}
  </div>
}

