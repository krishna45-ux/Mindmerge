import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  IDLE_TIMEOUT_MS,
  MAX_SESSION_DURATION_MS,
  isSessionExpired,
} from '../src/context/AppContext';

const ROOT = process.cwd();

function collectFiles(dir: string, exts?: Set<string>): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, exts));
    } else if (!exts || exts.has(path.extname(entry.name).toLowerCase())) {
      results.push(full);
    }
  }
  return results;
}

describe('Production Security, Configuration & Asset Budget Checks', () => {
  it('contains zero localhost or 127.0.0.1 references across source, edge functions, and configs', () => {
    const codeExts = new Set(['.ts', '.tsx', '.js', '.jsx', '.json', '.toml', '.html', '.sql', '.md']);
    const targets = [
      ...collectFiles(path.join(ROOT, 'src'), codeExts),
      ...collectFiles(path.join(ROOT, 'supabase'), codeExts),
      path.join(ROOT, 'index.html'),
      path.join(ROOT, 'vercel.json'),
      path.join(ROOT, 'netlify.toml'),
      path.join(ROOT, 'vite.config.ts'),
      path.join(ROOT, '.env.example'),
      path.join(ROOT, 'README.md'),
    ];

    const violations: string[] = [];
    for (const file of targets) {
      if (!fs.existsSync(file)) continue;
      const content = fs.readFileSync(file, 'utf8');
      if (/localhost|127\.0\.0\.1/i.test(content)) {
        violations.push(path.relative(ROOT, file));
      }
    }

    expect(violations).toEqual([]);
  });

  it('requires JWT authentication in Supabase Edge Function config and handler', () => {
    const configToml = fs.readFileSync(path.join(ROOT, 'supabase', 'config.toml'), 'utf8');
    expect(configToml).toContain('[functions.generate-study-material]');
    expect(configToml).toContain('verify_jwt = true');

    const edgeFn = fs.readFileSync(
      path.join(ROOT, 'supabase', 'functions', 'generate-study-material', 'index.ts'),
      'utf8'
    );
    expect(edgeFn).toContain("req.headers.get('Authorization')");
    expect(edgeFn).toContain('supabaseUserClient.auth.getUser()');
    expect(edgeFn).toContain('401');
  });

  it('enforces strict RLS ownership and server-authoritative coin updates in SQL migration', () => {
    const sql = fs.readFileSync(
      path.join(ROOT, 'supabase', 'migrations', '001_initial_schema.sql'),
      'utf8'
    );

    for (const table of [
      'public.profiles',
      'public.notes',
      'public.note_ratings',
      'public.quiz_attempts',
      'public.coin_transactions',
    ]) {
      expect(sql).toContain(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`);
    }

    expect(sql).toContain('WITH CHECK (auth.uid() = author_id)');
    expect(sql).toContain('USING (auth.uid() = author_id)');
    expect(sql).toContain('protect_profile_sensitive_fields');
    expect(sql).toContain('complete_oauth_onboarding');
    expect(sql).toContain('submit_note_rating');
    expect(sql).toContain('submit_quiz_attempt');
    expect(sql).toContain('(storage.foldername(name))[1] = (SELECT auth.uid())::text');
  });

  it('implements email verification and Google OAuth onboarding in frontend auth flow', () => {
    const appContext = fs.readFileSync(path.join(ROOT, 'src', 'context', 'AppContext.tsx'), 'utf8');
    expect(appContext).toContain('emailRedirectTo');
    expect(appContext).toContain("provider: 'google'");
    expect(appContext).toContain('resendVerificationEmail');
    expect(appContext).toContain('complete_oauth_onboarding');

    const landing = fs.readFileSync(path.join(ROOT, 'src', 'components', 'LandingPage.tsx'), 'utf8');
    expect(landing).toContain('Continue with Google');
    expect(landing).toContain('Resend Verification Email');
  });

  it('keeps teachers in the teacher workspace after publishing notes', () => {
    const appTsx = fs.readFileSync(path.join(ROOT, 'src', 'App.tsx'), 'utf8');
    expect(appTsx).toContain("onPublish={() => setStageAndPersist('teacher-upload')}");
    expect(appTsx).not.toContain("onPublish={() => setStageAndPersist('student-view')}");
  });

  it('enforces RLS on custom subjects migration and wires SubjectSelector into upload flows', () => {
    const subjectsSql = fs.readFileSync(
      path.join(ROOT, 'supabase', 'migrations', '003_custom_subjects.sql'),
      'utf8'
    );
    expect(subjectsSql).toContain('ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;');
    expect(subjectsSql).toContain('auth.uid() = created_by');

    const teacherDash = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'TeacherDashboard.tsx'),
      'utf8'
    );
    const studentHub = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'StudentHub.tsx'),
      'utf8'
    );
    expect(teacherDash).toContain('SubjectSelector');
    expect(studentHub).toContain('SubjectSelector');
  });

  it('expires sessions after idle timeout or max session age (< 1 day)', () => {
    const now = 1_700_000_000_000;
    expect(MAX_SESSION_DURATION_MS).toBeLessThan(24 * 60 * 60 * 1000);

    // Active recent session stays logged in
    expect(
      isSessionExpired({
        now,
        startedAt: now - 30 * 60 * 1000,
        lastActiveAt: now - 5 * 60 * 1000,
        lastSignInAt: now - 30 * 60 * 1000,
      })
    ).toBeNull();

    // Idle past IDLE_TIMEOUT_MS triggers idle logout
    expect(
      isSessionExpired({
        now,
        startedAt: now - IDLE_TIMEOUT_MS - 1000,
        lastActiveAt: now - IDLE_TIMEOUT_MS,
        lastSignInAt: now - IDLE_TIMEOUT_MS - 1000,
      })
    ).toBe('idle');

    // Active past MAX_SESSION_DURATION_MS triggers max_age logout
    expect(
      isSessionExpired({
        now,
        startedAt: now - MAX_SESSION_DURATION_MS,
        lastActiveAt: now - 1000,
        lastSignInAt: now - MAX_SESSION_DURATION_MS,
      })
    ).toBe('max_age');

    // Legacy session without startedAt but lastSignInAt > 1 day ago logs out immediately
    expect(
      isSessionExpired({
        now,
        startedAt: null,
        lastActiveAt: null,
        lastSignInAt: now - 24 * 60 * 60 * 1000,
      })
    ).toBe('max_age');
  });

  it('keeps all static assets in public/ at or under 260 KB', () => {
    const publicFiles = collectFiles(path.join(ROOT, 'public'));
    const maxBytes = 260 * 1024;
    const oversized = publicFiles
      .map((f) => ({ file: path.relative(ROOT, f), bytes: fs.statSync(f).size }))
      .filter((item) => item.bytes > maxBytes);

    expect(oversized).toEqual([]);
  });
});
