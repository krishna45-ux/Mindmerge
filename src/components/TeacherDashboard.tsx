import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Bell, Home, Folder, Settings, FileText, UploadCloud, FileType2, 
  Menu, X, Sparkles, Upload, CheckCircle2, LogOut, Star, Coins, 
  Bot, ChevronDown, TrendingUp, Award, BookOpen, Plus, Trash2, 
  Download, Check, Users 
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { useFocusTrap } from '../lib/useFocusTrap';
import { trackEvent } from '../lib/analytics';
import { extractTextFromPdf } from '../utils/pdfExtractor';
import SubjectSelector, { CUSTOM_SUBJECT_OPTION } from './SubjectSelector';

export interface TeacherClass {
  id: string;
  code: string;
  name: string;
  subjectId: string;
  semester: string;
  studentCount: number;
}

export interface TeacherResource {
  id: string;
  title: string;
  category: 'syllabus' | 'slides' | 'notes' | 'exam';
  subjectId: string;
  fileName: string;
  size: string;
  dateAdded: string;
}

const DEFAULT_CLASSES: TeacherClass[] = [
  {
    id: 'cls-1',
    code: 'CS 401',
    name: 'Artificial Intelligence Systems',
    subjectId: 'cs-ai',
    semester: 'Fall Semester 2026',
    studentCount: 45,
  },
  {
    id: 'cls-2',
    code: 'CS 405',
    name: 'Machine Learning & Deep Neural Networks',
    subjectId: 'cs-ml',
    semester: 'Fall Semester 2026',
    studentCount: 38,
  },
  {
    id: 'cls-3',
    code: 'CS 202',
    name: 'Data Structures & Algorithms',
    subjectId: 'cs-ds',
    semester: 'Spring Semester 2026',
    studentCount: 52,
  },
];

const DEFAULT_RESOURCES: TeacherResource[] = [
  {
    id: 'res-1',
    title: 'Neural Networks Syllabus & Grading Rubric',
    category: 'syllabus',
    subjectId: 'cs-ai',
    fileName: 'Neural_Networks_Syllabus.pdf',
    size: '2.4 MB',
    dateAdded: '2 days ago',
  },
  {
    id: 'res-2',
    title: 'Week 1: Introduction to Perceptrons & Backpropagation Slides',
    category: 'slides',
    subjectId: 'cs-ai',
    fileName: 'Week_1_Intro_Slides.pptx',
    size: '5.1 MB',
    dateAdded: '1 week ago',
  },
  {
    id: 'res-3',
    title: 'Supervised Learning Comprehensive Exam Review Pack',
    category: 'exam',
    subjectId: 'cs-ml',
    fileName: 'Supervised_Learning_Exam_Guide.pdf',
    size: '3.2 MB',
    dateAdded: '2 weeks ago',
  },
];

interface TeacherDashboardProps {
  onGenerate: () => void;
  onPublishDirectly?: () => void;
  onLogout?: () => void;
}

