import React from 'react';
import {
  FINANCE_CATEGORY_LABELS,
  TRANSLATIONS,
  formatDigits,
  formatMmk,
  type Language,
} from '../i18n/translations';
import type { FinanceBudgetPlan, FinanceEntry, FinancePriority } from '../types';

interface FinanceViewProps {
  language: Language;
  entries: FinanceEntry[];
  budgetPlan: FinanceBudgetPlan;
  onAddEntry: (entry: Omit<FinanceEntry, 'id'>) => void;
  onUpdateEntry: (id: string, updates: Omit<FinanceEntry, 'id'>) => Promise<boolean> | boolean;
  onDeleteEntry: (id: string) => void;
  onSaveBudgetPlan: (plan: FinanceBudgetPlan) => Promise<string | null> | void;
}

const MONTH_NAMES = {
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  my: [
    'ဇန်နဝါရီ',
    'ဖေဖော်ဝါရီ',
    'မတ်',
    'ဧပြီ',
    'မေ',
    'ဇွန်',
    'ဇူလိုင်',
    'ဩဂုတ်',
    'စက်တင်ဘာ',
    'အောက်တိုဘာ',
    'နိုဝင်ဘာ',
    'ဒီဇင်ဘာ',
  ],
};

const WEEKDAY_SHORT = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  my: ['နွေ', 'လာ', 'ဂါ', 'ဟူး', 'ကြာ', 'သော', 'နေ'],
};

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadableDate(iso: string, lang: Language): string {
  const [yStr, mStr, dStr] = iso.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!y || !m || !d) return iso;
  const monthName = MONTH_NAMES[lang][m - 1] ?? mStr;
  return lang === 'my'
    ? `${toMy(y)} ခုနှစ် ${monthName} ${toMy(d)} ရက်`
    : `${monthName} ${d}, ${y}`;
}

