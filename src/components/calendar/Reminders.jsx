import { useCallback } from 'react';
import useReminders from '@/lib/calendar/reminders';
import { useToast } from '@/components/ui/use-toast';
import { useLanguage } from '@/contexts/LanguageContext';

const Reminders = () => {
  const { toast } = useToast();
  const { t } = useLanguage();
  useReminders(useCallback((item) => {
    toast({ title: `${t('cal_reminder')}: ${item.title}`, description: [item.start, item.location].filter(Boolean).join(' · ') });
  }, [toast])); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
};

export default Reminders;
