import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import {
  assertSupabase,
  isSupabaseConfigured,
  supabase,
  uploadNotePdf,
} from '../lib/supabase';
import { generateContent, type PdfStudyBundle } from '../lib/api';

// ─── Types ──────────────────────────────────────────────────────
export interface Subject {
  id: string;
  name: string;
  icon: string;
}

export interface Note {
  id: string;
  authorId?: string;
  title: string;
  content: string;
  subjectId: string;
  authorName: string;
  authorRole: 'teacher' | 'student';
  authorAvatar: string;
  type: 'raw' | 'master';
  aiRating: number;
  studentRatings: number[];
  keywords: string[];
  createdAt: string;
  pdfData?: string;
  pdfName?: string;
  importantQuestions?: { question: string; answer: string }[];
  quiz?: { question: string; options: string[]; answer: string }[];
  flashcards?: { front: string; back: string }[];
}

export interface TeacherProfile {
  name: string;
  avatar: string;
  coins: number;
  uploadCount: number;
}

export interface AddNoteResult {
  note: Note;
  savedRemotely: boolean;
  pdfUploadedToStorage: boolean;
  warning?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar: string;
  role: 'teacher' | 'student';
  role_selected: boolean;
  coins: number;
  upload_count: number;
}

export interface QuizAttemptResult {
  coinsAwarded: number;
  newBalance: number;
}

export interface RateNoteResult {
  raterCoinsAwarded: number;
  authorCoinsDelta: number;
  newBalance: number;
}

// ─── Subjects ───────────────────────────────────────────────────
const DEFAULT_SUBJECTS: Subject[] = [
  { id: 'cs-ai', name: 'Artificial Intelligence', icon: '🤖' },
  { id: 'cs-ml', name: 'Machine Learning', icon: '🧠' },
  { id: 'cs-ds', name: 'Data Structures', icon: '🌲' },
  { id: 'math-la', name: 'Linear Algebra', icon: '📐' },
  { id: 'phy-qm', name: 'Quantum Mechanics', icon: '⚛️' },
];

function mapNoteFromDb(dbNote: any): Note {
  return {
    id: dbNote.id,
    authorId: dbNote.author_id || undefined,
    title: dbNote.title,
    content: dbNote.content,
    subjectId: dbNote.subject_id,
    authorName: dbNote.author_name,
    authorRole: dbNote.author_role,
    authorAvatar: dbNote.author_avatar || '',
    type: dbNote.type,
    aiRating: Number(dbNote.ai_rating ?? 0),
    studentRatings: Array.isArray(dbNote.student_ratings) ? dbNote.student_ratings : [],
    keywords: Array.isArray(dbNote.keywords) ? dbNote.keywords : [],
    createdAt: dbNote.created_at || new Date().toISOString(),
    pdfData: dbNote.pdf_data || undefined,
    pdfName: dbNote.pdf_name || undefined,
    importantQuestions: Array.isArray(dbNote.important_questions) ? dbNote.important_questions : [],
    quiz: Array.isArray(dbNote.quiz) ? dbNote.quiz : [],
    flashcards: Array.isArray(dbNote.flashcards) ? dbNote.flashcards : [],
  };
}

export function extractJsonObject<T>(text: string): T | null {
  try {
    let clean = text.trim();
    if (clean.startsWith('```')) {
      const firstNewLine = clean.indexOf('\n');
      if (firstNewLine !== -1) clean = clean.substring(firstNewLine + 1);
      if (clean.endsWith('```')) clean = clean.substring(0, clean.length - 3).trim();
    }
    if (clean.startsWith('json')) clean = clean.substring(4).trim();
    return JSON.parse(clean) as T;
  } catch {
    try {
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start !== -1 && end > start) {
        return JSON.parse(text.substring(start, end + 1)) as T;
      }
    } catch {}
    return null;
  }
}

