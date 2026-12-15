import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Bell } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Helmet } from 'react-helmet';
import { useLanguage } from '@/contexts/LanguageContext';

const NotificationsPage = () => {
  const { t } = useLanguage();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const studentMatricule = localStorage.getItem('studentMatricule');
  const classId = localStorage.getItem('classId');
  const schoolId = localStorage.getItem('schoolId');

  useEffect(() => {
    fetchNotifications();
  }, []);

  const fetchNotifications = async () => {
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('school_id', schoolId)
        .or(`target_type.eq.school,target_type.eq.class,target_type.eq.parent`)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const filtered = data.filter(notif =>
        notif.target_type === 'school' ||
        (notif.target_type === 'class' && notif.target_id === parseInt(classId)) ||
        (notif.target_type === 'parent' && notif.target_id === studentMatricule)
      );

      setNotifications(filtered);
    } catch (error) {
      console.error('Error fetching notifications:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Helmet>
        <title>{t('notificationsPageTitle')}</title>
        <meta name="description" content={t('notificationsPageDesc')} />
      </Helmet>

      <div className="max-w-3xl mx-auto space-y-4">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <h1 className="text-xl font-display font-semibold tracking-tight mb-4">{t('notifications')}</h1>

          {loading ? (
            <div className="text-center text-muted-foreground py-12">{t('notificationsLoading')}</div>
          ) : notifications.length === 0 ? (
            <div className="bg-card border border-border rounded-xl p-10 text-center">
              <Bell className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
              <h2 className="text-lg font-semibold mb-1">{t('notificationsAllCaughtUp')}</h2>
              <p className="text-sm text-muted-foreground">{t('notificationsEmptyDesc')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((notification, index) => (
                <motion.div
                  key={notification.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className="bg-card border border-border rounded-xl p-4 hover:bg-muted transition-colors"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                      <Bell className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-medium mb-1">{notification.title}</h3>
                      <p className="text-sm text-muted-foreground mb-2">{notification.content}</p>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                        <span>{t('notificationsFrom').replace('{name}', notification.sender_name).replace('{role}', notification.sender_role)}</span>
                        <span>•</span>
                        <span>{new Date(notification.created_at).toLocaleDateString()}</span>
                      </div>
                      {notification.file_url && (
                        <a
                          href={notification.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block mt-3 text-sm text-primary hover:underline"
                        >
                          {t('viewAttachment')}
                        </a>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </motion.div>
      </div>
    </>
  );
};

export default NotificationsPage;
