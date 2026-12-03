import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

const hasLiveSupabase =
  Boolean(SUPABASE_URL) &&
  Boolean(SUPABASE_ANON_KEY) &&
  Boolean(SUPABASE_SERVICE_ROLE_KEY) &&
  !SUPABASE_URL.includes('YOUR_PROJECT_REF');

describe.skipIf(!hasLiveSupabase)('Supabase RLS & Atomic Coin Isolation (Live)', () => {
  let adminClient: SupabaseClient;
  let teacherClient: SupabaseClient;
  let studentClient: SupabaseClient;

  let teacherId = '';
  let studentId = '';
  let teacherNoteId = '';

  const runSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const teacherEmail = `rls-teacher-${runSuffix}@example.com`;
  const studentEmail = `rls-student-${runSuffix}@example.com`;
  const password = `TestPass!${runSuffix}`;

  beforeAll(async () => {
    adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: tData, error: tErr } = await adminClient.auth.admin.createUser({
      email: teacherEmail,
      password,
      email_confirm: true,
      user_metadata: { name: 'RLS Test Teacher', role: 'teacher' },
    });
    if (tErr || !tData.user) throw new Error(`Failed creating teacher user: ${tErr?.message}`);
    teacherId = tData.user.id;

    const { data: sData, error: sErr } = await adminClient.auth.admin.createUser({
      email: studentEmail,
      password,
      email_confirm: true,
      user_metadata: { name: 'RLS Test Student', role: 'student' },
    });
    if (sErr || !sData.user) throw new Error(`Failed creating student user: ${sErr?.message}`);
    studentId = sData.user.id;

    teacherClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    studentClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { error: tLoginErr } = await teacherClient.auth.signInWithPassword({
      email: teacherEmail,
      password,
    });
    if (tLoginErr) throw new Error(`Teacher login failed: ${tLoginErr.message}`);

    const { error: sLoginErr } = await studentClient.auth.signInWithPassword({
      email: studentEmail,
      password,
    });
    if (sLoginErr) throw new Error(`Student login failed: ${sLoginErr.message}`);
  });

  afterAll(async () => {
    if (!adminClient) return;
    if (teacherId) await adminClient.auth.admin.deleteUser(teacherId);
    if (studentId) await adminClient.auth.admin.deleteUser(studentId);
  });

  it('allows teacher to insert own note and awards upload coins via trigger', async () => {
    const { data: note, error } = await teacherClient
      .from('notes')
      .insert({
        author_id: teacherId,
        title: 'RLS Verification Note',
        content: 'Structured study material for RLS testing.',
        subject_id: 'cs-ai',
        author_name: 'RLS Test Teacher',
        author_role: 'teacher',
        type: 'raw',
        ai_rating: 4.5,
        keywords: ['rls', 'security'],
        quiz: [
          {
            question: 'What does RLS stand for?',
            options: ['Row Level Security', 'Random List Sort'],
            answer: 'Row Level Security',
          },
        ],
        flashcards: [{ front: 'RLS', back: 'Row Level Security in PostgreSQL' }],
      })
      .select()
      .single();

    expect(error).toBeNull();
    expect(note).toBeTruthy();
    teacherNoteId = note!.id;

    const { data: teacherProfile } = await teacherClient
      .from('profiles')
      .select('coins, upload_count')
      .eq('id', teacherId)
      .single();

    // Initial teacher coins (120) + round(4.5 * 10) = 165
    expect(teacherProfile?.coins).toBe(165);
    expect(teacherProfile?.upload_count).toBe(1);
  });

  it('prevents student from reading, updating, or tampering with teacher profile', async () => {
    const { data: readOther } = await studentClient
      .from('profiles')
      .select('*')
      .eq('id', teacherId)
      .maybeSingle();
    expect(readOther).toBeNull();

    const { data: updatedOther } = await studentClient
      .from('profiles')
      .update({ name: 'Hacked Teacher' })
      .eq('id', teacherId)
      .select();
    expect(updatedOther ?? []).toHaveLength(0);
  });

  it('prevents any user from directly modifying coins, upload_count, or role on own profile', async () => {
    const { error: coinsErr } = await studentClient
      .from('profiles')
      .update({ coins: 999999 })
      .eq('id', studentId);
    expect(coinsErr).toBeTruthy();

    const { error: roleErr } = await studentClient
      .from('profiles')
      .update({ role: 'teacher' })
      .eq('id', studentId);
    expect(roleErr).toBeTruthy();
  });

  it('prevents student from inserting a note impersonating teacher or modifying/deleting teacher note', async () => {
    const { error: spoofErr } = await studentClient.from('notes').insert({
      author_id: teacherId,
      title: 'Spoofed Note',
      content: 'Attempted impersonation',
      subject_id: 'cs-ai',
      author_name: 'RLS Test Teacher',
      author_role: 'teacher',
      type: 'raw',
      ai_rating: 5.0,
    });
    expect(spoofErr).toBeTruthy();

    const { data: updatedNote } = await studentClient
      .from('notes')
      .update({ title: 'Tampered Note' })
      .eq('id', teacherNoteId)
      .select();
    expect(updatedNote ?? []).toHaveLength(0);

    const { data: deletedNote } = await studentClient
      .from('notes')
      .delete()
      .eq('id', teacherNoteId)
      .select();
    expect(deletedNote ?? []).toHaveLength(0);
  });

  it('prevents student from uploading into teacher storage folder', async () => {
    const pdfBlob = new Blob(['%PDF-1.4\n%test'], { type: 'application/pdf' });
    const { error } = await studentClient.storage
      .from('note-attachments')
      .upload(`${teacherId}/unauthorized.pdf`, pdfBlob);
    expect(error).toBeTruthy();
  });

  it('prevents direct inserts into quiz_attempts and coin_transactions', async () => {
    const { error: quizErr } = await studentClient.from('quiz_attempts').insert({
      note_id: teacherNoteId,
      user_id: studentId,
      score: 1,
      total_questions: 1,
      coins_awarded: 9999,
    });
    expect(quizErr).toBeTruthy();

    const { error: txErr } = await studentClient.from('coin_transactions').insert({
      user_id: studentId,
      amount: 9999,
      reason: 'forged',
    });
    expect(txErr).toBeTruthy();
  });

  it('credits coins atomically via submit_quiz_attempt and submit_note_rating RPCs', async () => {
    // Student completes quiz (100% score -> 10 base + 5 bonus = 15 coins)
    const { data: quizRes, error: quizRpcErr } = await studentClient.rpc('submit_quiz_attempt', {
      p_note_id: teacherNoteId,
      p_score: 1,
      p_total: 1,
    });
    expect(quizRpcErr).toBeNull();
    expect(quizRes.coins_awarded).toBe(15);
    expect(quizRes.new_balance).toBe(55); // 40 initial + 15

    // Repeat attempt on same note grants 0 extra coins (no farming)
    const { data: repeatRes } = await studentClient.rpc('submit_quiz_attempt', {
      p_note_id: teacherNoteId,
      p_score: 1,
      p_total: 1,
    });
    expect(repeatRes.coins_awarded).toBe(0);
    expect(repeatRes.new_balance).toBe(55);

    // Student rates teacher's note 5 stars -> +2 coins to student, +10 coins to teacher
    const { data: rateRes, error: rateErr } = await studentClient.rpc('submit_note_rating', {
      p_note_id: teacherNoteId,
      p_rating: 5,
    });
    expect(rateErr).toBeNull();
    expect(rateRes.rater_coins_awarded).toBe(2);
    expect(rateRes.author_coins_delta).toBe(10);
    expect(rateRes.new_balance).toBe(57);
    expect(rateRes.student_ratings).toEqual([5]);

    // Teacher cannot rate own note
    const { error: selfRateErr } = await teacherClient.rpc('submit_note_rating', {
      p_note_id: teacherNoteId,
      p_rating: 5,
    });
    expect(selfRateErr).toBeTruthy();

    // Verify teacher balance updated to 165 + 10 = 175
    const { data: teacherProf } = await teacherClient
      .from('profiles')
      .select('coins')
      .eq('id', teacherId)
      .single();
    expect(teacherProf?.coins).toBe(175);
  });

  it('rejects unauthenticated requests to the Edge Function with 401', async () => {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/generate-study-material`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'Hello', type: 'chat' }),
    });
    expect(res.status).toBe(401);
  });
});
