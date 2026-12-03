import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type GenerateType =
  | 'pdf-study-bundle'
  | 'pdf-analysis'
  | 'master-note'
  | 'quiz'
  | 'flashcards'
  | 'important-questions'
  | 'chat';

interface GeneratePayload {
  prompt: string;
  context?: string;
  type?: GenerateType;
  noteTitle?: string;
  subjectName?: string;
  history?: Array<{ role: 'user' | 'ai'; content: string }>;
}

const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-2.5-flash';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function buildInstruction(payload: GeneratePayload): string {
  const type = payload.type || 'chat';
  const contextBlock = payload.context ? `\n\n--- SOURCE STUDY MATERIAL ---\n${payload.context.slice(0, 35000)}` : '';

  switch (type) {
    case 'pdf-study-bundle':
      return `You are an expert university educator. Analyze the provided PDF study material and return ONLY valid JSON (no markdown fences) with this exact schema:
{
  "studyNote": "Well-structured markdown/bullet study guide with numbered sections and • bullet points summarizing all key concepts from the PDF.",
  "aiRating": 4.5,
  "keywords": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5"],
  "importantQuestions": [
    { "question": "...", "answer": "..." }
  ],
  "quiz": [
    { "question": "...", "options": ["A", "B", "C", "D"], "answer": "Exact text matching one of options" }
  ],
  "flashcards": [
    { "front": "Term or Concept", "back": "Clear explanation" }
  ]
}
Requirements:
- aiRating must be a number between 3.0 and 5.0 reflecting depth and clarity.
- Generate 3-5 importantQuestions, 5 quiz questions (each with 4 distinct options and exact answer match), and 5-6 flashcards.
- Ground every single item strictly in the provided source material.${contextBlock}\n\n--- TEACHER METADATA ---\n${payload.prompt}`;

    case 'pdf-analysis':
      return `You are an expert educational AI assistant. Analyze the provided study material from a PDF and generate:
1. A clean, well-structured study guide with numbered headings and • bullet points.
2. On the final line, output exactly: RATING: X.X (between 3.0 and 5.0).${contextBlock}\n\n--- REQUEST ---\n${payload.prompt}`;

    case 'master-note':
      return `You are an expert educator. Synthesize the source notes into a unified, comprehensive Master Study Guide with numbered sections, clear definitions, and • bullet points.${contextBlock}\n\n--- REQUEST ---\n${payload.prompt}`;

    case 'quiz':
      return `Generate a 5-question multiple-choice quiz grounded strictly in the provided note. Return ONLY a raw JSON array of objects:
[{"question":"...","options":["Option 1","Option 2","Option 3","Option 4"],"answer":"Exact string from options"}]${contextBlock}\n\n--- REQUEST ---\n${payload.prompt}`;

    case 'flashcards':
      return `Generate 5-6 active-recall flashcards grounded strictly in the provided note. Return ONLY a raw JSON array of objects:
[{"front":"Concept or Question","back":"Concise, accurate explanation"}]${contextBlock}\n\n--- REQUEST ---\n${payload.prompt}`;

    case 'important-questions':
      return `Generate 3-5 high-yield exam questions with thorough answers grounded strictly in the provided note. Return ONLY a raw JSON array of objects:
[{"question":"...","answer":"..."}]${contextBlock}\n\n--- REQUEST ---\n${payload.prompt}`;

    case 'chat':
    default: {
      const historyLines = Array.isArray(payload.history) && payload.history.length > 0
        ? `\n\n--- RECENT CONVERSATION ---\n${payload.history
            .slice(-6)
            .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
            .join('\n')}`
        : '';

      return `You are MindMerge AI Tutor, a helpful academic tutor. Answer the student's question directly and accurately using the provided study note as your primary source. If the note does not cover part of the question, state clearly what is in the note versus general background knowledge. Keep formatting clean with Markdown headings or bullet points.${contextBlock}${historyLines}\n\n--- STUDENT QUESTION ---\n${payload.prompt}`;
    }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  // 1. Require authenticated Supabase user JWT
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Unauthorized: missing bearer token' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse({ error: 'Server auth configuration missing' }, 500);
  }

  const supabaseUserClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: userData, error: userError } = await supabaseUserClient.auth.getUser();
  if (userError || !userData?.user) {
    return jsonResponse({ error: 'Unauthorized: invalid or expired session' }, 401);
  }

  // 2. Require Gemini API key on the server
  const geminiApiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
  if (!geminiApiKey || geminiApiKey === 'YOUR_GEMINI_API_KEY_HERE') {
    return jsonResponse(
      { error: 'GEMINI_API_KEY is not configured in Supabase Edge Function secrets.' },
      503
    );
  }

  // 3. Parse and validate request payload
  let payload: GeneratePayload;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  if (!payload?.prompt || typeof payload.prompt !== 'string' || !payload.prompt.trim()) {
    return jsonResponse({ error: 'A non-empty "prompt" string is required' }, 400);
  }

  const fullInstruction = buildInstruction(payload);
  const wantsJson =
    payload.type === 'pdf-study-bundle' ||
    payload.type === 'quiz' ||
    payload.type === 'flashcards' ||
    payload.type === 'important-questions';

  // 4. Call Gemini REST API
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;

  const geminiRes = await fetch(geminiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: fullInstruction }] }],
      generationConfig: {
        temperature: wantsJson ? 0.3 : 0.6,
        ...(wantsJson ? { responseMimeType: 'application/json' } : {}),
      },
    }),
  });

  if (!geminiRes.ok) {
    const errText = await geminiRes.text().catch(() => '');
    console.error('Gemini API error:', geminiRes.status, errText);
    return jsonResponse(
      { error: 'AI generation upstream request failed' },
      502
    );
  }

  const geminiData = await geminiRes.json();
  const content =
    geminiData?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text || '')
      .join('')
      .trim() || '';

  if (!content) {
    return jsonResponse({ error: 'AI returned empty content' }, 502);
  }

  return jsonResponse({
    content,
    model: GEMINI_MODEL,
    userId: userData.user.id,
  });
});
