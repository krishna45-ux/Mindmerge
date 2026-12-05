import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Bell, CheckCircle2, FileText, FileType2, RefreshCw, Sparkles, 
  ChevronDown, ChevronUp, Edit2, Plus, Save, X, Trash2, Eye, Code, 
  HelpCircle, Layers 
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';

interface TeacherReviewProps {
  onPublish: () => void;
  onBack: () => void;
}

export default function TeacherReview({ onPublish, onBack }: TeacherReviewProps) {
  const { currentDraftNote, setCurrentDraftNote, publishDraftNote, generateMasterNote, notes, subjects, teacher } = useAppContext();
  
  const [activeTab, setActiveTab] = useState('master-note');
  const [isSourcesOpen, setIsSourcesOpen] = useState(false);
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  
  // Note editing state & markdown preview
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [markdownView, setMarkdownView] = useState<'formatted' | 'raw'>('formatted');

  // Important Questions editing state
  const [editingQuestion, setEditingQuestion] = useState<number | null>(null);
  const [editQText, setEditQText] = useState('');
  const [editQAns, setEditQAns] = useState('');
  const [showAddQuestion, setShowAddQuestion] = useState(false);
  const [newQText, setNewQText] = useState('');
  const [newQAns, setNewQAns] = useState('');

  // Quiz editing & creation state
  const [editingQuiz, setEditingQuiz] = useState<number | null>(null);
  const [editQuizQuestion, setEditQuizQuestion] = useState('');
  const [editQuizOptions, setEditQuizOptions] = useState<string[]>([]);
  const [editQuizAnswer, setEditQuizAnswer] = useState('');
  const [showAddQuiz, setShowAddQuiz] = useState(false);
  const [newQuizQuestion, setNewQuizQuestion] = useState('');
  const [newQuizOptions, setNewQuizOptions] = useState<string[]>(['', '', '', '']);
  const [newQuizAnswer, setNewQuizAnswer] = useState('');

  // Flashcard editing & creation state
  const [editingFlashcard, setEditingFlashcard] = useState<number | null>(null);
  const [editFlashFront, setEditFlashFront] = useState('');
  const [editFlashBack, setEditFlashBack] = useState('');
  const [showAddFlashcard, setShowAddFlashcard] = useState(false);
  const [newFlashFront, setNewFlashFront] = useState('');
  const [newFlashBack, setNewFlashBack] = useState('');

  const [isRegenerating, setIsRegenerating] = useState(false);

  // Synchronize local edit states when currentDraftNote changes
  useEffect(() => {
    if (currentDraftNote) {
      setNoteTitle(currentDraftNote.title);
      setNoteContent(currentDraftNote.content);
    }
  }, [currentDraftNote]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const toggleCard = (id: number) => {
    setFlippedCards(prev => ({ ...prev, [id]: !prev[id] }));
  };

  if (!currentDraftNote) {
    return (
      <div className="flex flex-col items-center justify-center min-h-dvh p-6 text-center bg-[#FAF7F2] font-sans">
        <RefreshCw className="w-10 h-10 text-[#C26D43] animate-spin mb-4" />
        <p className="text-[#6D6056] font-medium">No active draft found. Please generate a master note first.</p>
        <button 
          onClick={onBack} 
          className="mt-6 px-5 py-2.5 bg-[#684736] hover:bg-[#58392B] text-white rounded-xl font-bold shadow-md hover:shadow-lg transition-all cursor-pointer"
        >
          Go Back
        </button>
      </div>
    );
  }

  // Get source raw notes
  const sourceNotes = notes.filter(
    (n) => n.subjectId === currentDraftNote.subjectId && n.type === 'raw'
  );

  const handleSaveNote = () => {
    setCurrentDraftNote({
      ...currentDraftNote,
      title: noteTitle,
      content: noteContent,
    });
    setIsEditingNote(false);
    showToast('Master Note content updated!');
  };

  const handleEditQuestionStart = (index: number) => {
    const q = currentDraftNote.importantQuestions?.[index];
    if (q) {
      setEditingQuestion(index);
      setEditQText(q.question);
      setEditQAns(q.answer);
    }
  };

  const handleSaveQuestion = (index: number) => {
    if (!currentDraftNote.importantQuestions) return;
    const updated = [...currentDraftNote.importantQuestions];
    updated[index] = { question: editQText, answer: editQAns };
    setCurrentDraftNote({
      ...currentDraftNote,
      importantQuestions: updated,
    });
    setEditingQuestion(null);
    showToast('Question updated successfully!');
  };

  const handleAddQuestion = () => {
    if (!newQText.trim() || !newQAns.trim()) {
      showToast('Please fill out both question and answer fields.');
      return;
    }
    const currentQuestions = currentDraftNote.importantQuestions || [];
    setCurrentDraftNote({
      ...currentDraftNote,
      importantQuestions: [...currentQuestions, { question: newQText.trim(), answer: newQAns.trim() }],
    });
    setNewQText('');
    setNewQAns('');
    setShowAddQuestion(false);
    showToast('Custom question added!');
  };

  const handleDeleteQuestion = (index: number) => {
    if (!currentDraftNote.importantQuestions) return;
    const updated = currentDraftNote.importantQuestions.filter((_, i) => i !== index);
    setCurrentDraftNote({
      ...currentDraftNote,
      importantQuestions: updated,
    });
    showToast('Question deleted.');
  };

  const handleEditQuizStart = (index: number) => {
    const qz = currentDraftNote.quiz?.[index];
    if (qz) {
      setEditingQuiz(index);
      setEditQuizQuestion(qz.question);
      setEditQuizOptions([...qz.options]);
      setEditQuizAnswer(qz.answer);
    }
  };

  const handleSaveQuiz = (index: number) => {
    if (!currentDraftNote.quiz) return;
    const updated = [...currentDraftNote.quiz];
    updated[index] = {
      question: editQuizQuestion,
      options: editQuizOptions,
      answer: editQuizAnswer,
    };
    setCurrentDraftNote({
      ...currentDraftNote,
      quiz: updated,
    });
    setEditingQuiz(null);
    showToast('Quiz question updated!');
  };

  const handleDeleteQuiz = (index: number) => {
    if (!currentDraftNote.quiz) return;
    const updated = currentDraftNote.quiz.filter((_, i) => i !== index);
    setCurrentDraftNote({
      ...currentDraftNote,
      quiz: updated,
    });
    showToast('Quiz question removed.');
  };

  const handleAddQuiz = () => {
    if (!newQuizQuestion.trim()) {
      showToast('Please enter a quiz question.');
      return;
    }
    const validOpts = newQuizOptions.map((o) => o.trim()).filter(Boolean);
    if (validOpts.length < 2) {
      showToast('Please provide at least 2 options.');
      return;
    }
    const ans = newQuizAnswer.trim() || validOpts[0];
    const currentQuiz = currentDraftNote.quiz || [];
    setCurrentDraftNote({
      ...currentDraftNote,
      quiz: [
        ...currentQuiz,
        {
          question: newQuizQuestion.trim(),
          options: validOpts,
          answer: ans,
        },
      ],
    });
    setNewQuizQuestion('');
    setNewQuizOptions(['', '', '', '']);
    setNewQuizAnswer('');
    setShowAddQuiz(false);
    showToast('Quiz question added!');
  };

  const handleEditFlashcardStart = (index: number) => {
    const fc = currentDraftNote.flashcards?.[index];
    if (fc) {
      setEditingFlashcard(index);
      setEditFlashFront(fc.front);
      setEditFlashBack(fc.back);
    }
  };

  const handleSaveFlashcard = (index: number) => {
    if (!currentDraftNote.flashcards) return;
    const updated = [...currentDraftNote.flashcards];
    updated[index] = { front: editFlashFront, back: editFlashBack };
    setCurrentDraftNote({
      ...currentDraftNote,
      flashcards: updated,
    });
    setEditingFlashcard(null);
    showToast('Flashcard updated!');
  };

  const handleDeleteFlashcard = (index: number) => {
    if (!currentDraftNote.flashcards) return;
    const updated = currentDraftNote.flashcards.filter((_, i) => i !== index);
    setCurrentDraftNote({
      ...currentDraftNote,
      flashcards: updated,
    });
    showToast('Flashcard removed.');
  };

  const handleAddFlashcard = () => {
    if (!newFlashFront.trim() || !newFlashBack.trim()) {
      showToast('Please provide both front concept and back definition.');
      return;
    }
    const currentFlash = currentDraftNote.flashcards || [];
    setCurrentDraftNote({
      ...currentDraftNote,
      flashcards: [
        ...currentFlash,
        {
          front: newFlashFront.trim(),
          back: newFlashBack.trim(),
        },
      ],
    });
    setNewFlashFront('');
    setNewFlashBack('');
    setShowAddFlashcard(false);
    showToast('Flashcard added!');
  };

  const formatInlineMarkdown = (str: string): React.ReactNode => {
    const parts = str.split(/(\*\*.*?\*\*|\*.*?\*|`.*?`)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={i} className="font-bold text-[#2C1A12]">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('*') && part.endsWith('*')) {
        return <em key={i} className="italic text-[#2C1A12]">{part.slice(1, -1)}</em>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code key={i} className="px-1.5 py-0.5 rounded bg-[#F5EFE6] border border-[#E5DACB] text-xs font-mono text-[#C26D43]">
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });
  };

  const renderFormattedMarkdown = (text: string) => {
    if (!text) return null;
    const lines = text.split('\n');
    let inCodeBlock = false;
    let codeBuffer: string[] = [];

    const elements: React.ReactNode[] = [];

    lines.forEach((line, index) => {
      if (line.trim().startsWith('```')) {
        if (inCodeBlock) {
          elements.push(
            <pre key={`code-${index}`} className="my-4 p-4 rounded-xl bg-[#2C1A12] text-[#F5EDE4] font-mono text-xs overflow-x-auto border border-[#3E261B]">
              <code>{codeBuffer.join('\n')}</code>
            </pre>
          );
          codeBuffer = [];
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
          codeBuffer = [];
        }
        return;
      }

      if (inCodeBlock) {
        codeBuffer.push(line);
        return;
      }

      const trimmed = line.trim();

      // Heading 1 (# ...)
      if (trimmed.startsWith('# ')) {
        elements.push(
          <h1 key={index} className="font-serif text-2xl md:text-3xl font-black text-[#2C1A12] mt-6 mb-3 pb-2 border-b border-[#EDE4D8]">
            {trimmed.slice(2)}
          </h1>
        );
        return;
      }

      // Heading 2 (## ...)
      if (trimmed.startsWith('## ')) {
        elements.push(
          <h2 key={index} className="font-serif text-xl md:text-2xl font-bold text-[#2C1A12] mt-5 mb-2.5 flex items-center gap-2">
            <span className="w-2 h-5 bg-[#C26D43] rounded-full inline-block"></span>
            {trimmed.slice(3)}
          </h2>
        );
        return;
      }

      // Heading 3 (### ...)
      if (trimmed.startsWith('### ')) {
        elements.push(
          <h3 key={index} className="font-serif text-base md:text-lg font-bold text-[#684736] mt-4 mb-2">
            {trimmed.slice(4)}
          </h3>
        );
        return;
      }

      // Blockquote (> ...)
      if (trimmed.startsWith('> ')) {
        elements.push(
          <blockquote key={index} className="my-3 pl-4 border-l-4 border-[#C26D43] bg-[#F5EFE6]/60 p-3 rounded-r-xl italic text-sm text-[#4A3B32]">
            {trimmed.slice(2)}
          </blockquote>
        );
        return;
      }

      // Horizontal rule
      if (trimmed === '---' || trimmed === '***' || trimmed === '___') {
        elements.push(<hr key={index} className="my-5 border-[#EDE4D8]" />);
        return;
      }

      // Bullet points
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')) {
        const bulletText = trimmed.replace(/^[-*•]\s*/, '');
        elements.push(
          <div key={index} className="flex items-start gap-2.5 my-1.5 ml-2 text-sm leading-relaxed text-[#4A3B32]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C26D43] mt-2 shrink-0"></span>
            <span>{formatInlineMarkdown(bulletText)}</span>
          </div>
        );
        return;
      }

      // Numbered list
      const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
      if (numMatch) {
        elements.push(
          <div key={index} className="flex items-start gap-2.5 my-2 ml-1 text-sm leading-relaxed text-[#4A3B32]">
            <span className="w-5 h-5 rounded-md bg-[#F5EFE6] border border-[#EDE4D8] text-[#684736] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
              {numMatch[1]}
            </span>
            <span>{formatInlineMarkdown(numMatch[2])}</span>
          </div>
        );
        return;
      }

      // Empty line
      if (trimmed === '') {
        elements.push(<div key={index} className="h-2.5" />);
        return;
      }

      // Normal paragraph
      elements.push(
        <p key={index} className="my-2 text-sm md:text-base leading-relaxed text-[#4A3B32]">
          {formatInlineMarkdown(line)}
        </p>
      );
    });

    if (inCodeBlock && codeBuffer.length > 0) {
      elements.push(
        <pre key="code-final" className="my-4 p-4 rounded-xl bg-[#2C1A12] text-[#F5EDE4] font-mono text-xs overflow-x-auto border border-[#3E261B]">
          <code>{codeBuffer.join('\n')}</code>
        </pre>
      );
    }

    return elements;
  };

  const handlePublishClick = async () => {
    try {
      await publishDraftNote(currentDraftNote);
      showToast('Master Note & study materials published!');
      onPublish();
    } catch (err) {
      console.error(err);
      showToast('Failed to publish. Please check connection.');
    }
  };

  const handleRegenerateClick = async () => {
    setIsRegenerating(true);
    showToast('Regenerating materials from sources...');
    try {
      await generateMasterNote(currentDraftNote.subjectId);
      showToast('Regenerated successfully!');
    } catch (err) {
      console.error(err);
      showToast('Failed to regenerate note.');
    } finally {
      setIsRegenerating(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      exit={{ opacity: 0 }}
      className="flex flex-col h-dvh font-sans text-[#2C1A12] bg-[#FAF7F2] relative overflow-hidden"
    >
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 50, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 50, x: '-50%' }}
            className="fixed bottom-28 sm:bottom-24 left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] bg-[#2C1A12] text-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-2xl sm:rounded-full shadow-xl font-medium text-xs sm:text-sm flex items-center gap-2 border border-[#3E261B]"
          >
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#C26D43] shrink-0" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
      
      {/* Header */}
      <header className="h-16 bg-white/90 backdrop-blur-md border-b border-[#EDE4D8] flex items-center justify-between px-3 sm:px-4 md:px-8 shrink-0 sticky top-0 z-20 gap-2">
        <div className="flex items-center gap-2 sm:gap-4 md:gap-6 min-w-0">
          <h1 className="font-serif text-base sm:text-xl font-bold flex items-center gap-2 text-[#2C1A12] whitespace-nowrap">
            <span>MindMerge AI</span>
          </h1>
          <div className="h-5 w-px bg-[#EDE4D8] hidden sm:block"></div>
          <h2 className="text-xs sm:text-sm font-semibold text-[#6D6056] truncate">Review &amp; Publish</h2>
          <span className="hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5EFE6] border border-[#E5DACB] text-[#2C1A12] text-xs font-semibold shrink-0">Step 2 of 3</span>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 md:gap-5 shrink-0">
          <button className="relative p-1.5 sm:p-2 text-[#8A7D73] hover:text-[#2C1A12] hover:bg-[#FAF7F2] rounded-full transition-colors">
            <Bell className="w-5 h-5" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#C26D43] rounded-full animate-pulse"></span>
          </button>
          <div className="flex items-center gap-2 sm:gap-3 pl-2 sm:pl-3 md:pl-5 border-l border-[#EDE4D8]">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-bold text-[#2C1A12] leading-none">{teacher.name}</p>
              <p className="text-xs text-[#8A7D73] mt-1">Faculty Member</p>
            </div>
            <img src={teacher.avatar || '/avatars/anjali.svg'} alt="Profile" className="w-8 h-8 md:w-9 md:h-9 rounded-full ring-2 ring-[#EDE4D8] shadow-sm object-cover" referrerPolicy="no-referrer" />
          </div>
        </div>
      </header>

      {/* Main Content - Split Screen */}
      <main id="main-content" className="flex-1 flex flex-col lg:flex-row overflow-hidden p-3 sm:p-4 md:p-6 gap-3 sm:gap-4 md:gap-6 relative min-h-0">
        
        {/* Mobile Sources Toggle */}
        <div className="lg:hidden bg-white rounded-2xl border border-[#EDE4D8] shadow-sm overflow-hidden shrink-0">
          <button 
            onClick={() => setIsSourcesOpen(!isSourcesOpen)}
            className="w-full p-4 flex items-center justify-between bg-[#FAF7F2]"
          >
            <h3 className="text-xs font-bold text-[#8A7D73] uppercase tracking-wider flex items-center gap-2">
              Source Documents <span className="bg-[#F5EFE6] text-[#C26D43] py-0.5 px-2 rounded-full text-[10px] font-bold border border-[#E5DACB]">{sourceNotes.length}</span>
            </h3>
            {isSourcesOpen ? <ChevronUp className="w-5 h-5 text-[#8A7D73]" /> : <ChevronDown className="w-5 h-5 text-[#8A7D73]" />}
          </button>
          
          <AnimatePresence>
            {isSourcesOpen && (
              <motion.div 
                initial={{ height: 0 }}
                animate={{ height: 'auto' }}
                exit={{ height: 0 }}
                className="overflow-hidden"
              >
                <div className="p-4 space-y-3 bg-white border-t border-[#EDE4D8] max-h-60 overflow-y-auto">
                  {sourceNotes.map((note) => (
                    <div key={note.id} className="flex items-center gap-3 p-3 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2]/50 shadow-xs">
                      <div className="w-8 h-8 bg-[#F5EFE6] text-[#C26D43] rounded-lg flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#2C1A12] truncate">{note.title}</p>
                        <p className="text-[10px] text-[#8A7D73]">By {note.authorName}</p>
                      </div>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Left Panel - Sources (Desktop) */}
        <aside className="hidden lg:flex w-80 flex-col bg-white rounded-3xl border border-[#EDE4D8] shadow-sm overflow-hidden shrink-0 relative">
          <div className="p-5 border-b border-[#EDE4D8] bg-[#FAF7F2]">
            <h3 className="text-xs font-bold text-[#8A7D73] uppercase tracking-wider flex items-center gap-2">
              Source Documents <span className="bg-[#F5EFE6] text-[#C26D43] py-0.5 px-2 rounded-full text-[10px] font-bold border border-[#E5DACB]">{sourceNotes.length}</span>
            </h3>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF7F2]/30">
            {sourceNotes.map((note, idx) => (
              <motion.div 
                key={note.id}
                initial={{ opacity: 0, y: 10 }} 
                animate={{ opacity: 1, y: 0 }} 
                transition={{ delay: 0.05 * idx }} 
                className="flex items-center gap-3.5 p-3.5 rounded-2xl border border-[#EDE4D8] bg-white shadow-xs hover:border-[#C26D43]/40 hover:shadow-sm transition-all cursor-pointer group"
              >
                <div className="w-10 h-10 bg-[#F5EFE6] text-[#C26D43] rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#2C1A12] truncate group-hover:text-[#C26D43] transition-colors">{note.title}</p>
                  <p className="text-xs text-[#8A7D73]">By {note.authorName}</p>
                </div>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              </motion.div>
            ))}
          </div>
        </aside>

        {/* Right Panel - Editor */}
        <section className="flex-1 flex flex-col bg-white rounded-2xl sm:rounded-3xl border border-[#EDE4D8] shadow-sm overflow-hidden relative min-h-0">
          
          {/* Editor Header */}
          <div className="p-4 md:p-8 pb-0 border-b border-[#EDE4D8] bg-[#FAF7F2]/40 shrink-0">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-2.5 sm:mb-3">
              <span className="px-2.5 py-1 bg-[#F5EFE6] text-[#C26D43] text-[11px] sm:text-xs font-bold rounded-lg border border-[#E5DACB] uppercase tracking-wide">
                AI Master Draft
              </span>
              <h3 className="text-xs font-semibold text-[#8A7D73]">Curated from {sourceNotes.length} source materials</h3>
            </div>
            
            {isEditingNote ? (
              <div className="mb-4">
                <input 
                  type="text" 
                  value={noteTitle} 
                  onChange={(e) => setNoteTitle(e.target.value)}
                  className="w-full text-xl sm:text-2xl font-serif font-bold text-[#2C1A12] p-2.5 border border-[#EDE4D8] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43]" 
                />
              </div>
            ) : (
              <h2 className="text-xl sm:text-2xl md:text-3xl font-serif font-bold text-[#2C1A12] mb-4 sm:mb-6 md:mb-8 tracking-tight break-words">{currentDraftNote.title}</h2>
            )}
            
            {/* Editor Tabs */}
            <div className="flex gap-1.5 sm:gap-2 bg-[#FAF7F2] p-1 sm:p-1.5 rounded-2xl border border-[#EDE4D8] overflow-x-auto hide-scrollbar">
              <button 
                onClick={() => setActiveTab('master-note')}
                className={`px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap rounded-xl transition-all cursor-pointer shrink-0 ${activeTab === 'master-note' ? 'bg-white text-[#2C1A12] shadow-sm border border-[#EDE4D8]' : 'text-[#6D6056] hover:text-[#2C1A12]'}`}
              >
                Master Note
              </button>
              <button 
                onClick={() => setActiveTab('important-questions')}
                className={`px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap rounded-xl transition-all cursor-pointer shrink-0 ${activeTab === 'important-questions' ? 'bg-white text-[#2C1A12] shadow-sm border border-[#EDE4D8]' : 'text-[#6D6056] hover:text-[#2C1A12]'}`}
              >
                Important Questions ({currentDraftNote.importantQuestions?.length || 0})
              </button>
              <button 
                onClick={() => setActiveTab('quiz-flashcards')}
                className={`px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap rounded-xl transition-all cursor-pointer shrink-0 ${activeTab === 'quiz-flashcards' ? 'bg-white text-[#2C1A12] shadow-sm border border-[#EDE4D8]' : 'text-[#6D6056] hover:text-[#2C1A12]'}`}
              >
                Quiz &amp; Flashcards ({currentDraftNote.quiz?.length || 0} / {currentDraftNote.flashcards?.length || 0})
              </button>
            </div>
          </div>

          {/* Editor Content */}
          <div className="flex-1 overflow-y-auto p-4 md:p-8 max-w-4xl mx-auto w-full pb-40 sm:pb-32">
            
            {activeTab === 'master-note' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EDE4D8]">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-[#C26D43]" />
                    <h3 className="font-serif text-lg sm:text-xl font-bold text-[#2C1A12]">Synthesized Study Note</h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* View Switcher */}
                    <div className="flex items-center bg-[#FAF7F2] border border-[#EDE4D8] p-1 rounded-xl text-xs font-bold">
                      <button
                        onClick={() => setMarkdownView('formatted')}
                        className={`px-2.5 sm:px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${markdownView === 'formatted' ? 'bg-white text-[#2C1A12] shadow-xs' : 'text-[#8A7D73] hover:text-[#2C1A12]'}`}
                      >
                        <Eye className="w-3.5 h-3.5 text-[#C26D43]" /> Formatted
                      </button>
                      <button
                        onClick={() => setMarkdownView('raw')}
                        className={`px-2.5 sm:px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${markdownView === 'raw' ? 'bg-white text-[#2C1A12] shadow-xs' : 'text-[#8A7D73] hover:text-[#2C1A12]'}`}
                      >
                        <Code className="w-3.5 h-3.5 text-[#C26D43]" /> Raw Markdown
                      </button>
                    </div>

                    {isEditingNote ? (
                      <button 
                        onClick={handleSaveNote} 
                        className="px-4 py-2 bg-[#684736] hover:bg-[#58392B] text-white rounded-xl transition-colors flex items-center gap-1.5 text-xs font-bold shadow-sm cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" /> Save Content
                      </button>
                    ) : (
                      <button 
                        onClick={() => setIsEditingNote(true)} 
                        className="px-4 py-2 border border-[#EDE4D8] bg-white hover:bg-[#FAF7F2] text-[#2C1A12] rounded-xl flex items-center gap-1.5 text-xs font-bold shadow-xs transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5 text-[#C26D43]" /> Edit Note
                      </button>
                    )}
                  </div>
                </div>

                {isEditingNote ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A7D73]">
                      <span>Markdown supported: # Headings, **bold**, *italic*, - lists, `code`, ```blocks```</span>
                      <span className="font-mono">{noteContent.length} characters</span>
                    </div>
                    <textarea 
                      value={noteContent}
                      onChange={(e) => setNoteContent(e.target.value)}
                      rows={16}
                      className="w-full p-4 sm:p-5 border border-[#EDE4D8] bg-[#FAF7F2]/40 rounded-2xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] font-mono text-base sm:text-sm leading-relaxed text-[#2C1A12]"
                    />
                  </div>
                ) : (
                  markdownView === 'formatted' ? (
                    <div className="bg-[#FAF7F2]/40 border border-[#EDE4D8] rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-10 shadow-xs break-words">
                      {renderFormattedMarkdown(currentDraftNote.content)}
                    </div>
                  ) : (
                    <pre className="bg-[#2C1A12] text-[#FAF7F2] border border-[#3E261B] rounded-2xl p-4 sm:p-6 overflow-x-auto font-mono text-xs leading-relaxed">
                      <code>{currentDraftNote.content}</code>
                    </pre>
                  )
                )}
              </motion.div>
            )}

            {activeTab === 'important-questions' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-lg sm:text-xl font-bold text-[#2C1A12]">High-Yield Exam Questions</h3>
                    <p className="text-xs text-[#8A7D73] mt-0.5">Key conceptual review questions synthesized from lecture topics.</p>
                  </div>
                  {!showAddQuestion && (
                    <button 
                      onClick={() => setShowAddQuestion(true)} 
                      className="self-start sm:self-auto px-4 py-2 bg-[#684736] hover:bg-[#58392B] text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Question
                    </button>
                  )}
                </div>

                {(currentDraftNote.importantQuestions || []).map((q, idx) => (
                  <div key={idx} className={`bg-white border ${editingQuestion === idx ? 'border-[#C26D43] ring-2 ring-[#C26D43]/20' : 'border-[#EDE4D8]'} rounded-2xl p-5 shadow-xs transition-all`}>
                    {editingQuestion === idx ? (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[11px] font-bold text-[#8A7D73] uppercase tracking-wider mb-1">Question Prompt</label>
                          <input 
                            type="text" 
                            value={editQText} 
                            onChange={(e) => setEditQText(e.target.value)}
                            className="w-full font-serif font-bold text-[#2C1A12] text-base p-2.5 border border-[#EDE4D8] rounded-xl focus:outline-none focus:border-[#C26D43] bg-[#FAF7F2]" 
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#8A7D73] uppercase tracking-wider mb-1">Answer / Model Solution</label>
                          <textarea 
                            value={editQAns} 
                            onChange={(e) => setEditQAns(e.target.value)}
                            rows={3}
                            className="w-full text-sm text-[#4A3B32] p-2.5 border border-[#EDE4D8] rounded-xl focus:outline-none focus:border-[#C26D43] bg-[#FAF7F2]"
                          />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                          <button onClick={() => setEditingQuestion(null)} className="px-3.5 py-1.5 text-xs text-[#8A7D73] hover:bg-[#FAF7F2] rounded-xl font-semibold transition-colors cursor-pointer">Cancel</button>
                          <button onClick={() => handleSaveQuestion(idx)} className="px-4 py-1.5 bg-[#684736] text-white hover:bg-[#58392B] rounded-xl font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"><Save className="w-3.5 h-3.5" /> Save Question</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between items-start gap-3 mb-2">
                          <h4 className="font-serif font-bold text-[#2C1A12] text-base">
                            <span className="text-[#C26D43] mr-1.5">Q{idx + 1}.</span> {q.question}
                          </h4>
                          <div className="flex items-center gap-1 shrink-0">
                            <button onClick={() => handleEditQuestionStart(idx)} title="Edit Question" className="p-1.5 text-[#8A7D73] hover:text-[#C26D43] hover:bg-[#F5EFE6] rounded-lg transition-all cursor-pointer"><Edit2 className="w-4 h-4" /></button>
                            <button onClick={() => handleDeleteQuestion(idx)} title="Delete Question" className="p-1.5 text-[#8A7D73] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                          </div>
                        </div>
                        <p className="text-sm text-[#4A3B32] leading-relaxed pl-3 sm:pl-6 border-l-2 border-[#EDE4D8]">{q.answer}</p>
                      </>
                    )}
                  </div>
                ))}
                
                {showAddQuestion && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="bg-[#FAF7F2] border border-[#EDE4D8] rounded-2xl p-5 shadow-sm space-y-3">
                    <h4 className="font-serif font-bold text-[#2C1A12] text-sm">Add New Important Question</h4>
                    <input 
                      type="text" 
                      placeholder="Enter question prompt..." 
                      value={newQText}
                      onChange={(e) => setNewQText(e.target.value)}
                      className="w-full font-bold text-[#2C1A12] text-sm p-3 border border-[#EDE4D8] rounded-xl focus:outline-none focus:border-[#C26D43] bg-white" 
                    />
                    <textarea 
                      placeholder="Enter comprehensive answer or rubric..." 
                      value={newQAns}
                      onChange={(e) => setNewQAns(e.target.value)}
                      rows={3}
                      className="w-full text-xs text-[#4A3B32] p-3 border border-[#EDE4D8] rounded-xl focus:outline-none focus:border-[#C26D43] bg-white"
                    />
                    <div className="flex justify-end gap-2 pt-2">
                      <button onClick={() => setShowAddQuestion(false)} className="px-3.5 py-1.5 text-xs text-[#8A7D73] hover:bg-[#EDE4D8] rounded-xl font-semibold transition-colors cursor-pointer">Cancel</button>
                      <button onClick={handleAddQuestion} className="px-4 py-1.5 bg-[#684736] text-white hover:bg-[#58392B] rounded-xl font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"><Plus className="w-3.5 h-3.5" /> Save Question</button>
                    </div>
                  </motion.div>
                )}
              </motion.div>
            )}

            {activeTab === 'quiz-flashcards' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-10">
                {/* ── Flashcards ── */}
                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h3 className="font-serif text-lg font-bold text-[#2C1A12] flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-[#C26D43]" /> Study Flashcards
                      </h3>
                      <p className="text-xs text-[#8A7D73]">Interactive spaced repetition cards for rapid recall.</p>
                    </div>
                    {!showAddFlashcard && (
                      <button
                        onClick={() => setShowAddFlashcard(true)}
                        className="self-start sm:self-auto px-3.5 py-2 bg-[#684736] hover:bg-[#58392B] text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Flashcard
                      </button>
                    )}
                  </div>

                  {showAddFlashcard && (
                    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-6 p-5 bg-[#FAF7F2] border border-[#EDE4D8] rounded-2xl shadow-sm space-y-3">
                      <h4 className="font-serif font-bold text-sm text-[#2C1A12]">Create New Flashcard</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-[#8A7D73] uppercase mb-1">Front (Concept / Term)</label>
                          <input
                            type="text"
                            placeholder="e.g. Heuristic Search"
                            value={newFlashFront}
                            onChange={(e) => setNewFlashFront(e.target.value)}
                            className="w-full p-2.5 bg-white border border-[#EDE4D8] rounded-xl text-sm font-semibold text-[#2C1A12] focus:outline-none focus:border-[#C26D43]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#8A7D73] uppercase mb-1">Back (Explanation / Definition)</label>
                          <textarea
                            placeholder="e.g. An AI search algorithm using domain-specific estimates..."
                            value={newFlashBack}
                            onChange={(e) => setNewFlashBack(e.target.value)}
                            rows={2}
                            className="w-full p-2.5 bg-white border border-[#EDE4D8] rounded-xl text-xs text-[#4A3B32] focus:outline-none focus:border-[#C26D43]"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                        <button onClick={() => setShowAddFlashcard(false)} className="px-3.5 py-1.5 text-xs text-[#8A7D73] hover:bg-[#EDE4D8] rounded-xl font-semibold cursor-pointer">Cancel</button>
                        <button onClick={handleAddFlashcard} className="px-4 py-1.5 bg-[#684736] text-white hover:bg-[#58392B] rounded-xl font-bold text-xs cursor-pointer shadow-xs flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Save Flashcard</button>
                      </div>
                    </motion.div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {(currentDraftNote.flashcards || []).map((fc, idx) => (
                      <div key={idx} className="relative min-h-[210px] sm:aspect-video sm:min-h-[170px]">
                        {editingFlashcard === idx ? (
                          <div className="absolute inset-0 bg-white border-2 border-[#C26D43] rounded-2xl p-4 flex flex-col gap-2.5 shadow-sm z-10">
                            <input 
                              type="text" 
                              value={editFlashFront} 
                              onChange={(e) => setEditFlashFront(e.target.value)}
                              className="w-full font-bold text-[#2C1A12] p-2 border border-[#EDE4D8] rounded-lg focus:outline-none focus:border-[#C26D43] text-sm" 
                              placeholder="Front (Term)" 
                            />
                            <textarea 
                              value={editFlashBack} 
                              onChange={(e) => setEditFlashBack(e.target.value)}
                              className="w-full text-[#4A3B32] p-2 border border-[#EDE4D8] rounded-lg flex-1 resize-none focus:outline-none focus:border-[#C26D43] text-xs" 
                              placeholder="Back (Definition)"
                            />
                            <div className="flex justify-end gap-2 mt-auto">
                              <button onClick={() => setEditingFlashcard(null)} className="px-3 py-1 text-[#8A7D73] hover:bg-[#FAF7F2] rounded-lg font-semibold text-xs cursor-pointer">Cancel</button>
                              <button onClick={() => handleSaveFlashcard(idx)} className="px-3 py-1 bg-[#684736] text-white hover:bg-[#58392B] rounded-lg font-bold text-xs cursor-pointer flex items-center gap-1"><Save className="w-3 h-3" /> Save</button>
                            </div>
                          </div>
                        ) : (
                          <div 
                            onClick={() => toggleCard(idx)}
                            className="w-full h-full cursor-pointer perspective-1000"
                          >
                            <motion.div 
                              className="w-full h-full absolute inset-0 preserve-3d transition-all duration-500"
                              animate={{ rotateY: flippedCards[idx] ? 180 : 0 }}
                            >
                              {/* Front */}
                              <div className="absolute inset-0 backface-hidden bg-gradient-to-br from-white to-[#F5EFE6] border border-[#EDE4D8] rounded-2xl p-4 sm:p-5 pt-10 flex flex-col justify-center items-center text-center shadow-xs hover:border-[#C26D43]/40 transition-all overflow-y-auto">
                                <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); handleEditFlashcardStart(idx); }} 
                                    title="Edit Flashcard"
                                    className="p-1.5 text-[#8A7D73] hover:text-[#C26D43] hover:bg-white rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); handleDeleteFlashcard(idx); }} 
                                    title="Delete Flashcard"
                                    className="p-1.5 text-[#8A7D73] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <span className="text-[10px] font-bold text-[#C26D43] mb-2 uppercase tracking-wider">Front &bull; Click to flip</span>
                                <h4 className="font-serif font-bold text-[#2C1A12] text-base md:text-lg">{fc.front}</h4>
                              </div>
                              {/* Back */}
                              <div 
                                className="absolute inset-0 backface-hidden bg-[#2C1A12] border border-[#3E261B] rounded-2xl p-4 sm:p-5 pt-10 flex flex-col justify-center items-center text-center shadow-md overflow-y-auto" 
                                style={{ transform: 'rotateY(180deg)' }}
                              >
                                <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); handleEditFlashcardStart(idx); }} 
                                    title="Edit Flashcard"
                                    className="p-1.5 text-[#8A7D73] hover:text-white hover:bg-[#3E261B] rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); handleDeleteFlashcard(idx); }} 
                                    title="Delete Flashcard"
                                    className="p-1.5 text-[#8A7D73] hover:text-rose-400 hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <span className="text-[10px] font-bold text-[#C26D43] mb-2 uppercase tracking-wider">Back Definition</span>
                                <p className="font-medium text-[#FAF7F2] text-xs md:text-sm leading-relaxed">{fc.back}</p>
                              </div>
                            </motion.div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                
                {/* ── Practice Quiz ── */}
                <div className="pt-6 border-t border-[#EDE4D8]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h3 className="font-serif text-lg font-bold text-[#2C1A12] flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-[#C26D43]" /> Practice Quiz (MCQs)
                      </h3>
                      <p className="text-xs text-[#8A7D73]">Multiple-choice assessment questions for student self-testing.</p>
                    </div>
                    {!showAddQuiz && (
                      <button
                        onClick={() => setShowAddQuiz(true)}
                        className="self-start sm:self-auto px-3.5 py-2 bg-[#684736] hover:bg-[#58392B] text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Quiz Question
                      </button>
                    )}
                  </div>

                  {showAddQuiz && (
                    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-6 p-5 bg-[#FAF7F2] border border-[#EDE4D8] rounded-2xl shadow-sm space-y-3">
                      <h4 className="font-serif font-bold text-sm text-[#2C1A12]">Create New Quiz Question</h4>
                      <div>
                        <label className="block text-[11px] font-bold text-[#8A7D73] uppercase mb-1">Question Prompt</label>
                        <input
                          type="text"
                          placeholder="e.g. Which algorithm guarantees an optimal solution in tree search?"
                          value={newQuizQuestion}
                          onChange={(e) => setNewQuizQuestion(e.target.value)}
                          className="w-full p-2.5 bg-white border border-[#EDE4D8] rounded-xl text-sm font-semibold text-[#2C1A12] focus:outline-none focus:border-[#C26D43]"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="block text-[11px] font-bold text-[#8A7D73] uppercase">Options & Select Correct Answer</label>
                        {newQuizOptions.map((opt, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="new-quiz-correct-choice"
                              checked={newQuizAnswer === opt && opt !== ''}
                              onChange={() => setNewQuizAnswer(opt)}
                              className="w-4 h-4 accent-[#C26D43] cursor-pointer"
                              title="Mark as correct answer"
                            />
                            <input
                              type="text"
                              placeholder={`Option ${String.fromCharCode(65 + oIdx)}...`}
                              value={opt}
                              onChange={(e) => {
                                const updated = [...newQuizOptions];
                                updated[oIdx] = e.target.value;
                                setNewQuizOptions(updated);
                                if (newQuizAnswer === opt) {
                                  setNewQuizAnswer(e.target.value);
                                }
                              }}
                              className="flex-1 p-2 bg-white border border-[#EDE4D8] rounded-xl text-xs text-[#2C1A12] focus:outline-none focus:border-[#C26D43]"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex justify-end gap-2 pt-2">
                        <button onClick={() => setShowAddQuiz(false)} className="px-3.5 py-1.5 text-xs text-[#8A7D73] hover:bg-[#EDE4D8] rounded-xl font-semibold cursor-pointer">Cancel</button>
                        <button onClick={handleAddQuiz} className="px-4 py-1.5 bg-[#684736] text-white hover:bg-[#58392B] rounded-xl font-bold text-xs cursor-pointer shadow-xs flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Save Question</button>
                      </div>
                    </motion.div>
                  )}

                  <div className="space-y-4">
                    {(currentDraftNote.quiz || []).map((qz, idx) => (
                      <div key={idx} className={`bg-white border ${editingQuiz === idx ? 'border-[#C26D43] ring-2 ring-[#C26D43]/20' : 'border-[#EDE4D8]'} rounded-2xl p-5 shadow-xs transition-all`}>
                        {editingQuiz === idx ? (
                          <div className="space-y-3">
                            <div>
                              <label className="block text-[11px] font-bold text-[#8A7D73] uppercase mb-1">Question Prompt</label>
                              <input 
                                type="text" 
                                value={editQuizQuestion} 
                                onChange={(e) => setEditQuizQuestion(e.target.value)}
                                className="w-full font-serif font-bold text-[#2C1A12] text-base p-2.5 border border-[#EDE4D8] rounded-xl focus:outline-none focus:border-[#C26D43] bg-[#FAF7F2]" 
                              />
                            </div>
                            <div className="space-y-2">
                              <label className="block text-[11px] font-bold text-[#8A7D73] uppercase">Options & Radio Correct Answer</label>
                              {editQuizOptions.map((opt, oIdx) => (
                                <div key={oIdx} className="flex items-center gap-2">
                                  <input 
                                    type="radio" 
                                    name={`correct-answer-${idx}`} 
                                    checked={editQuizAnswer === opt}
                                    onChange={() => setEditQuizAnswer(opt)}
                                    className="w-4 h-4 accent-[#C26D43] cursor-pointer" 
                                  />
                                  <input 
                                    type="text" 
                                    value={opt} 
                                    onChange={(e) => {
                                      const newOpts = [...editQuizOptions];
                                      newOpts[oIdx] = e.target.value;
                                      setEditQuizOptions(newOpts);
                                      if (editQuizAnswer === opt) {
                                        setEditQuizAnswer(e.target.value);
                                      }
                                    }}
                                    className="flex-1 p-2 bg-[#FAF7F2] border border-[#EDE4D8] rounded-xl focus:outline-none focus:border-[#C26D43] text-xs text-[#2C1A12]" 
                                  />
                                </div>
                              ))}
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                              <button onClick={() => setEditingQuiz(null)} className="px-3.5 py-1.5 text-xs text-[#8A7D73] hover:bg-[#FAF7F2] rounded-xl font-semibold cursor-pointer">Cancel</button>
                              <button onClick={() => handleSaveQuiz(idx)} className="px-4 py-1.5 bg-[#684736] text-white hover:bg-[#58392B] rounded-xl font-bold text-xs cursor-pointer flex items-center gap-1.5 shadow-xs"><Save className="w-3.5 h-3.5" /> Save</button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex justify-between items-start gap-3 mb-3">
                              <h4 className="font-serif font-bold text-[#2C1A12] text-base">
                                <span className="text-[#C26D43] mr-1.5">{idx + 1}.</span> {qz.question}
                              </h4>
                              <div className="flex items-center gap-1 shrink-0">
                                <button 
                                  onClick={() => handleEditQuizStart(idx)} 
                                  title="Edit Quiz Question"
                                  className="p-1.5 text-[#8A7D73] hover:text-[#C26D43] hover:bg-[#F5EFE6] rounded-lg transition-colors cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button 
                                  onClick={() => handleDeleteQuiz(idx)} 
                                  title="Delete Quiz Question"
                                  className="p-1.5 text-[#8A7D73] hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {qz.options.map((opt, oIdx) => {
                                const isCorrect = opt === qz.answer;
                                return (
                                  <div 
                                    key={oIdx} 
                                    className={`p-3 border rounded-xl flex justify-between items-center transition-colors text-xs ${isCorrect ? 'border-emerald-500 bg-emerald-50/70 text-emerald-900 font-bold' : 'border-[#EDE4D8] bg-[#FAF7F2] text-[#4A3B32]'}`}
                                  >
                                    <span>{opt}</span>
                                    {isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                                  </div>
                                );
                              })}
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

          </div>

          {/* Floating Actions */}
          <div className="absolute bottom-0 inset-x-0 p-3 sm:p-4 md:p-6 bg-white/95 backdrop-blur-xl border-t border-[#EDE4D8] flex items-center justify-end z-10 shadow-lg">
            <div className="pointer-events-auto grid grid-cols-2 sm:flex items-center gap-2 sm:gap-3 md:gap-4 w-full sm:w-auto">
              <button 
                onClick={onBack} 
                disabled={isRegenerating}
                className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 sm:py-3 bg-white border border-[#EDE4D8] text-[#6D6056] rounded-xl font-bold hover:bg-[#FAF7F2] hover:text-[#2C1A12] shadow-xs transition-all text-xs sm:text-sm disabled:opacity-50 cursor-pointer"
              >
                <X className="w-4 h-4" /> <span className="hidden sm:inline">Back to Upload</span>
                <span className="sm:hidden">Back</span>
              </button>
              
              <button 
                onClick={handleRegenerateClick} 
                disabled={isRegenerating}
                className="flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 sm:py-3 bg-white border border-[#EDE4D8] text-[#6D6056] rounded-xl font-bold hover:bg-[#FAF7F2] hover:text-[#2C1A12] shadow-xs transition-all text-xs sm:text-sm disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 text-[#C26D43] ${isRegenerating ? 'animate-spin' : ''}`} /> 
                <span>{isRegenerating ? 'Regenerating...' : 'Regenerate'}</span>
              </button>
              
              <button 
                onClick={handlePublishClick}
                disabled={isRegenerating}
                className="col-span-2 sm:col-span-1 flex items-center justify-center gap-2 bg-[#684736] hover:bg-[#58392B] text-white px-5 sm:px-6 md:px-8 py-3 rounded-xl font-bold shadow-md hover:shadow-lg transition-all active:scale-95 text-sm md:text-base disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-5 h-5 text-[#F6C2A7]" />
                Publish &amp; Distribute
              </button>
            </div>
          </div>

        </section>

      </main>
    </motion.div>
  );
}
