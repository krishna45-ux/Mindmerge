import { assertSupabase, supabaseAnonKey, supabaseUrl } from './supabase';

export type GenerateType =
  | 'pdf-study-bundle'
  | 'pdf-analysis'
  | 'master-note'
  | 'quiz'
  | 'flashcards'
  | 'important-questions'
  | 'chat';

export interface GenerateRequest {
  prompt: string;
  context?: string;
  type?: GenerateType;
  noteTitle?: string;
  subjectName?: string;
  history?: Array<{ role: 'user' | 'ai'; content: string }>;
}

export interface GenerateResponse {
  content: string;
  model: string;
}

export interface PdfStudyBundle {
  studyNote: string;
  aiRating: number;
  keywords: string[];
  importantQuestions: Array<{ question: string; answer: string }>;
  quiz: Array<{ question: string; options: string[]; answer: string }>;
  flashcards: Array<{ front: string; back: string }>;
}

/**
 * Calls the authenticated Supabase Edge Function (`generate-study-material`).
 * Requires an active Supabase user session JWT. Never calls unauthenticated endpoints.
 */
export async function generateContent(request: GenerateRequest): Promise<GenerateResponse> {
  const client = assertSupabase();
  const {
    data: { session },
    error: sessionError,
  } = await client.auth.getSession();

  if (sessionError || !session?.access_token) {
    throw new Error('Authentication required. Please sign in to use AI study generation.');
  }

  const endpoint = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/generate-study-material`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
      apikey: supabaseAnonKey,
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({ error: 'AI generation failed' }));
    throw new Error(errBody.error || `AI request failed with status ${response.status}`);
  }

  return response.json();
}
