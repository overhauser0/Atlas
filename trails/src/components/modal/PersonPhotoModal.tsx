'use client';

import { Camera } from 'lucide-react';
import AssetGalleryModal from './AssetGalleryModal';

interface PersonPhotoModalProps {
  isOpen: boolean;
  personId: string | null;
  personName: string;
  onClose: () => void;
}

export default function PersonPhotoModal({
  isOpen,
  personId,
  personName,
  onClose,
}: PersonPhotoModalProps) {
  return (
    <AssetGalleryModal
      isOpen={isOpen}
      query={personId ? { personId } : null}
      title={`${personName}の写真`}
      titleId="person-photo-title"
      icon={<Camera />}
      emptyMessage="この人物の写真はありません"
      zIndexClass="z-[60]"
      onClose={onClose}
    />
  );
}
