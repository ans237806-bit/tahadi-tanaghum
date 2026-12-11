import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import {
  getGetRoomQueryKey,
  useCreateRoom,
  useGetRoom,
  useJoinRoom,
  useSubmitGuess,
} from '@workspace/api-client-react';
import type { RoomEntry, RoomView } from '@workspace/api-client-react';
import * as Icons from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  Route,
  Switch,
  useLocation,
  Router as WouterRouter,
} from 'wouter';

const queryClient = new QueryClient();
const STORAGE_KEY = 'tahadi-tanaghum-room';
type Difficulty = 'easy' | 'medium' | 'hard';

const DIFFICULTIES: Array<{ id: Difficulty; name: string; note: string; icon: LucideIcon }> = [
  { id: 'easy', name: 'سهلة', note: 'روابط واضحة ومباشرة', icon: Icons.Smile },
  { id: 'medium', name: 'متوسطة', note: 'تحتاج نقاشًا وتركيزًا', icon: Icons.Brain },
  { id: 'hard', name: 'صعبة', note: 'إشارات أبعد وتحدٍ أكبر', icon: Icons.Flame },
];

const PACK_NAMES: Record<Difficulty, string[]> = {
  easy: ['عالم الحيوانات', 'فواكه ومذاقات', 'أشياء في البيت', 'المدرسة واللعب', 'الطبيعة حولنا'],
  medium: ['السفر والمدن', 'الرياضة والمنافسة', 'مهن وأدوات', 'الفن والموسيقى', 'التقنية والاختراعات'],
  hard: ['العلوم والفضاء', 'جغرافيا العالم', 'التاريخ والحضارات', 'الأدب والفنون', 'الأفكار والتجريد'],
};

const DIFFICULTY_NAMES: Record<Difficulty, string> = {
  easy: 'سهلة',
  medium: 'متوسطة',
  hard: 'صعبة',
};

function readRoomEntry(): RoomEntry | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;
    const entry = JSON.parse(stored) as RoomEntry;
    if (!entry.roomCode || !entry.playerToken || !entry.seat) return null;
    return entry;
  } catch {
    return null;
  }
}

function AppHome() {
  const [entry, setEntry] = useState<RoomEntry | null>(() => readRoomEntry());
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [pack, setPack] = useState(1);
  const [answer, setAnswer] = useState('');
  const [copied, setCopied] = useState(false);
  const queryClient = useQueryClient();

  const createRoom = useCreateRoom();
  const joinRoom = useJoinRoom();
  const submitGuess = useSubmitGuess();

  const roomCode = entry?.roomCode ?? '';
  const playerToken = entry?.playerToken ?? '';
  const roomQueryKey = getGetRoomQueryKey(roomCode, { playerToken });
  const roomQuery = useGetRoom(
    roomCode,
    { playerToken },
    {
      query: {
        enabled: Boolean(roomCode && playerToken),
        queryKey: roomQueryKey,
        refetchInterval: 2000,
        refetchIntervalInBackground: true,
      },
    },
  );

  useEffect(() => {
    if (entry) localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
  }, [entry]);

  useEffect(() => {
    if (roomQuery.data) {
      setEntry((current) => current && current.view !== roomQuery.data
        ? { ...current, view: roomQuery.data }
        : current);
    }
  }, [roomQuery.data]);

  const room = roomQuery.data ?? entry?.view;
  const busy = createRoom.isPending || joinRoom.isPending;
  const mutationError = createRoom.error || joinRoom.error;

  function saveEntry(nextEntry: RoomEntry) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextEntry));
    setEntry(nextEntry);
    setAnswer('');
  }

  function handleEntrySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = playerName.trim();
    if (!cleanName) return;
    if (mode === 'create') {
      createRoom.mutate(
        { data: { playerName: cleanName, difficulty, pack } },
        { onSuccess: saveEntry },
      );
    } else {
      const code = roomCodeInput.trim().toUpperCase();
      if (!code) return;
      joinRoom.mutate(
        { code, data: { playerName: cleanName } },
        { onSuccess: saveEntry },
      );
    }
  }

  function handleGuess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanAnswer = answer.trim();
    if (!entry || !cleanAnswer || submitGuess.isPending) return;
    submitGuess.mutate(
      { code: entry.roomCode, data: { playerToken: entry.playerToken, answer: cleanAnswer } },
      {
        onSuccess: (updatedRoom) => {
          queryClient.setQueryData(roomQueryKey, updatedRoom);
          setEntry((current) => current ? { ...current, view: updatedRoom } : current);
          setAnswer('');
        },
      },
    );
  }

  async function copyRoomCode() {
    if (!room?.roomCode) return;
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="app-shell" dir="rtl">
      <header className="topbar">
        <div className="brand" data-testid="brand-game">
          <span className="brand-mark"><Icons.Workflow size={21} strokeWidth={2.5} /></span>
          <span>تحدي التناغم</span>
        </div>
        <div className="top-pill" data-testid="status-three-player-game">
          <Icons.UsersRound size={15} />
          <span>لعبة جماعية · ٣ لاعبين</span>
        </div>
      </header>

      <main className="main-wrap">
        {!entry ? (
          <EntryScreen
            mode={mode}
            setMode={setMode}
            playerName={playerName}
            setPlayerName={setPlayerName}
            roomCode={roomCodeInput}
            setRoomCode={setRoomCodeInput}
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            pack={pack}
            setPack={setPack}
            busy={busy}
            error={mutationError}
            onSubmit={handleEntrySubmit}
          />
        ) : roomQuery.isError && !roomQuery.data ? (
          <ErrorRoom onRetry={() => roomQuery.refetch()} />
        ) : !room ? (
          <RoomLoading />
        ) : room.status === 'waiting' ? (
          <Lobby
            room={room}
            copied={copied}
            onCopy={copyRoomCode}
          />
        ) : room.status === 'complete' ? (
          <Completion room={room} />
        ) : (
          <Game
            room={room}
            answer={answer}
            setAnswer={setAnswer}
            onSubmit={handleGuess}
            pending={submitGuess.isPending}
            error={submitGuess.error}
          />
        )}
      </main>
    </div>
  );
}

