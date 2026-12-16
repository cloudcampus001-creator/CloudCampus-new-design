import React from 'react';
import ChatInterface from '@/components/ChatInterface';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';
import useFillHeight from '@/hooks/useFillHeight';

const ChatPage = () => {
  const { t } = useLanguage();
  const [boxRef, boxHeight] = useFillHeight();

  // userId for parents = student matricule (set by saveSession + mirrored to localStorage)
  // Fall back to studentMatricule in case userId wasn't mirrored (old session edge case)
  const userId =
    localStorage.getItem('userId') ||
    localStorage.getItem('studentMatricule') ||
    '';

  const studentName = localStorage.getItem('studentName') || '';
  const userName    = localStorage.getItem('userName')    || '';
  const classId     = localStorage.getItem('classId')     || '';
  const schoolId    = localStorage.getItem('schoolId')    || '';

  // Parse schoolId robustly — parseInt returns NaN on '' or null
  const parsedSchoolId = schoolId ? parseInt(schoolId, 10) : null;
  const parsedClassId  = classId  ? parseInt(classId,  10) : null;

  // Display name shown in conversations — prefer explicit userName, fall back to constructed
  const identityName = userName || `${t('parentOf')} ${studentName}`;

  const relatedContext = {
    classId:  Number.isFinite(parsedClassId)  ? parsedClassId  : null,
    schoolId: Number.isFinite(parsedSchoolId) ? parsedSchoolId : null,
  };

  return (
    <>
      <Helmet>
        <title>{t('chat')} - {t('role_parent')}</title>
        <meta name="description" content={t('chatWelcomeDesc')} />
      </Helmet>
      <div ref={boxRef} style={{ height: boxHeight ?? undefined }} className="-mx-4 -mt-4 min-h-[420px] overflow-hidden bg-card lg:mx-0 lg:mt-0 lg:rounded-2xl lg:border lg:border-border lg:shadow-sm">
        <ChatInterface
          currentUserRole="parent"
          currentUserId={userId}
          currentUserName={identityName}
          relatedContext={relatedContext}
        />
      </div>
    </>
  );
};

export default ChatPage;
