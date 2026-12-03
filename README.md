<div align="center">
  <h1>🧠 MindMerge AI</h1>
  <p>An AI-powered educational platform connecting teachers and students through dynamic, AI-generated study guides, quizzes, flashcards, and an interactive AI tutor.</p>
</div>

## ✨ Production Architecture

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Motion, `pdfjs-dist` (local PDF text extraction).
- **Database, Auth & Storage**: Supabase (Postgres with strict Row Level Security, Auth, Storage `note-attachments` bucket, and atomic coin/rating RPCs).
- **Authenticated AI Backend**: Supabase Edge Function (`supabase/functions/generate-study-material`) powered by Gemini (`GEMINI_API_KEY` stored as a server-side Edge Function secret; requires a valid Supabase user JWT on every request).
- **Static Hosting**: Works on Vercel (`vercel.json`) or Netlify (`netlify.toml`).

## 🛠️ Setup & Deployment

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure Supabase Database & Storage**
   Run [supabase/migrations/001_initial_schema.sql](supabase/migrations/001_initial_schema.sql) in your Supabase SQL Editor (or via `supabase db push`). This provisions:
   - `profiles`, `notes`, `note_ratings`, `quiz_attempts`, and `coin_transactions` tables with strict RLS.
   - `handle_new_user()`, `protect_profile_sensitive_fields()`, and `award_note_upload_coins()` triggers.
   - `submit_note_rating` and `submit_quiz_attempt` atomic `SECURITY DEFINER` RPCs.
   - `note-attachments` Storage bucket with per-user folder RLS.

3. **Deploy the Authenticated Edge Function**
   ```bash
   supabase secrets set GEMINI_API_KEY=your_gemini_api_key
   supabase functions deploy generate-study-material
   ```

4. **Configure Frontend Environment Variables**
   Copy `.env.example` to `.env.local` (and set in Vercel/Netlify):
   ```env
   VITE_SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
   VITE_SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"
   ```

5. **Run Verification & RLS Tests**
   ```bash
   npm run lint
   npm test
   npm run build
   ```
   To run live cross-user RLS verification against your Supabase project:
   ```bash
   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run test:rls
   ```
