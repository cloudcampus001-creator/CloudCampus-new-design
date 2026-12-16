import React, { useEffect, useState } from 'react';
import ChatInterface from '@/components/ChatInterface';
import { Helmet } from 'react-helmet';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import useFillHeight from '@/hooks/useFillHeight';

const TeacherChatPage = () => {
  const { t } = useLanguage();
  const [boxRef, boxHeight] = useFillHeight();
  const userId = localStorage.getItem('userId');
  const userName = localStorage.getItem('userName');
  const schoolId = localStorage.getItem('schoolId');

  const [identityName, setIdentityName] = useState(`${userName} (${t('role_teacher')})`);
  const [classesTeaching, setClassesTeaching] = useState([]);

  useEffect(() => {
    const fetchTeacherDetails = async () => {
      if (!userId) return;
      const { data } = await supabase
        .from('teachers')
        .select('subjects, classes_teaching')
        .eq('id', userId)
        .single();

      if (data) {
        if (data.subjects && data.subjects.length > 0) {
          const subjectsStr = data.subjects.join(' & ');
          setIdentityName(`${subjectsStr} ${t('subjectTeacher')}`);
        }
        if (data.classes_teaching) {
          setClassesTeaching(data.classes_teaching);
        }
      }
    };
    fetchTeacherDetails();
  }, [userId, t]);

  const role = 'teacher';

  const relatedContext = {
    schoolId: schoolId ? parseInt(schoolId) : null,
    classesTeaching: classesTeaching,
  };

  return (
    <>
      <Helmet>
        <title>{t('chat')} - {t('role_teacher')}</title>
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

export default TeacherChatPage;
