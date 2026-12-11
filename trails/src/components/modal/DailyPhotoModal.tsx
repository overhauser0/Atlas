'use client';

import { Aperture } from 'lucide-react';
import AssetGalleryModal from './AssetGalleryModal';

interface DailyPhotoModalProps {
  isOpen: boolean;
  date: string | null;
  onClose: () => void;
}

export default function DailyPhotoModal({
  isOpen,
  date,
  onClose,
}: DailyPhotoModalProps) {
  return (
    <AssetGalleryModal
      isOpen={isOpen}
      query={date ? { date } : null}
      title={`${date ?? ''} の写真`}
      titleId="daily-photo-title"
      icon={<Aperture />}
      emptyMessage="この日の写真はありません"
      zIndexClass="z-50"
      onClose={onClose}
    />
  );
}
