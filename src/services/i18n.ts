export type AppLanguage = 'en' | 'hi' | 'te';

export const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी (Hindi)',
  te: 'తెలుగు (Telugu)',
};

const DICT: Record<AppLanguage, Record<string, string>> = {
  en: {
    startShift: 'Start shift',
    checkIn: 'Complete check-in',
    actionPlan: 'Safety plan',
    history: 'History & settings',
    emergencyLine: 'Emergency 112',
    offlineNote: 'Offline mode active — saved locally on this device.',
    sampleDataNotice: 'Sample data',
    finishShift: 'Finish shift',
    buddyDashboard: 'Buddy dashboard',
    followups: 'Follow-ups',
  },
  hi: {
    startShift: 'शिफ्ट शुरू करें',
    checkIn: 'चेक-इन करें',
    actionPlan: 'सुरक्षा योजना',
    history: 'इतिहास और सेटिंग्स',
    emergencyLine: 'आपातकाल 112',
    offlineNote: 'ऑफ़लाइन मोड चालू — जानकारी इस फ़ोन में सुरक्षित है।',
    sampleDataNotice: 'नमूना डेटा',
    finishShift: 'शिफ्ट समाप्त करें',
    buddyDashboard: 'बडी डैशबोर्ड',
    followups: 'फ़ॉलो-अप',
  },
  te: {
    startShift: 'షిఫ్ట్ ప్రారంభించండి',
    checkIn: 'చెక్-ఇన్ చేయండి',
    actionPlan: 'భద్రతా ప్రణాళిక',
    history: 'చరిత్ర & సెట్టింగ్స్',
    emergencyLine: 'అత్యవసర 112',
    offlineNote: 'ఆఫ్‌లైన్ మోడ్‌లో ఉంది — ఈ పరికరంలో సేవ్ అవుతుంది.',
    sampleDataNotice: 'నమూనా డేటా',
    finishShift: 'షిఫ్ట్ ముగించండి',
    buddyDashboard: 'బడ్డీ డ్యాష్‌బోర్డ్',
    followups: 'ఫాలో-అప్స్',
  },
};

export function t(lang: AppLanguage, key: string): string {
  return DICT[lang]?.[key] || DICT.en[key] || key;
}

export const CATEGORY_LABELS: Record<string, string> = {
  delivery: 'Delivery rider',
  security: 'Security guard',
  construction: 'Construction worker',
  sanitation: 'Sanitation crew',
  other_outdoor: 'Other outdoor shift',
};

export const ACTION_TAKEN_LABELS: Record<string, string> = {
  sent_message: 'Sent text message',
  called_worker: 'Placed voice call (no answer yet)',
  spoke_with_worker: 'Spoke with worker directly',
  contacted_supervisor: 'Contacted shift supervisor',
  checked_shelter_break: 'Confirmed worker at warm shelter break',
  called_emergency_112: 'Escalated to emergency 112',
};