export function extractJsonArray<T>(text: string, fallback: T[]): T[] {
  try {
    let clean = text.trim();
    if (clean.startsWith('```')) {
      const firstNewLine = clean.indexOf('\n');
      if (firstNewLine !== -1) clean = clean.substring(firstNewLine + 1);
      if (clean.endsWith('```')) clean = clean.substring(0, clean.length - 3).trim();
    }
    if (clean.startsWith('json')) clean = clean.substring(4).trim();
    const parsed = JSON.parse(clean);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    try {
      const start = text.indexOf('[');
      const end = text.lastIndexOf(']');
      if (start !== -1 && end > start) {
        const parsed = JSON.parse(text.substring(start, end + 1));
        return Array.isArray(parsed) ? (parsed as T[]) : fallback;
      }
    } catch {}
    return fallback;
  }
}

// ─── Context value shape ────────────────────────────────────────
interface AppContextValue {
  subjects: Subject[];
  notes: Note[];
  user: any;
  profile: UserProfile | null;
  loading: boolean;
  isConfigured: boolean;
  teacher: TeacherProfile;
  currentDraftNote: Note | null;
  setCurrentDraftNote: React.Dispatch<React.SetStateAction<Note | null>>;
  publishDraftNote: (draft: Note) => Promise<Note>;
  addNote: (note: Omit<Note, 'id' | 'createdAt'> & { pdfFile?: File }) => Promise<AddNoteResult>;
  updateNote: (noteId: string, updates: Partial<Note>) => Promise<void>;
  updateUserProfile: (updates: { name?: string; email?: string; avatar?: string }) => Promise<void>;
  rateNote: (noteId: string, rating: number) => Promise<RateNoteResult>;
  submitQuizAttempt: (noteId: string, score: number, total: number) => Promise<QuizAttemptResult>;
  refreshProfile: () => Promise<void>;
  refreshNotes: () => Promise<void>;
  addCustomSubject: (name: string, icon?: string) => Promise<Subject>;
  generatePdfStudyBundle: (params: {
    title: string;
    subjectId: string;
    extractedText: string;
    fileName?: string;
  }) => Promise<PdfStudyBundle>;
  generateMasterNote: (subjectId: string) => Promise<Note>;
  login: (email: string, password: string) => Promise<{ error: any; role?: 'teacher' | 'student' }>;
  signup: (
    email: string,
    password: string,
    name: string,
    role: 'teacher' | 'student'
  ) => Promise<{ error: any; needsEmailConfirmation?: boolean }>;
  resendVerificationEmail: (email: string) => Promise<{ error: any }>;
  signInWithGoogle: (preferredRole?: 'teacher' | 'student') => Promise<{ error: any }>;
  completeOAuthOnboarding: (role: 'teacher' | 'student') => Promise<void>;
  authNotice: string | null;
  clearAuthNotice: () => void;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const OAUTH_PENDING_ROLE_KEY = 'mindmerge_pending_oauth_role';
const SESSION_STARTED_AT_KEY = 'mindmerge_auth_started_at';
const SESSION_LAST_ACTIVE_KEY = 'mindmerge_auth_last_active_at';

export const IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000; // 2 hours of inactivity
export const MAX_SESSION_DURATION_MS = 12 * 60 * 60 * 1000; // 12 hours absolute max (< 1 day)

export function isSessionExpired({
  now = Date.now(),
  startedAt,
  lastActiveAt,
  lastSignInAt,
}: {
  now?: number;
  startedAt: number | null;
  lastActiveAt: number | null;
  lastSignInAt: number | null;
}): 'idle' | 'max_age' | null {
  if (lastActiveAt !== null && Number.isFinite(lastActiveAt) && now - lastActiveAt >= IDLE_TIMEOUT_MS) {
    return 'idle';
  }
  const effectiveStart =
    startedAt !== null && Number.isFinite(startedAt)
      ? startedAt
      : lastSignInAt !== null && Number.isFinite(lastSignInAt)
      ? lastSignInAt
      : null;

  if (effectiveStart !== null && now - effectiveStart >= MAX_SESSION_DURATION_MS) {
    return 'max_age';
  }
  return null;
}

function readTimestamp(key: string): number | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

function writeTimestamp(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value));
  } catch {}
}

function clearSessionTimestamps() {
  try {
    localStorage.removeItem(SESSION_STARTED_AT_KEY);
    localStorage.removeItem(SESSION_LAST_ACTIVE_KEY);
  } catch {}
}

function markSessionStarted(now = Date.now()) {
  writeTimestamp(SESSION_STARTED_AT_KEY, now);
  writeTimestamp(SESSION_LAST_ACTIVE_KEY, now);
}

