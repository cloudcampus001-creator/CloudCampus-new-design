import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

/*
 * Popup used across the teacher account: frosted background, rounded card,
 * optional icon, title, message and actions.
 */
const Popup = ({ open, onClose, icon: Icon, tone = 'primary', title, description, children }) => {
  const { t } = useLanguage();
  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="popup-overlay fixed inset-0 z-[70]" />
        <Dialog.Content {...(description ? {} : { 'aria-describedby': undefined })}
          className="popup-card fixed left-1/2 top-1/2 z-[71] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-[28px] border border-border bg-card p-6 text-card-foreground shadow-[0_24px_64px_-12px_rgb(0_0_0/0.4)]">
          <Dialog.Close aria-label={t('th_close')}
            className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-muted text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="h-4 w-4" />
          </Dialog.Close>
          {Icon && (
            <span className={`mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full ${tone === 'danger' ? 'bg-bad-soft text-bad' : 'bg-primary-soft text-primary'}`}>
              <Icon className="h-7 w-7" />
            </span>
          )}
          <Dialog.Title className={`text-xl font-bold leading-snug ${Icon ? 'text-center' : 'pr-10'}`}>{title}</Dialog.Title>
          {description && (
            <Dialog.Description className={`mt-2 text-sm text-muted-foreground ${Icon ? 'text-center' : ''}`}>{description}</Dialog.Description>
          )}
          {children && <div className="mt-6">{children}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

export const PopupButtons = ({ cancelLabel, onCancel, confirmLabel, onConfirm, tone = 'primary' }) => (
  <div className="grid grid-cols-2 gap-3">
    <button type="button" onClick={onCancel}
      className="min-h-[48px] rounded-full bg-muted text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {cancelLabel}
    </button>
    <button type="button" onClick={onConfirm}
      className={`min-h-[48px] rounded-full text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${tone === 'danger' ? 'bg-destructive text-destructive-foreground' : 'bg-board text-white'}`}>
      {confirmLabel}
    </button>
  </div>
);

export default Popup;
