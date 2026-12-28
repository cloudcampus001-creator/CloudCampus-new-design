import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { GraduationCap, Upload } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { ListCard, ListRow } from '@/components/ui/kit';

/* Holding page until the Academic tab is designed: keeps marks and publishing reachable. */
const AcademicPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  return (
    <>
      <Helmet><title>{t('th_academic')} · CloudCampus</title></Helmet>
      <h1 className="mb-4 text-xl font-bold">{t('th_academic')}</h1>
      <ListCard>
        <ListRow icon={GraduationCap} title={t('marks')} onClick={() => navigate('/dashboard/teacher/marks')} />
        <ListRow icon={Upload} title={t('publish')} onClick={() => navigate('/dashboard/teacher/publish')} />
      </ListCard>
    </>
  );
};

export default AcademicPage;
