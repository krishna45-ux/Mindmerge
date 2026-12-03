-- ============================================================================
-- MindMerge AI — Custom Subjects Table with Strict RLS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.subjects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 80),
    icon TEXT NOT NULL DEFAULT '📚',
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE UNIQUE INDEX IF NOT EXISTS subjects_name_lower_idx ON public.subjects (lower(trim(name)));

ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read access to subjects" ON public.subjects;
CREATE POLICY "Public read access to subjects"
ON public.subjects FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Authenticated users can create custom subjects" ON public.subjects;
CREATE POLICY "Authenticated users can create custom subjects"
ON public.subjects FOR INSERT
TO authenticated
WITH CHECK (
    auth.uid() = created_by
    AND is_default = false
);

DROP POLICY IF EXISTS "Creators can update own custom subjects" ON public.subjects;
CREATE POLICY "Creators can update own custom subjects"
ON public.subjects FOR UPDATE
TO authenticated
USING (auth.uid() = created_by AND is_default = false)
WITH CHECK (auth.uid() = created_by AND is_default = false);

DROP POLICY IF EXISTS "Creators can delete own custom subjects" ON public.subjects;
CREATE POLICY "Creators can delete own custom subjects"
ON public.subjects FOR DELETE
TO authenticated
USING (auth.uid() = created_by AND is_default = false);

-- Seed default built-in subjects
INSERT INTO public.subjects (id, name, icon, created_by, is_default)
VALUES
    ('cs-ai', 'Artificial Intelligence', '🤖', NULL, true),
    ('cs-ml', 'Machine Learning', '🧠', NULL, true),
    ('cs-ds', 'Data Structures', '🌲', NULL, true),
    ('math-la', 'Linear Algebra', '📐', NULL, true),
    ('phy-qm', 'Quantum Mechanics', '⚛️', NULL, true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'subjects'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.subjects;
    END IF;
END $$;
