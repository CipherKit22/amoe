import React from 'react';
import { type Language } from '../i18n/translations';

interface DetailModalProps {
  infoTopic: string | null;
  language: Language;
  onClose: () => void;
}

const INFO_COPY: Record<string, { title: { my: string; en: string }; body: { my: string; en: string } }> = {
  'About Us': {
    title: { my: 'AMoe-အမိုး အကြောင်း', en: 'About AMoe-အမိုး' },
    body: {
      my: 'AMoe-အမိုး သည် မြန်မာမိသားစုများ နေ့စဉ်အိမ်မှုဘဝအတွေ့အကြုံများကို မျှဝေသင်ယူနိုင်ပြီး မိသားစုဝင်အားလုံး တာဝန်များကို မျှတစွာ ခွဲဝေဆောင်ရွက်နိုင်ရန် ဖန်တီးထားသော နွေးထွေးသည့် အသိုင်းအဝိုင်း ပလက်ဖောင်း ဖြစ်ပါသည်။',
      en: 'AMoe-အမိုး is a warm community platform built to help Myanmar families share everyday home wisdom and coordinate household responsibilities fairly together.',
    },
  },
  'Community Guidelines': {
    title: { my: 'အသိုင်းအဝိုင်း စည်းမျဉ်းများ', en: 'Community Guidelines' },
    body: {
      my: 'တစ်ဦးကိုတစ်ဦး လေးစားစွာ ဆွေးနွေးပါ။ အပြုသဘောဆောင်သော အကြံဉာဏ်များသာ မျှဝေပါ။ ကိုယ်ရေးကိုယ်တာ အချက်အလက်များကို ကာကွယ်ပါ။',
      en: 'Treat every member with respect, share constructive support, and protect everyone’s personal privacy.',
    },
  },
  'Privacy Policy': {
    title: { my: 'ကိုယ်ရေးအချက်အလက် မူဝါဒ', en: 'Privacy Policy' },
    body: {
      my: 'သင်၏ မိသားစုတာဝန်များနှင့် အမည်မဖော်ဘဲ မေးမြန်းထားသော ဆွေးနွေးမှုများကို လျှို့ဝှက်လုံခြုံစွာ ထိန်းသိမ်းထားပါသည်။',
      en: 'Your household records and anonymous forum posts are stored securely in your private Supabase database.',
    },
  },
  'Terms of Service': {
    title: { my: 'အသုံးပြုမှု စည်းကမ်းချက်များ', en: 'Terms of Service' },
    body: {
      my: 'AMoe-အမိုး ကို မိသားစုနှင့် အသိုင်းအဝိုင်းအတွက် ဘေးကင်းပျော်ရွှင်သော နေရာအဖြစ် အတူတကွ ထိန်းသိမ်းကြပါစို့။',
      en: 'Let us keep AMoe-အမိုး a safe, welcoming, and supportive place for families and communities.',
    },
  },
  Contact: {
    title: { my: 'ဆက်သွယ်ရန်', en: 'Contact Us' },
    body: {
      my: 'အကြံပြုချက်များနှင့် အကူအညီလိုအပ်ပါက community@eainshinma.mm သို့ ဆက်သွယ်နိုင်ပါသည်။',
      en: 'Reach out anytime at community@eainshinma.mm for feedback or community support.',
    },
  },
};

export const DetailModal: React.FC<DetailModalProps> = ({
  infoTopic,
  language,
  onClose,
}) => {
  if (!infoTopic) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-light-on-surface/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div className="bg-white border border-light-outline-variant rounded-2xl max-w-2xl w-full p-4 sm:p-6 flex flex-col gap-4 sm:gap-5 shadow-xl max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-light-outline-variant">
          <h2 className="font-display text-headline-sm text-light-on-surface">
            {INFO_COPY[infoTopic]?.title[language] ?? infoTopic}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-gutter-xs rounded-sm text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg">close</span>
          </button>
        </div>

        <p className="text-body-lg text-light-on-surface">
          {INFO_COPY[infoTopic]?.body[language] ?? ''}
        </p>
      </div>
    </div>
  );
};
