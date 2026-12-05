import React, { useState } from 'react';
import { ChevronDown, Plus, X, Check } from 'lucide-react';
import type { Subject } from '../context/AppContext';

export const CUSTOM_SUBJECT_OPTION = '__custom__';

const SUBJECT_ICONS = ['📚', '💻', '🧪', '📊', '🧬', '⚖️', '🌍', '🎨', '🩺', '📈'];

interface SubjectSelectorProps {
  subjects: Subject[];
  value: string;
  onChange: (subjectId: string) => void;
  customName: string;
  onCustomNameChange: (name: string) => void;
  customIcon: string;
  onCustomIconChange: (icon: string) => void;
  onCreateCustomSubject: (name: string, icon: string) => Promise<Subject>;
  onNotify?: (msg: string) => void;
}

export default function SubjectSelector({
  subjects,
  value,
  onChange,
  customName,
  onCustomNameChange,
  customIcon,
  onCustomIconChange,
  onCreateCustomSubject,
  onNotify,
}: SubjectSelectorProps) {
  const [isSaving, setIsSaving] = useState(false);
  const isCustomMode = value === CUSTOM_SUBJECT_OPTION;
  const fallbackSubjectId = subjects[0]?.id ?? '';

  const handleSaveCustom = async () => {
    if (!customName.trim()) {
      onNotify?.('Please enter a custom subject name.');
      return;
    }
    setIsSaving(true);
    try {
      const created = await onCreateCustomSubject(customName, customIcon);
      onChange(created.id);
      onCustomNameChange('');
      onNotify?.(`Subject "${created.icon} ${created.name}" added!`);
    } catch (err: any) {
      onNotify?.(err?.message || 'Could not create custom subject.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-sm font-semibold text-[#2C1A12]">Subject</label>
        {!isCustomMode && (
          <button
            type="button"
            onClick={() => onChange(CUSTOM_SUBJECT_OPTION)}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#C26D43] hover:text-[#A85832] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Custom Subject
          </button>
        )}
      </div>

      <div className="relative">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full px-5 py-4 rounded-xl border border-[#EDE4D8] bg-white focus:outline-none focus:ring-4 focus:ring-[#C26D43]/15 focus:border-[#C26D43] transition-all text-[#2C1A12] text-base shadow-xs appearance-none cursor-pointer"
        >
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.icon} {s.name}
            </option>
          ))}
          <option value={CUSTOM_SUBJECT_OPTION}>➕ Custom Subject…</option>
        </select>
        <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#8A7D73] pointer-events-none" />
      </div>

      {isCustomMode && (
        <div className="p-4 rounded-2xl border border-[#E5DACB] bg-[#FAF7F2] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#684736]">
              New Custom Subject
            </span>
            <button
              type="button"
              onClick={() => {
                onChange(fallbackSubjectId);
                onCustomNameChange('');
              }}
              className="text-xs font-semibold text-[#8A7D73] hover:text-[#2C1A12] inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={customName}
              onChange={(e) => onCustomNameChange(e.target.value)}
              placeholder="e.g., Operating Systems, Organic Chemistry..."
              maxLength={80}
              className="flex-1 px-4 py-2.5 rounded-xl border border-[#EDE4D8] bg-white text-[#2C1A12] text-base sm:text-sm focus:outline-none focus:border-[#C26D43]"
            />
            <button
              type="button"
              onClick={handleSaveCustom}
              disabled={isSaving || !customName.trim()}
              className="px-4 py-2.5 rounded-xl bg-[#684736] hover:bg-[#58392B] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
            >
              {isSaving ? (
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>Add Subject</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-[#8A7D73] mr-1">Icon:</span>
            {SUBJECT_ICONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onCustomIconChange(emoji)}
                className={`w-8 h-8 rounded-lg text-base flex items-center justify-center border transition-all cursor-pointer ${
                  customIcon === emoji
                    ? 'border-[#C26D43] bg-white shadow-xs scale-105'
                    : 'border-transparent hover:bg-white/70'
                }`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
