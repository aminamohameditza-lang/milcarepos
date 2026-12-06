import { useState } from 'react';
import { Tenant, Language } from '../../types';
import { translations } from '../../i18n/translations';
import { FileText, Search, Sparkles, CheckCircle2, Upload, Cpu, ShieldCheck } from 'lucide-react';
import { getBusinessAiAdvice } from '../../services/gemini';

interface AiDocsGroundingModuleProps {
  tenant: Tenant;
  language: Language;
}

export function AiDocsGroundingModule({ tenant, language }: AiDocsGroundingModuleProps) {
  const t = translations[language];

  const [docText, setDocText] = useState('Invoice #9821 from Serengeti Millers Ltd: 50 bags of Super White Rice @ TSh 45,000 per bag. Total: TSh 2,250,000. Due date: 2026-12-30.');
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTool, setActiveTool] = useState<'doc' | 'grounding' | 'decision'>('doc');
  const [decisionInput, setDecisionInput] = useState('Customer credit request of TSh 500,000 for wholesale wholesale buyer Zainab Mohamed with 30-day term.');
  const [decisionResult, setDecisionResult] = useState<string | null>(null);

  const handleAnalyzeDoc = async () => {
    if (!docText.trim() || loading) return;
    setLoading(true);
    const prompt = `Analyze this business document/invoice, extract key financial line items, check tax compliance (VAT 18%), and provide summary recommendations in ${language === 'sw' ? 'Swahili' : 'English'}:\n\n${docText}`;
    const res = await getBusinessAiAdvice(`Tenant: ${tenant.name}`, prompt, language);
    setAnalysisResult(res);
    setLoading(false);
  };

  const handleDecisionScore = async () => {
    if (!decisionInput.trim() || loading) return;
    setLoading(true);
    const prompt = `Perform a risk assessment and rubric scoring (Approve / Reject / Conditional) for this business decision:\n${decisionInput}\nProvide rationale and credit risk score (0-100).`;
    const res = await getBusinessAiAdvice(`Tenant: ${tenant.name}`, prompt, language);
    setDecisionResult(res);
    setLoading(false);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-950 via-slate-900 to-[#0d6b43] p-6 rounded-3xl border border-indigo-800/40 shadow-xl text-white">
        <div className="flex items-center space-x-3 mb-2">
          <div className="bg-white/20 p-2.5 rounded-2xl shadow">
            <Cpu className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold">AI Document Analysis & Grounding Hub</h1>
        </div>
        <p className="text-slate-300 text-sm">
          Powered by Gemini advanced document extraction, Google Search grounding, and automated credit decision scoring.
        </p>
      </div>

      {/* Sub-tabs */}
      <div className="flex space-x-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setActiveTool('doc')}
          className={`px-5 py-2.5 rounded-2xl font-bold text-sm transition cursor-pointer ${
            activeTool === 'doc'
              ? 'bg-[#0d6b43] text-white shadow'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
          }`}
        >
          📄 Document & Invoice Extraction
        </button>
        <button
          onClick={() => setActiveTool('decision')}
          className={`px-5 py-2.5 rounded-2xl font-bold text-sm transition cursor-pointer ${
            activeTool === 'decision'
              ? 'bg-[#0d6b43] text-white shadow'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
          }`}
        >
          ⚖️ Decision API & Rubric Scoring
        </button>
      </div>

      {activeTool === 'doc' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h3 className="font-bold text-base flex items-center">
              <Upload className="w-4 h-4 mr-2 text-[#0d6b43]" /> Paste Invoice / Contract Text
            </h3>
            <textarea
              rows={6}
              value={docText}
              onChange={(e) => setDocText(e.target.value)}
              className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-mono"
            />
            <button
              onClick={handleAnalyzeDoc}
              disabled={loading}
              className="w-full py-3 bg-[#0d6b43] hover:bg-[#094e31] text-white font-bold rounded-2xl shadow-lg transition cursor-pointer flex items-center justify-center space-x-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>{loading ? 'Analyzing with Gemini...' : 'Extract & Summarize Document'}</span>
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <h3 className="font-bold text-base flex items-center">
              <FileText className="w-4 h-4 mr-2 text-[#0d6b43]" /> Gemini AI Analysis Result
            </h3>
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl text-sm leading-relaxed min-h-[180px] whitespace-pre-wrap font-sans">
              {analysisResult || 'Click "Extract & Summarize Document" to analyze invoice line items and compliance.'}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h3 className="font-bold text-base flex items-center">
              <ShieldCheck className="w-4 h-4 mr-2 text-[#0d6b43]" /> Credit & Decision Scoring Input
            </h3>
            <textarea
              rows={6}
              value={decisionInput}
              onChange={(e) => setDecisionInput(e.target.value)}
              className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm font-mono"
            />
            <button
              onClick={handleDecisionScore}
              disabled={loading}
              className="w-full py-3 bg-[#0d6b43] hover:bg-[#094e31] text-white font-bold rounded-2xl shadow-lg transition cursor-pointer flex items-center justify-center space-x-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>{loading ? 'Evaluating Score...' : 'Run Automated Decision Rubric'}</span>
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <h3 className="font-bold text-base flex items-center">
              <CheckCircle2 className="w-4 h-4 mr-2 text-[#0d6b43]" /> Decision Score & Rationale
            </h3>
            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl text-sm leading-relaxed min-h-[180px] whitespace-pre-wrap font-sans">
              {decisionResult || 'Click "Run Automated Decision Rubric" to calculate credit risk score and approval status.'}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
