import React, { useEffect, useState } from 'react';
import ChatInterface from '@/components/ChatInterface';
import { Helmet } from 'react-helmet';
import { supabase } from '@/lib/customSupabaseClient';
import { useLanguage } from '@/contexts/LanguageContext';
import useFillHeight from '@/hooks/useFillHeight';

const VPChatPage = ({ selectedClass }) => {
  const { t } = useLanguage();
  const [boxRef, boxHeight] = useFillHeight();
  const userId = localStorage.getItem('userId');
  const schoolId = localStorage.getItem('schoolId');

  const [classesManaging, setClassesManaging] = useState([]);

  useEffect(() => {
    const fetchVPDetails = async () => {
      if (!userId) return;
      const { data } = await supabase
        .from('vice_principals')
        .select('classes_managing')
        .eq('id', userId)
        .single();
      if (data && data.classes_managing) {
        setClassesManaging(data.classes_managing);
      }
    };
    fetchVPDetails();
  }, [userId]);

  const identityName = "Vice Principal";
  const role = "vice_principal";

  const relatedContext = {
    schoolId: schoolId ? parseInt(schoolId) : null,
    classesManaging: classesManaging,
    classId: selectedClass,
  };

  return (
    <>
      <Helmet>
        <title>{t('chat')} - {t('role_vp')}</title>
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

export default VPChatPage;
