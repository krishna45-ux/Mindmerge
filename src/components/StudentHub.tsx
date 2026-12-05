import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Bell, Sparkles, BookOpen, HelpCircle, Target, Layers, ChevronRight, 
  CheckCircle2, X, Send, Menu, LogOut, Search, Star, Upload, UploadCloud, 
  Crown, Bot, FileText, ChevronDown, Filter, Sun, Moon, Sunrise, Eye, 
  ExternalLink, Download, Coins 
} from 'lucide-react';
import { useAppContext, Note, extractJsonArray } from '../context/AppContext';
import { useFocusTrap } from '../lib/useFocusTrap';
import { trackEvent } from '../lib/analytics';
import { extractTextFromPdf } from '../utils/pdfExtractor';
import { generateContent } from '../lib/api';
import SubjectSelector, { CUSTOM_SUBJECT_OPTION } from './SubjectSelector';


interface StudentHubProps {
  onLogout?: () => void;
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return { text: 'Good morning', icon: Sunrise, emoji: '🌅' };
  if (h < 17) return { text: 'Good afternoon', icon: Sun, emoji: '☀️' };
  return { text: 'Good evening', icon: Moon, emoji: '🌙' };
}

const SUBJECT_ACCENT: Record<string, string> = {
  'cs-ai': 'accent-ai',
  'cs-ml': 'accent-ml',
  'cs-ds': 'accent-ds',
  'math-la': 'accent-math',
  'phy-qm': 'accent-phy',
};