type EntryScreenProps = {
  mode: 'create' | 'join';
  setMode: (mode: 'create' | 'join') => void;
  playerName: string;
  setPlayerName: (value: string) => void;
  roomCode: string;
  setRoomCode: (value: string) => void;
  difficulty: Difficulty;
  setDifficulty: (difficulty: Difficulty) => void;
  pack: number;
  setPack: (pack: number) => void;
  busy: boolean;
  error: Error | null;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

function EntryScreen(props: EntryScreenProps) {
  const { mode, setMode, playerName, setPlayerName, roomCode, setRoomCode, difficulty, setDifficulty, pack, setPack, busy, error, onSubmit } = props;
  return (
    <div className="entry-grid">
      <section className="hero-copy">
        <div className="eyebrow">ثلاثة عقول، صورة واحدة</div>
        <h1 className="hero-title">كل واحد يشوف<br /><span>جزء الحكاية.</span></h1>
        <p className="hero-desc">
          اجمعوا إشاراتكم، اسمعوا لبعض، واكتشفوا الإجابة معًا. اختاروا درجة التحدي ومجموعة اللعب — وكل لاعب معه دليل مختلف.
        </p>
        <div className="feature-line">
          <span className="feature-item"><Icons.Eye size={16} /> دليل خاص لكل لاعب</span>
          <span className="feature-item"><Icons.MessagesSquare size={16} /> الحل بالنقاش</span>
          <span className="feature-item"><Icons.Layers3 size={16} /> ٣٠٠ تحدٍ</span>
        </div>
      </section>

      <div>
        <div className="scene" aria-hidden="true">
          <span className="scene-sun" />
          <span className="scene-orbit" />
          <span className="scene-doodle doodle-a"><Icons.Sparkles size={25} /></span>
          <span className="scene-doodle doodle-b"><Icons.Waves size={32} /></span>
          <span className="scene-token"><Icons.Puzzle size={50} strokeWidth={1.8} /></span>
        </div>
        <div className="mini-caption">
          <span>كل قطعة عند شخص مختلف</span>
          <span className="mini-dots" aria-label="ثلاثة لاعبين"><i /><i /><i /></span>
        </div>
        <section className="play-card" style={{ marginTop: 22 }} aria-label="إنشاء غرفة أو الانضمام">
          <div className="card-inner">
            <div className="tabs" role="tablist" aria-label="اختيار طريقة اللعب">
              <button type="button" role="tab" aria-selected={mode === 'create'} className={`tab-button ${mode === 'create' ? 'active' : ''}`} onClick={() => setMode('create')} data-testid="tab-create-room">
                أنشئ غرفة
              </button>
              <button type="button" role="tab" aria-selected={mode === 'join'} className={`tab-button ${mode === 'join' ? 'active' : ''}`} onClick={() => setMode('join')} data-testid="tab-join-room">
                انضم لغرفة
              </button>
            </div>
            <form onSubmit={onSubmit} className="form-stack">
              {mode === 'create' && (
                <>
                  <div>
                    <div className="field-label">اختاروا درجة الصعوبة</div>
                    <div className="difficulty-grid" role="group" aria-label="درجة الصعوبة">
                      {DIFFICULTIES.map((option) => {
                        const DifficultyIcon = option.icon;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            className={`difficulty-choice ${difficulty === option.id ? 'selected' : ''}`}
                            aria-pressed={difficulty === option.id}
                            onClick={() => setDifficulty(option.id)}
                            data-testid={`button-difficulty-${option.id}`}
                          >
                            <DifficultyIcon size={18} />
                            <span className="difficulty-name">{option.name}</span>
                            <span className="difficulty-note">{option.note}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="field-label">اختاروا مجموعة · كل مجموعة ٢٠ مرحلة</div>
                    <div className="pack-picker">
                      {PACK_NAMES[difficulty].map((name, index) => {
                        const packNumber = index + 1;
                        return (
                          <button
                            key={name}
                            type="button"
                            className={`pack-choice ${pack === packNumber ? 'selected' : ''}`}
                            aria-pressed={pack === packNumber}
                            onClick={() => setPack(packNumber)}
                            data-testid={`button-pack-${packNumber}`}
                          >
                            <span className="pack-number">{packNumber}</span>
                            <span>{name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
              <div>
                <label className="field-label" htmlFor="player-name">اسمك في الفريق</label>
                <input id="player-name" className="field-input" value={playerName} onChange={(event) => setPlayerName(event.target.value)} placeholder="مثال: أنس" maxLength={24} required autoComplete="nickname" data-testid="input-player-name" />
              </div>
              {mode === 'join' && (
                <div>
                  <label className="field-label" htmlFor="room-code">رمز الغرفة</label>
                  <input id="room-code" className="field-input" value={roomCode} onChange={(event) => setRoomCode(event.target.value.toUpperCase())} placeholder="اكتب الرمز هنا" maxLength={8} required autoCapitalize="characters" data-testid="input-room-code" />
                </div>
              )}
              {error && <div className="form-error" role="alert" data-testid="status-entry-error">تعذّر {mode === 'create' ? 'إنشاء الغرفة' : 'الانضمام إليها'}. تأكد من البيانات وحاول مرة أخرى.</div>}
              <button className="primary-button" type="submit" disabled={busy || !playerName.trim() || (mode === 'join' && !roomCode.trim())} data-testid="button-entry-submit">
                {busy ? <Icons.LoaderCircle className="animate-spin" size={18} /> : mode === 'create' ? <Icons.Plus size={18} /> : <Icons.ArrowLeft size={18} />}
                {busy ? 'لحظة واحدة...' : mode === 'create' ? 'ابدأ غرفة جديدة' : 'ادخل إلى الغرفة'}
              </button>
            </form>
            <div className="card-footnote"><Icons.LockKeyhole size={13} /> دليلك خاص فيك — ما يظهر إلا على جهازك</div>
          </div>
        </section>
      </div>
    </div>
  );
}

function Lobby({ room, copied, onCopy }: { room: RoomView; copied: boolean; onCopy: () => void }) {
  const players = [1, 2, 3].map((seat) => room.players.find((player) => player.seat === seat));
  const onlineCount = room.players.filter((player) => player.online).length;
  return (
    <section className="content-card" style={{ padding: 'clamp(22px, 4vw, 38px)' }} data-testid="screen-lobby">
      <div className="room-top">
        <div>
          <div className="eyebrow">الغرفة جاهزة، وين أصحابك؟</div>
          <h1 className="room-title" style={{ marginTop: 12 }}>ننتظر اكتمال الفريق</h1>
          <p className="room-subtitle">أرسل الرمز للاعبين الاثنين الباقيين. مجموعتكم: {room.packTitle} · {DIFFICULTY_NAMES[room.difficulty]} · ٢٠ مرحلة.</p>
        </div>
        <div className="room-code" data-testid="text-room-code">
          <span>{room.roomCode}</span><Icons.Hash size={17} />
        </div>
      </div>

      {room.notice && <div className="notice-banner" role="status" data-testid="status-room-notice"><Icons.Info size={16} />{room.notice}</div>}
      <div className="lobby-layout">
        <section className="panel">
          <h2 className="panel-heading"><span>مقاعد الفريق</span><span data-testid="text-player-count">{room.players.length} / 3</span></h2>
          <div className="player-list">
            {players.map((player, index) => player ? (
              <PlayerRow key={player.seat} player={player} you={player.seat === room.yourSeat} />
            ) : (
              <div className="player-row seat-open" key={`open-${index}`} data-testid={`status-seat-open-${index + 1}`}>
                <Icons.UserRoundPlus size={17} /> بانتظار لاعب
              </div>
            ))}
          </div>
        </section>
        <section className="panel waiting-art">
          <div className="waiting-ring"><Icons.Hourglass size={28} /></div>
          <div className="waiting-title" data-testid="status-lobby-waiting">الفريق يتجمّع</div>
          <div className="waiting-copy">إذا صار عددكم ثلاثة، تنتقلون تلقائيًا لأول مرحلة.</div>
        </section>
      </div>
      <div className="room-bottom">
        <span data-testid="status-online-count"><span className="online-dot" /> {onlineCount} متصل الآن</span>
        <div className="room-share">
          <button type="button" className="small-button" onClick={onCopy} data-testid="button-copy-room-code">
            {copied ? <Icons.Check size={15} /> : <Icons.Copy size={15} />}
            {copied ? 'تم نسخ الرمز' : 'انسخ رمز الغرفة'}
          </button>
        </div>
      </div>
    </section>
  );
}

function PlayerRow({ player, you }: { player: RoomView['players'][number]; you: boolean }) {
  return (
    <div className="player-row" data-testid={`card-player-${player.seat}`}>
      <div className="player-avatar" aria-hidden="true">{player.playerName.slice(0, 1)}</div>
      <div className="player-meta">
        <div className="player-name" data-testid={`text-player-name-${player.seat}`}>{player.playerName}{you ? ' · أنت' : ''}</div>
        <div className="player-seat">اللاعب {player.seat}</div>
      </div>
      <div className="online-state" data-testid={`status-player-${player.seat}`}>
        <span className={`online-dot ${player.online ? '' : 'offline'}`} />
        {player.online ? 'متصل' : 'غير متصل'}
      </div>
    </div>
  );
}

function Game({ room, answer, setAnswer, onSubmit, pending, error }: {
  room: RoomView;
  answer: string;
  setAnswer: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  pending: boolean;
  error: Error | null;
}) {
  const percent = Math.min(100, Math.max(0, (room.round / room.totalRounds) * 100));
  const ClueIcon = getClueIcon(room.yourClue?.symbol);
  return (
    <div className="game-grid" data-testid="screen-game">
      <section className="content-card game-main">
        <div className="round-header">
          <div>
            <div className="round-label">المرحلة الحالية</div>
            <div className="round-num" data-testid="text-round-number">مرحلة {room.round}</div>
            <div className="round-label" data-testid="text-game-pack">{room.packTitle} · {DIFFICULTY_NAMES[room.difficulty]} · المجموعة {room.pack}</div>
          </div>
          <div className="round-count" data-testid="text-round-progress">{room.round} / {room.totalRounds}</div>
        </div>
        <div className="progress-track" role="progressbar" aria-valuenow={room.round} aria-valuemin={1} aria-valuemax={room.totalRounds} aria-label="تقدم المراحل" data-testid="progress-rounds">
          <div className="progress-fill" style={{ width: `${percent}%` }} />
        </div>

        {room.notice && <div className="notice-banner" role="status" data-testid="status-room-notice"><Icons.Info size={16} />{room.notice}</div>}
        <section className="clue-frame" aria-label="دليلك الخاص">
          {room.yourClue ? (
            <div className="clue-card-inner">
              <div className="clue-symbol"><ClueIcon size={38} strokeWidth={1.8} /></div>
              <h1 className="clue-title" data-testid="text-clue-title">{room.yourClue.title}</h1>
              <p className="clue-description" data-testid="text-clue-description">{room.yourClue.description}</p>
            </div>
          ) : (
            <div className="clue-card-inner" data-testid="status-clue-unavailable">
              <div className="clue-symbol"><Icons.EyeOff size={34} /></div>
              <h1 className="clue-title">دليلك قادم</h1>
              <p className="clue-description">نحدّث المرحلة الآن. لحظات ويظهر دليلك الخاص.</p>
            </div>
          )}
        </section>
        <div className="private-note"><Icons.LockKeyhole size={13} /> هذا الدليل لك وحدك — شارك وصفه مع فريقك</div>

        <form onSubmit={onSubmit} className="answer-section">
          <div className="answer-top">
            <label htmlFor="team-answer">إجابة الفريق</label>
            <span className="attempt-count" data-testid="text-attempt-count">المحاولات: {room.attempts}</span>
          </div>
          <div className="answer-row">
            <input id="team-answer" className="field-input" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="اتفقوا على إجابة واكتبوها هنا" maxLength={80} required data-testid="input-team-answer" />
            <button type="submit" className="primary-button" disabled={pending || !answer.trim()} data-testid="button-submit-answer">
              {pending ? <Icons.LoaderCircle size={17} className="animate-spin" /> : <Icons.Send size={17} />}
              {pending ? 'جارٍ الإرسال' : 'أرسل الإجابة'}
            </button>
          </div>
          {error && <div className="form-error" role="alert" style={{ marginTop: 10 }} data-testid="status-answer-error">ما قدرنا نرسل الإجابة. جرّب مرة ثانية.</div>}
        </form>
      </section>

      <aside className="game-side">
        <section className="content-card side-panel">
          <h2 className="panel-heading"><span>فريقك</span><Icons.UsersRound size={17} /></h2>
          <div className="team-list">
            {room.players.map((player) => (
              <div className="team-player" key={player.seat} data-testid={`card-teammate-${player.seat}`}>
                <div className="player-avatar">{player.playerName.slice(0, 1)}</div>
                <div className="player-meta">
                  <div className="player-name">{player.playerName}{player.seat === room.yourSeat ? ' · أنت' : ''}</div>
                  <div className="online-state"><span className={`online-dot ${player.online ? '' : 'offline'}`} />{player.online ? 'متصل' : 'غير متصل'}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
        <div className="side-note"><Icons.MessageCircle size={17} /> وصف الدليل بصوتك، واسمع إشارات زملائك. كل واحد يشوف شيئًا مختلفًا.</div>
        <div className="top-pill" style={{ justifyContent: 'center' }} data-testid="text-game-room-code">
          <Icons.Hash size={14} /> غرفة {room.roomCode}
        </div>
      </aside>
    </div>
  );
}

function getClueIcon(symbol?: string): LucideIcon {
  if (!symbol) return Icons.Sparkles;
  const candidate = (Icons as unknown as Record<string, LucideIcon>)[symbol];
  return candidate ?? Icons.Sparkles;
}

function Completion({ room }: { room: RoomView }) {
  return (
    <section className="content-card complete-card" data-testid="screen-complete">
      <div className="complete-icon"><Icons.Trophy size={43} strokeWidth={1.7} /></div>
      <div className="eyebrow" style={{ justifyContent: 'center' }}>يا لها من شراكة!</div>
      <h1 className="complete-title" data-testid="text-completion-title">أنتم على نفس الموجة</h1>
      <p className="complete-copy">أنهيتم {room.packTitle} في المستوى {DIFFICULTY_NAMES[room.difficulty]}. كانت كل إشارة مهمة، وكل نقاش قرّبكم من النهاية.</p>
      <div className="complete-stats">
        <span className="stat-chip"><Icons.Layers3 size={15} /> {room.totalRounds} مرحلة</span>
        <span className="stat-chip"><Icons.UsersRound size={15} /> ٣ لاعبين</span>
        <span className="stat-chip"><Icons.Hash size={15} /> {room.roomCode}</span>
      </div>
      <div className="top-pill" style={{ display: 'inline-flex' }} data-testid="status-completion">اكتمل التحدي</div>
    </section>
  );
}

function RoomLoading() {
  return (
    <section className="content-card loading-card" aria-label="تحميل الغرفة" data-testid="status-room-loading">
      <div className="skeleton" style={{ height: 24, width: '40%', marginBottom: 18 }} />
      <div className="skeleton" style={{ height: 42, width: '70%', marginBottom: 27 }} />
      <div className="lobby-layout">
        <div className="panel">
          {[0, 1, 2].map((item) => <div className="skeleton" key={item} style={{ height: 62, marginBottom: 10 }} />)}
        </div>
        <div className="panel skeleton" style={{ minHeight: 210 }} />
      </div>
    </section>
  );
}

function ErrorRoom({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="content-card complete-card" data-testid="screen-room-error">
      <div className="complete-icon" style={{ background: '#f1c3a8', boxShadow: '0 8px 0 #ddaa8d' }}><Icons.CloudOff size={37} /></div>
      <h1 className="room-title">ما قدرنا نوصل للغرفة</h1>
      <p className="complete-copy">رمز الغرفة محفوظ على جهازك. تأكد من الاتصال وحاول تحديثها.</p>
      <button type="button" className="primary-button" onClick={onRetry} style={{ maxWidth: 260, marginInline: 'auto' }} data-testid="button-retry-room">
        <Icons.RefreshCw size={17} /> حاول مرة ثانية
      </button>
    </section>
  );
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={AppHome} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
