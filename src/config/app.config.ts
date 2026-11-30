/**
 * ONE FILE TO RE-SKIN THE PRODUCT.
 * Brand, palette, language, modules and role access all read from here.
 */
export type Language = 'en' | 'ar';
export type ModuleKey = 'dashboard' | 'students' | 'classes' | 'attendance' | 'grades' | 'fees' | 'reports' | 'settings';

export const appConfig = {
  brand: {
    name: 'Fasl',
    nameAr: 'فصل',
    product: 'Academy',
    productAr: 'الأكاديمية',
    tagline: 'Students, classes, registers and fees in one place',
    taglineAr: 'الطلاب والفصول والحضور والمصروفات في مكان واحد',
    logoMark: import.meta.env.BASE_URL + 'logo-mark.svg',
    supportEmail: 'hello@fasl.example',
  },

  theme: {
    light: {
      primary: '262 58% 42%',
      primaryForeground: '0 0% 100%',
      primarySoft: '262 60% 96%',
      accent: '262 55% 94%',
      accentForeground: '262 58% 32%',
      background: '250 20% 98%',
      ring: '262 58% 42%',
    },
    dark: {
      primary: '262 70% 72%',
      primaryForeground: '262 40% 10%',
      primarySoft: '262 30% 20%',
      accent: '260 24% 20%',
      accentForeground: '262 70% 86%',
      background: '255 14% 7%',
      ring: '262 70% 72%',
    },
    radius: '0.75rem',
  },

  locale: {
    default: 'en' as Language,
    supported: ['en', 'ar'] as Language[],
    rtl: ['ar'] as Language[],
    direction: { en: 'ltr', ar: 'rtl' } as Record<Language, 'ltr' | 'rtl'>,
  },

  currency: { code: 'EGP', symbol: 'EGP', locale: 'en-EG' },

  modules: {
    dashboard: true,
    students: true,
    classes: true,
    attendance: true,
    grades: true,
    fees: true,
    reports: true,
    settings: true,
  } as Record<ModuleKey, boolean>,

  roleModules: {
    admin: ['dashboard', 'students', 'classes', 'attendance', 'grades', 'fees', 'reports', 'settings'],
    teacher: ['dashboard', 'students', 'classes', 'attendance', 'grades'],
    accountant: ['dashboard', 'students', 'fees', 'reports'],
  } as Record<string, ModuleKey[]>,

  sampleData: {
    enabled: true,
    text: 'Sample data: a demo academy with fictional students, registers and fees. No real payment is taken and nothing is emailed to guardians.',
    textAr: 'بيانات تجريبية: أكاديمية وهمية بطلاب وسجلات ومصروفات خيالية. لا يتم تحصيل أي مبلغ فعلي ولا تُرسل رسائل لأولياء الأمور.',
  },
};

export type AppConfig = typeof appConfig;
