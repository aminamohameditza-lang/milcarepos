import { useState } from 'react';
import { Tenant, Product, Order, Expense, Language } from '../../types';
import { translations } from '../../i18n/translations';
import { getBusinessAiAdvice } from '../../services/gemini';
import { Sparkles, Send, Bot, User, ArrowRight, TrendingUp, ShieldAlert, Package } from 'lucide-react';

interface AiAdvisorModuleProps {
  tenant: Tenant;
  products: Product[];
  orders: Order[];
  expenses: Expense[];
  language: Language;
}

export function AiAdvisorModule({ tenant, products, orders, expenses, language }: AiAdvisorModuleProps) {
  const t = translations[language];

  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [chatHistory, setChatHistory] = useState<Array<{ sender: 'user' | 'ai'; text: string }>>([
    {
      sender: 'ai',
      text: language === 'sw'
        ? `Habari! Mimi ni Mshauri wako wa AI wa Biashara kwa ${tenant.name}. Chagua mojawapo ya vitendo vya kimkakati hapa chini au uliza swali lako lolote.`
        : `Hello! I am your AI Business Advisor for ${tenant.name}. Select a strategic action prompt below or ask any business question.`
    }
  ]);

  const quickPrompts = [
    { label: language === 'sw' ? '📊 Tabiri Mtiririko wa Fedha Mwezi Ujao' : '📊 Forecast Next Month Cash Flow' },
    { label: language === 'sw' ? '📦 Boresha Kiwango cha Bidhaa Ghalani' : '📦 Optimize Inventory Stock Levels' },
    { label: language === 'sw' ? '📉 Punguza Gharama za Uendeshaji' : '📉 Reduce Operational Expenses' },
    { label: language === 'sw' ? '💳 Changanua Hatari ya Madeni ya Wateja' : '💳 Analyze Customer Debt Risk' },
    { label: language === 'sw' ? '🚀 Mkakati wa Kukuza Mauzo ya Kiswahili' : '🚀 Swahili Business Growth Strategy' }
  ];

  const handleSend = async (customPrompt?: string) => {
    const textToSend = customPrompt || prompt;
    if (!textToSend.trim() || loading) return;

    setPrompt('');
    setChatHistory(prev => [...prev, { sender: 'user', text: textToSend }]);
    setLoading(true);

    const businessContext = `
      Business Name: ${tenant.name}
      Type: ${tenant.businessType}
      Currency: ${tenant.currency}
      Total Products: ${products.length}
      Total Orders: ${orders.length}
      Total Expenses: ${expenses.length}
    `;

    const aiResponse = await getBusinessAiAdvice(businessContext, textToSend, language);
    setChatHistory(prev => [...prev, { sender: 'ai', text: aiResponse }]);
    setLoading(false);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-900 via-slate-900 to-purple-950 p-6 rounded-3xl border border-indigo-800/50 shadow-xl text-white">
        <div className="flex items-center space-x-3 mb-2">
          <div className="bg-indigo-600 p-2.5 rounded-2xl shadow">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold">{t.aiAdvisor}</h1>
        </div>
        <p className="text-slate-300 text-sm">
          {language === 'sw'
            ? 'Tumia akili bandia ya Gemini kuchambua mwenendo wa biashara na kupata mikakati hai ya ukuaji.'
            : 'Leverage Google Gemini AI to analyze multi-branch operations and execute active business growth strategies.'}
        </p>
      </div>

      {/* 1-Click Strategic Prompt Chips */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
        <div className="text-xs font-bold text-slate-400 uppercase">Active Strategic AI Actions:</div>
        <div className="flex flex-wrap gap-2">
          {quickPrompts.map((qp, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(qp.label)}
              className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-300 text-xs font-bold border border-indigo-200 dark:border-indigo-800 transition cursor-pointer flex items-center space-x-1.5"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>{qp.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Chat Box */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col h-[480px]">
        
        {/* Messages List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {chatHistory.map((msg, idx) => (
            <div key={idx} className={`flex items-start space-x-3 ${msg.sender === 'user' ? 'flex-row-reverse space-x-reverse' : ''}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                msg.sender === 'user' ? 'bg-indigo-600 text-white' : 'bg-purple-600 text-white'
              }`}>
                {msg.sender === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>
              <div className={`max-w-xl p-4 rounded-2xl text-sm leading-relaxed ${
                msg.sender === 'user'
                  ? 'bg-indigo-600 text-white rounded-tr-none'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white rounded-tl-none'
              }`}>
                {msg.text}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center animate-pulse">
                <Bot className="w-4 h-4" />
              </div>
              <div className="bg-slate-100 dark:bg-slate-800 p-4 rounded-2xl text-sm text-slate-400 animate-pulse">
                {t.analyzing}
              </div>
            </div>
          )}
        </div>

        {/* Input Form */}
        <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center space-x-3">
          <input
            type="text"
            placeholder={t.aiPromptPlaceholder}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="flex-1 p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-3 rounded-xl font-medium text-sm flex items-center shadow transition cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4 mr-1.5" /> {t.askAi}
          </button>
        </form>

      </div>

    </div>
  );
}