export default function StudentHub({ onLogout }: StudentHubProps) {
  const { subjects, notes, rateNote, submitQuizAttempt, addNote, addCustomSubject, updateNote, generatePdfStudyBundle, profile, user } = useAppContext();
  const [isGeneratingAiContent, setIsGeneratingAiContent] = useState(false);
  const studentName = profile?.name || user?.user_metadata?.name || 'Student';
  const studentFirstName = studentName.split(' ')[0];
  const studentAvatar = profile?.avatar || '/avatars/rahul.svg';
  const studentCoins = profile?.coins ?? 0;

  const greeting = getGreeting();

  const [activeTab, setActiveTab] = useState('explore');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const chatRef = useRef<HTMLDivElement>(null);
  useFocusTrap(isAiChatOpen, chatRef);

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSubject, setFilterSubject] = useState('all');

  // Note detail view
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [userRating, setUserRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [detailTab, setDetailTab] = useState<'content' | 'questions' | 'quiz' | 'flashcards'>('content');
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [isQuizSubmitted, setIsQuizSubmitted] = useState(false);
  const [quizFinished, setQuizFinished] = useState(false);
  const [flashIndex, setFlashIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // PDF Viewer Modal
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [pdfModalData, setPdfModalData] = useState<{ url: string; name: string } | null>(null);

  // Study progress metrics
  const [readNoteIds, setReadNoteIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('mindmerge_read_notes');
      return saved ? JSON.parse(saved) : ['n1'];
    } catch {
      return ['n1'];
    }
  });

  const [quizStats, setQuizStats] = useState<{ completed: number; totalQuestions: number; totalCorrect: number }>(() => {
    try {
      const saved = localStorage.getItem('mindmerge_quiz_stats');
      return saved ? JSON.parse(saved) : { completed: 2, totalQuestions: 6, totalCorrect: 5 };
    } catch {
      return { completed: 2, totalQuestions: 6, totalCorrect: 5 };
    }
  });

  const [cardsReviewed, setCardsReviewed] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('mindmerge_cards_reviewed');
      return saved ? parseInt(saved, 10) : 12;
    } catch {
      return 12;
    }
  });

  // Track note opening for progress
  useEffect(() => {
    if (selectedNote && !readNoteIds.includes(selectedNote.id)) {
      setReadNoteIds((prev) => {
        if (prev.includes(selectedNote.id)) return prev;
        const updated = [...prev, selectedNote.id];
        try {
          localStorage.setItem('mindmerge_read_notes', JSON.stringify(updated));
        } catch {}
        return updated;
      });
    }
  }, [selectedNote, readNoteIds]);

  const recordQuizCompletion = async (noteId: string, score: number, total: number) => {
    setQuizStats((prev) => {
      const updated = {
        completed: prev.completed + 1,
        totalQuestions: prev.totalQuestions + total,
        totalCorrect: prev.totalCorrect + score,
      };
      try {
        localStorage.setItem('mindmerge_quiz_stats', JSON.stringify(updated));
      } catch {}
      return updated;
    });

    try {
      const result = await submitQuizAttempt(noteId, score, total);
      if (result.coinsAwarded > 0) {
        showToast(`Quiz complete! +${result.coinsAwarded} coins credited (Balance: ${result.newBalance})`);
      } else {
        showToast(`Quiz complete! Score: ${score}/${total}`);
      }
    } catch (err: any) {
      console.error('Failed to record quiz attempt:', err);
      showToast(err?.message || 'Could not credit quiz coins.');
    }
  };

  const recordCardFlip = () => {
    setIsFlipped(!isFlipped);
    if (!isFlipped) {
      setCardsReviewed((prev) => {
        const next = prev + 1;
        try {
          localStorage.setItem('mindmerge_cards_reviewed', next.toString());
        } catch {}
        return next;
      });
    }
  };

  // Dynamic progress calculation
  const progressRatio = Math.min(
    100,
    Math.round(
      (readNoteIds.length / Math.max(1, notes.length)) * 50 +
      (quizStats.totalQuestions > 0 ? (quizStats.totalCorrect / quizStats.totalQuestions) * 50 : 25)
    )
  );

  const studentLevel = Math.max(
    1,
    Math.floor((readNoteIds.length * 2 + quizStats.totalCorrect + Math.floor(cardsReviewed / 3)) / 5) + 1
  );

  // Student upload state
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadSubject, setUploadSubject] = useState(subjects[0]?.id ?? '');
  const [customSubjectName, setCustomSubjectName] = useState('');
  const [customSubjectIcon, setCustomSubjectIcon] = useState('📚');
  const [uploadKeywords, setUploadKeywords] = useState('');

  // File Upload State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [extractedPdfText, setExtractedPdfText] = useState<string>('');
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (file: File) => {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showToast('Only PDF files are supported currently');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      showToast('PDF must be 50MB or smaller');
      return;
    }

    setSelectedFile(file);
    setIsExtracting(true);
    showToast('Extracting text from PDF...');

    try {
      const arrayBuffer = await file.arrayBuffer();
      const text = await extractTextFromPdf(arrayBuffer);
      setExtractedPdfText(text);

      if (!uploadTitle.trim()) {
        const nameWithoutExt = file.name.replace(/\.[^/.]+$/, "");
        setUploadTitle(nameWithoutExt);
      }
      showToast(text.trim() ? 'PDF ready to upload!' : 'No selectable text found in PDF.');
    } catch (err) {
      console.error(err);
      showToast('Error processing PDF file');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeave = () => {
    setIsDragging(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  // Chat
  const [chatMessage, setChatMessage] = useState('');
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'ai'; content: string }>>([]);
  const [isAiTyping, setIsAiTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Auto scroll to bottom of chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isAiTyping]);

  // Update AI study assistant greeting when selectedNote or studentName changes
  useEffect(() => {
    if (selectedNote) {
      setChatHistory([
        {
          role: 'ai',
          content: `👋 Hi ${studentFirstName}! I am your AI Study Assistant for **"${selectedNote.title}"**. \n\nI've analyzed this note's concepts (${selectedNote.keywords.join(', ')}). \n\nFeel free to ask me anything about it, or click one of the quick study chips below to get started! 🚀`
        }
      ]);
      setDetailTab('content');
      setQuizIndex(0);
      setSelectedOpt(null);
      setQuizScore(0);
      setIsQuizSubmitted(false);
      setQuizFinished(false);
      setFlashIndex(0);
      setIsFlipped(false);
    } else {
      setChatHistory([
        {
          role: 'ai',
          content: `👋 Hi ${studentFirstName}! I am your AI study assistant. Select any note from the **Explore Notes** or **Master Notes** tab to get focused study help, or ask me a general question below!`
        }
      ]);
    }
  }, [selectedNote?.id, studentFirstName]);

  // Track active tab view
  useEffect(() => {
    trackEvent('student_view_tab', { tab: activeTab });
  }, [activeTab]);

  // Track note selection
  useEffect(() => {
    if (selectedNote) {
      trackEvent('student_select_note', {
        noteId: selectedNote.id,
        noteTitle: selectedNote.title,
        noteType: selectedNote.type
      });
    }
  }, [selectedNote]);

  // Get active suggestion chips based on active note context
  const chips = useMemo(() => {
    if (selectedNote) {
      return ['📝 Summarize Note', '💡 Real-world Analogy', '🧠 Memory Mnemonics', '❓ Quiz Me'];
    }
    return ['🤖 What is MindMerge AI?', '🧠 Explain Neural Networks', '🌲 Binary Tree Traversals'];
  }, [selectedNote]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  /** Real-time AI Study Tutor calling authenticated Edge Function */
  const askAiTutor = async (promptText: string) => {
    setIsAiTyping(true);
    try {
      const subjectName = selectedNote
        ? subjects.find((s) => s.id === selectedNote.subjectId)?.name || 'General'
        : undefined;

      const contextMaterial = selectedNote
        ? [
            `Note Title: "${selectedNote.title}"`,
            `Subject: ${subjectName}`,
            `Author: ${selectedNote.authorName} (${selectedNote.authorRole})`,
            `Keywords: ${selectedNote.keywords.join(', ') || 'None'}`,
            '',
            'Note Content:',
            selectedNote.content,
            selectedNote.importantQuestions && selectedNote.importantQuestions.length > 0
              ? `\nImportant Questions Covered:\n${selectedNote.importantQuestions
                  .map((q, idx) => `${idx + 1}. ${q.question}\n   Answer: ${q.answer}`)
                  .join('\n')}`
              : '',
          ]
            .filter(Boolean)
            .join('\n')
        : undefined;

      const res = await generateContent({
        prompt: promptText,
        context: contextMaterial,
        type: 'chat',
        noteTitle: selectedNote?.title,
        subjectName,
        history: chatHistory.slice(-6),
      });

      setChatHistory((prev) => [...prev, { role: 'ai', content: res.content }]);
    } catch (err: any) {
      console.error('AI Tutor error:', err);
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'ai',
          content: `⚠️ Could not reach the AI Study Tutor: ${err?.message || 'Please check your sign-in session and try again.'}`,
        },
      ]);
    } finally {
      setIsAiTyping(false);
    }
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim() || isAiTyping) return;

    const userMsg = chatMessage.trim();
    setChatHistory((prev) => [...prev, { role: 'user', content: userMsg }]);
    setChatMessage('');

    trackEvent('student_chat_message', {
      noteId: selectedNote?.id || 'general',
      noteTitle: selectedNote?.title || 'None',
      messageLength: userMsg.length,
    });

    askAiTutor(userMsg);
  };

  const handleChipClick = (chipText: string) => {
    if (isAiTyping) return;

    const cleanedText = chipText.replace(/^[^\s]+\s+/, '');
    setChatHistory((prev) => [...prev, { role: 'user', content: chipText }]);

    trackEvent('student_chat_chip_click', {
      noteId: selectedNote?.id || 'general',
      chipText: cleanedText,
    });

    askAiTutor(cleanedText);
  };

  /** Generate AI quiz for the currently selected note */
  const handleGenerateQuizForNote = async (targetNote?: Note) => {
    const noteToUse = targetNote || selectedNote;
    if (!noteToUse || isGeneratingAiContent) return;
    setIsGeneratingAiContent(true);

    try {
      const res = await generateContent({
        type: 'quiz',
        noteTitle: noteToUse.title,
        subjectName: subjects.find((s) => s.id === noteToUse.subjectId)?.name,
        prompt: `Generate a 5-question multiple-choice quiz based on "${noteToUse.title}".`,
        context: noteToUse.content,
      });
      const generated = extractJsonArray<{ question: string; options: string[]; answer: string }>(
        res.content,
        []
      );
      if (generated.length === 0) {
        throw new Error('Could not parse generated quiz questions.');
      }

      if (noteToUse.authorId && user?.id && noteToUse.authorId === user.id) {
        await updateNote(noteToUse.id, { quiz: generated });
      }
      if (selectedNote && selectedNote.id === noteToUse.id) {
        setSelectedNote({ ...selectedNote, quiz: generated });
      }
      setQuizIndex(0);
      setSelectedOpt(null);
      setQuizScore(0);
      setIsQuizSubmitted(false);
      setQuizFinished(false);
      showToast('Practice Quiz generated!');
    } catch (err: any) {
      console.error('Quiz generation error:', err);
      showToast(err?.message || 'Failed to generate quiz.');
    } finally {
      setIsGeneratingAiContent(false);
    }
  };

  /** Generate AI flashcards for the currently selected note */
  const handleGenerateFlashcardsForNote = async (targetNote?: Note) => {
    const noteToUse = targetNote || selectedNote;
    if (!noteToUse || isGeneratingAiContent) return;
    setIsGeneratingAiContent(true);

    try {
      const res = await generateContent({
        type: 'flashcards',
        noteTitle: noteToUse.title,
        subjectName: subjects.find((s) => s.id === noteToUse.subjectId)?.name,
        prompt: `Generate 5 active-recall flashcards based on "${noteToUse.title}".`,
        context: noteToUse.content,
      });
      const generated = extractJsonArray<{ front: string; back: string }>(res.content, []);
      if (generated.length === 0) {
        throw new Error('Could not parse generated flashcards.');
      }

      if (noteToUse.authorId && user?.id && noteToUse.authorId === user.id) {
        await updateNote(noteToUse.id, { flashcards: generated });
      }
      if (selectedNote && selectedNote.id === noteToUse.id) {
        setSelectedNote({ ...selectedNote, flashcards: generated });
      }
      setFlashIndex(0);
      setIsFlipped(false);
      showToast('Flashcards generated!');
    } catch (err: any) {
      console.error('Flashcard generation error:', err);
      showToast(err?.message || 'Failed to generate flashcards.');
    } finally {
      setIsGeneratingAiContent(false);
    }
  };

  /** Generate AI important questions for the currently selected note */
  const handleGenerateQuestionsForNote = async (targetNote?: Note) => {
    const noteToUse = targetNote || selectedNote;
    if (!noteToUse || isGeneratingAiContent) return;
    setIsGeneratingAiContent(true);

    try {
      const res = await generateContent({
        type: 'important-questions',
        noteTitle: noteToUse.title,
        subjectName: subjects.find((s) => s.id === noteToUse.subjectId)?.name,
        prompt: `Generate 4 high-yield exam questions and answers for "${noteToUse.title}".`,
        context: noteToUse.content,
      });
      const generated = extractJsonArray<{ question: string; answer: string }>(res.content, []);
      if (generated.length === 0) {
        throw new Error('Could not parse generated questions.');
      }

      if (noteToUse.authorId && user?.id && noteToUse.authorId === user.id) {
        await updateNote(noteToUse.id, { importantQuestions: generated });
      }
      if (selectedNote && selectedNote.id === noteToUse.id) {
        setSelectedNote({ ...selectedNote, importantQuestions: generated });
      }
      showToast('Key questions generated!');
    } catch (err: any) {
      console.error('Question generation error:', err);
      showToast(err?.message || 'Failed to generate questions.');
    } finally {
      setIsGeneratingAiContent(false);
    }
  };

  // ─── Search & Sort Logic ──────────────────────────────────────
  const searchResults = useMemo(() => {
    let filtered = notes;

    // Filter by subject
    if (filterSubject !== 'all') {
      filtered = filtered.filter((n) => n.subjectId === filterSubject);
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (n) =>
          n.title.toLowerCase().includes(query) ||
          n.keywords.some((k) => k.toLowerCase().includes(query)) ||
          n.content.toLowerCase().includes(query),
      );
    }

    // Sort: Master notes first, then by rating
    return [...filtered].sort((a, b) => {
      // Master notes always on top
      if (a.type === 'master' && b.type !== 'master') return -1;
      if (a.type !== 'master' && b.type === 'master') return 1;

      // Then sort by combined rating (AI + student avg)
      const avgA = a.studentRatings.length > 0 ? a.studentRatings.reduce((x, y) => x + y, 0) / a.studentRatings.length : 0;
      const avgB = b.studentRatings.length > 0 ? b.studentRatings.reduce((x, y) => x + y, 0) / b.studentRatings.length : 0;
      const scoreA = a.aiRating * 0.4 + avgA * 0.6;
      const scoreB = b.aiRating * 0.4 + avgB * 0.6;
      return scoreB - scoreA;
    });
  }, [notes, searchQuery, filterSubject]);

  // ─── Handlers ─────────────────────────────────────────────────
  const handleRateNote = async (noteId: string, rating: number) => {
    try {
      const res = await rateNote(noteId, rating);
      setUserRating(rating);
      trackEvent('student_rate_note', { noteId, rating });
      if (res.raterCoinsAwarded > 0) {
        showToast(`Rated ${rating} stars — +${res.raterCoinsAwarded} coins credited!`);
      } else {
        showToast(`Rating updated to ${rating} stars!`);
      }
    } catch (err: any) {
      console.error('Rating error:', err);
      showToast(err?.message || 'Could not submit rating.');
    }
  };

  const handleStudentUpload = async () => {
    if (!uploadTitle.trim()) {
      showToast('Please enter a note title');
      return;
    }
    if (!selectedFile || !extractedPdfText.trim()) {
      showToast('Please attach a text-based PDF file');
      return;
    }

    if (uploadSubject === CUSTOM_SUBJECT_OPTION && !customSubjectName.trim()) {
      showToast('Please enter a custom subject name or select an existing subject');
      return;
    }

    setIsAnalyzing(true);
    showToast('AI is generating your note, quiz & flashcards...');

    try {
      let targetSubjectId = uploadSubject;
      if (uploadSubject === CUSTOM_SUBJECT_OPTION) {
        const createdSubject = await addCustomSubject(customSubjectName, customSubjectIcon);
        targetSubjectId = createdSubject.id;
        setUploadSubject(createdSubject.id);
        setCustomSubjectName('');
      }

      const bundle = await generatePdfStudyBundle({
        title: uploadTitle.trim(),
        subjectId: targetSubjectId,
        extractedText: extractedPdfText,
        fileName: selectedFile.name,
      });

      const manualKeywords = uploadKeywords
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);

      await addNote({
        title: uploadTitle.trim(),
        content: bundle.studyNote,
        subjectId: targetSubjectId,
        authorName: studentName,
        authorRole: 'student',
        authorAvatar: studentAvatar,
        type: 'raw',
        aiRating: bundle.aiRating,
        studentRatings: [],
        keywords: Array.from(new Set([...manualKeywords, ...bundle.keywords])),
        pdfName: selectedFile.name,
        pdfFile: selectedFile,
        importantQuestions: bundle.importantQuestions,
        quiz: bundle.quiz,
        flashcards: bundle.flashcards,
      });
      trackEvent('student_upload_note', { subjectId: targetSubjectId, aiRating: bundle.aiRating });
      showToast(`Note uploaded! AI rated ${bundle.aiRating.toFixed(1)}/5 & coins credited!`);
      setUploadTitle('');
      setUploadKeywords('');
      setSelectedFile(null);
      setExtractedPdfText('');
      setShowUploadForm(false);
    } catch (err: any) {
      console.error('Student upload failed:', err);
      showToast(err?.message || 'Failed to upload note.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  // ─── Render helpers ───────────────────────────────────────────
  const renderStars = (rating: number, interactive = false, noteId?: string) => {
    const display = interactive ? (hoverRating || userRating || 0) : rating;
    if (interactive) {
      return (
        <div className="flex items-center justify-center gap-1.5" role="radiogroup" aria-label="Rate this note">
          {Array.from({ length: 5 }).map((_, i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={i < Math.round(display)}
              aria-label={`Rate ${i + 1} stars`}
              onClick={() => noteId && handleRateNote(noteId, i + 1)}
              onMouseEnter={() => setHoverRating(i + 1)}
              onMouseLeave={() => setHoverRating(0)}
              className="cursor-pointer hover:scale-125 transition-transform p-1 focus-visible:outline-none"
            >
              <Star
                className={`w-6 h-6 transition-colors ${i < Math.round(display) ? 'text-amber-400 fill-amber-400' : 'text-slate-300'}`}
              />
            </button>
          ))}
        </div>
      );
    }

    return (
      <div className="flex items-center gap-0.5" aria-label={`Rating: ${rating.toFixed(1)} out of 5 stars`}>
        <div className="flex items-center gap-0.5" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={`w-4 h-4 ${i < Math.round(rating) ? 'text-amber-400 fill-amber-400' : 'text-slate-200'}`}
            />
          ))}
        </div>
        <span className="ml-1.5 text-sm font-bold text-slate-700" aria-hidden="true">{rating.toFixed(1)}</span>
      </div>
    );
  };

  const getAvgStudentRating = (n: Note) =>
    n.studentRatings.length > 0
      ? Math.round((n.studentRatings.reduce((a, b) => a + b, 0) / n.studentRatings.length) * 10) / 10
      : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex flex-col h-dvh font-sans text-[#2C1A12] bg-[#FAF7F2] overflow-hidden"
    >
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      {/* Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 50, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 50, x: '-50%' }}
            className="fixed bottom-20 sm:bottom-24 left-1/2 z-[60] w-max max-w-[calc(100vw-2rem)] bg-[#2C1A12] text-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-2xl sm:rounded-full shadow-xl font-medium text-xs sm:text-sm flex items-center gap-2 border border-[#3E261B]"
          >
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#C26D43] shrink-0" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#2C1A12]/50 z-40 md:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* ─── Header ─────────────────────────────────────────── */}
      <header className="h-16 bg-white/90 backdrop-blur-md border-b border-[#EDE4D8] flex items-center justify-between px-3 sm:px-4 md:px-8 shrink-0 sticky top-0 z-20 gap-2">
        <div className="flex items-center gap-2 sm:gap-3 md:gap-6 min-w-0">
          <button className="md:hidden text-[#8A7D73] hover:text-[#2C1A12] p-1.5 -ml-1 rounded-lg shrink-0" onClick={() => setIsMobileMenuOpen(true)} aria-label="Open menu">
            <Menu className="w-6 h-6" />
          </button>
          <h1 className="font-serif text-base sm:text-xl font-bold tracking-tight flex items-center gap-2 text-[#2C1A12] truncate">
            <span>MindMerge AI</span>
          </h1>
          <div className="h-5 w-px bg-[#EDE4D8] hidden sm:block"></div>
          <h2 className="text-sm font-semibold text-[#6D6056] hidden sm:block">Student Hub</h2>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 md:gap-5 shrink-0">
          <div className="flex items-center gap-1 sm:gap-1.5 bg-[#F5EFE6] border border-[#E5DACB] text-[#2C1A12] px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold shadow-xs whitespace-nowrap">
            <Coins className="w-3.5 h-3.5 text-[#C26D43]" />
            <span>{studentCoins} <span className="hidden xs:inline sm:inline">COINS</span></span>
          </div>
          <button className="relative p-1.5 sm:p-2 text-[#8A7D73] hover:text-[#2C1A12] hover:bg-[#FAF7F2] rounded-full transition-colors">
            <Bell className="w-5 h-5" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#C26D43] rounded-full animate-pulse"></span>
          </button>
          <div className="flex items-center gap-2 sm:gap-3 pl-2 sm:pl-3 md:pl-5 border-l border-[#EDE4D8]">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-bold text-[#2C1A12] leading-none">{studentName}</p>
              <p className="text-xs font-medium text-[#8A7D73] mt-1">Class 10-A · Scholar</p>
            </div>
            <img src={studentAvatar} alt="Profile" className="w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-full ring-2 ring-[#EDE4D8] shadow-sm object-cover" referrerPolicy="no-referrer" />
          </div>
        </div>
      </header>

      {/* ─── Main ────────────────────────────────────────────── */}
      <main id="main-content" className="flex-1 flex flex-col md:flex-row overflow-hidden relative bg-[#FAF7F2] min-h-0">
        {/* Sidebar */}
        <aside
          className={`fixed md:static inset-y-0 left-0 z-50 w-72 max-w-[85vw] md:w-72 bg-white border-r border-[#EDE4D8] flex flex-col py-4 md:py-6 shrink-0 overflow-y-auto transform transition-transform duration-300 ease-in-out ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'} shadow-xl md:shadow-none`}
        >
          <div className="flex items-center justify-between px-4 mb-4 md:hidden">
            <h2 className="font-bold text-[#2C1A12]">Menu</h2>
            <button className="text-[#8A7D73]" onClick={() => setIsMobileMenuOpen(false)}><X className="w-6 h-6" /></button>
          </div>

          <nav className="flex flex-col gap-1.5 px-4">
            <button
              onClick={() => { setActiveTab('explore'); setSelectedNote(null); setIsMobileMenuOpen(false); }}
              className={`flex items-center gap-3 text-left px-4 py-3 rounded-2xl font-bold transition-all border ${activeTab === 'explore' ? 'text-[#2C1A12] bg-[#F5EFE6] border-[#E5DACB] shadow-sm' : 'text-[#6D6056] hover:bg-[#FAF7F2] hover:text-[#2C1A12] border-transparent'}`}
            >
              <Search className={`w-5 h-5 ${activeTab === 'explore' ? 'text-[#C26D43]' : 'text-[#8A7D73]'}`} />
              <span>Explore Notes</span>
            </button>
            <button
              onClick={() => { setActiveTab('master-notes'); setSelectedNote(null); setIsMobileMenuOpen(false); }}
              className={`flex items-center gap-3 text-left px-4 py-3 rounded-2xl font-bold transition-all border ${activeTab === 'master-notes' ? 'text-[#2C1A12] bg-[#F5EFE6] border-[#E5DACB] shadow-sm' : 'text-[#6D6056] hover:bg-[#FAF7F2] hover:text-[#2C1A12] border-transparent'}`}
            >
              <Crown className={`w-5 h-5 ${activeTab === 'master-notes' ? 'text-[#C26D43]' : 'text-[#8A7D73]'}`} />
              <span>Master Notes</span>
            </button>
            <button
              onClick={() => { setActiveTab('upload'); setSelectedNote(null); setIsMobileMenuOpen(false); }}
              className={`flex items-center gap-3 text-left px-4 py-3 rounded-2xl font-bold transition-all border ${activeTab === 'upload' ? 'text-[#2C1A12] bg-[#F5EFE6] border-[#E5DACB] shadow-sm' : 'text-[#6D6056] hover:bg-[#FAF7F2] hover:text-[#2C1A12] border-transparent'}`}
            >
              <Upload className={`w-5 h-5 ${activeTab === 'upload' ? 'text-[#C26D43]' : 'text-[#8A7D73]'}`} />
              <span>Upload Notes</span>
            </button>
            <button
              onClick={() => { setActiveTab('practice-quiz'); setSelectedNote(null); setIsMobileMenuOpen(false); }}
              className={`flex items-center gap-3 text-left px-4 py-3 rounded-2xl font-bold transition-all border ${activeTab === 'practice-quiz' ? 'text-[#2C1A12] bg-[#F5EFE6] border-[#E5DACB] shadow-sm' : 'text-[#6D6056] hover:bg-[#FAF7F2] hover:text-[#2C1A12] border-transparent'}`}
            >
              <Target className={`w-5 h-5 ${activeTab === 'practice-quiz' ? 'text-[#C26D43]' : 'text-[#8A7D73]'}`} />
              <span>Practice Quiz</span>
            </button>
            <button
              onClick={() => { setActiveTab('flashcards'); setSelectedNote(null); setIsMobileMenuOpen(false); }}
              className={`flex items-center gap-3 text-left px-4 py-3 rounded-2xl font-bold transition-all border ${activeTab === 'flashcards' ? 'text-[#2C1A12] bg-[#F5EFE6] border-[#E5DACB] shadow-sm' : 'text-[#6D6056] hover:bg-[#FAF7F2] hover:text-[#2C1A12] border-transparent'}`}
            >
              <Layers className={`w-5 h-5 ${activeTab === 'flashcards' ? 'text-[#C26D43]' : 'text-[#8A7D73]'}`} />
              <span>Flashcards</span>
            </button>
          </nav>

          {/* Progress Card */}
          <div className="px-4 mt-auto pt-6">
            <div className="bg-[#F5EFE6] border border-[#E5DACB] rounded-2xl p-4.5 shadow-sm text-[#2C1A12] relative overflow-hidden mb-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#8A7D73]">Study Matrix</span>
                <span className="text-[10px] font-bold px-2 py-0.5 bg-[#EDE4D8] text-[#2C1A12] rounded-full border border-[#DFD2C0]">
                  Level {studentLevel}
                </span>
              </div>
              <h4 className="font-serif font-bold text-base text-[#2C1A12] mb-0.5">Your Progress</h4>
              <p className="text-[#7A6E65] text-xs mb-3">
                {readNoteIds.length}/{notes.length} notes studied &bull; {quizStats.completed} quizzes done
              </p>
              
              <div className="w-full bg-[#EDE4D8] rounded-full h-2 mb-2 overflow-hidden">
                <div 
                  className="bg-gradient-to-r from-[#C26D43] to-[#A85832] h-2 rounded-full transition-all duration-500" 
                  style={{ width: `${progressRatio}%` }}
                />
              </div>
              <div className="flex justify-between items-center text-[11px] font-semibold text-[#7A6E65]">
                <span>Mastery Rate</span>
                <span className="text-[#C26D43] font-bold">{progressRatio}%</span>
              </div>
            </div>
            
            <button onClick={onLogout} className="w-full flex items-center gap-3 text-left px-4 py-3 rounded-xl font-semibold transition-all text-[#6D6056] hover:bg-[#F5EFE6] hover:text-[#2C1A12] cursor-pointer">
              <LogOut className="w-4 h-4 text-[#8A7D73]" />
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* ─── Content Panel ─────────────────────────────────── */}
        <section className="flex-1 overflow-y-auto relative min-h-0">
          <div className="max-w-5xl mx-auto py-4 sm:py-6 md:py-10 px-3 sm:px-4 md:px-8 pb-28 sm:pb-40">
            <AnimatePresence mode="wait">

              {/* ════════════════════════════════════════════════
                   EXPLORE NOTES (with SEARCH)
                 ════════════════════════════════════════════════ */}
              {activeTab === 'explore' && !selectedNote && (
                <motion.div key="explore" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                  {/* Welcome Academic Banner */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-6 sm:mb-8 bg-gradient-to-br from-[#684736] via-[#75503D] to-[#5A3C2D] rounded-2xl sm:rounded-3xl p-5 sm:p-6 md:p-8 text-white relative overflow-hidden border border-[#8A614A] shadow-xl shadow-[#5A3C2D]/15"
                  >
                    <div className="absolute right-0 top-0 h-48 w-48 rounded-full bg-[#C26D43]/20 blur-3xl pointer-events-none" />
                    <div className="absolute right-24 bottom-0 h-32 w-32 rounded-full bg-[#FAF7F2]/10 blur-3xl pointer-events-none" />
                    
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[#FAF7F2] text-xs font-semibold tracking-wider uppercase mb-3 backdrop-blur-sm">
                      <span>{greeting.emoji} {greeting.text}</span>
                    </div>

                    <h2 className="font-serif text-2xl md:text-3xl font-bold text-white tracking-tight mb-2">
                      {studentName}
                    </h2>
                    <p className="text-[#F5EDE4] text-sm max-w-xl leading-relaxed mb-6">
                      Pick up where you left off. Search across {notes.length} curated teacher and student notes, test yourself with practice quizzes, and master concepts with flashcards.
                    </p>

                    {/* Quick Action Shortcuts */}
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        onClick={() => setActiveTab('practice-quiz')}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold text-white transition-all cursor-pointer shadow-xs"
                      >
                        <Target className="w-3.5 h-3.5 text-[#F6C2A7]" />
                        <span>Quick Quiz</span>
                      </button>
                      <button
                        onClick={() => setActiveTab('flashcards')}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold text-white transition-all cursor-pointer shadow-xs"
                      >
                        <Layers className="w-3.5 h-3.5 text-[#FDE68A]" />
                        <span>Flashcard Sprint</span>
                      </button>
                      <button
                        onClick={() => setIsAiChatOpen(true)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C26D43] hover:bg-[#A85832] border border-[#D98256] text-xs font-bold text-white transition-all cursor-pointer shadow-md shadow-[#C26D43]/20"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-white" />
                        <span>Ask AI Assistant</span>
                      </button>
                    </div>
                  </motion.div>

                  <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                    <div>
                      <h2 className="text-2xl sm:text-3xl font-serif font-bold text-[#2C1A12] tracking-tight">Explore Study Notes</h2>
                      <p className="text-[#6D6056] text-sm font-medium">Search verified classroom materials and AI-generated Master Guides.</p>
                    </div>
                    <span className="text-xs font-bold px-3 py-1 bg-[#F5EFE6] text-[#6D6056] border border-[#EDE4D8] rounded-full self-start sm:self-auto">
                      {searchResults.length} {searchResults.length === 1 ? 'result' : 'results'}
                    </span>
                  </div>

                  {/* Search Bar */}
                  <div className="flex flex-col sm:flex-row gap-3 mb-6 sm:mb-8">
                    <div className="relative flex-1">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#8A7D73]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by title, keywords, or topic…"
                        className="w-full pl-12 pr-10 py-3.5 sm:py-4 rounded-2xl border border-[#EDE4D8] bg-white focus:outline-none focus:ring-4 focus:ring-[#C26D43]/15 focus:border-[#C26D43] transition-all text-[#2C1A12] placeholder:text-[#8A7D73] text-base sm:text-sm md:text-base shadow-xs font-medium"
                      />
                      {searchQuery && (
                        <button
                          onClick={() => setSearchQuery('')}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-[#8A7D73] hover:text-[#2C1A12] p-1"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="relative shrink-0">
                      <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A7D73]" />
                      <select
                        value={filterSubject}
                        onChange={(e) => setFilterSubject(e.target.value)}
                        className="pl-10 pr-10 py-3.5 sm:py-4 rounded-2xl border border-[#EDE4D8] bg-white focus:outline-none focus:ring-4 focus:ring-[#C26D43]/15 focus:border-[#C26D43] transition-all text-[#2C1A12] text-base sm:text-sm font-bold shadow-xs appearance-none w-full sm:w-auto cursor-pointer"
                      >
                        <option value="all">All Subjects</option>
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>{s.icon} {s.name}</option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A7D73] pointer-events-none" />
                    </div>
                  </div>

                  {/* Results */}
                  <div className="space-y-4">
                    {searchResults.length === 0 && (
                      <div className="text-center py-16 px-4 rounded-3xl border-2 border-dashed border-[#EDE4D8] bg-[#F5EFE6]/50">
                        <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#F5EFE6] flex items-center justify-center text-[#8A7D73]">
                          <Search className="w-7 h-7" />
                        </div>
                        <p className="font-serif font-bold text-[#2C1A12] text-lg">No notes found</p>
                        <p className="text-sm text-[#6D6056] mt-1 max-w-sm mx-auto mb-5">Try adjusting your keyword search or switch the subject filter to view more materials.</p>
                        {filterSubject !== 'all' && (
                          <button
                            onClick={() => setFilterSubject('all')}
                            className="px-4 py-2 rounded-xl bg-[#684736] text-white text-xs font-bold hover:bg-[#5A3C2D] transition-colors cursor-pointer"
                          >
                            Reset Subject Filter
                          </button>
                        )}
                      </div>
                    )}
                    {searchResults.map((n) => {
                      const avgStudent = getAvgStudentRating(n);
                      return (
                        <motion.button
                          key={n.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          onClick={() => { setSelectedNote(n); setUserRating(0); }}
                          className={`w-full text-left bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 md:p-6 shadow-xs hover:shadow-md hover:-translate-y-0.5 border border-[#EDE4D8] transition-all duration-300 group cursor-pointer ${n.type === 'master' ? 'ring-1 ring-[#C26D43]/30 border-[#C26D43]/40' : ''}`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                            <div className="flex items-start sm:items-center gap-3 sm:gap-4 flex-1 min-w-0">
                              <div className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shrink-0 ${n.type === 'master' ? 'bg-gradient-to-br from-[#C26D43] to-[#A85832] text-white shadow-sm' : n.authorRole === 'student' ? 'bg-[#EAF3EB] text-[#2E6B3A]' : 'bg-[#F5EFE6] text-[#684736]'}`}>
                                {n.type === 'master' ? <Crown className="w-5 h-5 sm:w-6 sm:h-6" /> : <FileText className="w-5 h-5 sm:w-6 sm:h-6" />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                  {n.type === 'master' && (
                                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#C26D43] to-[#A85832] text-white shadow-xs">👑 Master Note</span>
                                  )}
                                  {n.authorRole === 'student' && (
                                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EAF3EB] text-[#2E6B3A] border border-[#D5E8D7]">Student</span>
                                  )}
                                  <span className="text-[11px] font-bold text-[#8A7D73]">
                                    {subjects.find((s) => s.id === n.subjectId)?.icon} {subjects.find((s) => s.id === n.subjectId)?.name}
                                  </span>
                                </div>
                                <h3 className="font-serif font-bold text-[#2C1A12] group-hover:text-[#C26D43] transition-colors truncate text-base sm:text-lg tracking-tight">{n.title}</h3>
                                <p className="text-xs font-medium text-[#8A7D73] mt-0.5 sm:mt-1 truncate">Uploaded by {n.authorName}</p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 sm:gap-5 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#EDE4D8]/60 shrink-0">
                              <div className="text-left sm:text-center">
                                <p className="text-[10px] uppercase tracking-wider text-[#8A7D73] font-bold flex items-center sm:justify-center gap-1"><Bot className="w-3 h-3 text-[#C26D43]" /> AI Rating</p>
                                {renderStars(n.aiRating)}
                              </div>
                              <div className="text-left sm:text-center">
                                <p className="text-[10px] uppercase tracking-wider text-[#8A7D73] font-bold flex items-center sm:justify-center gap-1"><Star className="w-3 h-3 text-amber-500" /> Student Score</p>
                                {avgStudent > 0 ? renderStars(avgStudent) : <span className="text-xs font-medium text-[#8A7D73]">—</span>}
                              </div>
                              <ChevronRight className="w-5 h-5 text-[#8A7D73] group-hover:text-[#C26D43] transition-colors group-hover:translate-x-1 duration-200" />
                            </div>
                          </div>
                          {/* Keywords */}
                          {n.keywords.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-[#EDE4D8]">
                              {n.keywords.slice(0, 5).map((kw) => (
                                <span key={kw} className="text-[10px] font-semibold text-[#6D6056] bg-[#F5EFE6] border border-[#EDE4D8] rounded-full px-2.5 py-0.5">{kw}</span>
                              ))}
                              {n.keywords.length > 5 && <span className="text-[10px] font-semibold text-[#8A7D73]">+{n.keywords.length - 5} more</span>}
                            </div>
                          )}
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* ════════════════════════════════════════════════
                   NOTE DETAIL VIEW
                 ════════════════════════════════════════════════ */}
              {selectedNote && (activeTab === 'explore' || activeTab === 'master-notes') && (
                <motion.div key="detail" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                  {/* Back button */}
                  <button
                    onClick={() => setSelectedNote(null)}
                    className="flex items-center gap-2 text-sm font-bold text-[#6D6056] hover:text-[#C26D43] mb-6 transition-colors cursor-pointer"
                  >
                    ← Back to {activeTab === 'master-notes' ? 'Master Notes' : 'Explore'}
                  </button>

                  {/* Note Header */}
                  <div className="mb-6 sm:mb-10 rounded-2xl sm:rounded-[2rem] bg-white p-5 sm:p-8 md:p-10 border border-[#EDE4D8] shadow-xs">
                    <div className="flex items-center gap-2 sm:gap-3 mb-3 sm:mb-4 flex-wrap">
                      {selectedNote.type === 'master' && (
                        <span className="px-3 py-1 bg-gradient-to-r from-[#C26D43] to-[#A85832] text-white text-xs font-bold rounded-md uppercase tracking-wide shadow-xs">👑 Master Note</span>
                      )}
                      <span className="px-3 py-1 bg-[#EAF3EB] text-[#2E6B3A] border border-[#D5E8D7] text-xs font-bold rounded-md uppercase tracking-wide">Published</span>
                      <span className="text-xs sm:text-sm font-medium text-[#8A7D73]">
                        {subjects.find((s) => s.id === selectedNote.subjectId)?.icon} {subjects.find((s) => s.id === selectedNote.subjectId)?.name}
                      </span>
                    </div>
                    <h1 className="font-serif text-2xl sm:text-3xl md:text-4xl font-bold text-[#2C1A12] mb-5 sm:mb-6 tracking-tight leading-tight break-words">{selectedNote.title}</h1>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8 pb-5 sm:pb-6 border-b border-[#EDE4D8]">
                      <div className="flex items-center gap-3">
                        {selectedNote.authorAvatar ? (
                          <img src={selectedNote.authorAvatar} alt={selectedNote.authorName} className="w-10 h-10 md:w-12 md:h-12 rounded-full ring-2 ring-[#EDE4D8] shadow-xs object-cover shrink-0" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="w-10 h-10 md:w-12 md:h-12 rounded-full bg-gradient-to-br from-[#684736] to-[#5A3C2D] flex items-center justify-center shadow-xs ring-2 ring-[#EDE4D8] shrink-0">
                            <Sparkles className="w-5 h-5 text-white" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-serif font-bold text-[#2C1A12] text-base md:text-lg leading-none truncate">{selectedNote.authorName}</p>
                          <p className="text-xs sm:text-sm font-medium text-[#8A7D73] mt-1">{selectedNote.authorRole === 'student' ? 'Student Contributor' : 'Faculty'}</p>
                        </div>
                      </div>

                      {/* Ratings side-by-side */}
                      <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#8A7D73] font-bold flex items-center gap-1 mb-1"><Bot className="w-3 h-3 text-[#C26D43]" /> AI Rating</p>
                          {renderStars(selectedNote.aiRating)}
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[#8A7D73] font-bold flex items-center gap-1 mb-1"><Star className="w-3 h-3 text-amber-500" /> Student Avg ({selectedNote.studentRatings.length})</p>
                          {getAvgStudentRating(selectedNote) > 0 ? renderStars(getAvgStudentRating(selectedNote)) : <span className="text-xs text-[#8A7D73]">No ratings yet</span>}
                        </div>
                      </div>
                    </div>
                  </div>

                  {selectedNote.pdfData && (
                    <div className="mb-6 p-4 sm:p-4.5 rounded-2xl bg-[#F5EFE6] border border-[#E5DACB] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0 w-full sm:w-auto">
                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#684736] text-white flex items-center justify-center shadow-xs shrink-0">
                          <FileText className="w-5 h-5 sm:w-6 sm:h-6 text-[#F6C2A7]" />
                        </div>
                        <div className="text-left min-w-0 flex-1">
                          <p className="font-bold text-[#2C1A12] text-sm md:text-base leading-tight truncate">{selectedNote.pdfName || 'attachment.pdf'}</p>
                          <p className="text-xs text-[#8A7D73] mt-0.5">Original Course PDF Document &bull; Interactive Viewing</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full sm:w-auto shrink-0">
                        <button
                          onClick={() => {
                            setPdfModalData({
                              url: selectedNote.pdfData!,
                              name: selectedNote.pdfName || 'Course_Document.pdf',
                            });
                            setShowPdfModal(true);
                          }}
                          className="flex-1 sm:flex-none px-4 py-2.5 bg-white border border-[#EDE4D8] hover:bg-[#FAF7F2] text-[#2C1A12] rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-4 h-4 text-[#C26D43]" /> Preview PDF
                        </button>
                        <a
                          href={selectedNote.pdfData}
                          download={selectedNote.pdfName || 'attachment.pdf'}
                          onClick={(e) => e.stopPropagation()}
                          className="flex-1 sm:flex-none px-4 py-2.5 bg-[#684736] hover:bg-[#58392B] text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-4 h-4" /> Download PDF
                        </a>
                      </div>
                    </div>
                  )}

                  {/* Detail Tab Navigation */}
                  <div className="flex border border-[#EDE4D8] mb-6 bg-[#F5EFE6] p-1 rounded-xl w-full sm:max-w-lg overflow-x-auto hide-scrollbar gap-1">
                    <button
                      onClick={() => setDetailTab('content')}
                      className={`flex-1 min-w-fit whitespace-nowrap px-3 py-2 text-center text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer ${detailTab === 'content' ? 'bg-white text-[#2C1A12] shadow-xs' : 'text-[#6D6056] hover:text-[#2C1A12]'}`}
                    >
                      📚 Study Guide
                    </button>
                    <button
                      onClick={() => setDetailTab('questions')}
                      className={`flex-1 min-w-fit whitespace-nowrap px-3 py-2 text-center text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer ${detailTab === 'questions' ? 'bg-white text-[#2C1A12] shadow-xs' : 'text-[#6D6056] hover:text-[#2C1A12]'}`}
                    >
                      ❓ Questions
                    </button>
                    <button
                      onClick={() => setDetailTab('quiz')}
                      className={`flex-1 min-w-fit whitespace-nowrap px-3 py-2 text-center text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer ${detailTab === 'quiz' ? 'bg-white text-[#2C1A12] shadow-xs' : 'text-[#6D6056] hover:text-[#2C1A12]'}`}
                    >
                      🧠 Quiz
                    </button>
                    <button
                      onClick={() => setDetailTab('flashcards')}
                      className={`flex-1 min-w-fit whitespace-nowrap px-3 py-2 text-center text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer ${detailTab === 'flashcards' ? 'bg-white text-[#2C1A12] shadow-xs' : 'text-[#6D6056] hover:text-[#2C1A12]'}`}
                    >
                      ⚡ Flashcards
                    </button>
                  </div>

                  {/* Render based on detailTab */}
                  {detailTab === 'content' && (
                    <div className="prose prose-base sm:prose-lg md:prose-xl prose-stone max-w-none rounded-2xl sm:rounded-[2rem] bg-white p-5 sm:p-8 md:p-10 border border-[#EDE4D8] shadow-xs mb-8 text-[#2C1A12] break-words">
                      {/\uFFFD{3,}/.test(selectedNote.content) ? (
                        <div className="p-5 rounded-2xl bg-[#FAF7F2] border border-[#EDE4D8] text-[#6D6056]">
                          <p className="font-bold text-[#2C1A12] mb-1">Extracted preview unavailable for this older upload</p>
                          <p className="text-sm">
                            This PDF was uploaded before local PDF text extraction was enabled. Use <strong>Preview PDF</strong> or <strong>Download PDF</strong> above to view the original document, or re-upload the PDF to regenerate a clean Study Guide.
                          </p>
                        </div>
                      ) : (
                        selectedNote.content.split('\n').map((line, i) => {
                          if (line.startsWith('🏆') || line.startsWith('──')) {
                            return <h3 key={i} className="font-serif text-xl font-bold text-[#2C1A12] mt-6 mb-3 flex items-center gap-2"><Sparkles className="w-5 h-5 text-[#C26D43]" />{line.replace(/^🏆\s*/, '').replace(/^──\s*/, '')}</h3>;
                          }
                          if (line.startsWith('•')) {
                            return <li key={i} className="text-[#4A3B32] leading-relaxed ml-4 list-disc marker:text-[#C26D43]">{line.replace(/^•\s*/, '')}</li>;
                          }
                          if (line.match(/^\d+\./)) {
                            return <h3 key={i} className="font-serif text-xl font-bold text-[#2C1A12] mt-8 mb-3 flex items-center gap-3"><div className="w-8 h-8 rounded-lg bg-[#F5EFE6] text-[#684736] border border-[#EDE4D8] flex items-center justify-center text-sm font-bold shadow-xs">{line.match(/^\d+/)?.[0]}</div>{line.replace(/^\d+\.\s*/, '')}</h3>;
                          }
                          if (line.trim() === '') return <br key={i} />;
                          return <p key={i} className="text-[#4A3B32] leading-relaxed mb-2">{line}</p>;
                        })
                      )}
                    </div>
                  )}

                  {detailTab === 'questions' && (
                    <div className="mb-8 space-y-6">
                      {(!selectedNote.importantQuestions || selectedNote.importantQuestions.length === 0) ? (
                        <div className="text-center py-12 text-[#8A7D73] bg-white rounded-[2rem] border border-[#EDE4D8] shadow-xs">
                          <HelpCircle className="w-12 h-12 mx-auto mb-3 text-[#8A7D73]" />
                          <p className="font-medium text-[#2C1A12]">No important questions generated yet for this note.</p>
                          <p className="text-xs text-[#8A7D73] mt-1 max-w-sm mx-auto">Generate high-yield exam questions and detailed conceptual answers with AI.</p>
                          <button
                            onClick={() => handleGenerateQuestionsForNote()}
                            disabled={isGeneratingAiContent}
                            className="mt-4 px-6 py-2.5 bg-[#C26D43] hover:bg-[#A85832] text-white rounded-xl font-bold text-sm shadow-md transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-4 h-4" />
                            {isGeneratingAiContent ? 'Synthesizing with AI...' : 'Generate Key Questions with AI'}
                          </button>
                        </div>
                      ) : (
                        selectedNote.importantQuestions.map((q, idx) => (
                          <div key={idx} className="p-4 sm:p-6 rounded-2xl sm:rounded-[1.5rem] bg-white border border-[#EDE4D8] shadow-xs space-y-2.5 sm:space-y-3">
                            <h4 className="font-serif font-bold text-[#2C1A12] text-base sm:text-lg flex items-start gap-2.5 sm:gap-3">
                              <span className="w-6 h-6 rounded-md bg-[#F5EFE6] text-[#C26D43] border border-[#EDE4D8] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">Q{idx + 1}</span>
                              <span>{q.question}</span>
                            </h4>
                            <div className="pl-0 sm:pl-9 text-[#4A3B32] leading-relaxed whitespace-pre-line text-sm">
                              <strong className="text-[#2C1A12]">Answer:</strong> {q.answer}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {detailTab === 'quiz' && (
                    <div className="mb-8">
                      {(!selectedNote.quiz || selectedNote.quiz.length === 0) ? (
                        <div className="text-center py-12 text-[#8A7D73] bg-white rounded-[2rem] border border-[#EDE4D8] shadow-xs">
                          <Bot className="w-12 h-12 mx-auto mb-3 text-[#8A7D73]" />
                          <p className="font-medium text-[#2C1A12]">No practice quiz generated yet for this note.</p>
                          <p className="text-xs text-[#8A7D73] mt-1 max-w-sm mx-auto">Create a self-grading multiple-choice quiz based on this study note.</p>
                          <button
                            onClick={() => handleGenerateQuizForNote()}
                            disabled={isGeneratingAiContent}
                            className="mt-4 px-6 py-2.5 bg-[#C26D43] hover:bg-[#A85832] text-white rounded-xl font-bold text-sm shadow-md transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-4 h-4" />
                            {isGeneratingAiContent ? 'Synthesizing Quiz...' : 'Generate Practice Quiz with AI'}
                          </button>
                        </div>
                      ) : (
                        <div>
                          {quizFinished ? (
                            <div className="bg-white border border-[#EDE4D8] rounded-2xl sm:rounded-[2rem] p-6 sm:p-8 md:p-12 shadow-xs text-center max-w-2xl mx-auto space-y-6">
                              <div className="w-20 h-20 bg-[#EAF3EB] text-[#2E6B3A] rounded-full flex items-center justify-center mx-auto text-3xl">🏆</div>
                              <h3 className="font-serif text-2xl font-bold text-[#2C1A12]">Quiz Completed!</h3>
                              <p className="text-[#6D6056] font-medium text-lg text-center font-sans">
                                You scored <span className="font-bold text-[#C26D43]">{quizScore}</span> out of <span className="font-bold text-[#2C1A12]">{selectedNote.quiz.length}</span>!
                              </p>
                              <div className="w-full bg-[#F5EFE6] rounded-full h-3">
                                <div className="bg-[#C26D43] h-3 rounded-full transition-all duration-500" style={{ width: `${(quizScore / selectedNote.quiz.length) * 100}%` }}></div>
                              </div>
                              <button onClick={() => { setQuizIndex(0); setSelectedOpt(null); setQuizScore(0); setIsQuizSubmitted(false); setQuizFinished(false); }} className="px-6 py-3 bg-[#C26D43] text-white rounded-xl font-bold hover:bg-[#A85832] transition-colors shadow-xs cursor-pointer">Restart Quiz</button>
                            </div>
                          ) : (
                            <div className="bg-white border border-[#EDE4D8] rounded-2xl sm:rounded-[2rem] p-4 sm:p-6 md:p-8 shadow-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-5 sm:mb-6">
                                <span className="text-xs sm:text-sm font-bold text-[#8A7D73] uppercase tracking-wider">Question {quizIndex + 1} of {selectedNote.quiz.length}</span>
                                <span className="px-3 py-1 bg-[#F5EFE6] text-[#684736] text-xs font-bold rounded-full border border-[#EDE4D8]">Practice</span>
                              </div>
                              <h4 className="font-serif font-bold text-[#2C1A12] text-lg sm:text-xl mb-5 sm:mb-6">{selectedNote.quiz[quizIndex].question}</h4>
                              <div className="space-y-3">
                                {selectedNote.quiz[quizIndex].options.map((opt, i) => {
                                  let btnClass = "border-[#EDE4D8] hover:border-[#C26D43]/40 hover:bg-[#F5EFE6]/40 text-[#2C1A12]";
                                  const isOptionSelected = selectedOpt === i;
                                  const optionText = opt;
                                  const correctText = selectedNote.quiz[quizIndex].answer;

                                  if (isQuizSubmitted) {
                                    if (optionText === correctText) {
                                      btnClass = "border-emerald-500 bg-emerald-50 text-emerald-800 font-bold";
                                    } else if (isOptionSelected) {
                                      btnClass = "border-rose-500 bg-rose-50 text-rose-800 font-bold";
                                    } else {
                                      btnClass = "border-[#EDE4D8] opacity-60 text-[#8A7D73]";
                                    }
                                  } else if (isOptionSelected) {
                                    btnClass = "border-[#C26D43] bg-[#F5EFE6] text-[#2C1A12] font-bold";
                                  }
                                  return (
                                    <button key={opt} disabled={isQuizSubmitted} onClick={() => setSelectedOpt(i)} className={`w-full text-left p-3.5 sm:p-4 border-2 rounded-2xl transition-all font-medium text-sm sm:text-base flex items-center justify-between gap-3 cursor-pointer ${btnClass}`}>
                                      <span>{opt}</span>
                                      <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${isOptionSelected ? 'border-[#C26D43] bg-[#C26D43]' : 'border-[#EDE4D8]'}`}>{isOptionSelected && <CheckCircle2 className="w-4 h-4 text-white" />}</div>
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="mt-8 pt-6 border-t border-[#EDE4D8] flex justify-end">
                                {!isQuizSubmitted ? (
                                  <button onClick={() => { if (selectedOpt === null) { showToast('Please select an option first'); return; } const correctText = selectedNote.quiz[quizIndex].answer; const chosenText = selectedNote.quiz[quizIndex].options[selectedOpt]; if (chosenText === correctText) setQuizScore(prev => prev + 1); setIsQuizSubmitted(true); }} className="bg-[#C26D43] text-white px-6 py-3 rounded-xl font-bold hover:bg-[#A85832] transition-colors shadow-xs cursor-pointer">Submit Answer</button>
                                ) : (
                                  <button onClick={() => { if (quizIndex + 1 < selectedNote.quiz.length) { setQuizIndex(prev => prev + 1); setSelectedOpt(null); setIsQuizSubmitted(false); } else { setQuizFinished(true); recordQuizCompletion(selectedNote.id, quizScore, selectedNote.quiz.length); } }} className="flex items-center gap-2 bg-[#684736] text-white px-6 py-3 rounded-xl font-bold hover:bg-[#5A3C2D] transition-colors cursor-pointer">
                                    {quizIndex + 1 < selectedNote.quiz.length ? 'Next Question' : 'Finish Quiz'} <ChevronRight className="w-5 h-5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {detailTab === 'flashcards' && (
                    <div className="mb-8">
                      {(!selectedNote.flashcards || selectedNote.flashcards.length === 0) ? (
                        <div className="text-center py-12 text-[#8A7D73] bg-white rounded-[2rem] border border-[#EDE4D8] shadow-xs">
                          <Layers className="w-12 h-12 mx-auto mb-3 text-[#8A7D73]" />
                          <p className="font-medium text-[#2C1A12]">No flashcards generated yet for this note.</p>
                          <p className="text-xs text-[#8A7D73] mt-1 max-w-sm mx-auto">Create high-yield active recall flashcards instantly using AI.</p>
                          <button
                            onClick={() => handleGenerateFlashcardsForNote()}
                            disabled={isGeneratingAiContent}
                            className="mt-4 px-6 py-2.5 bg-[#C26D43] hover:bg-[#A85832] text-white rounded-xl font-bold text-sm shadow-md transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-4 h-4" />
                            {isGeneratingAiContent ? 'Synthesizing Cards...' : 'Generate Flashcards with AI'}
                          </button>
                        </div>
                      ) : (
                        <div className="max-w-xl mx-auto space-y-5 sm:space-y-6">
                          <div className="flex flex-wrap items-center justify-between gap-2 px-1 sm:px-2">
                            <span className="text-xs sm:text-sm font-bold text-[#8A7D73] uppercase tracking-wider">Card {flashIndex + 1} of {selectedNote.flashcards.length}</span>
                            <span className="text-xs font-bold text-[#684736] bg-[#F5EFE6] border border-[#EDE4D8] px-2.5 py-1 rounded-full">Interactive</span>
                          </div>

                          <div onClick={recordCardFlip} className="relative w-full h-72 sm:h-80 cursor-pointer perspective-1000">
                            <motion.div animate={{ rotateY: isFlipped ? 180 : 0 }} transition={{ duration: 0.5, ease: "easeOut" }} className="w-full h-full relative transform-style-3d">
                              <div className={`absolute inset-0 backface-hidden rounded-2xl sm:rounded-[2rem] p-5 sm:p-8 flex flex-col items-center justify-center text-center shadow-lg border border-white/10 bg-gradient-to-br from-[#684736] via-[#75503D] to-[#5A3C2D] text-white ${isFlipped ? 'pointer-events-none' : ''}`}>
                                <span className="absolute top-4 sm:top-6 left-5 sm:left-6 text-[11px] sm:text-xs font-bold text-white/70 uppercase tracking-wider">Question / Concept</span>
                                <div className="max-h-[165px] overflow-y-auto px-2 sm:px-4 w-full">
                                  <h3 className="font-serif text-lg sm:text-2xl font-bold leading-snug sm:leading-normal text-white">{selectedNote.flashcards[flashIndex].front}</h3>
                                </div>
                                <span className="absolute bottom-4 sm:bottom-6 text-xs text-white/60">Click to flip</span>
                              </div>
                              <div className={`absolute inset-0 backface-hidden rounded-2xl sm:rounded-[2rem] p-5 sm:p-8 flex flex-col items-center justify-center text-center shadow-lg border border-[#EDE4D8] bg-white text-[#2C1A12] rotate-y-180 ${!isFlipped ? 'pointer-events-none' : ''}`}>
                                <span className="absolute top-4 sm:top-6 left-5 sm:left-6 text-[11px] sm:text-xs font-bold text-[#8A7D73] uppercase tracking-wider">Answer / Explanation</span>
                                <div className="max-h-[165px] overflow-y-auto px-2 sm:px-4 w-full">
                                  <p className="text-sm sm:text-lg font-medium leading-relaxed text-[#4A3B32]">{selectedNote.flashcards[flashIndex].back}</p>
                                </div>
                                <span className="absolute bottom-4 sm:bottom-6 text-xs text-[#8A7D73]">Click to flip back</span>
                              </div>
                            </motion.div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 sm:pt-4">
                            <button disabled={flashIndex === 0} onClick={() => { if (flashIndex > 0) { setFlashIndex(prev => prev - 1); setIsFlipped(false); } }} className="px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-white border border-[#EDE4D8] text-[#2C1A12] text-xs sm:text-base font-bold hover:bg-[#F5EFE6] transition-colors shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">Previous</button>
                            <button onClick={recordCardFlip} className="px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-[#F5EFE6] text-[#2C1A12] text-xs sm:text-base font-bold hover:bg-[#E5DACB] transition-colors border border-[#EDE4D8] cursor-pointer">🔄 Flip Card</button>
                            <button disabled={flashIndex === selectedNote.flashcards.length - 1} onClick={() => { if (flashIndex < selectedNote.flashcards.length - 1) { setFlashIndex(prev => prev + 1); setIsFlipped(false); } }} className="px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-[#684736] text-white text-xs sm:text-base font-bold hover:bg-[#5A3C2D] transition-colors shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">Next</button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Rate This Note */}
                  <div className="rounded-2xl sm:rounded-[2rem] bg-white p-5 sm:p-8 border border-[#EDE4D8] shadow-xs text-center">
                    <h3 className="font-serif text-xl font-bold text-[#2C1A12] mb-2">Rate This Note</h3>
                    <p className="text-[#6D6056] text-sm mb-5">Help other students by sharing your opinion.</p>
                    <div className="flex items-center justify-center gap-2 mb-4">
                      {renderStars(0, true, selectedNote.id)}
                    </div>
                    {userRating > 0 && (
                      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[#2E6B3A] font-bold text-sm">
                        ✓ You rated this {userRating}/5 — Thank you!
                      </motion.p>
                    )}
                  </div>
                </motion.div>
              )}

              {/* ════════════════════════════════════════════════
                   MASTER NOTES ONLY
                 ════════════════════════════════════════════════ */}
              {activeTab === 'master-notes' && !selectedNote && (
                <motion.div key="masters" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                  <div className="mb-8">
                    <h2 className="text-3xl font-serif font-bold text-[#2C1A12] mb-2">👑 Master Notes</h2>
                    <p className="text-[#6D6056] font-medium">AI-synthesized comprehensive notes combining all teacher contributions per subject.</p>
                  </div>
                  <div className="space-y-4">
                    {notes.filter((n) => n.type === 'master').length === 0 && (
                      <div className="text-center py-16 text-[#8A7D73] bg-white rounded-[2rem] border border-[#EDE4D8] shadow-xs">
                        <Crown className="w-12 h-12 mx-auto mb-4 text-[#8A7D73]" />
                        <p className="font-serif font-bold text-lg text-[#2C1A12]">No master notes yet</p>
                        <p className="text-sm mt-1 text-[#6D6056]">Teachers need to generate them from the dashboard.</p>
                      </div>
                    )}
                    {notes
                      .filter((n) => n.type === 'master')
                      .map((n) => (
                        <motion.button
                          key={n.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          onClick={() => { setSelectedNote(n); setUserRating(0); }}
                          className="w-full text-left bg-white border border-[#EDE4D8] rounded-2xl sm:rounded-[1.5rem] p-4 sm:p-6 md:p-8 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 group cursor-pointer"
                        >
                          <div className="flex items-center gap-3 sm:gap-4 mb-2.5 sm:mb-3">
                            <div className="w-11 h-11 sm:w-14 sm:h-14 bg-gradient-to-br from-[#C26D43] to-[#A85832] rounded-xl flex items-center justify-center text-white shadow-xs group-hover:scale-105 transition-transform shrink-0">
                              <Crown className="w-5 h-5 sm:w-7 sm:h-7" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <span className="text-[10px] font-bold text-[#C26D43] uppercase tracking-wider block truncate">{subjects.find((s) => s.id === n.subjectId)?.icon} {subjects.find((s) => s.id === n.subjectId)?.name}</span>
                              <h3 className="text-lg sm:text-xl font-serif font-bold text-[#2C1A12] group-hover:text-[#C26D43] transition-colors truncate">{n.title}</h3>
                            </div>
                            <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6 text-[#8A7D73] group-hover:text-[#C26D43] transition-colors shrink-0" />
                          </div>
                          <p className="text-xs sm:text-sm text-[#6D6056] line-clamp-2">{n.content.slice(0, 120)}…</p>
                        </motion.button>
                      ))}
                  </div>
                </motion.div>
              )}

              {/* ════════════════════════════════════════════════
                   STUDENT UPLOAD
                 ════════════════════════════════════════════════ */}
              {activeTab === 'upload' && (
                <motion.div key="upload" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                  <div className="mb-8">
                    <h2 className="text-3xl font-serif font-bold text-[#2C1A12] mb-2">Share Your Notes</h2>
                    <p className="text-[#6D6056] font-medium">Help your fellow students by uploading your own study notes.</p>
                  </div>

                  <div className="bg-white border border-[#EDE4D8] rounded-2xl sm:rounded-[2rem] p-4 sm:p-6 md:p-10 shadow-xs space-y-5 sm:space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-[#2C1A12] mb-3">Note Title</label>
                      <input
                        type="text"
                        value={uploadTitle}
                        onChange={(e) => setUploadTitle(e.target.value)}
                        placeholder="e.g., My Summary of Chapter 3: Graph Algorithms"
                        className="w-full px-5 py-4 rounded-xl border border-[#EDE4D8] focus:outline-none focus:ring-4 focus:ring-[#C26D43]/15 focus:border-[#C26D43] transition-all text-[#2C1A12] text-base md:text-lg shadow-xs"
                      />
                    </div>

                    <SubjectSelector
                      subjects={subjects}
                      value={uploadSubject}
                      onChange={setUploadSubject}
                      customName={customSubjectName}
                      onCustomNameChange={setCustomSubjectName}
                      customIcon={customSubjectIcon}
                      onCustomIconChange={setCustomSubjectIcon}
                      onCreateCustomSubject={addCustomSubject}
                      onNotify={showToast}
                    />

                    <div>
                      <label className="block text-sm font-semibold text-[#2C1A12] mb-3">Keywords <span className="text-[#8A7D73] font-normal">(comma-separated)</span></label>
                      <input
                        type="text"
                        value={uploadKeywords}
                        onChange={(e) => setUploadKeywords(e.target.value)}
                        placeholder="e.g., graph, BFS, DFS, shortest path"
                        className="w-full px-5 py-4 rounded-xl border border-[#EDE4D8] focus:outline-none focus:ring-4 focus:ring-[#C26D43]/15 focus:border-[#C26D43] transition-all text-[#2C1A12] text-base shadow-xs"
                      />
                    </div>

                    {selectedFile ? (
                      <div className="p-4 sm:p-5 border border-[#E5DACB] rounded-2xl bg-[#F5EFE6] flex items-center justify-between gap-3 sm:gap-4">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#684736] text-white flex items-center justify-center shadow-xs shrink-0">
                            <FileText className="w-5 h-5 sm:w-6 sm:h-6" />
                          </div>
                          <div className="text-left min-w-0 flex-1">
                            <p className="font-bold text-[#2C1A12] text-sm md:text-base leading-tight truncate">{selectedFile.name}</p>
                            <p className="text-xs text-[#8A7D73] mt-0.5">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB · {isExtracting ? 'Extracting text...' : 'Text extracted'}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setSelectedFile(null); setExtractedPdfText(''); }}
                          className="p-2 hover:bg-[#EDE4D8] rounded-lg text-[#8A7D73] hover:text-[#2C1A12] transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    ) : (
                      <div
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className={`border-2 border-dashed rounded-2xl sm:rounded-3xl p-6 sm:p-10 flex flex-col items-center justify-center gap-3 sm:gap-4 transition-all duration-300 cursor-pointer group ${isDragging ? 'border-[#C26D43] bg-[#F5EFE6] animate-pulse' : 'border-[#EDE4D8] hover:border-[#C26D43]/50 bg-[#FAF7F2] hover:bg-[#F5EFE6]'}`}
                      >
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={(e) => e.target.files && e.target.files[0] && handleFileChange(e.target.files[0])}
                          accept="application/pdf"
                          className="hidden"
                        />
                        <div className="w-16 h-16 rounded-full bg-white shadow-xs group-hover:bg-[#F5EFE6] flex items-center justify-center transition-colors">
                          <UploadCloud className="w-8 h-8 text-[#8A7D73] group-hover:text-[#C26D43] transition-colors" />
                        </div>
                        <div className="text-center">
                          <span className="text-base font-semibold text-[#2C1A12] group-hover:text-[#C26D43] block mb-1">Drag & Drop your PDF here</span>
                          <span className="text-sm text-[#8A7D73]">Supports PDF format (Max 50MB)</span>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-center justify-between pt-6 border-t border-[#EDE4D8] gap-4">
                      <div className="flex items-center gap-2 text-sm text-[#6D6056]">
                        <Bot className="w-4 h-4 text-[#C26D43]" />
                        <span>AI will automatically rate and categorise your notes</span>
                      </div>
                      <button
                        onClick={handleStudentUpload}
                        disabled={isAnalyzing || isExtracting}
                        className="w-full sm:w-auto bg-[#C26D43] hover:bg-[#A85832] text-white px-8 py-4 rounded-xl font-bold tracking-wide shadow-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {isAnalyzing ? (
                          <>
                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            AI Analyzing PDF…
                          </>
                        ) : (
                          <>
                            <Upload className="w-5 h-5" /> Upload & Share
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* ════════════════════════════════════════════════
                   PRACTICE QUIZ
                 ════════════════════════════════════════════════ */}
              {activeTab === 'practice-quiz' && (
                <motion.div key="practice-quiz" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} className="space-y-8">
                  <div className="mb-8">
                    <h2 className="text-3xl font-serif font-bold text-[#2C1A12] mb-2">🧠 Practice Quiz</h2>
                    <p className="text-[#6D6056] font-medium">Test your knowledge with AI-generated multiple-choice questions.</p>
                  </div>

                  {selectedNote ? (
                    <div>
                      <button onClick={() => setSelectedNote(null)} className="mb-4 text-sm font-bold text-[#6D6056] hover:text-[#C26D43] transition-colors flex items-center gap-1 cursor-pointer">← Select different note</button>

                      {(!selectedNote.quiz || selectedNote.quiz.length === 0) ? (
                        <div className="text-center py-12 text-[#8A7D73] bg-white rounded-[2rem] border border-[#EDE4D8] shadow-xs">
                          <Bot className="w-12 h-12 mx-auto mb-3 text-[#8A7D73]" />
                          <p className="font-medium text-[#2C1A12]">No practice quiz generated for this note yet.</p>
                          <p className="text-xs text-[#8A7D73] mt-1 max-w-sm mx-auto">Let AI analyze this study note and generate a customized 5-question test for you.</p>
                          <button
                            onClick={() => handleGenerateQuizForNote()}
                            disabled={isGeneratingAiContent}
                            className="mt-4 px-6 py-2.5 bg-[#C26D43] hover:bg-[#A85832] text-white rounded-xl font-bold text-sm shadow-md transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-4 h-4" />
                            {isGeneratingAiContent ? 'Synthesizing Quiz...' : 'Generate Practice Quiz with AI'}
                          </button>
                        </div>
                      ) : (
                        <div>
                          {quizFinished ? (
                            <div className="bg-white border border-[#EDE4D8] rounded-2xl sm:rounded-[2rem] p-6 sm:p-8 md:p-12 shadow-xs text-center max-w-2xl mx-auto space-y-6">
                              <div className="w-20 h-20 bg-[#EAF3EB] text-[#2E6B3A] rounded-full flex items-center justify-center mx-auto text-3xl">🏆</div>
                              <h3 className="font-serif text-2xl font-bold text-[#2C1A12]">Quiz Completed!</h3>
                              <p className="text-[#6D6056] font-medium text-lg text-center font-sans">
                                You scored <span className="font-bold text-[#C26D43]">{quizScore}</span> out of <span className="font-bold text-[#2C1A12]">{selectedNote.quiz.length}</span>!
                              </p>
                              <div className="w-full bg-[#F5EFE6] rounded-full h-3">
                                <div className="bg-[#C26D43] h-3 rounded-full transition-all duration-500" style={{ width: `${(quizScore / selectedNote.quiz.length) * 100}%` }}></div>
                              </div>
                              <button onClick={() => { setQuizIndex(0); setSelectedOpt(null); setQuizScore(0); setIsQuizSubmitted(false); setQuizFinished(false); }} className="px-6 py-3 bg-[#C26D43] text-white rounded-xl font-bold hover:bg-[#A85832] transition-colors shadow-xs cursor-pointer">Restart Quiz</button>
                            </div>
                          ) : (
                            <div className="bg-white border border-[#EDE4D8] rounded-2xl sm:rounded-[2rem] p-4 sm:p-6 md:p-8 shadow-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-5 sm:mb-6">
                                <span className="text-xs sm:text-sm font-bold text-[#8A7D73] uppercase tracking-wider">Question {quizIndex + 1} of {selectedNote.quiz.length}</span>
                                <span className="px-3 py-1 bg-[#F5EFE6] text-[#684736] text-xs font-bold rounded-full border border-[#EDE4D8] max-w-full truncate">Practice: {selectedNote.title}</span>
                              </div>
                              <h4 className="font-serif font-bold text-[#2C1A12] text-lg sm:text-xl mb-5 sm:mb-6">{selectedNote.quiz[quizIndex].question}</h4>
                              <div className="space-y-3">
                                {selectedNote.quiz[quizIndex].options.map((opt, i) => {
                                  let btnClass = "border-[#EDE4D8] hover:border-[#C26D43]/40 hover:bg-[#F5EFE6]/40 text-[#2C1A12]";
                                  const isOptionSelected = selectedOpt === i;
                                  const optionText = opt;
                                  const correctText = selectedNote.quiz[quizIndex].answer;

                                  if (isQuizSubmitted) {
                                    if (optionText === correctText) {
                                      btnClass = "border-emerald-500 bg-emerald-50 text-emerald-800 font-bold";
                                    } else if (isOptionSelected) {
                                      btnClass = "border-rose-500 bg-rose-50 text-rose-800 font-bold";
                                    } else {
                                      btnClass = "border-[#EDE4D8] opacity-60 text-[#8A7D73]";
                                    }
                                  } else if (isOptionSelected) {
                                    btnClass = "border-[#C26D43] bg-[#F5EFE6] text-[#2C1A12] font-bold";
                                  }
                                  return (
                                    <button key={opt} disabled={isQuizSubmitted} onClick={() => setSelectedOpt(i)} className={`w-full text-left p-3.5 sm:p-4 border-2 rounded-2xl transition-all font-medium text-sm sm:text-base flex items-center justify-between gap-3 cursor-pointer ${btnClass}`}>
                                      <span>{opt}</span>
                                      <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${isOptionSelected ? 'border-[#C26D43] bg-[#C26D43]' : 'border-[#EDE4D8]'}`}>{isOptionSelected && <CheckCircle2 className="w-4 h-4 text-white" />}</div>
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="mt-8 pt-6 border-t border-[#EDE4D8] flex justify-end">
                                {!isQuizSubmitted ? (
                                  <button onClick={() => { if (selectedOpt === null) { showToast('Please select an option first'); return; } const correctText = selectedNote.quiz[quizIndex].answer; const chosenText = selectedNote.quiz[quizIndex].options[selectedOpt]; if (chosenText === correctText) setQuizScore(prev => prev + 1); setIsQuizSubmitted(true); }} className="bg-[#C26D43] text-white px-6 py-3 rounded-xl font-bold hover:bg-[#A85832] transition-colors shadow-xs cursor-pointer">Submit Answer</button>
                                ) : (
                                  <button onClick={() => { if (quizIndex + 1 < selectedNote.quiz.length) { setQuizIndex(prev => prev + 1); setSelectedOpt(null); setIsQuizSubmitted(false); } else { setQuizFinished(true); recordQuizCompletion(selectedNote.id, quizScore, selectedNote.quiz.length); } }} className="flex items-center gap-2 bg-[#684736] text-white px-6 py-3 rounded-xl font-bold hover:bg-[#5A3C2D] transition-colors cursor-pointer">
                                    {quizIndex + 1 < selectedNote.quiz.length ? 'Next Question' : 'Finish Quiz'} <ChevronRight className="w-5 h-5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {notes.filter(n => n.quiz && n.quiz.length > 0).length === 0 ? (
                        <div className="col-span-full text-center py-16 text-[#8A7D73] bg-white rounded-[2rem] border border-[#EDE4D8] shadow-xs">
                          <BookOpen className="w-12 h-12 mx-auto mb-4 text-[#8A7D73]" />
                          <p className="font-serif font-bold text-lg text-[#2C1A12]">No notes with practice quizzes available yet.</p>
                          <p className="text-sm mt-1 text-[#6D6056]">Upload a PDF note or generate master notes with AI to get started!</p>
                        </div>
                      ) : (
                        notes.filter(n => n.quiz && n.quiz.length > 0).map(n => (
                          <button key={n.id} onClick={() => { setSelectedNote(n); }} className="text-left bg-white border border-[#EDE4D8] rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center justify-between gap-3 group cursor-pointer">
                            <div className="min-w-0 flex-1">
                              <span className="text-[10px] font-bold text-[#C26D43] uppercase tracking-wider block mb-1 truncate">
                                {subjects.find((s) => s.id === n.subjectId)?.icon} {subjects.find((s) => s.id === n.subjectId)?.name}
                              </span>
                              <h3 className="font-serif font-bold text-[#2C1A12] group-hover:text-[#C26D43] transition-colors truncate">{n.title}</h3>
                              <p className="text-xs text-[#8A7D73] mt-1 truncate">{n.quiz.length} Questions · by {n.authorName}</p>
                            </div>
                            <ChevronRight className="w-5 h-5 text-[#8A7D73] group-hover:text-[#C26D43] transition-colors shrink-0" />
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </motion.div>
              )}

              {/* ════════════════════════════════════════════════
                   FLASHCARDS
                 ════════════════════════════════════════════════ */}
              {activeTab === 'flashcards' && (
                <motion.div key="flashcards" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} className="space-y-8">
                  <div className="mb-8">
                    <h2 className="text-3xl font-serif font-bold text-[#2C1A12] mb-2">⚡ Flashcards</h2>
                    <p className="text-[#6D6056] font-medium">Click to flip and reveal the answers. Great for active recall.</p>
                  </div>

                  {selectedNote ? (
                    <div>
                      <button onClick={() => setSelectedNote(null)} className="mb-4 text-sm font-bold text-[#6D6056] hover:text-[#C26D43] transition-colors flex items-center gap-1 cursor-pointer">← Select different note</button>

                      {(!selectedNote.flashcards || selectedNote.flashcards.length === 0) ? (
                        <div className="text-center py-12 text-[#8A7D73] bg-white rounded-[2rem] border border-[#EDE4D8] shadow-xs">
                          <Layers className="w-12 h-12 mx-auto mb-3 text-[#8A7D73]" />
                          <p className="font-medium text-[#2C1A12]">No flashcards generated for this note yet.</p>
                          <p className="text-xs text-[#8A7D73] mt-1 max-w-sm mx-auto">Create high-yield active recall flashcards instantly using AI.</p>
                          <button
                            onClick={() => handleGenerateFlashcardsForNote()}
                            disabled={isGeneratingAiContent}
                            className="mt-4 px-6 py-2.5 bg-[#C26D43] hover:bg-[#A85832] text-white rounded-xl font-bold text-sm shadow-md transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-4 h-4" />
                            {isGeneratingAiContent ? 'Synthesizing Cards...' : 'Generate Flashcards with AI'}
                          </button>
                        </div>
                      ) : (
                        <div className="max-w-xl mx-auto space-y-5 sm:space-y-6">
                          <div className="flex flex-wrap items-center justify-between gap-2 px-1 sm:px-2">
                            <span className="text-xs sm:text-sm font-bold text-[#8A7D73] uppercase tracking-wider">Card {flashIndex + 1} of {selectedNote.flashcards.length}</span>
                            <span className="text-xs font-bold text-[#684736] bg-[#F5EFE6] border border-[#EDE4D8] px-2.5 py-1 rounded-full max-w-full truncate">Interactive: {selectedNote.title}</span>
                          </div>

                          <div onClick={recordCardFlip} className="relative w-full h-72 sm:h-80 cursor-pointer perspective-1000">
                            <motion.div animate={{ rotateY: isFlipped ? 180 : 0 }} transition={{ duration: 0.5, ease: "easeOut" }} className="w-full h-full relative transform-style-3d">
                              <div className={`absolute inset-0 backface-hidden rounded-2xl sm:rounded-[2rem] p-5 sm:p-8 flex flex-col items-center justify-center text-center shadow-lg border border-white/10 bg-gradient-to-br from-[#684736] via-[#75503D] to-[#5A3C2D] text-white ${isFlipped ? 'pointer-events-none' : ''}`}>
                                <span className="absolute top-4 sm:top-6 left-5 sm:left-6 text-[11px] sm:text-xs font-bold text-white/70 uppercase tracking-wider">Question / Concept</span>
                                <div className="max-h-[165px] overflow-y-auto px-2 sm:px-4 w-full">
                                  <h3 className="font-serif text-lg sm:text-2xl font-bold leading-snug sm:leading-normal text-white">{selectedNote.flashcards[flashIndex].front}</h3>
                                </div>
                                <span className="absolute bottom-4 sm:bottom-6 text-xs text-white/60">Click to flip</span>
                              </div>
                              <div className={`absolute inset-0 backface-hidden rounded-2xl sm:rounded-[2rem] p-5 sm:p-8 flex flex-col items-center justify-center text-center shadow-lg border border-[#EDE4D8] bg-white text-[#2C1A12] rotate-y-180 ${!isFlipped ? 'pointer-events-none' : ''}`}>
                                <span className="absolute top-4 sm:top-6 left-5 sm:left-6 text-[11px] sm:text-xs font-bold text-[#8A7D73] uppercase tracking-wider">Answer / Explanation</span>
                                <div className="max-h-[165px] overflow-y-auto px-2 sm:px-4 w-full">
                                  <p className="text-sm sm:text-lg font-medium leading-relaxed text-[#4A3B32]">{selectedNote.flashcards[flashIndex].back}</p>
                                </div>
                                <span className="absolute bottom-4 sm:bottom-6 text-xs text-[#8A7D73]">Click to flip back</span>
                              </div>
                            </motion.div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 sm:pt-4">
                            <button disabled={flashIndex === 0} onClick={() => { if (flashIndex > 0) { setFlashIndex(prev => prev - 1); setIsFlipped(false); } }} className="px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-white border border-[#EDE4D8] text-[#2C1A12] text-xs sm:text-base font-bold hover:bg-[#F5EFE6] transition-colors shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">Previous</button>
                            <button onClick={recordCardFlip} className="px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-[#F5EFE6] text-[#2C1A12] text-xs sm:text-base font-bold hover:bg-[#E5DACB] transition-colors border border-[#EDE4D8] cursor-pointer">🔄 Flip Card</button>
                            <button disabled={flashIndex === selectedNote.flashcards.length - 1} onClick={() => { if (flashIndex < selectedNote.flashcards.length - 1) { setFlashIndex(prev => prev + 1); setIsFlipped(false); } }} className="px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-[#684736] text-white text-xs sm:text-base font-bold hover:bg-[#5A3C2D] transition-colors shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">Next</button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {notes.filter(n => n.flashcards && n.flashcards.length > 0).length === 0 ? (
                        <div className="col-span-full text-center py-16 text-[#8A7D73] bg-white rounded-[2rem] border border-[#EDE4D8] shadow-xs">
                          <Layers className="w-12 h-12 mx-auto mb-4 text-[#8A7D73]" />
                          <p className="font-serif font-bold text-lg text-[#2C1A12]">No notes with flashcards available yet.</p>
                          <p className="text-sm mt-1 text-[#6D6056]">Upload a PDF note or generate master notes with AI to get started!</p>
                        </div>
                      ) : (
                        notes.filter(n => n.flashcards && n.flashcards.length > 0).map(n => (
                          <button key={n.id} onClick={() => { setSelectedNote(n); }} className="text-left bg-white border border-[#EDE4D8] rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center justify-between gap-3 group cursor-pointer">
                            <div className="min-w-0 flex-1">
                              <span className="text-[10px] font-bold text-[#C26D43] uppercase tracking-wider block mb-1 truncate">
                                {subjects.find((s) => s.id === n.subjectId)?.icon} {subjects.find((s) => s.id === n.subjectId)?.name}
                              </span>
                              <h3 className="font-serif font-bold text-[#2C1A12] group-hover:text-[#C26D43] transition-colors truncate">{n.title}</h3>
                              <p className="text-xs text-[#8A7D73] mt-1 truncate">{n.flashcards.length} Cards · by {n.authorName}</p>
                            </div>
                            <ChevronRight className="w-5 h-5 text-[#8A7D73] group-hover:text-[#C26D43] transition-colors shrink-0" />
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </motion.div>
              )}

            </AnimatePresence>
          </div>

          {/* ─── Floating Ask AI Button ──────────────────────── */}
          <div className="fixed bottom-4 sm:bottom-6 md:bottom-8 inset-x-4 sm:inset-x-auto sm:right-6 md:right-8 z-30 flex justify-end pointer-events-none">
            <AnimatePresence>
              {isAiChatOpen ? (
                <motion.div
                  ref={chatRef}
                  initial={{ opacity: 0, y: 20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 20, scale: 0.95 }}
                  className="pointer-events-auto bg-white rounded-2xl sm:rounded-[2rem] shadow-2xl border border-[#EDE4D8] w-full sm:w-[400px] overflow-hidden flex flex-col h-[72dvh] sm:h-[500px] max-h-[calc(100dvh-5rem)]"
                >
                  <div className="p-4 bg-gradient-to-r from-[#684736] to-[#5A3C2D] flex justify-between items-center text-white shrink-0 border-b border-[#8A614A]">
                    <div className="flex items-center gap-3">
                      <div className="bg-[#C26D43] p-1.5 rounded-full"><Sparkles className="w-4 h-4 text-white" /></div>
                      <div>
                        <span className="font-serif font-bold text-white block leading-tight">AI Study Tutor</span>
                        {selectedNote ? (
                          <span className="text-[10px] text-[#F5EDE4] truncate max-w-[210px] block font-medium">Topic: {selectedNote.title}</span>
                        ) : (
                          <span className="text-[10px] text-[#F5EDE4]/80 block font-medium">Ready to explain any concept</span>
                        )}
                      </div>
                    </div>
                    <button onClick={() => setIsAiChatOpen(false)} className="p-1 hover:bg-white/20 rounded-full transition-colors text-white cursor-pointer"><X className="w-5 h-5" /></button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#FAF7F2]">
                    {chatHistory.map((msg, idx) => (
                      <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[85%] p-3 rounded-2xl ${msg.role === 'user' ? 'bg-[#684736] text-white rounded-br-sm' : 'bg-white border border-[#EDE4D8] text-[#2C1A12] rounded-bl-sm shadow-xs'}`}>
                          <div className="text-sm leading-relaxed whitespace-pre-line space-y-1">
                            {msg.content}
                          </div>
                        </div>
                      </div>
                    ))}
                    {isAiTyping && (
                      <div className="flex justify-start">
                        <div className="bg-white border border-[#EDE4D8] text-[#8A7D73] p-3 rounded-2xl rounded-bl-sm shadow-xs flex items-center gap-1.5">
                          <span className="w-2 h-2 bg-[#8A7D73] rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                          <span className="w-2 h-2 bg-[#8A7D73] rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                          <span className="w-2 h-2 bg-[#8A7D73] rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Suggestion Chips */}
                  <div className="px-3 py-2 bg-[#F5EFE6] border-t border-[#EDE4D8] flex gap-2 overflow-x-auto hide-scrollbar shrink-0">
                    {chips.map((chipText) => (
                      <button
                        key={chipText}
                        type="button"
                        onClick={() => handleChipClick(chipText)}
                        disabled={isAiTyping}
                        className="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold bg-white border border-[#EDE4D8] text-[#6D6056] hover:text-[#C26D43] hover:border-[#C26D43]/40 hover:bg-[#F5EFE6] shadow-xs transition-all disabled:opacity-50 cursor-pointer"
                      >
                        {chipText}
                      </button>
                    ))}
                  </div>

                  <div className="p-3 sm:p-4 bg-white border-t border-[#EDE4D8] shrink-0">
                    <form onSubmit={handleSendMessage} className="relative">
                      <input
                        type="text"
                        value={chatMessage}
                        onChange={(e) => setChatMessage(e.target.value)}
                        placeholder={isAiTyping ? "AI is typing..." : "Ask a question..."}
                        disabled={isAiTyping}
                        className="w-full bg-[#FAF7F2] border border-[#EDE4D8] rounded-full py-2.5 sm:py-3 pl-4 pr-12 text-base sm:text-sm text-[#2C1A12] placeholder:text-[#8A7D73] focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] disabled:opacity-50"
                      />
                      <button
                        type="submit"
                        disabled={!chatMessage.trim() || isAiTyping}
                        className="absolute right-1.5 top-1.5 bottom-1.5 w-9 bg-[#C26D43] hover:bg-[#A85832] text-white rounded-full flex items-center justify-center disabled:opacity-50 disabled:bg-[#8A7D73] transition-colors cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                </motion.div>
              ) : (
                <button
                  onClick={() => setIsAiChatOpen(true)}
                  className="pointer-events-auto group flex items-center justify-center gap-2.5 sm:gap-3 bg-gradient-to-r from-[#684736] via-[#75503D] to-[#5A3C2D] hover:from-[#5A3C2D] hover:to-[#4A3022] text-white px-4 sm:px-6 md:px-7 py-3 sm:py-3.5 rounded-full font-bold shadow-2xl shadow-[#5A3C2D]/25 transition-all hover:-translate-y-1 active:translate-y-0 border border-[#8A614A] cursor-pointer"
                >
                  <div className="relative flex items-center justify-center">
                    <span className="absolute w-7 h-7 rounded-full bg-[#C26D43]/30 animate-ping pointer-events-none" />
                    <div className="relative bg-[#C26D43] p-1.5 sm:p-2 rounded-full shadow-md shadow-[#C26D43]/40 group-hover:scale-110 transition-transform">
                      <Sparkles className="w-4 h-4 text-white" />
                    </div>
                  </div>
                  <span className="font-serif font-bold text-xs sm:text-sm tracking-wide text-white">Ask AI Study Tutor</span>
                </button>
              )}
            </AnimatePresence>
          </div>
        </section>
      </main>

      {/* ─── In-Browser Interactive PDF Viewer Modal ─────────── */}
      <AnimatePresence>
        {showPdfModal && pdfModalData && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 md:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowPdfModal(false)}
              className="absolute inset-0 bg-[#2C1A12]/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#EDE4D8] w-full max-w-5xl h-[90dvh] sm:h-[85vh] flex flex-col overflow-hidden z-10"
            >
              {/* Modal Top Bar */}
              <div className="p-3 sm:p-4 md:px-6 border-b border-[#EDE4D8] flex flex-wrap items-center justify-between gap-2 bg-[#FAF7F2] shrink-0">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 bg-[#F5EFE6] text-[#C26D43] border border-[#E5DACB] rounded-xl flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-serif font-bold text-[#2C1A12] text-sm md:text-base truncate">
                      {pdfModalData.name}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[#8A7D73] hidden sm:block">In-Browser Interactive Document Reader</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <a
                    href={pdfModalData.url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 sm:px-3 py-1.5 bg-white border border-[#EDE4D8] text-[#2C1A12] hover:bg-[#FAF7F2] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#C26D43]" /> <span className="hidden sm:inline">New Tab</span><span className="sm:hidden">Open</span>
                  </a>
                  <a
                    href={pdfModalData.url}
                    download={pdfModalData.name}
                    className="px-2.5 sm:px-3 py-1.5 bg-[#684736] hover:bg-[#58392B] text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shadow-xs"
                  >
                    <Download className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Download</span><span className="sm:hidden">Save</span>
                  </a>
                  <button
                    onClick={() => setShowPdfModal(false)}
                    className="p-1.5 text-[#8A7D73] hover:text-[#2C1A12] rounded-xl hover:bg-[#EDE4D8] transition-colors ml-0.5 sm:ml-1 cursor-pointer"
                    aria-label="Close PDF preview"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Modal Viewer Body */}
              <div className="flex-1 bg-slate-100 p-2 md:p-3 overflow-hidden relative">
                <iframe
                  src={pdfModalData.url}
                  title={pdfModalData.name}
                  className="w-full h-full rounded-2xl bg-white border border-[#EDE4D8] shadow-inner"
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
