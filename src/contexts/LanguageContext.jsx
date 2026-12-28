import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { translations } from '@/lib/translations';
import { extra } from '@/lib/translationsExtra';
import { fr, enGB } from 'date-fns/locale';

let currentLocale = 'en-GB';

const patchDateLocale = (method) => {
  const original = Date.prototype[method];
  Date.prototype[method] = function (locales, options) {
    const effectiveLocale = locales === undefined ? currentLocale : locales;
    return original.call(this, effectiveLocale, options);
  };
};

patchDateLocale('toLocaleDateString');
patchDateLocale('toLocaleTimeString');
patchDateLocale('toLocaleString');

const LanguageContext = createContext(undefined);

export const LanguageProvider = ({ children }) => {
  const [language, setLanguage] = useState('en');

  useEffect(() => {
    currentLocale = language === 'fr' ? 'fr-FR' : 'en-GB';
  }, [language]);

  useEffect(() => {
    // 1. Check local storage
    const savedLang = localStorage.getItem('appLanguage');
    if (savedLang && (savedLang === 'en' || savedLang === 'fr')) {
      setLanguage(savedLang);
    } else {
      // 2. Auto-detect from browser
      const browserLang = navigator.language || navigator.userLanguage;
      if (browserLang.startsWith('fr')) {
        setLanguage('fr');
      } else {
        setLanguage('en');
      }
    }
  }, []);

  const handleSetLanguage = (lang) => {
    setLanguage(lang);
    localStorage.setItem('appLanguage', lang);
  };

  const t = (key) => {
    return translations[language][key] || extra[language][key] || key;
  };

  const locale = language === 'fr' ? 'fr-FR' : 'en-GB';
  const dateFnsLocale = language === 'fr' ? fr : enGB;

  const toDate = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const formatValue = (method, value, options) => {
    const date = toDate(value);
    if (!date) return '—';
    return date[method](locale, options);
  };

  const formatDate = (value, options = { day: 'numeric', month: 'short', year: 'numeric' }) =>
    formatValue('toLocaleDateString', value, options);
  const formatTime = (value, options) => formatValue('toLocaleTimeString', value, options);
  const formatDateTime = (value, options) => formatValue('toLocaleString', value, options);

  const value = useMemo(
    () => ({ language, setLanguage: handleSetLanguage, t, locale, dateFnsLocale, formatDate, formatTime, formatDateTime }),
    [language, t, locale, dateFnsLocale, formatDate, formatTime, formatDateTime]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};