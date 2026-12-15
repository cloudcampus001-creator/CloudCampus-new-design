import React from 'react';
import ChatInterface from '@/components/ChatInterface';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';

const ChatPage = () => {
  const { t } = useLanguage();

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
      <div className="h-[calc(100dvh-12rem)] lg:h-[calc(100dvh-7rem)] overflow-hidden rounded-xl border border-border bg-card">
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
