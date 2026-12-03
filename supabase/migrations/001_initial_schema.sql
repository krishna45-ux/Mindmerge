-- ============================================================================
-- MindMerge AI — Production Supabase Schema, Strict RLS & Atomic Coin RPCs
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. PROFILES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    avatar TEXT,
    role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'teacher')),
    role_selected BOOLEAN NOT NULL DEFAULT true,
    coins INTEGER NOT NULL DEFAULT 40 CHECK (coins >= 0),
    upload_count INTEGER NOT NULL DEFAULT 0 CHECK (upload_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read access to profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
CREATE POLICY "Users can read own profile"
ON public.profiles FOR SELECT
TO authenticated
USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- Automatically create a profile row whenever a new auth user signs up (Email or OAuth).
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_raw_role TEXT;
    v_role TEXT;
    v_role_selected BOOLEAN;
    v_name TEXT;
    v_avatar TEXT;
    v_initial_coins INTEGER;
BEGIN
    v_raw_role := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'role', '')), '');
    IF v_raw_role IN ('student', 'teacher') THEN
        v_role := v_raw_role;
        v_role_selected := true;
    ELSE
        v_role := 'student';
        v_role_selected := false;
    END IF;

    v_name := NULLIF(trim(COALESCE(
        NEW.raw_user_meta_data->>'name',
        NEW.raw_user_meta_data->>'full_name',
        ''
    )), '');
    IF v_name IS NULL THEN
        v_name := split_part(COALESCE(NEW.email, 'user@mindmerge.ai'), '@', 1);
    END IF;

    v_avatar := COALESCE(
        NULLIF(NEW.raw_user_meta_data->>'avatar', ''),
        NULLIF(NEW.raw_user_meta_data->>'avatar_url', ''),
        NULLIF(NEW.raw_user_meta_data->>'picture', ''),
        CASE WHEN v_role = 'teacher' THEN '/avatars/anjali.svg' ELSE '/avatars/rahul.svg' END
    );

    v_initial_coins := CASE WHEN v_role = 'teacher' THEN 120 ELSE 40 END;

    INSERT INTO public.profiles (id, email, name, avatar, role, role_selected, coins, upload_count)
    VALUES (NEW.id, COALESCE(NEW.email, ''), v_name, v_avatar, v_role, v_role_selected, v_initial_coins, 0)
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();

-- Prevent authenticated users from directly tampering with coins, upload_count, role, role_selected, or id.
-- Only SECURITY DEFINER functions/triggers (or service_role) may mutate those fields.
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF current_setting('mindmerge.internal_coin_update', true) = 'true' THEN
        RETURN NEW;
    END IF;

    IF COALESCE(current_setting('request.jwt.claim.role', true), '') = 'authenticated' THEN
        IF NEW.coins IS DISTINCT FROM OLD.coins
           OR NEW.upload_count IS DISTINCT FROM OLD.upload_count
           OR NEW.role IS DISTINCT FROM OLD.role
           OR NEW.role_selected IS DISTINCT FROM OLD.role_selected
           OR NEW.id IS DISTINCT FROM OLD.id THEN
            RAISE EXCEPTION 'Direct modification of coins, upload_count, role, or id is not permitted'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_sensitive_fields_trigger ON public.profiles;
CREATE TRIGGER protect_profile_sensitive_fields_trigger
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.protect_profile_sensitive_fields();

