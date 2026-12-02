import React from 'react';
import { Button, Modal } from './ui';
import { useI18n } from '../i18n/I18nProvider';

export default function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel,
  isLoading = false,
  onConfirm,
  onCancel,
}) {
  const { t } = useI18n();

  return (
    <Modal isOpen={isOpen} title={title} onClose={onCancel} maxWidth="max-w-md">
      <div className="px-5 py-4 text-sm leading-relaxed text-zinc-600">
        {message}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50/70 px-5 py-3 rounded-b-lg">
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel}
          disabled={isLoading}
        >
          {cancelLabel || t('modals.confirm.defaultCancel')}
        </Button>
        <Button
          type="button"
          variant="danger"
          onClick={onConfirm}
          disabled={isLoading}
        >
          {isLoading
            ? t('modals.confirm.resetting')
            : confirmLabel || t('modals.confirm.defaultConfirm')}
        </Button>
      </div>
    </Modal>
  );
}