export default function TeacherDashboard({ onGenerate, onPublishDirectly, onLogout }: TeacherDashboardProps) {
  const { subjects, notes, teacher, profile, updateUserProfile, addNote, addCustomSubject, generatePdfStudyBundle, generateMasterNote, setCurrentDraftNote } = useAppContext();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [dashboardTab, setDashboardTab] = useState('ai-generation');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Master Note generation state
  const [selectedSubject, setSelectedSubject] = useState(subjects[0]?.id ?? '');
  const [isGenerating, setIsGenerating] = useState(false);

  // Raw upload state
  const [rawTitle, setRawTitle] = useState('');
  const [rawSubject, setRawSubject] = useState(subjects[0]?.id ?? '');
  const [customSubjectName, setCustomSubjectName] = useState('');
  const [customSubjectIcon, setCustomSubjectIcon] = useState('📚');
  const [rawKeywords, setRawKeywords] = useState('');

  // AI Rating Modal
  const [aiRatingModal, setAiRatingModal] = useState<{ open: boolean; rating: number; coins: number }>({ open: false, rating: 0, coins: 0 });

  // Class management state
  const [classes, setClasses] = useState<TeacherClass[]>(() => {
    try {
      const saved = localStorage.getItem('mindmerge_teacher_classes');
      return saved ? JSON.parse(saved) : DEFAULT_CLASSES;
    } catch {
      return DEFAULT_CLASSES;
    }
  });
  const [showCreateClassModal, setShowCreateClassModal] = useState(false);
  const [newClassCode, setNewClassCode] = useState('');
  const [newClassName, setNewClassName] = useState('');
  const [newClassSubject, setNewClassSubject] = useState(subjects[0]?.id ?? '');
  const [newClassSemester, setNewClassSemester] = useState('Fall Semester 2026');
  const [newClassStudents, setNewClassStudents] = useState('35');

  useEffect(() => {
    try {
      localStorage.setItem('mindmerge_teacher_classes', JSON.stringify(classes));
    } catch {}
  }, [classes]);

  // Resource library state
  const [resources, setResources] = useState<TeacherResource[]>(() => {
    try {
      const saved = localStorage.getItem('mindmerge_teacher_resources');
      return saved ? JSON.parse(saved) : DEFAULT_RESOURCES;
    } catch {
      return DEFAULT_RESOURCES;
    }
  });
  const [showUploadResourceModal, setShowUploadResourceModal] = useState(false);
  const [newResourceTitle, setNewResourceTitle] = useState('');
  const [newResourceCategory, setNewResourceCategory] = useState<'syllabus' | 'slides' | 'notes' | 'exam'>('syllabus');
  const [newResourceSubject, setNewResourceSubject] = useState(subjects[0]?.id ?? '');
  const [newResourceFileName, setNewResourceFileName] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem('mindmerge_teacher_resources', JSON.stringify(resources));
    } catch {}
  }, [resources]);

  // Settings form state
  const [settingName, setSettingName] = useState(profile?.name || teacher.name);
  const [settingEmail, setSettingEmail] = useState(profile?.email || 'anjali.sharma@university.edu');
  const [settingAvatar, setSettingAvatar] = useState(profile?.avatar || teacher.avatar);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  useEffect(() => {
    if (profile) {
      setSettingName(profile.name || teacher.name);
      setSettingEmail(profile.email || 'anjali.sharma@university.edu');
      setSettingAvatar(profile.avatar || teacher.avatar);
    }
  }, [profile, teacher]);

  const AVAILABLE_AVATARS = [
    { label: 'Dr. Anjali', path: '/avatars/anjali.svg' },
    { label: 'Prof. Meera', path: '/avatars/meera.svg' },
    { label: 'Prof. Raghav', path: '/avatars/raghav.svg' },
    { label: 'Dr. Sunita', path: '/avatars/sunita.svg' },
    { label: 'Arjun', path: '/avatars/arjun.svg' },
  ];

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

      if (!rawTitle.trim()) {
        const nameWithoutExt = file.name.replace(/\.[^/.]+$/, "");
        setRawTitle(nameWithoutExt);
      }

      if (text.trim()) {
        showToast('PDF ready! Click Upload to generate note, quiz & flashcards.');
      } else {
        showToast('No selectable text found in PDF. Upload a text-based PDF.');
      }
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

  const aiRatingRef = useRef<HTMLDivElement>(null);
  useFocusTrap(aiRatingModal.open, aiRatingRef);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // ─── Handlers ─────────────────────────────────────────────────
  const handleRawUpload = async () => {
    if (!rawTitle.trim()) {
      showToast('Please enter a note title');
      return;
    }
    if (!selectedFile) {
      showToast('Please attach a PDF file to generate study materials');
      return;
    }
    if (!extractedPdfText.trim()) {
      showToast('No readable text could be extracted from this PDF');
      return;
    }

    if (rawSubject === CUSTOM_SUBJECT_OPTION && !customSubjectName.trim()) {
      showToast('Please enter a custom subject name or select an existing subject');
      return;
    }

    setIsAnalyzing(true);
    showToast('AI is generating your note, quiz & flashcards...');

    try {
      let targetSubjectId = rawSubject;
      if (rawSubject === CUSTOM_SUBJECT_OPTION) {
        const createdSubject = await addCustomSubject(customSubjectName, customSubjectIcon);
        targetSubjectId = createdSubject.id;
        setRawSubject(createdSubject.id);
        setCustomSubjectName('');
      }

      const bundle = await generatePdfStudyBundle({
        title: rawTitle.trim(),
        subjectId: targetSubjectId,
        extractedText: extractedPdfText,
        fileName: selectedFile.name,
      });

      const manualKeywords = rawKeywords
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      const mergedKeywords = Array.from(new Set([...manualKeywords, ...bundle.keywords]));

      const coinsEarned = Math.max(5, Math.min(50, Math.round(bundle.aiRating * 10)));

      const uploadResult = await addNote({
        title: rawTitle.trim(),
        content: bundle.studyNote,
        subjectId: targetSubjectId,
        authorName: teacher.name,
        authorRole: 'teacher',
        authorAvatar: teacher.avatar,
        type: 'raw',
        aiRating: bundle.aiRating,
        studentRatings: [],
        keywords: mergedKeywords,
        pdfName: selectedFile.name,
        pdfFile: selectedFile,
        importantQuestions: bundle.importantQuestions,
        quiz: bundle.quiz,
        flashcards: bundle.flashcards,
      });

      setCurrentDraftNote(uploadResult.note);
      trackEvent('teacher_upload_note', {
        subjectId: targetSubjectId,
        aiRating: bundle.aiRating,
        coinsEarned,
        quizCount: bundle.quiz.length,
        flashcardCount: bundle.flashcards.length,
      });
      setAiRatingModal({ open: true, rating: bundle.aiRating, coins: coinsEarned });
      setRawTitle('');
      setRawKeywords('');
      setSelectedFile(null);
      setExtractedPdfText('');
    } catch (err: any) {
      console.error('Upload & AI generation failed:', err);
      showToast(err?.message || 'Failed to upload PDF and generate study materials.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGenerateMaster = async () => {
    setIsGenerating(true);
    trackEvent('teacher_generate_master_note_start', { subjectId: selectedSubject });
    try {
      await generateMasterNote(selectedSubject);
      trackEvent('teacher_generate_master_note_success', { subjectId: selectedSubject });
      showToast('Master Note & study materials generated successfully!');
      onGenerate();
    } catch (err) {
      console.error(err);
      showToast('Failed to generate master note. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCreateClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim() || !newClassCode.trim()) {
      showToast('Please provide both class code and class name');
      return;
    }
    const newClass: TeacherClass = {
      id: `cls-${Date.now()}`,
      code: newClassCode.trim().toUpperCase(),
      name: newClassName.trim(),
      subjectId: newClassSubject,
      semester: newClassSemester.trim() || 'Fall Semester 2026',
      studentCount: parseInt(newClassStudents, 10) || 30,
    };
    setClasses((prev) => [newClass, ...prev]);
    setShowCreateClassModal(false);
    setNewClassCode('');
    setNewClassName('');
    showToast(`Class "${newClass.code}" created successfully!`);
  };

  const handleDeleteClass = (id: string, name: string) => {
    setClasses((prev) => prev.filter((c) => c.id !== id));
    showToast(`Class "${name}" removed.`);
  };

  const handleCreateResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newResourceTitle.trim()) {
      showToast('Please enter a resource title');
      return;
    }
    const fileBase = newResourceFileName.trim() || `${newResourceTitle.replace(/\s+/g, '_')}.pdf`;
    const newRes: TeacherResource = {
      id: `res-${Date.now()}`,
      title: newResourceTitle.trim(),
      category: newResourceCategory,
      subjectId: newResourceSubject,
      fileName: fileBase,
      size: `${(Math.random() * 3 + 1.2).toFixed(1)} MB`,
      dateAdded: 'Just now',
    };
    setResources((prev) => [newRes, ...prev]);
    setShowUploadResourceModal(false);
    setNewResourceTitle('');
    setNewResourceFileName('');
    showToast('Resource added to library!');
  };

  const handleDeleteResource = (id: string, title: string) => {
    setResources((prev) => prev.filter((r) => r.id !== id));
    showToast(`Resource "${title}" removed.`);
  };

  const handleDownloadResource = (res: TeacherResource) => {
    const element = document.createElement("a");
    const file = new Blob([`MindMerge Educational Resource: ${res.title}\nCategory: ${res.category}\nSubject: ${res.subjectId}\nDate: ${new Date().toLocaleDateString()}`], {type: 'text/plain'});
    element.href = URL.createObjectURL(file);
    element.download = res.fileName;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    showToast(`Downloading "${res.fileName}"...`);
  };

  const handleSaveSettings = async () => {
    setIsSavingSettings(true);
    try {
      await updateUserProfile({
        name: settingName.trim() || teacher.name,
        email: settingEmail.trim(),
        avatar: settingAvatar,
      });
      showToast('Profile and settings updated successfully!');
    } catch (err) {
      console.error(err);
      showToast('Failed to save settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  // Count notes per subject for context
  const subjectNotesCount = (subjectId: string) =>
    notes.filter((n) => n.subjectId === subjectId && n.type === 'raw').length;

  // Stats
  const myNotes = notes.filter((n) => (profile?.id ? n.authorId === profile.id : n.authorName === teacher.name));
  const avgRating = myNotes.length > 0 ? myNotes.reduce((acc, n) => acc + n.aiRating, 0) / myNotes.length : 0;
  const totalRatings = myNotes.reduce((acc, n) => acc + n.studentRatings.length, 0);

  // ─── Render helpers ───────────────────────────────────────────
  const renderStars = (rating: number) => {
    const full = Math.floor(rating);
    const half = rating % 1 >= 0.5;
    return (
      <div className="flex items-center gap-0.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star
            key={i}
            className={`w-4 h-4 ${i < full ? 'text-amber-400 fill-amber-400' : i === full && half ? 'text-amber-400 fill-amber-400/50' : 'text-slate-200'}`}
          />
        ))}
        <span className="ml-1.5 text-sm font-bold text-slate-700">{rating.toFixed(1)}</span>
      </div>
    );
  };

  const navItems = [
    { key: 'dashboard', label: 'Dashboard', icon: Home },
    { key: 'classes', label: 'Classes', icon: BookOpen },
    { key: 'resources', label: 'Resources', icon: Folder },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex h-dvh font-sans text-[#2C1A12] bg-[#FAF7F2] relative overflow-hidden"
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
            className="fixed bottom-5 left-1/2 z-[60] w-max max-w-[calc(100vw-2rem)] bg-[#684736] text-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-2xl sm:rounded-full shadow-xl font-medium text-xs sm:text-sm flex items-center gap-2 border border-[#8A614A]"
          >
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-[#F6C2A7] shrink-0" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI Rating Modal */}
      <AnimatePresence>
        {aiRatingModal.open && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center px-3 sm:px-4 py-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAiRatingModal({ ...aiRatingModal, open: false })}
              className="absolute inset-0 bg-[#2C1A12]/40 backdrop-blur-sm"
            />
            <motion.div
              ref={aiRatingRef}
              initial={{ opacity: 0, scale: 0.9, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 30 }}
              className="relative bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#EDE4D8] p-5 sm:p-8 md:p-10 max-w-md w-full max-h-[90dvh] overflow-y-auto text-center"
            >
              <div className="relative z-10">
                <div className="w-16 h-16 mx-auto mb-5 bg-[#F5EFE6] border border-[#E5DACB] rounded-2xl flex items-center justify-center shadow-md">
                  <Bot className="w-8 h-8 text-[#C26D43]" />
                </div>
                <h3 className="font-serif text-2xl font-bold text-[#2C1A12] mb-2">AI Quality Analysis</h3>
                <p className="text-[#6D6056] text-sm mb-6">Our AI has analysed your notes and assigned a quality score.</p>

                <div className="bg-[#FAF7F2] rounded-2xl p-6 mb-6 border border-[#EDE4D8]">
                  <p className="text-xs uppercase tracking-[0.2em] text-[#8A7D73] font-bold mb-3">AI Rating</p>
                  <div className="flex items-center justify-center gap-1 mb-4">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-7 h-7 transition-all duration-300 ${i < Math.round(aiRatingModal.rating) ? 'text-[#C26D43] fill-[#C26D43] scale-105' : 'text-[#EDE4D8]'}`}
                        style={{ transitionDelay: `${i * 100}ms` }}
                      />
                    ))}
                  </div>
                  <p className="text-3xl font-black text-[#2C1A12]">{aiRatingModal.rating.toFixed(1)} <span className="text-base font-medium text-[#8A7D73]">/ 5.0</span></p>
                </div>

                <div className="flex items-center justify-center gap-2 bg-[#F5EFE6] border border-[#E5DACB] rounded-xl px-5 py-3 mb-6">
                  <Coins className="w-5 h-5 text-[#C26D43]" />
                  <span className="font-bold text-[#2C1A12] text-sm">+{aiRatingModal.coins} Coins Earned!</span>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    onClick={() => {
                      setAiRatingModal({ ...aiRatingModal, open: false });
                      onGenerate();
                    }}
                    className="flex-1 bg-[#C26D43] hover:bg-[#A85832] text-white py-3.5 px-4 rounded-xl font-bold transition-colors shadow-md cursor-pointer text-sm"
                  >
                    View Note, Quiz &amp; Flashcards
                  </button>
                  <button
                    onClick={() => setAiRatingModal({ ...aiRatingModal, open: false })}
                    className="flex-1 bg-[#684736] hover:bg-[#58392B] text-white py-3.5 px-4 rounded-xl font-bold transition-colors shadow-md cursor-pointer text-sm"
                  >
                    Stay on Dashboard
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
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

      {/* ─── Sidebar ──────────────────────────────────────────── */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-white border-r border-[#EDE4D8] flex flex-col transform transition-transform duration-300 ease-in-out ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'} shadow-xl md:shadow-none`}
      >
        <div className="p-6 flex items-center justify-between">
          <h1 className="font-serif text-2xl font-bold tracking-tight flex items-center gap-2 text-[#2C1A12]">
            <span>MindMerge</span> <span className="text-[#8A7D73] font-sans font-medium text-xs uppercase px-2 py-0.5 rounded-md bg-[#F5EFE6]">Teacher</span>
          </h1>
          <button className="md:hidden text-[#8A7D73] hover:text-[#2C1A12]" onClick={() => setIsMobileMenuOpen(false)}>
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Profile Card */}
        <div className="mx-4 mb-3 bg-gradient-to-br from-[#684736] to-[#58392B] border border-[#8A614A] rounded-2xl p-4 text-white shadow-md relative overflow-hidden">
          <div className="flex items-center gap-3 relative z-10">
            <div className="relative">
              <img src={teacher.avatar} alt="Profile" className="w-11 h-11 rounded-full ring-2 ring-white/20 shadow-md object-cover" referrerPolicy="no-referrer" />
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-[#58392B]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{teacher.name}</p>
              <p className="text-xs text-[#F5EDE4] font-medium">Faculty Member</p>
            </div>
          </div>
        </div>

        {/* Coins Card */}
        <div className="mx-4 mb-4 bg-[#F5EFE6] border border-[#E5DACB] rounded-2xl p-4 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white border border-[#EDE4D8] rounded-xl flex items-center justify-center shadow-sm">
                <Coins className="w-5 h-5 text-[#C26D43]" />
              </div>
              <div>
                <p className="text-[10px] font-extrabold text-[#8A7D73] uppercase tracking-widest">Reward Balance</p>
                <p className="text-2xl font-black text-[#2C1A12] tracking-tight">{teacher.coins} <span className="text-xs font-semibold text-[#8A7D73]">coins</span></p>
              </div>
            </div>
          </div>
          <div className="mt-2.5 text-[11px] text-[#7A6E65] font-medium flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-[#C26D43] shrink-0" />
            <span>{teacher.uploadCount} notes uploaded · Earn on ratings</span>
          </div>
        </div>

        <nav className="flex-1 px-4 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => { setActiveTab(item.key); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-semibold transition-all duration-200 ${activeTab === item.key ? 'text-[#2C1A12] bg-[#F5EFE6] shadow-sm border border-[#E5DACB]' : 'text-[#6D6056] hover:bg-[#FAF7F2] hover:text-[#2C1A12]'}`}
            >
              <item.icon className={`w-5 h-5 ${activeTab === item.key ? 'text-[#C26D43]' : 'text-[#8A7D73]'}`} />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-[#EDE4D8]">
          <button onClick={onLogout} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-semibold transition-all duration-200 text-[#6D6056] hover:bg-rose-50 hover:text-rose-600">
            <LogOut className="w-5 h-5 text-[#8A7D73] group-hover:text-rose-500" /> Logout
          </button>
        </div>
      </aside>

      {/* ─── Main ──────────────────────────────────────────────── */}
      <main id="main-content" className="flex-1 flex flex-col overflow-hidden w-full bg-[#FAF7F2]">
        {/* Header */}
        <header className="h-16 bg-white/90 backdrop-blur-md border-b border-[#EDE4D8] flex items-center justify-between px-3 sm:px-4 md:px-8 shrink-0 gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button className="md:hidden text-[#8A7D73] hover:text-[#2C1A12] p-1.5 -ml-1 rounded-lg" onClick={() => setIsMobileMenuOpen(true)} aria-label="Open menu">
              <Menu className="w-6 h-6" />
            </button>
            <h2 className="font-serif text-base sm:text-lg font-bold text-[#2C1A12] truncate">Teacher Workspace</h2>
          </div>
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {/* Coins badge in header */}
            <div className="flex items-center gap-1.5 bg-[#F5EFE6] border border-[#E5DACB] text-[#2C1A12] px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold shadow-sm whitespace-nowrap">
              <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#C26D43]" /> {teacher.coins} <span className="hidden xs:inline sm:inline">COINS</span>
            </div>
            <button className="text-[#8A7D73] hover:text-[#2C1A12] relative p-1.5 sm:p-2 hover:bg-[#FAF7F2] rounded-full transition-colors">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#C26D43] rounded-full animate-pulse"></span>
            </button>
            <div className="flex items-center gap-2 sm:gap-3 border-l border-[#EDE4D8] pl-2 sm:pl-4">
              <span className="text-sm font-semibold text-[#2C1A12] hidden sm:block">{teacher.name}</span>
              <img src={teacher.avatar} alt="Profile" className="w-8 h-8 rounded-full ring-2 ring-[#EDE4D8] shadow-sm object-cover" referrerPolicy="no-referrer" />
            </div>
          </div>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-auto p-3 sm:p-4 md:p-8">
          {activeTab === 'dashboard' && (
            <div className="max-w-5xl mx-auto space-y-5 sm:space-y-6">
              {/* ── Stat Cards ──────────────────────────────── */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0 }}
                  className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EDE4D8] shadow-sm flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 bg-[#F5EFE6] rounded-2xl flex items-center justify-center text-[#2C1A12] border border-[#E5DACB] shrink-0">
                      <FileText className="w-5 h-5 sm:w-6 sm:h-6 text-[#C26D43]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#8A7D73] uppercase tracking-wider">Total Notes</p>
                      <p className="text-xl sm:text-2xl font-black text-[#2C1A12] tracking-tight">{myNotes.length}</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-1 bg-[#F5EFE6] text-[#2C1A12] rounded-lg border border-[#E5DACB] shrink-0">Sync Active</span>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EDE4D8] shadow-sm flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 bg-[#F5EFE6] rounded-2xl flex items-center justify-center text-[#2C1A12] border border-[#E5DACB] shrink-0">
                      <TrendingUp className="w-5 h-5 sm:w-6 sm:h-6 text-[#C26D43]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#8A7D73] uppercase tracking-wider">Avg AI Rating</p>
                      <p className="text-xl sm:text-2xl font-black text-[#2C1A12] tracking-tight">{avgRating.toFixed(1)} <span className="text-xs text-[#8A7D73] font-normal">/ 5.0</span></p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-1 bg-[#F5EFE6] text-[#2C1A12] rounded-lg border border-[#E5DACB] shrink-0">Quality Verified</span>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="bg-white rounded-2xl p-4 sm:p-5 border border-[#EDE4D8] shadow-sm flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 bg-[#F5EFE6] rounded-2xl flex items-center justify-center text-[#2C1A12] border border-[#E5DACB] shrink-0">
                      <Award className="w-5 h-5 sm:w-6 sm:h-6 text-[#C26D43]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#8A7D73] uppercase tracking-wider">Student Reviews</p>
                      <p className="text-xl sm:text-2xl font-black text-[#2C1A12] tracking-tight">{totalRatings}</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-1 bg-[#F5EFE6] text-[#2C1A12] rounded-lg border border-[#E5DACB] shrink-0">Community</span>
                </motion.div>
              </div>

              {/* ── Main Card ──────────────────────────────── */}
              <div className="bg-white rounded-2xl sm:rounded-3xl shadow-sm border border-[#EDE4D8] overflow-hidden">
                {/* Segmented Floating Tabs */}
                <div className="flex border-b border-[#EDE4D8] bg-[#FAF7F2] p-1.5 sm:p-2 gap-1.5 sm:gap-2 overflow-x-auto hide-scrollbar">
                  <button
                    onClick={() => setDashboardTab('ai-generation')}
                    className={`flex-1 min-w-fit whitespace-nowrap py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer ${dashboardTab === 'ai-generation' ? 'bg-white text-[#2C1A12] shadow-sm border border-[#EDE4D8]' : 'text-[#6D6056] hover:text-[#2C1A12] hover:bg-white/60'}`}
                  >
                    <Sparkles className="w-4 h-4 text-[#C26D43] shrink-0" /> AI Master Note
                  </button>
                  <button
                    onClick={() => setDashboardTab('raw-upload')}
                    className={`flex-1 min-w-fit whitespace-nowrap py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer ${dashboardTab === 'raw-upload' ? 'bg-white text-[#2C1A12] shadow-sm border border-[#EDE4D8]' : 'text-[#6D6056] hover:text-[#2C1A12] hover:bg-white/60'}`}
                  >
                    <Upload className="w-4 h-4 text-[#C26D43] shrink-0" /> Raw Notes Upload
                  </button>
                  <button
                    onClick={() => setDashboardTab('my-notes')}
                    className={`flex-1 min-w-fit whitespace-nowrap py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer ${dashboardTab === 'my-notes' ? 'bg-white text-[#2C1A12] shadow-sm border border-[#EDE4D8]' : 'text-[#6D6056] hover:text-[#2C1A12] hover:bg-white/60'}`}
                  >
                    <FileText className="w-4 h-4 text-[#C26D43] shrink-0" /> My Notes
                  </button>
                </div>

                <div className="p-4 sm:p-6 md:p-10">
                  {/* ─── AI Master Note Tab ──────────────── */}
                  {dashboardTab === 'ai-generation' && (
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 sm:space-y-8">
                      {/* Warm Banner */}
                      <div className="bg-gradient-to-br from-[#684736] via-[#75503D] to-[#5A3C2D] rounded-2xl sm:rounded-3xl p-5 sm:p-6 md:p-8 text-white relative overflow-hidden border border-[#8A614A] shadow-lg shadow-[#5A3C2D]/10">
                        <div className="absolute -right-8 -bottom-8 w-60 h-60 rounded-full bg-[#C26D43]/20 blur-3xl pointer-events-none" />
                        <div className="absolute left-1/4 -top-12 w-48 h-48 rounded-full bg-amber-400/10 blur-2xl pointer-events-none" />
                        
                        <div className="relative z-10">
                          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[#FAF7F2] text-xs font-semibold uppercase tracking-wider mb-3 backdrop-blur-sm">
                            <Sparkles className="w-3.5 h-3.5 text-[#F6C2A7]" /> AI Synthesis Engine
                          </div>
                          
                          <h3 className="font-serif text-2xl md:text-3xl font-bold tracking-tight text-white mb-2">
                            Generate a Master Note
                          </h3>
                          <p className="text-[#F5EDE4] text-sm max-w-xl leading-relaxed">
                            AI analyses and synthesises all teacher notes for a subject, combining them into one definitive, verified Master Study Guide with automatic quizzes and flashcards.
                          </p>
                        </div>
                      </div>

                      {/* Subject Selector */}
                      <div>
                        <label className="block text-sm font-bold text-[#2C1A12] mb-3">Select Subject Pipeline</label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3">
                          {subjects.map((s) => {
                            const count = subjectNotesCount(s.id);
                            const isSelected = selectedSubject === s.id;
                            return (
                              <button
                                key={s.id}
                                onClick={() => setSelectedSubject(s.id)}
                                className={`p-3 sm:p-4 rounded-2xl border text-center transition-all duration-200 hover:-translate-y-0.5 cursor-pointer ${isSelected ? 'border-[#684736] bg-[#F5EFE6] shadow-sm ring-2 ring-[#684736]' : 'border-[#EDE4D8] bg-white hover:border-[#DFD2C0] hover:bg-[#FAF7F2]'}`}
                              >
                                <span className="text-2xl sm:text-3xl block mb-1.5 sm:mb-2">{s.icon}</span>
                                <span className="text-xs font-bold text-[#2C1A12] leading-tight block truncate">{s.name}</span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full mt-2 inline-block ${count > 0 ? 'bg-[#FAF7F2] text-[#2C1A12] border border-[#EDE4D8]' : 'bg-slate-100 text-slate-500'}`}>
                                  {count} {count === 1 ? 'note' : 'notes'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Notes preview for subject */}
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                          <label className="text-sm font-bold text-slate-800">Source Notes ({subjectNotesCount(selectedSubject)} available)</label>
                          {subjectNotesCount(selectedSubject) === 0 && (
                            <button
                              onClick={() => setDashboardTab('raw-upload')}
                              className="text-xs font-bold text-[#C26D43] hover:text-[#A85832] flex items-center gap-1 cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" /> Upload for this subject
                            </button>
                          )}
                        </div>

                        <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
                          {notes
                            .filter((n) => n.subjectId === selectedSubject && n.type === 'raw')
                            .map((n) => (
                              <div key={n.id} className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 p-3.5 sm:p-4 rounded-2xl border border-[#EDE4D8] bg-[#FAF7F2]/60 hover:bg-white hover:border-[#DFD2C0] hover:shadow-md transition-all">
                                <div className="flex items-center gap-3 flex-1 min-w-0">
                                  <div className="w-10 h-10 bg-[#F5EFE6] text-[#C26D43] rounded-xl flex items-center justify-center shrink-0 border border-[#E5DACB]">
                                    <FileText className="w-5 h-5" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold text-slate-800 truncate">{n.title}</p>
                                    <p className="text-xs text-slate-400 mt-0.5 truncate">by {n.authorName}</p>
                                  </div>
                                </div>
                                <div className="self-start sm:self-center shrink-0">
                                  {renderStars(n.aiRating)}
                                </div>
                              </div>
                            ))}
                          {subjectNotesCount(selectedSubject) === 0 && (
                            <div className="text-center py-10 px-4 rounded-2xl border-2 border-dashed border-[#EDE4D8] bg-[#FAF7F2]/50">
                              <BookOpen className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                              <p className="font-bold text-slate-700 text-sm">No raw notes for this subject yet</p>
                              <p className="text-xs text-slate-400 mt-1 mb-4">Upload note materials to feed the AI synthesis engine</p>
                              <button
                                onClick={() => setDashboardTab('raw-upload')}
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#684736] hover:bg-[#58392B] text-white text-xs font-bold transition-colors cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" /> Upload First Note
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex justify-end pt-4 border-t border-[#EDE4D8]">
                        <button
                          onClick={handleGenerateMaster}
                          disabled={isGenerating || subjectNotesCount(selectedSubject) === 0}
                          className="w-full sm:w-auto bg-gradient-to-r from-[#C26D43] via-[#B86237] to-[#A85832] hover:from-[#B56238] hover:via-[#A75429] hover:to-[#964B26] text-white px-8 py-4 rounded-2xl font-bold tracking-wide shadow-xl shadow-[#C26D43]/25 transition-all hover:shadow-[#C26D43]/40 hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 cursor-pointer"
                        >
                          {isGenerating ? (
                            <>
                              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              <span>Analysing & Synthesising…</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-5 h-5" /> <span>Generate Master Note</span>
                            </>
                          )}
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {/* ─── Raw Upload Tab ──────────────── */}
                  {dashboardTab === 'raw-upload' && (
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 sm:space-y-8">
                      {/* Warm Banner */}
                      <div className="bg-gradient-to-br from-[#684736] via-[#75503D] to-[#5A3C2D] rounded-2xl sm:rounded-3xl p-5 sm:p-6 md:p-8 text-white relative overflow-hidden border border-[#8A614A] shadow-lg shadow-[#5A3C2D]/10">
                        <div className="absolute -right-8 -bottom-8 w-60 h-60 rounded-full bg-[#C26D43]/20 blur-3xl pointer-events-none" />
                        <div className="relative z-10">
                          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[#FAF7F2] text-xs font-semibold uppercase tracking-wider mb-3 backdrop-blur-sm">
                            <Upload className="w-3.5 h-3.5 text-[#F6C2A7]" /> Direct Notes Upload
                          </div>
                          <h3 className="font-serif text-2xl md:text-3xl font-bold tracking-tight text-white mb-2">
                            Upload Raw Notes
                          </h3>
                          <p className="text-[#F5EDE4] text-sm max-w-xl leading-relaxed">
                            Upload note materials to feed the AI synthesis engine. AI will automatically evaluate content quality and award you coins.
                          </p>
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-3">Note Title</label>
                        <input
                          type="text"
                          value={rawTitle}
                          onChange={(e) => setRawTitle(e.target.value)}
                          placeholder="e.g., Chapter 4: Backpropagation"
                          className="w-full px-5 py-4 rounded-xl border border-slate-200 focus:outline-none focus:ring-4 focus:ring-lagoon-500/10 focus:border-lagoon-500 transition-all text-slate-800 text-base md:text-lg shadow-sm"
                        />
                      </div>

                      <SubjectSelector
                        subjects={subjects}
                        value={rawSubject}
                        onChange={setRawSubject}
                        customName={customSubjectName}
                        onCustomNameChange={setCustomSubjectName}
                        customIcon={customSubjectIcon}
                        onCustomIconChange={setCustomSubjectIcon}
                        onCreateCustomSubject={addCustomSubject}
                        onNotify={showToast}
                      />

                      <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-3">Keywords <span className="text-slate-400 font-normal">(comma-separated)</span></label>
                        <input
                          type="text"
                          value={rawKeywords}
                          onChange={(e) => setRawKeywords(e.target.value)}
                          placeholder="e.g., neural networks, backpropagation, gradient descent"
                          className="w-full px-5 py-4 rounded-xl border border-slate-200 focus:outline-none focus:ring-4 focus:ring-lagoon-500/10 focus:border-lagoon-500 transition-all text-slate-800 text-base shadow-sm"
                        />
                      </div>

                      {selectedFile ? (
                        <div className="p-4 sm:p-5 border border-lagoon-500/20 rounded-2xl bg-lagoon-500/5 flex items-center justify-between gap-3 sm:gap-4">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-lagoon-500 text-white flex items-center justify-center shadow-md shrink-0">
                              <FileText className="w-5 h-5 sm:w-6 sm:h-6" />
                            </div>
                            <div className="text-left min-w-0 flex-1">
                              <p className="font-bold text-slate-800 text-sm md:text-base leading-tight truncate">{selectedFile.name}</p>
                              <p className="text-xs text-slate-500 mt-0.5">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB · {isExtracting ? 'Extracting text...' : 'Text extracted'}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => { setSelectedFile(null); setExtractedPdfText(''); }}
                            className="p-2 hover:bg-slate-200/50 rounded-lg text-slate-400 hover:text-slate-600 transition-colors shrink-0"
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
                          className={`border-2 border-dashed rounded-2xl sm:rounded-3xl p-6 sm:p-10 flex flex-col items-center justify-center gap-3 sm:gap-4 transition-all duration-300 cursor-pointer group ${isDragging ? 'border-lagoon-500 bg-lagoon-500/5 animate-pulse' : 'border-slate-200 hover:border-lagoon-500/50 bg-slate-50 hover:bg-lagoon-500/5'}`}
                        >
                          <input
                            type="file"
                            ref={fileInputRef}
                            onChange={(e) => e.target.files && e.target.files[0] && handleFileChange(e.target.files[0])}
                            accept="application/pdf"
                            className="hidden"
                          />
                          <div className="w-16 h-16 rounded-full bg-white shadow-sm group-hover:bg-lagoon-500/10 flex items-center justify-center transition-colors group-hover:scale-110 duration-300">
                            <UploadCloud className="w-8 h-8 text-slate-400 group-hover:text-lagoon-500 transition-colors" />
                          </div>
                          <div className="text-center">
                            <span className="text-base font-semibold text-slate-700 group-hover:text-lagoon-500 block mb-1 transition-colors">Drag & Drop your PDF here</span>
                            <span className="text-sm text-slate-500">Supports PDF format (Max 50MB)</span>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row items-center justify-between pt-6 border-t border-slate-100 gap-4">
                        <div className="flex items-center gap-2 text-sm text-slate-500">
                          <Bot className="w-4 h-4 text-amber-500" />
                          <span>AI will rate your notes and reward coins instantly</span>
                        </div>
                        <button
                          onClick={handleRawUpload}
                          disabled={isAnalyzing || isExtracting}
                          className="w-full sm:w-auto bg-[#684736] hover:bg-[#58392B] text-white px-8 py-4 rounded-xl font-bold tracking-wide shadow-md transition-all hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {isAnalyzing ? (
                            <>
                              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              AI Analyzing PDF…
                            </>
                          ) : (
                            <>
                              <Upload className="w-5 h-5" /> Upload PDF &amp; Generate Study Kit
                            </>
                          )}
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {/* ─── My Notes Tab ──────────────── */}
                  {dashboardTab === 'my-notes' && (
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                      <h3 className="text-lg font-bold text-slate-800">Your Uploaded Notes</h3>
                      <div className="space-y-4">
                        {myNotes.map((n) => {
                          const avgStudentRating = n.studentRatings.length > 0
                            ? n.studentRatings.reduce((a, b) => a + b, 0) / n.studentRatings.length
                            : 0;
                          return (
                            <div key={n.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 border border-slate-100 rounded-2xl bg-white hover:shadow-md hover:border-lagoon-300/30 transition-all duration-300 gap-3 sm:gap-4">
                              <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0 flex-1">
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${n.type === 'master' ? 'bg-amber-100 text-amber-600' : 'bg-lagoon-500/10 text-lagoon-500'}`}>
                                  {n.type === 'master' ? <Sparkles className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold text-slate-700 break-words">{n.title}</p>
                                  <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-1">
                                    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${n.type === 'master' ? 'bg-amber-100 text-amber-700' : 'bg-lagoon-500/10 text-lagoon-500'}`}>
                                      {n.type === 'master' ? '👑 Master' : 'Raw'}
                                    </span>
                                    <span className="text-xs text-slate-400">{subjects.find((s) => s.id === n.subjectId)?.name}</span>
                                    {n.pdfData && (
                                      <a
                                        href={n.pdfData}
                                        target={n.pdfData.startsWith('http') ? '_blank' : undefined}
                                        rel={n.pdfData.startsWith('http') ? 'noreferrer' : undefined}
                                        download={n.pdfData.startsWith('data:') ? (n.pdfName || 'document.pdf') : undefined}
                                        onClick={(e) => e.stopPropagation()}
                                        className="inline-flex items-center gap-1 text-xs text-[#C26D43] hover:text-[#9F512B] font-bold max-w-full truncate"
                                      >
                                        <FileText className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{n.pdfName || 'PDF Attachment'}</span>
                                      </a>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 sm:gap-6 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                                <div className="text-left sm:text-center">
                                  <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">AI</p>
                                  {renderStars(n.aiRating)}
                                </div>
                                <div className="text-left sm:text-center">
                                  <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Students</p>
                                  {n.studentRatings.length > 0 ? renderStars(Math.round(avgStudentRating * 10) / 10) : <span className="text-xs text-slate-300">No ratings</span>}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCurrentDraftNote(n);
                                    onGenerate();
                                  }}
                                  className="px-3.5 py-2 rounded-xl bg-[#F5EFE6] hover:bg-[#EDE4D8] text-[#2C1A12] text-xs font-bold border border-[#E5DACB] transition-colors cursor-pointer"
                                >
                                  Review Kit
                                </button>
                              </div>
                            </div>
                          );
                        })}
                        {myNotes.length === 0 && (
                          <div className="text-center py-12 text-slate-400">
                            <p className="font-medium">You haven't uploaded any notes yet.</p>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ─── Classes tab ───── */}
          {activeTab === 'classes' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl mx-auto bg-white rounded-2xl sm:rounded-3xl shadow-sm border border-[#EDE4D8] p-4 sm:p-6 md:p-10">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#2C1A12]">My Classes</h2>
                  <p className="text-sm text-[#8A7D73] mt-1">Manage your academic sections, enrolled students, and course-linked materials.</p>
                </div>
                <button
                  onClick={() => setShowCreateClassModal(true)}
                  className="bg-[#684736] hover:bg-[#58392B] text-white px-5 py-2.5 rounded-xl font-semibold text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" /> Create New Class
                </button>
              </div>

              {classes.length === 0 ? (
                <div className="text-center py-16 bg-[#FAF7F2] rounded-2xl border border-dashed border-[#EDE4D8]">
                  <BookOpen className="w-12 h-12 text-[#C26D43] mx-auto mb-3 opacity-60" />
                  <p className="font-serif text-lg font-bold text-[#2C1A12]">No classes registered yet</p>
                  <p className="text-sm text-[#8A7D73] mt-1 mb-5">Create a class section to organize your notes and student cohorts.</p>
                  <button
                    onClick={() => setShowCreateClassModal(true)}
                    className="bg-[#684736] hover:bg-[#58392B] text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                  >
                    + Add Your First Class
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {classes.map((cls) => {
                    const subjectObj = subjects.find((s) => s.id === cls.subjectId);
                    const noteCount = subjectNotesCount(cls.subjectId);
                    return (
                      <div
                        key={cls.id}
                        className="border border-[#EDE4D8] rounded-2xl p-6 hover:border-[#C26D43]/40 hover:shadow-md transition-all duration-300 bg-gradient-to-br from-white to-[#FAF7F2]/60 relative overflow-hidden group flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <span className="px-2.5 py-1 bg-[#F5EFE6] text-[#C26D43] rounded-lg text-xs font-bold border border-[#E5DACB]">
                              {cls.code}
                            </span>
                            <div className="flex items-center gap-2">
                              {subjectObj && (
                                <span className="text-[11px] font-semibold text-[#8A7D73] bg-[#FAF7F2] px-2.5 py-0.5 rounded-md border border-[#EDE4D8]">
                                  {subjectObj.name}
                                </span>
                              )}
                              <button
                                onClick={() => handleDeleteClass(cls.id, cls.name)}
                                title="Remove class"
                                className="text-[#8A7D73] hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <h3 className="font-serif text-lg font-bold text-[#2C1A12] group-hover:text-[#C26D43] transition-colors">
                            {cls.name}
                          </h3>

                          <div className="flex items-center gap-3 text-xs text-[#8A7D73] font-medium mt-3">
                            <span className="flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5 text-[#C26D43]" />
                              {cls.studentCount} Students
                            </span>
                            <span>&bull;</span>
                            <span>{cls.semester}</span>
                          </div>
                        </div>

                        <div className="mt-6 pt-4 border-t border-[#EDE4D8] flex items-center justify-between">
                          <span className="text-xs text-[#8A7D73] font-medium">
                            {noteCount} {noteCount === 1 ? 'study note' : 'study notes'} uploaded
                          </span>
                          <button
                            onClick={() => {
                              setSelectedSubject(cls.subjectId);
                              setActiveTab('dashboard');
                              showToast(`Switched to ${cls.code} notes`);
                            }}
                            className="text-xs font-bold text-[#684736] hover:text-[#C26D43] flex items-center gap-1 hover:underline cursor-pointer"
                          >
                            Manage Notes &rarr;
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Create Class Modal */}
              <AnimatePresence>
                {showCreateClassModal && (
                  <div className="fixed inset-0 z-[70] flex items-center justify-center px-3 sm:px-4 py-4">
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setShowCreateClassModal(false)}
                      className="absolute inset-0 bg-[#2C1A12]/40 backdrop-blur-sm"
                    />
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: 20 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: 20 }}
                      className="relative bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#EDE4D8] p-5 sm:p-6 md:p-8 max-w-lg w-full max-h-[90dvh] overflow-y-auto"
                    >
                      <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-[#F5EFE6] rounded-xl flex items-center justify-center text-[#C26D43]">
                            <BookOpen className="w-5 h-5" />
                          </div>
                          <div>
                            <h3 className="font-serif text-xl font-bold text-[#2C1A12]">Create New Class</h3>
                            <p className="text-xs text-[#8A7D73]">Add an academic class section to your faculty roster.</p>
                          </div>
                        </div>
                        <button
                          onClick={() => setShowCreateClassModal(false)}
                          className="text-[#8A7D73] hover:text-[#2C1A12] p-1.5 rounded-lg hover:bg-[#FAF7F2]"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                      <form onSubmit={handleCreateClass} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-1.5">
                              Course Code *
                            </label>
                            <input
                              type="text"
                              required
                              placeholder="e.g. CS 402"
                              value={newClassCode}
                              onChange={(e) => setNewClassCode(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] text-base sm:text-sm text-[#2C1A12] font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-1.5">
                              Subject Category
                            </label>
                            <select
                              value={newClassSubject}
                              onChange={(e) => setNewClassSubject(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] text-base sm:text-sm text-[#2C1A12]"
                            >
                              {subjects.map((sub) => (
                                <option key={sub.id} value={sub.id}>
                                  {sub.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-1.5">
                            Class Name *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Cloud Computing & Distributed Systems"
                            value={newClassName}
                            onChange={(e) => setNewClassName(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] text-base sm:text-sm text-[#2C1A12]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-1.5">
                              Semester
                            </label>
                            <input
                              type="text"
                              placeholder="Fall Semester 2026"
                              value={newClassSemester}
                              onChange={(e) => setNewClassSemester(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] text-base sm:text-sm text-[#2C1A12]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-1.5">
                              Enrolled Students
                            </label>
                            <input
                              type="number"
                              min="1"
                              max="300"
                              value={newClassStudents}
                              onChange={(e) => setNewClassStudents(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] text-base sm:text-sm text-[#2C1A12]"
                            />
                          </div>
                        </div>

                        <div className="pt-4 flex items-center justify-end gap-3 border-t border-[#EDE4D8]">
                          <button
                            type="button"
                            onClick={() => setShowCreateClassModal(false)}
                            className="px-4 py-2.5 rounded-xl border border-[#EDE4D8] text-sm font-semibold text-[#6D6056] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="bg-[#684736] hover:bg-[#58392B] text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-all shadow-md cursor-pointer"
                          >
                            Create Class
                          </button>
                        </div>
                      </form>
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* ─── Resources tab ───── */}
          {activeTab === 'resources' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl mx-auto bg-white rounded-2xl sm:rounded-3xl shadow-sm border border-[#EDE4D8] p-4 sm:p-6 md:p-10">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#2C1A12]">Resource Library</h2>
                  <p className="text-sm text-[#8A7D73] mt-1">Curate course syllabi, lecture slide decks, sample exams, and reference sheets.</p>
                </div>
                <button
                  onClick={() => setShowUploadResourceModal(true)}
                  className="bg-[#684736] hover:bg-[#58392B] text-white px-5 py-2.5 rounded-xl font-semibold text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer shrink-0"
                >
                  <UploadCloud className="w-4 h-4" /> Upload Resource
                </button>
              </div>

              {resources.length === 0 ? (
                <div className="text-center py-16 bg-[#FAF7F2] rounded-2xl border border-dashed border-[#EDE4D8]">
                  <Folder className="w-12 h-12 text-[#C26D43] mx-auto mb-3 opacity-60" />
                  <p className="font-serif text-lg font-bold text-[#2C1A12]">No resources uploaded yet</p>
                  <p className="text-sm text-[#8A7D73] mt-1 mb-5">Upload syllabi, slides, or sample questions for your students to access.</p>
                  <button
                    onClick={() => setShowUploadResourceModal(true)}
                    className="bg-[#684736] hover:bg-[#58392B] text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                  >
                    + Upload New Resource
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {resources.map((res) => {
                    const subjectObj = subjects.find((s) => s.id === res.subjectId);
                    const categoryColors = {
                      syllabus: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                      slides: 'bg-amber-50 text-amber-700 border-amber-200',
                      notes: 'bg-sky-50 text-sky-700 border-sky-200',
                      exam: 'bg-purple-50 text-purple-700 border-purple-200',
                    }[res.category];

                    return (
                      <div
                        key={res.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between p-4 sm:p-5 border border-[#EDE4D8] rounded-2xl bg-[#FAF7F2]/40 hover:bg-white hover:shadow-md hover:border-[#C26D43]/30 transition-all duration-200 gap-4 group"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-11 h-11 bg-[#F5EFE6] border border-[#E5DACB] text-[#C26D43] rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                            {res.category === 'slides' ? <FileType2 className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <p className="font-bold text-[#2C1A12] text-sm group-hover:text-[#C26D43] transition-colors truncate">
                                {res.title}
                              </p>
                              <span className={`text-[10px] uppercase tracking-wider font-extrabold px-2 py-0.5 rounded-md border ${categoryColors}`}>
                                {res.category}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-[#8A7D73] font-medium flex-wrap">
                              <span className="font-mono text-[#6D6056] break-all">{res.fileName}</span>
                              <span>&bull;</span>
                              <span>{res.size}</span>
                              <span>&bull;</span>
                              <span>{res.dateAdded}</span>
                              {subjectObj && (
                                <>
                                  <span>&bull;</span>
                                  <span className="text-[#C26D43] font-medium">{subjectObj.name}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          <button
                            onClick={() => handleDownloadResource(res)}
                            className="px-3.5 py-2 bg-white border border-[#EDE4D8] text-[#2C1A12] rounded-xl text-xs font-bold hover:bg-[#F5EFE6] hover:border-[#C26D43]/30 transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-[#C26D43]" />
                            Download
                          </button>
                          <button
                            onClick={() => handleDeleteResource(res.id, res.title)}
                            title="Delete resource"
                            className="p-2 text-[#8A7D73] hover:text-rose-600 rounded-xl hover:bg-rose-50 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Upload Resource Modal */}
              <AnimatePresence>
                {showUploadResourceModal && (
                  <div className="fixed inset-0 z-[70] flex items-center justify-center px-3 sm:px-4 py-4">
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setShowUploadResourceModal(false)}
                      className="absolute inset-0 bg-[#2C1A12]/40 backdrop-blur-sm"
                    />
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: 20 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: 20 }}
                      className="relative bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#EDE4D8] p-5 sm:p-6 md:p-8 max-w-lg w-full max-h-[90dvh] overflow-y-auto"
                    >
                      <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-[#F5EFE6] rounded-xl flex items-center justify-center text-[#C26D43]">
                            <UploadCloud className="w-5 h-5" />
                          </div>
                          <div>
                            <h3 className="font-serif text-xl font-bold text-[#2C1A12]">Upload New Resource</h3>
                            <p className="text-xs text-[#8A7D73]">Publish course documents to the MindMerge resource index.</p>
                          </div>
                        </div>
                        <button
                          onClick={() => setShowUploadResourceModal(false)}
                          className="text-[#8A7D73] hover:text-[#2C1A12] p-1.5 rounded-lg hover:bg-[#FAF7F2]"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                      <form onSubmit={handleCreateResource} className="space-y-4">
                        <div>
                          <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-1.5">
                            Resource Title *
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. CS401 Course Syllabus & Grading Rubric"
                            value={newResourceTitle}
                            onChange={(e) => setNewResourceTitle(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] text-base sm:text-sm text-[#2C1A12]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-1.5">
                              Category
                            </label>
                            <select
                              value={newResourceCategory}
                              onChange={(e) => setNewResourceCategory(e.target.value as any)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] text-base sm:text-sm text-[#2C1A12]"
                            >
                              <option value="syllabus">Syllabus</option>
                              <option value="slides">Lecture Slides</option>
                              <option value="notes">Notes / Handouts</option>
                              <option value="exam">Sample Exam / Quiz</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-1.5">
                              Subject
                            </label>
                            <select
                              value={newResourceSubject}
                              onChange={(e) => setNewResourceSubject(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] text-base sm:text-sm text-[#2C1A12]"
                            >
                              {subjects.map((sub) => (
                                <option key={sub.id} value={sub.id}>
                                  {sub.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-1.5">
                            File Attachment Name
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. CS401_Syllabus_2026.pdf"
                            value={newResourceFileName}
                            onChange={(e) => setNewResourceFileName(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] text-base sm:text-sm text-[#2C1A12]"
                          />
                        </div>

                        <div className="pt-4 flex items-center justify-end gap-3 border-t border-[#EDE4D8]">
                          <button
                            type="button"
                            onClick={() => setShowUploadResourceModal(false)}
                            className="px-4 py-2.5 rounded-xl border border-[#EDE4D8] text-sm font-semibold text-[#6D6056] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="bg-[#684736] hover:bg-[#58392B] text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-all shadow-md cursor-pointer"
                          >
                            Add to Library
                          </button>
                        </div>
                      </form>
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* ─── Settings tab ───── */}
          {activeTab === 'settings' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="max-w-5xl mx-auto bg-white rounded-2xl sm:rounded-3xl shadow-sm border border-[#EDE4D8] p-4 sm:p-6 md:p-10">
              <div className="mb-8">
                <h2 className="font-serif text-2xl font-bold text-[#2C1A12]">Faculty Settings & Profile</h2>
                <p className="text-sm text-[#8A7D73] mt-1">Configure your personal faculty profile and avatar across MindMerge AI.</p>
              </div>

              <div className="max-w-2xl space-y-8">
                {/* Avatar Picker */}
                <div className="pb-8 border-b border-[#EDE4D8]">
                  <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-4">
                    Select Faculty Avatar
                  </label>
                  <div className="flex items-center gap-4 flex-wrap">
                    {AVAILABLE_AVATARS.map((av) => {
                      const isSelected = settingAvatar === av.path;
                      return (
                        <button
                          key={av.path}
                          type="button"
                          onClick={() => setSettingAvatar(av.path)}
                          className={`relative p-1.5 rounded-2xl border transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                            isSelected
                              ? 'border-[#C26D43] bg-[#F5EFE6] ring-2 ring-[#C26D43]/30 scale-105'
                              : 'border-[#EDE4D8] bg-[#FAF7F2] hover:border-[#8A7D73]'
                          }`}
                        >
                          <img
                            src={av.path}
                            alt={av.label}
                            className="w-14 h-14 rounded-xl object-cover"
                            referrerPolicy="no-referrer"
                          />
                          <span className="text-[11px] font-bold text-[#2C1A12]">{av.label}</span>
                          {isSelected && (
                            <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-[#C26D43] rounded-full text-white flex items-center justify-center text-[10px] shadow-sm">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Form Fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-2">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={settingName}
                      onChange={(e) => setSettingName(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] transition-all font-semibold text-[#2C1A12] shadow-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#6D6056] uppercase tracking-wider mb-2">
                      Institutional Email Address
                    </label>
                    <input
                      type="email"
                      value={settingEmail}
                      onChange={(e) => setSettingEmail(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-[#EDE4D8] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C26D43]/20 focus:border-[#C26D43] transition-all font-semibold text-[#2C1A12] shadow-sm"
                    />
                  </div>
                </div>

                <div className="p-4 bg-[#FAF7F2] rounded-2xl border border-[#EDE4D8] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#8A7D73]">
                  <span>Faculty Role: <strong className="text-[#2C1A12]">Professor / Content Contributor</strong></span>
                  <span>Coin Multiplier: <strong className="text-[#C26D43]">1.5x on high rating</strong></span>
                </div>

                <div className="pt-6 border-t border-[#EDE4D8] flex justify-end">
                  <button
                    onClick={handleSaveSettings}
                    disabled={isSavingSettings}
                    className="w-full sm:w-auto bg-[#684736] hover:bg-[#58392B] text-white px-8 py-3.5 rounded-xl font-bold transition-all shadow-md hover:shadow-lg active:scale-95 cursor-pointer disabled:opacity-50"
                  >
                    {isSavingSettings ? 'Saving Preferences...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </main>
    </motion.div>
  );
}