function toMy(num: number): string {
  return formatDigits(num, 'my');
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const FINANCE_CATEGORIES: FinanceEntry['category'][] = [
  'Food',
  'Utilities',
  'Education',
  'Household',
  'Savings',
];

const PRIORITY_STYLES: Record<FinancePriority, string> = {
  high: 'bg-status-red-bg text-status-red-text border-status-red/40 font-semibold',
  medium: 'bg-status-yellow-bg text-status-yellow-text border-status-yellow/40 font-semibold',
  low: 'bg-status-green-bg text-status-green-text border-status-green/40 font-semibold',
};

export const FinanceView: React.FC<FinanceViewProps> = ({
  language,
  entries,
  budgetPlan,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onSaveBudgetPlan,
}) => {
  const t = TRANSLATIONS[language];
  const todayIso = React.useMemo(() => getTodayIso(), []);

  const [selectedDate, setSelectedDate] = React.useState(todayIso);
  const [calendarYear, setCalendarYear] = React.useState(() => Number(todayIso.slice(0, 4)));
  const [calendarMonth, setCalendarMonth] = React.useState(() => Number(todayIso.slice(5, 7)) - 1);
  const [listFilterMode, setListFilterMode] = React.useState<'day' | 'month'>('day');

  // Advisor budget & priorities state
  const [draftBudget, setDraftBudget] = React.useState<string>(() =>
    String(budgetPlan?.monthlyBudgetMmk ?? 600000)
  );
  const [draftPriorities, setDraftPriorities] = React.useState<
    Record<FinanceEntry['category'], FinancePriority>
  >(() => ({
    Food: budgetPlan?.priorities?.Food ?? 'high',
    Utilities: budgetPlan?.priorities?.Utilities ?? 'high',
    Education: budgetPlan?.priorities?.Education ?? 'high',
    Household: budgetPlan?.priorities?.Household ?? 'medium',
    Savings: budgetPlan?.priorities?.Savings ?? 'medium',
  }));
  const [savingBudget, setSavingBudget] = React.useState(false);
  const [budgetError, setBudgetError] = React.useState('');

  React.useEffect(() => {
    if (budgetPlan) {
      setDraftBudget(String(budgetPlan.monthlyBudgetMmk || 600000));
      setDraftPriorities({
        Food: budgetPlan.priorities?.Food ?? 'high',
        Utilities: budgetPlan.priorities?.Utilities ?? 'high',
        Education: budgetPlan.priorities?.Education ?? 'high',
        Household: budgetPlan.priorities?.Household ?? 'medium',
        Savings: budgetPlan.priorities?.Savings ?? 'medium',
      });
    }
  }, [budgetPlan]);

  // Form state
  const [title, setTitle] = React.useState('');
  const [entryDate, setEntryDate] = React.useState(todayIso);
  const [category, setCategory] = React.useState<FinanceEntry['category']>('Food');
  const [type, setType] = React.useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = React.useState('');
  const [note, setNote] = React.useState('');
  const [imageData, setImageData] = React.useState<string>('');
  const [imageLoading, setImageLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [previewImage, setPreviewImage] = React.useState<string | null>(null);

  // Edit entry modal state
  const [editingEntry, setEditingEntry] = React.useState<FinanceEntry | null>(null);
  const [editTitle, setEditTitle] = React.useState('');
  const [editDate, setEditDate] = React.useState(todayIso);
  const [editCategory, setEditCategory] = React.useState<FinanceEntry['category']>('Food');
  const [editType, setEditType] = React.useState<'expense' | 'income'>('expense');
  const [editAmount, setEditAmount] = React.useState('');
  const [editNote, setEditNote] = React.useState('');
  const [editImageData, setEditImageData] = React.useState('');
  const [editImageLoading, setEditImageLoading] = React.useState(false);
  const [editError, setEditError] = React.useState('');
  const [savingEdit, setSavingEdit] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const editFileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setEntryDate(selectedDate);
  }, [selectedDate]);

  const selectedMonthPrefix = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}`;

  // Monthly Totals (for currently viewed month)
  const monthEntries = React.useMemo(
    () => entries.filter((e) => (e.entryDate || '').startsWith(selectedMonthPrefix)),
    [entries, selectedMonthPrefix]
  );

  const totalIncome = monthEntries
    .filter((e) => e.type === 'income')
    .reduce((acc, e) => acc + e.amountMmk, 0);
  const totalExpenses = monthEntries
    .filter((e) => e.type === 'expense')
    .reduce((acc, e) => acc + e.amountMmk, 0);
  const savingsAmount = monthEntries
    .filter((e) => e.category === 'Savings' && e.type === 'expense')
    .reduce((acc, e) => acc + e.amountMmk, 0);
  const balance = totalIncome - totalExpenses;

  // Advisor calculations
  const parsedBudget = Math.max(0, Math.round(Number(draftBudget) || 0));
  const effectiveBudget = parsedBudget > 0 ? parsedBudget : totalIncome > 0 ? totalIncome : 600000;
  const budgetRemaining = effectiveBudget - totalExpenses;
  const budgetUsedPct =
    effectiveBudget > 0 ? Math.min(100, Math.round((totalExpenses / effectiveBudget) * 100)) : 0;

  const remainingDaysInMonth = React.useMemo(() => {
    const now = new Date();
    const totalDays = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    if (calendarYear === now.getFullYear() && calendarMonth === now.getMonth()) {
      return Math.max(1, totalDays - now.getDate() + 1);
    }
    return totalDays;
  }, [calendarYear, calendarMonth]);

  const safeDailyBudget = Math.max(0, Math.round(budgetRemaining / remainingDaysInMonth));

  const categorySpendMap = React.useMemo(() => {
    const totals: Record<FinanceEntry['category'], number> = {
      Food: 0,
      Utilities: 0,
      Education: 0,
      Household: 0,
      Savings: 0,
    };
    for (const item of monthEntries) {
      if (item.type === 'expense') {
        totals[item.category] = (totals[item.category] ?? 0) + item.amountMmk;
      }
    }
    return totals;
  }, [monthEntries]);

  const priorityGroups = React.useMemo(() => {
    const highCats = FINANCE_CATEGORIES.filter((c) => draftPriorities[c] === 'high');
    const medCats = FINANCE_CATEGORIES.filter((c) => draftPriorities[c] === 'medium');
    const lowCats = FINANCE_CATEGORIES.filter((c) => draftPriorities[c] === 'low');

    const highSpend = highCats.reduce((acc, c) => acc + categorySpendMap[c], 0);
    const medSpend = medCats.reduce((acc, c) => acc + categorySpendMap[c], 0);
    const lowSpend = lowCats.reduce((acc, c) => acc + categorySpendMap[c], 0);

    return { highCats, medCats, lowCats, highSpend, medSpend, lowSpend };
  }, [draftPriorities, categorySpendMap]);

  const advisorTips = React.useMemo(() => {
    const tips: {
      id: string;
      tone: 'high' | 'medium' | 'low';
      title: string;
      metric?: string;
    }[] = [];

    const catName = (cat: FinanceEntry['category']) => FINANCE_CATEGORY_LABELS[cat][language];
    const highestSpendCat = [...FINANCE_CATEGORIES].sort(
      (a, b) => categorySpendMap[b] - categorySpendMap[a]
    )[0];

    // 1. Over-budget or daily pace metric
    if (budgetRemaining < 0) {
      const lowSorted = [...priorityGroups.lowCats].sort(
        (a, b) => categorySpendMap[b] - categorySpendMap[a]
      );
      const trimTarget = lowSorted[0] ?? priorityGroups.medCats[0] ?? 'Household';
      tips.push({
        id: 'over-budget',
        tone: 'high',
        title:
          language === 'my'
            ? `ဘတ်ဂျက်ထက် ${formatMmk(Math.abs(budgetRemaining), language)} ကျော်နေသည်`
            : `Over budget by ${formatMmk(Math.abs(budgetRemaining), language)}`,
        metric: catName(trimTarget),
      });
    } else {
      tips.push({
        id: 'safe-daily',
        tone: safeDailyBudget < 10000 ? 'medium' : 'low',
        title:
          language === 'my'
            ? `၁ရက် ${formatMmk(safeDailyBudget, language)} အတွင်း သုံးရန်`
            : `Daily limit: ${formatMmk(safeDailyBudget, language)}`,
        metric:
          language === 'my'
            ? `ကျန် ${formatDigits(remainingDaysInMonth, language)} ရက်`
            : `${remainingDaysInMonth} days left`,
      });
    }

    // 2. High-priority coverage check
    if (priorityGroups.highCats.length > 0) {
      const unpaidHigh = priorityGroups.highCats.filter((c) => categorySpendMap[c] === 0);
      const targetReserve = Math.round(effectiveBudget * 0.55);
      const highLabels = priorityGroups.highCats.map(catName).join(' · ');
      if (unpaidHigh.length > 0) {
        const unpaidLabels = unpaidHigh.map(catName).join(' · ');
        tips.push({
          id: 'high-reserve',
          tone: 'high',
          title:
            language === 'my'
              ? `အရေးကြီးကဏ္ဍ (${unpaidLabels}) ချန်ထားပါ`
              : `Reserve for ${unpaidLabels}`,
          metric: formatMmk(targetReserve, language),
        });
      } else {
        tips.push({
          id: 'high-ok',
          tone: 'low',
          title:
            language === 'my'
              ? `အရေးကြီးကဏ္ဍများ (${highLabels})`
              : `Must-Pay (${highLabels})`,
          metric: formatMmk(priorityGroups.highSpend, language),
        });
      }
    }

    // 3. Savings 15% benchmark
    const targetSavings = Math.round(effectiveBudget * 0.15);
    if (savingsAmount < targetSavings) {
      const gap = targetSavings - savingsAmount;
      tips.push({
        id: 'savings-nudge',
        tone: 'medium',
        title:
          language === 'my'
            ? 'စုဆောင်းငွေ ၁၅% ပြည့်ရန် လိုသေးသည်'
            : '15% savings target gap',
        metric: `+ ${formatMmk(gap, language)}`,
      });
    } else {
      tips.push({
        id: 'savings-great',
        tone: 'low',
        title:
          language === 'my'
            ? 'စုဆောင်းငွေ ၁၅%+ ပြည့်မီပါသည်'
            : '15%+ savings goal met',
        metric: formatMmk(savingsAmount, language),
      });
    }

    // 4. Highest low-priority category alert
    if (highestSpendCat && categorySpendMap[highestSpendCat] > 0) {
      const catAmt = categorySpendMap[highestSpendCat];
      const catPct = totalExpenses > 0 ? Math.round((catAmt / totalExpenses) * 100) : 0;
      const prio = draftPriorities[highestSpendCat];
      if (prio === 'low' && catPct >= 25) {
        tips.push({
          id: 'low-prio-high-spend',
          tone: 'high',
          title:
            language === 'my'
              ? `"${catName(highestSpendCat)}" ${formatDigits(catPct, language)}% မြင့်နေသည်`
              : `${catName(highestSpendCat)} at ${catPct}% of spend`,
          metric: formatMmk(catAmt, language),
        });
      }
    }

    return tips;
  }, [
    language,
    categorySpendMap,
    priorityGroups,
    budgetRemaining,
    safeDailyBudget,
    remainingDaysInMonth,
    effectiveBudget,
    savingsAmount,
    totalExpenses,
    draftPriorities,
  ]);

  const handleSaveBudgetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericBudget = Number(draftBudget);
    if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
      setBudgetError(
        language === 'my'
          ? 'မှန်ကန်သော လစဉ်ဘတ်ဂျက် ပမာဏကို ထည့်သွင်းပါ။'
          : 'Please enter a valid positive monthly budget amount.'
      );
      return;
    }
    setBudgetError('');
    setSavingBudget(true);
    const errMsg = await onSaveBudgetPlan({
      monthlyBudgetMmk: Math.round(numericBudget),
      priorities: draftPriorities,
    });
    setSavingBudget(false);
    if (typeof errMsg === 'string' && errMsg) {
      setBudgetError(errMsg);
    }
  };

  // 1-Day Summary (၁ရက်စာ) for selectedDate
  const dayEntries = React.useMemo(
    () => entries.filter((e) => (e.entryDate || todayIso) === selectedDate),
    [entries, selectedDate, todayIso]
  );
  const dayIncome = dayEntries
    .filter((e) => e.type === 'income')
    .reduce((acc, e) => acc + e.amountMmk, 0);
  const dayExpense = dayEntries
    .filter((e) => e.type === 'expense')
    .reduce((acc, e) => acc + e.amountMmk, 0);
  const dayNet = dayIncome - dayExpense;

  // Calendar map by YYYY-MM-DD
  const entriesByDate = React.useMemo(() => {
    const map = new Map<string, { income: number; expense: number; count: number }>();
    for (const e of entries) {
      const d = e.entryDate || todayIso;
      const cur = map.get(d) ?? { income: 0, expense: 0, count: 0 };
      if (e.type === 'income') cur.income += e.amountMmk;
      else cur.expense += e.amountMmk;
      cur.count += 1;
      map.set(d, cur);
    }
    return map;
  }, [entries, todayIso]);

  const calendarCells = React.useMemo(() => {
    const firstDay = new Date(calendarYear, calendarMonth, 1).getDay();
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const cells: (null | { day: number; iso: string })[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({ day, iso });
    }
    return cells;
  }, [calendarYear, calendarMonth]);

  const visibleEntries = listFilterMode === 'day' ? dayEntries : monthEntries;

  const handleShiftMonth = (delta: number) => {
    const next = new Date(calendarYear, calendarMonth + delta, 1);
    setCalendarYear(next.getFullYear());
    setCalendarMonth(next.getMonth());
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setError(
        language === 'my'
          ? 'PNG, JPG သို့မဟုတ် WEBP ဓာတ်ပုံများသာ ရွေးချယ်နိုင်ပါသည်။'
          : 'Please choose a PNG, JPG, or WEBP image.'
      );
      return;
    }
    setError('');
    setImageLoading(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageData(compressed);
    } catch {
      setError(
        language === 'my' ? 'ဓာတ်ပုံ ထည့်သွင်း၍ မရပါ။' : 'Could not process selected image.'
      );
    } finally {
      setImageLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!title.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      setError(
        language === 'my'
          ? 'အကြောင်းအရာနှင့် မှန်ကန်သော ငွေပမာဏကို ထည့်သွင်းပါ။'
          : 'Please enter a description and valid positive amount.'
      );
      return;
    }
    const cleanDate = entryDate || selectedDate || todayIso;
    onAddEntry({
      title: title.trim(),
      category,
      type,
      amountMmk: Math.round(numeric),
      entryDate: cleanDate,
      dateLabel: cleanDate,
      note: note.trim() || undefined,
      image: imageData || undefined,
    });
    setSelectedDate(cleanDate);
    setCalendarYear(Number(cleanDate.slice(0, 4)));
    setCalendarMonth(Number(cleanDate.slice(5, 7)) - 1);
    setTitle('');
    setAmount('');
    setNote('');
    setImageData('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    setError('');
  };

  const openEditModal = (entry: FinanceEntry) => {
    setEditingEntry(entry);
    setEditTitle(entry.title);
    setEditDate(entry.entryDate || todayIso);
    setEditCategory(entry.category);
    setEditType(entry.type);
    setEditAmount(String(entry.amountMmk));
    setEditNote(entry.note || '');
    setEditImageData(entry.image || '');
    setEditError('');
    if (editFileInputRef.current) editFileInputRef.current.value = '';
  };

  const handleEditImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setEditError(
        language === 'my'
          ? 'PNG, JPG သို့မဟုတ် WEBP ဓာတ်ပုံများသာ ရွေးချယ်နိုင်ပါသည်။'
          : 'Please choose a PNG, JPG, or WEBP image.'
      );
      return;
    }
    setEditError('');
    setEditImageLoading(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setEditImageData(compressed);
    } catch {
      setEditError(
        language === 'my' ? 'ဓာတ်ပုံ ထည့်သွင်း၍ မရပါ။' : 'Could not process selected image.'
      );
    } finally {
      setEditImageLoading(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    const numeric = Number(editAmount);
    if (!editTitle.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      setEditError(
        language === 'my'
          ? 'အကြောင်းအရာနှင့် မှန်ကန်သော ငွေပမာဏကို ထည့်သွင်းပါ။'
          : 'Please enter a description and valid positive amount.'
      );
      return;
    }
    const cleanDate = editDate || todayIso;
    setSavingEdit(true);
    const ok = await onUpdateEntry(editingEntry.id, {
      title: editTitle.trim(),
      category: editCategory,
      type: editType,
      amountMmk: Math.round(numeric),
      entryDate: cleanDate,
      dateLabel: cleanDate,
      note: editNote.trim() || undefined,
      image: editImageData || undefined,
    });
    setSavingEdit(false);
    if (ok) {
      setSelectedDate(cleanDate);
      setCalendarYear(Number(cleanDate.slice(0, 4)));
      setCalendarMonth(Number(cleanDate.slice(5, 7)) - 1);
      setEditingEntry(null);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-3 sm:px-4 md:px-8 py-6 flex flex-col gap-6 pb-24 md:pb-12">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="font-display text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
          {t.financeTitle}
        </h1>
        <button
          type="button"
          onClick={() => {
            setSelectedDate(todayIso);
            setCalendarYear(Number(todayIso.slice(0, 4)));
            setCalendarMonth(Number(todayIso.slice(5, 7)) - 1);
          }}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-white border border-light-outline-variant text-label-md font-label text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
        >
          {language === 'my' ? 'ယနေ့သို့ သွားမယ်' : 'Jump to Today'}
        </button>
      </div>

      {/* Monthly KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">
            {t.monthlyBudget}
          </span>
          <span className="font-display text-headline-sm text-light-on-surface tabular-nums">
            {formatMmk(totalIncome, language)}
          </span>
        </div>
        <div className="bg-white border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">
            {t.totalExpenses}
          </span>
          <span className="font-display text-headline-sm text-light-primary tabular-nums">
            {formatMmk(totalExpenses, language)}
          </span>
        </div>
        <div className="bg-white border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-surface-variant">
            {t.savingsLabel}
          </span>
          <span className="font-display text-headline-sm text-success tabular-nums">
            {formatMmk(savingsAmount, language)}
          </span>
        </div>
        <div className="bg-light-secondary-container/70 border border-light-outline-variant rounded-2xl p-4 flex flex-col gap-1">
          <span className="font-label text-label-md text-light-on-secondary-container">
            {t.remainingBalance}
          </span>
          <span className="font-display text-headline-sm text-light-on-secondary-container tabular-nums">
            {formatMmk(balance, language)}
          </span>
        </div>
      </section>

      {/* Housewife Budget & Priority Advisor */}
      <section className="bg-white border border-light-outline-variant rounded-2xl p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex items-center gap-3 pb-3 border-b border-light-outline-variant">
          <div className="w-9 h-9 rounded-xl bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              assistant_navigation
            </span>
          </div>
          <h2 className="font-display text-title-lg text-light-on-surface">
            {t.financeAdvisorTitle}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Budget Target & Priority Settings */}
          <form
            onSubmit={(e) => void handleSaveBudgetSubmit(e)}
            className="lg:col-span-5 flex flex-col gap-4 bg-light-surface-container-low border border-light-outline-variant rounded-2xl p-4"
          >
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md font-semibold text-light-on-surface">
                {t.financeBudgetLimitLabel}
              </span>
              <input
                type="number"
                min={0}
                step={5000}
                value={draftBudget}
                onChange={(e) => setDraftBudget(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-white border border-light-outline-variant text-body-md font-semibold tabular-nums"
              />
            </label>

            <div className="flex flex-col gap-2.5">
              <span className="font-label text-label-md font-semibold text-light-on-surface">
                {t.financePrioritiesTitle}
              </span>
              {FINANCE_CATEGORIES.map((cat) => {
                const currentPrio = draftPriorities[cat];
                return (
                  <div
                    key={cat}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-light-outline-variant rounded-xl px-3 py-2.5"
                  >
                    <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                      <span className="font-label text-label-md text-light-on-surface truncate">
                        {FINANCE_CATEGORY_LABELS[cat][language]}
                      </span>
                      <span className="text-[11px] text-light-on-surface-variant tabular-nums">
                        {formatMmk(categorySpendMap[cat], language)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 shrink-0">
                      {(
                        [
                          { id: 'high' as const, label: t.prioHigh },
                          { id: 'medium' as const, label: t.prioMedium },
                          { id: 'low' as const, label: t.prioLow },
                        ] as const
                      ).map((opt) => {
                        const active = currentPrio === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setDraftPriorities((prev) => ({ ...prev, [cat]: opt.id }))
                            }
                            className={`px-2 py-1 rounded-lg border text-[11px] font-label cursor-pointer transition-colors ${
                              active
                                ? PRIORITY_STYLES[opt.id]
                                : 'bg-light-surface-container-low border-transparent text-light-on-surface-variant hover:text-light-on-surface'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {budgetError && (
              <p className="text-label-md text-error bg-error-container px-3 py-2 rounded-xl">
                {budgetError}
              </p>
            )}

            <button
              type="submit"
              disabled={savingBudget}
              className="w-full py-2.5 px-4 rounded-xl bg-light-primary hover:opacity-95 text-light-on-primary font-label text-label-md font-semibold disabled:opacity-60 cursor-pointer"
            >
              {savingBudget ? t.savingBtn : t.saveBudgetBtn}
            </button>
          </form>

          {/* Right: Safe Daily Pace + Smart Recommendations */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-light-secondary-container/60 border border-light-outline-variant flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-secondary-container">
                  {t.financeSafeDailyLabel}
                </span>
                <span className="font-display text-headline-sm font-bold text-light-on-secondary-container tabular-nums">
                  {formatMmk(safeDailyBudget, language)}
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2">
                <div className="flex items-center justify-between text-label-sm font-label">
                  <span className="text-light-on-surface-variant">{t.financeBudgetUsedLabel}</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      budgetRemaining < 0 ? 'text-status-red' : 'text-light-on-surface'
                    }`}
                  >
                    {formatDigits(budgetUsedPct, language)}% · {formatMmk(totalExpenses, language)}{' '}
                    / {formatMmk(effectiveBudget, language)}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-white border border-light-outline-variant overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      budgetRemaining < 0
                        ? 'bg-status-red'
                        : budgetUsedPct > 80
                        ? 'bg-status-yellow'
                        : 'bg-status-green'
                    }`}
                    style={{ width: `${Math.min(100, budgetUsedPct)}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <h3 className="font-label text-label-md font-semibold text-light-on-surface">
                {t.financeSuggestionsTitle}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {advisorTips.map((tip) => (
                  <article
                    key={tip.id}
                    className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${
                      tip.tone === 'high'
                        ? 'bg-status-red-bg/50 border-status-red/30'
                        : tip.tone === 'medium'
                        ? 'bg-status-yellow-bg/50 border-status-yellow/30'
                        : 'bg-status-green-bg/50 border-status-green/30'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          tip.tone === 'high'
                            ? 'bg-status-red'
                            : tip.tone === 'medium'
                            ? 'bg-status-yellow'
                            : 'bg-status-green'
                        }`}
                      />
                      <h4 className="font-title text-title-sm font-semibold text-light-on-surface truncate">
                        {tip.title}
                      </h4>
                    </div>
                    {tip.metric && (
                      <span className="px-2.5 py-0.5 rounded-lg bg-white/80 border border-light-outline-variant font-label text-label-sm font-semibold text-light-on-surface tabular-nums shrink-0">
                        {tip.metric}
                      </span>
                    )}
                  </article>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 1-Day Finance Summary (၁ရက်စာ) + Monthly Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Calendar Card */}
        <section className="lg:col-span-7 bg-white border border-light-outline-variant rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-title-lg text-light-on-surface">
              {t.financeCalendarTitle}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleShiftMonth(-1)}
                aria-label="Previous month"
                className="p-1.5 rounded-xl border border-light-outline-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md">chevron_left</span>
              </button>
              <span className="font-label text-label-lg text-light-on-surface min-w-28 text-center">
                {MONTH_NAMES[language][calendarMonth]} {formatDigits(calendarYear, language)}
              </span>
              <button
                type="button"
                onClick={() => handleShiftMonth(1)}
                aria-label="Next month"
                className="p-1.5 rounded-xl border border-light-outline-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md">chevron_right</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_SHORT[language].map((wd) => (
              <div key={wd} className="py-1 font-label text-label-sm text-light-on-surface-variant">
                {wd}
              </div>
            ))}
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-12 sm:h-14" />;
              }
              const summary = entriesByDate.get(cell.iso);
              const isSelected = selectedDate === cell.iso;
              const isToday = todayIso === cell.iso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.iso);
                    setListFilterMode('day');
                  }}
                  className={`h-12 sm:h-14 rounded-xl border p-1 flex flex-col items-center justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-light-primary text-light-on-primary border-light-primary font-semibold'
                      : isToday
                      ? 'bg-light-primary-container/60 border-light-primary/40 text-light-on-surface'
                      : 'bg-light-surface-container-low border-transparent hover:border-light-outline-variant text-light-on-surface'
                  }`}
                >
                  <span className="text-label-md tabular-nums">
                    {formatDigits(cell.day, language)}
                  </span>
                  {summary ? (
                    <div className="flex items-center gap-1">
                      {summary.income > 0 && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-white' : 'bg-status-green'
                          }`}
                        />
                      )}
                      {summary.expense > 0 && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-saffron' : 'bg-status-red'
                          }`}
                        />
                      )}
                    </div>
                  ) : (
                    <span className="h-1.5" />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* 1-Day Summary (၁ရက်စာ) Card */}
        <section className="lg:col-span-5 bg-white border border-light-outline-variant rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-light-outline-variant">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-md text-light-primary font-semibold">
                {t.dailySummaryTitle}
              </span>
              <h2 className="font-display text-headline-sm text-light-on-surface">
                {formatReadableDate(selectedDate, language)}
              </h2>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-light-surface-container text-label-sm font-label text-light-on-surface-variant tabular-nums">
              {formatDigits(dayEntries.length, language)}{' '}
              {language === 'my' ? 'ကြိမ်' : 'entries'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
            <div className="p-3.5 rounded-xl bg-status-green-bg/60 border border-status-green/20 flex items-center justify-between">
              <span className="font-label text-label-md text-status-green-text">
                {t.dailyIncome}
              </span>
              <span className="font-display text-title-md text-status-green-text font-bold tabular-nums">
                + {formatMmk(dayIncome, language)}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-status-red-bg/60 border border-status-red/20 flex items-center justify-between">
              <span className="font-label text-label-md text-status-red-text">
                {t.dailyExpense}
              </span>
              <span className="font-display text-title-md text-status-red-text font-bold tabular-nums">
                - {formatMmk(dayExpense, language)}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between">
              <span className="font-label text-label-md text-light-on-surface">{t.dailyNet}</span>
              <span
                className={`font-display text-title-md font-bold tabular-nums ${
                  dayNet >= 0 ? 'text-light-primary' : 'text-error'
                }`}
              >
                {dayNet >= 0 ? '+' : ''}
                {formatMmk(dayNet, language)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Add Entry Form + Transactions List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-light-outline-variant rounded-2xl p-5 flex flex-col gap-4"
        >
          <h2 className="font-display text-title-lg text-light-on-surface">{t.addFinanceTitle}</h2>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">{t.descriptionLabel}</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                language === 'my' ? 'ဥပမာ - မနက်စျေးဖိုး' : 'e.g. Morning market groceries'
              }
              className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">{t.entryDateLabel}</span>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">{t.amountMmkLabel}</span>
              <input
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="25000"
                className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md tabular-nums"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">{t.entryTypeLabel}</span>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'expense' | 'income')}
                className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md"
              >
                <option value="expense">{t.expenseOption}</option>
                <option value="income">{t.incomeOption}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">{t.categoryLabel}</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FinanceEntry['category'])}
                className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md"
              >
                {(Object.keys(FINANCE_CATEGORY_LABELS) as FinanceEntry['category'][]).map((cat) => (
                  <option key={cat} value={cat}>
                    {FINANCE_CATEGORY_LABELS[cat][language]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Note Block */}
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">{t.financeNoteLabel}</span>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.financeNotePlaceholder}
              className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md"
            />
          </label>

          {/* Optional Image Inserter */}
          <div className="flex flex-col gap-2">
            <span className="font-label text-label-md">{t.financeImageLabel}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleImagePick(e)}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={imageLoading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-label-md font-label text-light-on-surface hover:bg-light-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md">add_photo_alternate</span>
                <span>{t.financeChooseFile}</span>
              </button>
              {imageData && (
                <button
                  type="button"
                  onClick={() => {
                    setImageData('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-label-md font-label text-error hover:bg-error/10 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md">delete</span>
                  <span>{t.financeRemoveImage}</span>
                </button>
              )}
            </div>
            {imageData && (
              <img
                src={imageData}
                alt="Receipt preview"
                className="w-full h-36 object-cover rounded-xl border border-light-outline-variant"
              />
            )}
          </div>

          {error && <p className="text-label-md text-error">{error}</p>}

          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-saffron hover:bg-saffron-hover text-on-saffron font-label text-label-md font-semibold cursor-pointer"
          >
            {t.submitFinanceBtn}
          </button>
        </form>

        {/* Transactions List */}
        <div className="lg:col-span-7 bg-white border border-light-outline-variant rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-title text-title-md text-light-on-surface">
              {t.recentFinanceTitle}
            </h2>
            <div className="inline-flex items-center p-1 rounded-xl bg-light-surface-container border border-light-outline-variant">
              <button
                type="button"
                onClick={() => setListFilterMode('day')}
                className={`px-3 py-1 rounded-lg font-label text-label-sm cursor-pointer ${
                  listFilterMode === 'day'
                    ? 'bg-white text-light-on-surface font-semibold shadow-xs'
                    : 'text-light-on-surface-variant'
                }`}
              >
                {t.showSelectedDay}
              </button>
              <button
                type="button"
                onClick={() => setListFilterMode('month')}
                className={`px-3 py-1 rounded-lg font-label text-label-sm cursor-pointer ${
                  listFilterMode === 'month'
                    ? 'bg-white text-light-on-surface font-semibold shadow-xs'
                    : 'text-light-on-surface-variant'
                }`}
              >
                {t.showSelectedMonth}
              </button>
            </div>
          </div>

          {visibleEntries.length === 0 ? (
            <div className="p-10 text-center text-body-md text-light-on-surface-variant">
              {t.noFinanceHint}
            </div>
          ) : (
            <div className="divide-y divide-light-outline-variant">
              {visibleEntries.map((entry) => (
                <div key={entry.id} className="p-4 flex flex-col gap-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-title-md text-light-on-surface truncate">
                        {entry.title}
                      </span>
                      <span className="text-label-md text-light-on-surface-variant">
                        {FINANCE_CATEGORY_LABELS[entry.category]?.[language] ?? entry.category} ·{' '}
                        {formatReadableDate(entry.entryDate || entry.dateLabel, language)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <span
                        className={`font-label text-label-lg tabular-nums font-semibold ${
                          entry.type === 'income' ? 'text-status-green' : 'text-status-red'
                        }`}
                      >
                        {entry.type === 'income' ? '+' : '-'}{' '}
                        {formatMmk(entry.amountMmk, language)}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(entry)}
                          aria-label={t.editBtn}
                          title={t.editBtn}
                          className="p-1.5 rounded-lg text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-title-md">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          aria-label="Remove entry"
                          className="p-1.5 rounded-lg text-light-on-surface-variant hover:text-error hover:bg-error/10 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-title-md">delete</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {entry.note && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface-variant whitespace-pre-line">
                      {entry.note}
                    </div>
                  )}

                  {entry.image && (
                    <button
                      type="button"
                      onClick={() => setPreviewImage(entry.image ?? null)}
                      className="self-start rounded-xl overflow-hidden border border-light-outline-variant hover:border-light-primary cursor-pointer"
                    >
                      <img
                        src={entry.image}
                        alt={entry.title}
                        className="w-28 h-20 object-cover"
                      />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Edit Finance Entry Modal */}
      {editingEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-finance-title"
          className="fixed inset-0 z-50 bg-light-on-surface/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleEditSubmit(e)}
            className="bg-white border border-light-outline-variant rounded-2xl max-w-lg w-full p-5 sm:p-6 flex flex-col gap-4 shadow-xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-light-outline-variant">
              <h2
                id="edit-finance-title"
                className="font-display text-headline-sm text-light-on-surface"
              >
                {t.editFinanceTitle}
              </h2>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                aria-label="Close"
                className="p-1 rounded-lg text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg">close</span>
              </button>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">{t.descriptionLabel}</span>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">{t.entryDateLabel}</span>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">{t.amountMmkLabel}</span>
                <input
                  type="number"
                  min={1}
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">{t.entryTypeLabel}</span>
                <select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as 'expense' | 'income')}
                  className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md"
                >
                  <option value="expense">{t.expenseOption}</option>
                  <option value="income">{t.incomeOption}</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">{t.categoryLabel}</span>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as FinanceEntry['category'])}
                  className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md"
                >
                  {(Object.keys(FINANCE_CATEGORY_LABELS) as FinanceEntry['category'][]).map(
                    (cat) => (
                      <option key={cat} value={cat}>
                        {FINANCE_CATEGORY_LABELS[cat][language]}
                      </option>
                    )
                  )}
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md">{t.financeNoteLabel}</span>
              <textarea
                rows={3}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder={t.financeNotePlaceholder}
                className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md"
              />
            </label>

            <div className="flex flex-col gap-2">
              <span className="font-label text-label-md">{t.financeImageLabel}</span>
              <input
                ref={editFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleEditImagePick(e)}
                className="hidden"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={editImageLoading}
                  onClick={() => editFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-label-md font-label text-light-on-surface hover:bg-light-surface-container cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md">
                    add_photo_alternate
                  </span>
                  <span>{t.financeChooseFile}</span>
                </button>
                {editImageData && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditImageData('');
                      if (editFileInputRef.current) editFileInputRef.current.value = '';
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-label-md font-label text-error hover:bg-error/10 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-md">delete</span>
                    <span>{t.financeRemoveImage}</span>
                  </button>
                )}
              </div>
              {editImageData && (
                <img
                  src={editImageData}
                  alt="Receipt preview"
                  className="w-full h-36 object-cover rounded-xl border border-light-outline-variant"
                />
              )}
            </div>

            {editError && <p className="text-label-md text-error">{editError}</p>}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="px-4 py-2 rounded-xl border border-light-outline-variant text-label-md font-label cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 rounded-xl bg-saffron hover:bg-saffron-hover text-on-saffron font-label text-label-md font-semibold disabled:opacity-60 cursor-pointer"
              >
                {savingEdit ? t.savingBtn : t.updateFinanceBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Receipt Image Lightbox */}
      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 bg-light-on-surface/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-3 max-w-xl w-full flex flex-col gap-2 shadow-xl"
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                aria-label="Close preview"
                className="p-1 rounded-xl hover:bg-light-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-lg">close</span>
              </button>
            </div>
            <img
              src={previewImage}
              alt="Finance attachment"
              className="w-full max-h-[75dvh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </main>
  );
};