-- One-time onboarding RPC for OAuth users (e.g. Google sign-in) to select their role once.
CREATE OR REPLACE FUNCTION public.complete_oauth_onboarding(p_role TEXT)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_profile public.profiles;
    v_new_coins INTEGER;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF p_role NOT IN ('student', 'teacher') THEN
        RAISE EXCEPTION 'Role must be student or teacher' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profile not found' USING ERRCODE = 'P0002';
    END IF;

    IF v_profile.role_selected THEN
        RETURN v_profile;
    END IF;

    v_new_coins := v_profile.coins;
    IF p_role = 'teacher' AND v_profile.role = 'student' AND v_profile.coins = 40 AND v_profile.upload_count = 0 THEN
        v_new_coins := 120;
    END IF;

    PERFORM set_config('mindmerge.internal_coin_update', 'true', true);

    UPDATE public.profiles
    SET role = p_role,
        role_selected = true,
        coins = v_new_coins
    WHERE id = v_user_id
    RETURNING * INTO v_profile;

    RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_oauth_onboarding(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_oauth_onboarding(TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. NOTES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_role TEXT NOT NULL CHECK (author_role IN ('student', 'teacher')),
    author_avatar TEXT,
    type TEXT NOT NULL DEFAULT 'raw' CHECK (type IN ('raw', 'master')),
    ai_rating NUMERIC(3, 1) NOT NULL DEFAULT 0.0 CHECK (ai_rating >= 0 AND ai_rating <= 5),
    student_ratings INTEGER[] NOT NULL DEFAULT '{}'::INTEGER[],
    keywords TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
    pdf_data TEXT,
    pdf_name TEXT,
    important_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
    quiz JSONB NOT NULL DEFAULT '[]'::jsonb,
    flashcards JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read access to notes" ON public.notes;
CREATE POLICY "Public read access to notes"
ON public.notes FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert own notes" ON public.notes;
CREATE POLICY "Authenticated users can insert own notes"
ON public.notes FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "Authors can update own notes" ON public.notes;
CREATE POLICY "Authors can update own notes"
ON public.notes FOR UPDATE
TO authenticated
USING (auth.uid() = author_id)
WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "Authors can delete own notes" ON public.notes;
CREATE POLICY "Authors can delete own notes"
ON public.notes FOR DELETE
TO authenticated
USING (auth.uid() = author_id);

CREATE INDEX IF NOT EXISTS notes_author_idx ON public.notes(author_id);
CREATE INDEX IF NOT EXISTS notes_subject_idx ON public.notes(subject_id);
CREATE INDEX IF NOT EXISTS notes_type_idx ON public.notes(type);
CREATE INDEX IF NOT EXISTS notes_created_at_idx ON public.notes(created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. NOTE RATINGS, QUIZ ATTEMPTS & COIN TRANSACTIONS LEDGER
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.note_ratings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    note_id UUID NOT NULL REFERENCES public.notes(id) ON DELETE CASCADE,
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    UNIQUE (note_id, user_id)
);

ALTER TABLE public.note_ratings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read access to note_ratings" ON public.note_ratings;
CREATE POLICY "Public read access to note_ratings"
ON public.note_ratings FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Users can insert own note ratings" ON public.note_ratings;
CREATE POLICY "Users can insert own note ratings"
ON public.note_ratings FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own note ratings" ON public.note_ratings;
CREATE POLICY "Users can update own note ratings"
ON public.note_ratings FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own note ratings" ON public.note_ratings;
CREATE POLICY "Users can delete own note ratings"
ON public.note_ratings FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    note_id UUID NOT NULL REFERENCES public.notes(id) ON DELETE CASCADE,
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
    score INTEGER NOT NULL CHECK (score >= 0),
    total_questions INTEGER NOT NULL CHECK (total_questions > 0),
    coins_awarded INTEGER NOT NULL DEFAULT 0 CHECK (coins_awarded >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own quiz attempts" ON public.quiz_attempts;
CREATE POLICY "Users can read own quiz attempts"
ON public.quiz_attempts FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.coin_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    reference_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.coin_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own coin transactions" ON public.coin_transactions;
CREATE POLICY "Users can read own coin transactions"
ON public.coin_transactions FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 4. ATOMIC COIN & RATING TRIGGERS / RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.award_note_upload_coins()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_reward INTEGER;
BEGIN
    v_reward := GREATEST(5, LEAST(50, ROUND(COALESCE(NEW.ai_rating, 4.0) * 10)::INTEGER));

    PERFORM set_config('mindmerge.internal_coin_update', 'true', true);

    UPDATE public.profiles
    SET coins = coins + v_reward,
        upload_count = upload_count + 1
    WHERE id = NEW.author_id;

    INSERT INTO public.coin_transactions (user_id, amount, reason, reference_id)
    VALUES (NEW.author_id, v_reward, 'note_upload', NEW.id);

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_note_inserted_award_coins ON public.notes;
CREATE TRIGGER on_note_inserted_award_coins
AFTER INSERT ON public.notes
FOR EACH ROW
EXECUTE FUNCTION public.award_note_upload_coins();

CREATE OR REPLACE FUNCTION public.submit_note_rating(p_note_id UUID, p_rating INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_author_id UUID;
    v_old_rating INTEGER;
    v_author_delta INTEGER;
    v_rater_reward INTEGER := 0;
    v_all_ratings INTEGER[];
    v_new_balance INTEGER;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF p_rating < 1 OR p_rating > 5 THEN
        RAISE EXCEPTION 'Rating must be between 1 and 5' USING ERRCODE = '22023';
    END IF;

    SELECT author_id INTO v_author_id
    FROM public.notes
    WHERE id = p_note_id;

    IF v_author_id IS NULL THEN
        RAISE EXCEPTION 'Note not found' USING ERRCODE = 'P0002';
    END IF;

    IF v_author_id = v_user_id THEN
        RAISE EXCEPTION 'Authors cannot rate their own notes' USING ERRCODE = '42501';
    END IF;

    SELECT rating INTO v_old_rating
    FROM public.note_ratings
    WHERE note_id = p_note_id AND user_id = v_user_id;

    IF v_old_rating IS NULL THEN
        INSERT INTO public.note_ratings (note_id, user_id, rating)
        VALUES (p_note_id, v_user_id, p_rating);
        v_author_delta := p_rating * 2;
        v_rater_reward := 2;
    ELSE
        UPDATE public.note_ratings
        SET rating = p_rating,
            updated_at = timezone('utc'::text, now())
        WHERE note_id = p_note_id AND user_id = v_user_id;
        v_author_delta := (p_rating - v_old_rating) * 2;
        v_rater_reward := 0;
    END IF;

    SELECT COALESCE(array_agg(rating ORDER BY created_at ASC), '{}'::INTEGER[])
    INTO v_all_ratings
    FROM public.note_ratings
    WHERE note_id = p_note_id;

    UPDATE public.notes
    SET student_ratings = v_all_ratings
    WHERE id = p_note_id;

    PERFORM set_config('mindmerge.internal_coin_update', 'true', true);

    IF v_author_delta <> 0 THEN
        UPDATE public.profiles
        SET coins = GREATEST(0, coins + v_author_delta)
        WHERE id = v_author_id;

        INSERT INTO public.coin_transactions (user_id, amount, reason, reference_id)
        VALUES (v_author_id, v_author_delta, 'note_rated_by_student', p_note_id);
    END IF;

    IF v_rater_reward > 0 THEN
        UPDATE public.profiles
        SET coins = coins + v_rater_reward
        WHERE id = v_user_id
        RETURNING coins INTO v_new_balance;

        INSERT INTO public.coin_transactions (user_id, amount, reason, reference_id)
        VALUES (v_user_id, v_rater_reward, 'note_review_reward', p_note_id);
    ELSE
        SELECT coins INTO v_new_balance FROM public.profiles WHERE id = v_user_id;
    END IF;

    RETURN jsonb_build_object(
        'note_id', p_note_id,
        'rating', p_rating,
        'student_ratings', v_all_ratings,
        'rater_coins_awarded', v_rater_reward,
        'author_coins_delta', v_author_delta,
        'new_balance', v_new_balance
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_quiz_attempt(p_note_id UUID, p_score INTEGER, p_total INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_note_exists BOOLEAN;
    v_prior_rewarded BOOLEAN;
    v_coins_awarded INTEGER := 0;
    v_new_balance INTEGER;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;

    IF p_total <= 0 OR p_score < 0 OR p_score > p_total THEN
        RAISE EXCEPTION 'Invalid quiz score parameters' USING ERRCODE = '22023';
    END IF;

    SELECT EXISTS (SELECT 1 FROM public.notes WHERE id = p_note_id) INTO v_note_exists;
    IF NOT v_note_exists THEN
        RAISE EXCEPTION 'Note not found' USING ERRCODE = 'P0002';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.quiz_attempts
        WHERE note_id = p_note_id AND user_id = v_user_id AND coins_awarded > 0
    ) INTO v_prior_rewarded;

    IF NOT v_prior_rewarded THEN
        v_coins_awarded := 10;
        IF (p_score::NUMERIC / p_total::NUMERIC) >= 0.8 THEN
            v_coins_awarded := v_coins_awarded + 5;
        END IF;
    END IF;

    INSERT INTO public.quiz_attempts (note_id, user_id, score, total_questions, coins_awarded)
    VALUES (p_note_id, v_user_id, p_score, p_total, v_coins_awarded);

    IF v_coins_awarded > 0 THEN
        PERFORM set_config('mindmerge.internal_coin_update', 'true', true);

        UPDATE public.profiles
        SET coins = coins + v_coins_awarded
        WHERE id = v_user_id
        RETURNING coins INTO v_new_balance;

        INSERT INTO public.coin_transactions (user_id, amount, reason, reference_id)
        VALUES (v_user_id, v_coins_awarded, 'quiz_completed', p_note_id);
    ELSE
        SELECT coins INTO v_new_balance FROM public.profiles WHERE id = v_user_id;
    END IF;

    RETURN jsonb_build_object(
        'note_id', p_note_id,
        'score', p_score,
        'total_questions', p_total,
        'coins_awarded', v_coins_awarded,
        'new_balance', v_new_balance
    );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_note_rating(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_note_rating(UUID, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_quiz_attempt(UUID, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_quiz_attempt(UUID, INTEGER, INTEGER) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. SUPABASE STORAGE BUCKET & STRICT RLS FOR PDF ATTACHMENTS
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('note-attachments', 'note-attachments', true, 52428800, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 52428800,
    allowed_mime_types = ARRAY['application/pdf'];

DROP POLICY IF EXISTS "Allow public read access to note-attachments" ON storage.objects;
CREATE POLICY "Allow public read access to note-attachments"
ON storage.objects FOR SELECT
USING (bucket_id = 'note-attachments');

DROP POLICY IF EXISTS "Allow authenticated users to upload to own folder in note-attachments" ON storage.objects;
CREATE POLICY "Allow authenticated users to upload to own folder in note-attachments"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'note-attachments'
    AND (SELECT auth.uid()) IS NOT NULL
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "Allow users to update their own note-attachments" ON storage.objects;
CREATE POLICY "Allow users to update their own note-attachments"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'note-attachments' AND (SELECT auth.uid()) = owner)
WITH CHECK (bucket_id = 'note-attachments' AND (SELECT auth.uid()) = owner);

DROP POLICY IF EXISTS "Allow users to delete their own note-attachments" ON storage.objects;
CREATE POLICY "Allow users to delete their own note-attachments"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'note-attachments' AND (SELECT auth.uid()) = owner);

-- ----------------------------------------------------------------------------
-- 6. REALTIME PUBLICATION
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notes'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.notes;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'profiles'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
    END IF;
END $$;
