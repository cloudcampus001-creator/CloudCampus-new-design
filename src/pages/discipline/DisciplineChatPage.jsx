import React from 'react';
import ChatInterface from '@/components/ChatInterface';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import useFillHeight from '@/hooks/useFillHeight';

const DisciplineChatPage = () => {
  const { t } = useLanguage();
  const [boxRef, boxHeight] = useFillHeight();
  const userId = localStorage.getItem('userId');
  const schoolId = localStorage.getItem('schoolId');

  const identityName = "Discipline Master";
  const role = "discipline";

  const relatedContext = {
    schoolId: schoolId ? parseInt(schoolId) : null,
  };

  return (
    <>
      <Helmet>
        <title>{t('chat')} - {t('role_dm')}</title>
        <meta name="description" content={t('chatWelcomeDesc')} />
      </Helmet>
      <div ref={boxRef} style={{ height: boxHeight ?? undefined }} className="-mx-4 -mt-4 min-h-[420px] overflow-hidden bg-card lg:mx-0 lg:mt-0 lg:rounded-2xl lg:border lg:border-border lg:shadow-sm">
        <ChatInterface
          currentUserRole={role}
          currentUserId={userId}
          currentUserName={identityName}
          relatedContext={relatedContext}
        />
      </div>
    </>
  );
};

export default DisciplineChatPage;