// ─── Provider ───────────────────────────────────────────────────
export function AppContextProvider({ children }: { children: React.ReactNode }) {
  const [subjects, setSubjects] = useState<Subject[]>(DEFAULT_SUBJECTS);
  const [notes, setNotes] = useState<Note[]>([]);
  const [currentDraftNote, setCurrentDraftNote] = useState<Note | null>(null);
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);

  const fetchProfileById = useCallback(async (authUser: any): Promise<UserProfile | null> => {
    if (!supabase || !authUser?.id) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (data) {
      return data as UserProfile;
    }

    if (error) {
      console.warn('Profile fetch error:', error.message);
    }

    // Fallback insert if auth trigger has not materialized yet
    const role: 'teacher' | 'student' =
      authUser.user_metadata?.role === 'teacher' ? 'teacher' : 'student';
    const hasExplicitRole =
      authUser.user_metadata?.role === 'teacher' ||
      authUser.user_metadata?.role === 'student';
    const fallbackProfile = {
      id: authUser.id,
      email: authUser.email || '',
      name:
        authUser.user_metadata?.name ||
        authUser.user_metadata?.full_name ||
        (authUser.email ? authUser.email.split('@')[0] : 'MindMerge User'),
      avatar:
        authUser.user_metadata?.avatar ||
        authUser.user_metadata?.avatar_url ||
        authUser.user_metadata?.picture ||
        `/avatars/${role === 'teacher' ? 'anjali' : 'rahul'}.svg`,
      role,
      role_selected: hasExplicitRole,
    };

    const { data: inserted, error: insertError } = await supabase
      .from('profiles')
      .upsert(fallbackProfile, { onConflict: 'id' })
      .select()
      .single();

    if (insertError) {
      console.warn('Profile upsert error:', insertError.message);
      return null;
    }

    return inserted as UserProfile;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!supabase || !user?.id) return;
    const latest = await fetchProfileById(user);
    if (latest) setProfile(latest);
  }, [user, fetchProfileById]);

  const refreshSubjects = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('subjects')
      .select('id, name, icon, is_default, created_at')
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: true });

    if (error) {
      console.warn('Failed to fetch subjects:', error.message);
      return;
    }
    if (Array.isArray(data) && data.length > 0) {
      setSubjects(
        data.map((row: any) => ({
          id: row.id,
          name: row.name,
          icon: row.icon || '📚',
        }))
      );
    }
  }, []);

  const refreshNotes = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('notes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Failed to fetch notes:', error.message);
      return;
    }
    if (Array.isArray(data)) {
      setNotes(data.map(mapNoteFromDb));
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const errorDesc =
        searchParams.get('error_description') || hashParams.get('error_description');
      if (errorDesc) {
        setAuthNotice(errorDesc.replace(/\+/g, ' '));
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    }

    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    const expireAndSignOut = async (reason: 'idle' | 'max_age') => {
      clearSessionTimestamps();
      try {
        sessionStorage.removeItem('mindmerge_app_stage');
      } catch {}
      await supabase.auth.signOut().catch(() => {});
      if (!active) return;
      setUser(null);
      setProfile(null);
      setCurrentDraftNote(null);
      setAuthNotice(
        reason === 'idle'
          ? 'You were logged out due to inactivity. Please sign in again.'
          : 'Your session expired after 12 hours. Please sign in again.'
      );
    };

    const syncSession = async (sessionUser: any | null) => {
      if (!active) return;
      if (sessionUser) {
        const lastSignInMs = sessionUser.last_sign_in_at
          ? Date.parse(sessionUser.last_sign_in_at)
          : null;
        const expiredReason = isSessionExpired({
          startedAt: readTimestamp(SESSION_STARTED_AT_KEY),
          lastActiveAt: readTimestamp(SESSION_LAST_ACTIVE_KEY),
          lastSignInAt: Number.isFinite(lastSignInMs) ? lastSignInMs : null,
        });
        if (expiredReason) {
          await expireAndSignOut(expiredReason);
          if (active) setLoading(false);
          return;
        }

        if (readTimestamp(SESSION_STARTED_AT_KEY) === null) {
          const initialStart =
            lastSignInMs && Number.isFinite(lastSignInMs) ? lastSignInMs : Date.now();
          writeTimestamp(SESSION_STARTED_AT_KEY, initialStart);
        }
        if (readTimestamp(SESSION_LAST_ACTIVE_KEY) === null) {
          writeTimestamp(SESSION_LAST_ACTIVE_KEY, Date.now());
        }

        setUser(sessionUser);
        let prof = await fetchProfileById(sessionUser);
        if (prof && prof.role_selected === false) {
          try {
            const pendingRole = localStorage.getItem(OAUTH_PENDING_ROLE_KEY);
            if (pendingRole === 'teacher' || pendingRole === 'student') {
              const { data: onboarded, error: onboardErr } = await supabase.rpc(
                'complete_oauth_onboarding',
                { p_role: pendingRole }
              );
              localStorage.removeItem(OAUTH_PENDING_ROLE_KEY);
              if (!onboardErr && onboarded) {
                prof = onboarded as UserProfile;
              }
            }
          } catch {}
        }
        if (active) setProfile(prof);
        await Promise.all([refreshSubjects(), refreshNotes()]);
      } else {
        setUser(null);
        setProfile(null);
      }
      if (active) setLoading(false);
    };

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => syncSession(session?.user ?? null))
      .catch(() => {
        if (active) setLoading(false);
      });

    refreshSubjects();
    refreshNotes();

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      syncSession(session?.user ?? null);
    });

    const channel = supabase
      .channel('mindmerge-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notes' },
        () => {
          refreshNotes();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'subjects' },
        () => {
          refreshSubjects();
        }
      )
      .subscribe();

    return () => {
      active = false;
      authSub?.subscription?.unsubscribe();
      supabase?.removeChannel(channel);
    };
  }, [fetchProfileById, refreshNotes, refreshSubjects]);

  const teacher: TeacherProfile = {
    name: profile?.name || user?.user_metadata?.name || 'Instructor',
    avatar: profile?.avatar || '/avatars/anjali.svg',
    coins: profile?.coins ?? 0,
    uploadCount: profile?.upload_count ?? 0,
  };

  const addCustomSubject = useCallback(
    async (rawName: string, icon = '📚'): Promise<Subject> => {
      const cleanedName = rawName.trim().replace(/\s+/g, ' ');
      if (cleanedName.length < 2 || cleanedName.length > 80) {
        throw new Error('Custom subject name must be between 2 and 80 characters.');
      }

      const existingLocal = subjects.find(
        (s) => s.name.toLowerCase() === cleanedName.toLowerCase()
      );
      if (existingLocal) {
        return existingLocal;
      }

      const client = assertSupabase();
      if (!user?.id) {
        throw new Error('Please sign in to create a custom subject.');
      }

      const slugBase = cleanedName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32) || 'subject';
      const suffix = Math.random().toString(36).slice(2, 6);
      const id = `custom-${slugBase}-${suffix}`;

      const { data, error } = await client
        .from('subjects')
        .insert({
          id,
          name: cleanedName,
          icon: icon.trim() || '📚',
          created_by: user.id,
          is_default: false,
        })
        .select('id, name, icon')
        .single();

      if (error) {
        // Handle race condition if another user already created this exact subject name
        const { data: existingRemote } = await client
          .from('subjects')
          .select('id, name, icon')
          .ilike('name', cleanedName)
          .maybeSingle();

        if (existingRemote) {
          const found: Subject = {
            id: existingRemote.id,
            name: existingRemote.name,
            icon: existingRemote.icon || '📚',
          };
          setSubjects((prev) =>
            prev.some((s) => s.id === found.id) ? prev : [...prev, found]
          );
          return found;
        }
        throw new Error(error.message || 'Could not save custom subject.');
      }

      const created: Subject = {
        id: data.id,
        name: data.name,
        icon: data.icon || '📚',
      };
      setSubjects((prev) =>
        prev.some((s) => s.id === created.id) ? prev : [...prev, created]
      );
      return created;
    },
    [subjects, user?.id]
  );

  const generatePdfStudyBundle = useCallback(
    async ({
      title,
      subjectId,
      extractedText,
      fileName,
    }: {
      title: string;
      subjectId: string;
      extractedText: string;
      fileName?: string;
    }): Promise<PdfStudyBundle> => {
      const subjectName = subjects.find((s) => s.id === subjectId)?.name || subjectId;
      const sourceText = extractedText.trim();
      if (!sourceText) {
        throw new Error(
          'Could not extract selectable text from this PDF. Please upload a text-based PDF.'
        );
      }

      const res = await generateContent({
        type: 'pdf-study-bundle',
        subjectName,
        noteTitle: title,
        prompt: `Note Title: "${title}"\nSubject: ${subjectName}\nOriginal Filename: ${fileName || 'uploaded.pdf'}`,
        context: sourceText,
      });

      const parsed = extractJsonObject<Partial<PdfStudyBundle>>(res.content);
      if (
        !parsed ||
        !parsed.studyNote ||
        !Array.isArray(parsed.quiz) ||
        parsed.quiz.length === 0 ||
        !Array.isArray(parsed.flashcards) ||
        parsed.flashcards.length === 0
      ) {
        throw new Error('AI response did not contain a complete note, quiz, and flashcards bundle.');
      }

      const clampedRating = Math.max(
        3.0,
        Math.min(5.0, Math.round((Number(parsed.aiRating) || 4.5) * 10) / 10)
      );

      return {
        studyNote: parsed.studyNote,
        aiRating: clampedRating,
        keywords: Array.isArray(parsed.keywords)
          ? parsed.keywords.map((k) => String(k).trim().toLowerCase()).filter(Boolean)
          : [],
        importantQuestions: Array.isArray(parsed.importantQuestions)
          ? parsed.importantQuestions.filter((q) => q?.question && q?.answer)
          : [],
        quiz: parsed.quiz.filter(
          (q) => q?.question && Array.isArray(q?.options) && q.options.length >= 2 && q?.answer
        ),
        flashcards: parsed.flashcards.filter((f) => f?.front && f?.back),
      };
    },
    [subjects]
  );

  const addNote = useCallback(
    async (
      note: Omit<Note, 'id' | 'createdAt'> & { pdfFile?: File }
    ): Promise<AddNoteResult> => {
      const client = assertSupabase();
      if (!user?.id) {
        throw new Error('You must be signed in to publish notes.');
      }

      const { pdfFile, pdfData: rawPdfData, ...rest } = note;
      let resolvedPdfUrl: string | undefined =
        rawPdfData && /^https?:\/\//i.test(rawPdfData) ? rawPdfData : undefined;
      let pdfUploadedToStorage = false;

      if (pdfFile) {
        const uploaded = await uploadNotePdf(pdfFile, user.id);
        resolvedPdfUrl = uploaded.publicUrl;
        pdfUploadedToStorage = true;
      }

      const payload = {
        author_id: user.id,
        title: rest.title,
        content: rest.content,
        subject_id: rest.subjectId,
        author_name: rest.authorName,
        author_role: rest.authorRole,
        author_avatar: rest.authorAvatar || '',
        type: rest.type,
        ai_rating: rest.aiRating,
        student_ratings: rest.studentRatings || [],
        keywords: rest.keywords || [],
        pdf_data: resolvedPdfUrl || null,
        pdf_name: rest.pdfName || null,
        important_questions: rest.importantQuestions || [],
        quiz: rest.quiz || [],
        flashcards: rest.flashcards || [],
      };

      const { data, error } = await client
        .from('notes')
        .insert(payload)
        .select()
        .single();

      if (error || !data) {
        throw new Error(error?.message || 'Failed to save note to database.');
      }

      const savedNote = mapNoteFromDb(data);
      setNotes((prev) => [savedNote, ...prev.filter((n) => n.id !== savedNote.id)]);
      await refreshProfile();

      return {
        note: savedNote,
        savedRemotely: true,
        pdfUploadedToStorage,
      };
    },
    [user, refreshProfile]
  );

  const updateNote = useCallback(
    async (noteId: string, updates: Partial<Note>) => {
      const client = assertSupabase();
      const dbUpdates: Record<string, unknown> = {};
      if (updates.title !== undefined) dbUpdates.title = updates.title;
      if (updates.content !== undefined) dbUpdates.content = updates.content;
      if (updates.subjectId !== undefined) dbUpdates.subject_id = updates.subjectId;
      if (updates.keywords !== undefined) dbUpdates.keywords = updates.keywords;
      if (updates.importantQuestions !== undefined)
        dbUpdates.important_questions = updates.importantQuestions;
      if (updates.quiz !== undefined) dbUpdates.quiz = updates.quiz;
      if (updates.flashcards !== undefined) dbUpdates.flashcards = updates.flashcards;

      const { data, error } = await client
        .from('notes')
        .update(dbUpdates)
        .eq('id', noteId)
        .select()
        .single();

      if (error) {
        throw new Error(error.message);
      }

      if (data) {
        const mapped = mapNoteFromDb(data);
        setNotes((prev) => prev.map((n) => (n.id === noteId ? mapped : n)));
      }
    },
    [subjects]
  );

  const rateNote = useCallback(
    async (noteId: string, rating: number): Promise<RateNoteResult> => {
      const client = assertSupabase();
      if (!user?.id) {
        throw new Error('Please sign in to rate notes.');
      }

      const { data, error } = await client.rpc('submit_note_rating', {
        p_note_id: noteId,
        p_rating: rating,
      });

      if (error) {
        throw new Error(error.message);
      }

      const ratingsArray: number[] = Array.isArray(data?.student_ratings)
        ? data.student_ratings
        : [];
      setNotes((prev) =>
        prev.map((n) => (n.id === noteId ? { ...n, studentRatings: ratingsArray } : n))
      );

      if (typeof data?.new_balance === 'number') {
        setProfile((prev) => (prev ? { ...prev, coins: data.new_balance } : prev));
      } else {
        await refreshProfile();
      }

      return {
        raterCoinsAwarded: Number(data?.rater_coins_awarded ?? 0),
        authorCoinsDelta: Number(data?.author_coins_delta ?? 0),
        newBalance: Number(data?.new_balance ?? profile?.coins ?? 0),
      };
    },
    [user, profile?.coins, refreshProfile]
  );

  const submitQuizAttempt = useCallback(
    async (noteId: string, score: number, total: number): Promise<QuizAttemptResult> => {
      const client = assertSupabase();
      if (!user?.id) {
        throw new Error('Please sign in to record quiz scores and earn coins.');
      }

      const { data, error } = await client.rpc('submit_quiz_attempt', {
        p_note_id: noteId,
        p_score: score,
        p_total: total,
      });

      if (error) {
        throw new Error(error.message);
      }

      const coinsAwarded = Number(data?.coins_awarded ?? 0);
      const newBalance = Number(data?.new_balance ?? profile?.coins ?? 0);

      setProfile((prev) => (prev ? { ...prev, coins: newBalance } : prev));

      return { coinsAwarded, newBalance };
    },
    [user, profile?.coins]
  );

  const updateUserProfile = useCallback(
    async (updates: { name?: string; email?: string; avatar?: string }) => {
      const client = assertSupabase();
      if (!user?.id) {
        throw new Error('Authentication required.');
      }

      const { data, error } = await client
        .from('profiles')
        .update(updates)
        .eq('id', user.id)
        .select()
        .single();

      if (error) {
        throw new Error(error.message);
      }
      if (data) {
        setProfile(data as UserProfile);
      }
    },
    [user]
  );

  const generateMasterNote = useCallback(
    async (subjectId: string): Promise<Note> => {
      const subjectNotes = notes.filter((n) => n.subjectId === subjectId && n.type === 'raw');
      const subject = subjects.find((s) => s.id === subjectId);
      const subjectName = subject?.name ?? 'Subject';

      if (subjectNotes.length === 0) {
        throw new Error(`Upload at least one note for ${subjectName} first.`);
      }

      const mergedContent = subjectNotes
        .map((n, i) => `Source ${i + 1} (${n.title} by ${n.authorName}):\n${n.content}`)
        .join('\n\n');

      const [masterRes, quizRes, flashRes, qRes] = await Promise.all([
        generateContent({
          type: 'master-note',
          subjectName,
          prompt: `Synthesize a comprehensive university-level Master Study Guide for ${subjectName}.`,
          context: mergedContent,
        }),
        generateContent({
          type: 'quiz',
          subjectName,
          prompt: `Generate a 5-question multiple-choice quiz for ${subjectName}.`,
          context: mergedContent,
        }),
        generateContent({
          type: 'flashcards',
          subjectName,
          prompt: `Generate 6 flashcards for ${subjectName}.`,
          context: mergedContent,
        }),
        generateContent({
          type: 'important-questions',
          subjectName,
          prompt: `Generate 4 high-yield exam questions with answers for ${subjectName}.`,
          context: mergedContent,
        }),
      ]);

      const allKeywords = Array.from(new Set(subjectNotes.flatMap((n) => n.keywords)));
      const parsedQuiz = extractJsonArray<{ question: string; options: string[]; answer: string }>(
        quizRes.content,
        []
      );
      const parsedFlashcards = extractJsonArray<{ front: string; back: string }>(
        flashRes.content,
        []
      );
      const parsedQuestions = extractJsonArray<{ question: string; answer: string }>(
        qRes.content,
        []
      );

      const draftNote: Note = {
        id: `draft-${subjectId}-${Date.now()}`,
        authorId: user?.id,
        title: `Master Note — ${subjectName}`,
        content: masterRes.content,
        subjectId,
        authorName: profile?.name || 'MindMerge Faculty',
        authorRole: 'teacher',
        authorAvatar: profile?.avatar || '/avatars/anjali.svg',
        type: 'master',
        aiRating: 5.0,
        studentRatings: [],
        keywords: allKeywords.length > 0 ? allKeywords : [subjectName.toLowerCase()],
        importantQuestions: parsedQuestions,
        quiz: parsedQuiz,
        flashcards: parsedFlashcards,
        createdAt: new Date().toISOString(),
      };

      setCurrentDraftNote(draftNote);
      return draftNote;
    },
    [notes, subjects, user?.id, profile]
  );

  const publishDraftNote = useCallback(
    async (draft: Note): Promise<Note> => {
      if (draft.id && !draft.id.startsWith('draft-')) {
        await updateNote(draft.id, {
          title: draft.title,
          content: draft.content,
          keywords: draft.keywords,
          importantQuestions: draft.importantQuestions,
          quiz: draft.quiz,
          flashcards: draft.flashcards,
        });
        setCurrentDraftNote(null);
        return draft;
      }

      const result = await addNote({
        title: draft.title,
        content: draft.content,
        subjectId: draft.subjectId,
        authorName: profile?.name || draft.authorName,
        authorRole: profile?.role || 'teacher',
        authorAvatar: profile?.avatar || draft.authorAvatar || '/avatars/anjali.svg',
        type: 'master',
        aiRating: draft.aiRating,
        studentRatings: [],
        keywords: draft.keywords,
        importantQuestions: draft.importantQuestions,
        quiz: draft.quiz,
        flashcards: draft.flashcards,
      });
      setCurrentDraftNote(null);
      return result.note;
    },
    [addNote, updateNote, profile]
  );

  const login = useCallback(
    async (email: string, password: string): Promise<{ error: any; role?: 'teacher' | 'student' }> => {
      if (!supabase) {
        return {
          error: {
            message:
              'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
          },
        };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.user) {
        return { error: error || { message: 'Invalid login credentials' } };
      }

      setUser(data.user);
      markSessionStarted();
      const prof = await fetchProfileById(data.user);
      setProfile(prof);
      await refreshNotes();

      const resolvedRole =
        prof?.role ||
        (data.user.user_metadata?.role === 'teacher' ? 'teacher' : 'student');
      return { error: null, role: resolvedRole };
    },
    [fetchProfileById, refreshNotes]
  );

  const signup = useCallback(
    async (
      email: string,
      password: string,
      name: string,
      role: 'teacher' | 'student'
    ): Promise<{ error: any; needsEmailConfirmation?: boolean }> => {
      if (!supabase) {
        return {
          error: {
            message:
              'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
          },
        };
      }

      const trimmedName = name.trim() || email.split('@')[0];
      const avatar = `/avatars/${role === 'teacher' ? 'anjali' : 'rahul'}.svg`;
      const emailRedirectTo =
        typeof window !== 'undefined' ? window.location.origin : undefined;

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo,
          data: {
            name: trimmedName,
            role,
            avatar,
          },
        },
      });

      if (error) {
        return { error };
      }

      if (data.user && !data.session) {
        return {
          error: null,
          needsEmailConfirmation: true,
        };
      }

      if (data.user && data.session) {
        setUser(data.user);
        markSessionStarted();
        const prof = await fetchProfileById(data.user);
        setProfile(prof);
        await refreshNotes();
      }

      return { error: null };
    },
    [fetchProfileById, refreshNotes]
  );

  const resendVerificationEmail = useCallback(async (email: string) => {
    if (!supabase) {
      return { error: { message: 'Supabase is not configured.' } };
    }
    const emailRedirectTo =
      typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo },
    });
    return { error };
  }, []);

  const signInWithGoogle = useCallback(async (preferredRole?: 'teacher' | 'student') => {
    if (!supabase) {
      return { error: { message: 'Supabase is not configured.' } };
    }
    clearSessionTimestamps();
    try {
      if (preferredRole) {
        localStorage.setItem(OAUTH_PENDING_ROLE_KEY, preferredRole);
      } else {
        localStorage.removeItem(OAUTH_PENDING_ROLE_KEY);
      }
    } catch {}

    const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });
    return { error };
  }, []);

  const completeOAuthOnboarding = useCallback(async (role: 'teacher' | 'student') => {
    const client = assertSupabase();
    const { data, error } = await client.rpc('complete_oauth_onboarding', { p_role: role });
    if (error) {
      throw new Error(error.message);
    }
    try {
      localStorage.removeItem(OAUTH_PENDING_ROLE_KEY);
    } catch {}
    if (data) {
      setProfile(data as UserProfile);
    }
  }, []);

  const logout = useCallback(async () => {
    clearSessionTimestamps();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
    setCurrentDraftNote(null);
    try {
      sessionStorage.removeItem('mindmerge_app_stage');
    } catch {}
  }, []);

  // Automatically log out active sessions on idle timeout or max session age
  useEffect(() => {
    if (!user || !supabase) return;

    let lastActivityWrite = 0;

    const checkAndExpireIfNeeded = async (): Promise<boolean> => {
      const lastSignInMs = user.last_sign_in_at ? Date.parse(user.last_sign_in_at) : null;
      const reason = isSessionExpired({
        startedAt: readTimestamp(SESSION_STARTED_AT_KEY),
        lastActiveAt: readTimestamp(SESSION_LAST_ACTIVE_KEY),
        lastSignInAt: Number.isFinite(lastSignInMs) ? lastSignInMs : null,
      });

      if (!reason) return false;

      clearSessionTimestamps();
      try {
        sessionStorage.removeItem('mindmerge_app_stage');
      } catch {}
      await supabase?.auth.signOut().catch(() => {});
      setUser(null);
      setProfile(null);
      setCurrentDraftNote(null);
      setAuthNotice(
        reason === 'idle'
          ? 'You were logged out due to inactivity. Please sign in again.'
          : 'Your session expired after 12 hours. Please sign in again.'
      );
      return true;
    };

    const handleActivity = async () => {
      if (await checkAndExpireIfNeeded()) return;
      const now = Date.now();
      if (now - lastActivityWrite >= 30_000) {
        lastActivityWrite = now;
        writeTimestamp(SESSION_LAST_ACTIVE_KEY, now);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkAndExpireIfNeeded();
      }
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibility);

    const intervalId = window.setInterval(() => {
      void checkAndExpireIfNeeded();
    }, 60_000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, handleActivity));
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [user]);

  return (
    <AppContext.Provider
      value={{
        subjects,
        notes,
        user,
        profile,
        loading,
        isConfigured: isSupabaseConfigured,
        teacher,
        currentDraftNote,
        setCurrentDraftNote,
        publishDraftNote,
        addNote,
        updateNote,
        updateUserProfile,
        rateNote,
        submitQuizAttempt,
        refreshProfile,
        refreshNotes,
        addCustomSubject,
        generatePdfStudyBundle,
        generateMasterNote,
        login,
        signup,
        resendVerificationEmail,
        signInWithGoogle,
        completeOAuthOnboarding,
        authNotice,
        clearAuthNotice,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

/** Hook to consume the context */
export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside AppContextProvider');
  return ctx;
}
