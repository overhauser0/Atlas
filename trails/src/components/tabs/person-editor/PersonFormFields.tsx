'use client';

import { Trash2 } from 'lucide-react';
import type { Person } from '@/types';
import type { PersonForm } from './types';

interface PersonFormFieldsProps {
  person: Person | null;
  form: PersonForm;
  isSaving: boolean;
  isDeletingPerson: boolean;
  error: string | null;
  onUpdateField: (field: keyof PersonForm, value: string) => void;
  onSave: () => void;
  onDelete: () => void;
  onCancelEdit: () => void;
}

const INPUT_CLASS = 'trails-input';

export default function PersonFormFields({
  person,
  form,
  isSaving,
  isDeletingPerson,
  error,
  onUpdateField,
  onSave,
  onDelete,
  onCancelEdit,
}: PersonFormFieldsProps) {
  return (
    <>
      <div className="space-y-5 p-5 md:p-8">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-gray-600">
            姓 <span className="text-red-500">*</span>
          </span>
          <input
            autoFocus
            required
            maxLength={255}
            value={form.family_name}
            onChange={(event) =>
              onUpdateField('family_name', event.target.value)
            }
            className={INPUT_CLASS}
            placeholder="姓"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-gray-600">名</span>
          <input
            maxLength={255}
            value={form.given_name}
            onChange={(event) =>
              onUpdateField('given_name', event.target.value)
            }
            className={INPUT_CLASS}
            placeholder="名"
          />
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-gray-600">
              姓（読み仮名）
            </span>
            <input
              maxLength={255}
              value={form.ruby_family_name}
              onChange={(event) =>
                onUpdateField('ruby_family_name', event.target.value)
              }
              className={INPUT_CLASS}
              placeholder="やまだ"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-gray-600">
              名（読み仮名）
            </span>
            <input
              maxLength={255}
              value={form.ruby_given_name}
              onChange={(event) =>
                onUpdateField('ruby_given_name', event.target.value)
              }
              className={INPUT_CLASS}
              placeholder="たろう"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-gray-600">
            タグ（カンマ区切り）
          </span>
          <input
            value={form.tags}
            onChange={(event) => onUpdateField('tags', event.target.value)}
            className={INPUT_CLASS}
            placeholder="家族, 友人, 仕事"
          />
        </label>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-gray-600">誕生日</span>
            <input
              type="date"
              value={form.birthday}
              onChange={(event) =>
                onUpdateField('birthday', event.target.value)
              }
              className={INPUT_CLASS}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-gray-600">血液型</span>
            <input
              value={form.bloodType}
              onChange={(event) =>
                onUpdateField('bloodType', event.target.value)
              }
              className={INPUT_CLASS}
              placeholder="A, Rh+"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-gray-600">メモ</span>
          <textarea
            rows={4}
            value={form.notes}
            onChange={(event) => onUpdateField('notes', event.target.value)}
            className={`${INPUT_CLASS} resize-y`}
            placeholder="メモ"
          />
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50/50 p-4">
        {person && (
          <button
            type="button"
            onClick={onDelete}
            disabled={isSaving || isDeletingPerson}
            className="mr-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            {isDeletingPerson ? '削除中...' : '人物を削除'}
          </button>
        )}
        <button
          type="button"
          onClick={onCancelEdit}
          disabled={isSaving || isDeletingPerson}
          className="trails-btn-ghost"
        >
          {person ? '編集をキャンセル' : 'キャンセル'}
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={
            isSaving ||
            isDeletingPerson ||
            form.family_name.trim().length === 0
          }
          className="trails-btn-primary px-5"
        >
          {isSaving ? '保存中...' : person ? '保存' : '登録'}
        </button>
      </div>
    </>
  );
}
