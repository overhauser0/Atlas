'use client';

import { Loader2, MapPin, UserRoundPlus } from 'lucide-react';
import { formatPersonName } from '@/utils/person';
import type { ImmichMatchedPerson } from './immichUtils';

interface ImmichSuggestionsBarProps {
  isSavedPiece: boolean;
  unlinkedPeople: ImmichMatchedPerson[];
  isBulkLinkingPeople: boolean;
  busyPersonIds: Set<string>;
  onLinkSinglePerson: (person: ImmichMatchedPerson) => void;
  onLinkAllPeople: () => void;
  suggestedPrefs: string[];
  onAddSinglePref: (pref: string) => void;
  onAddAllPrefs: () => void;
}

export default function ImmichSuggestionsBar({
  isSavedPiece,
  unlinkedPeople,
  isBulkLinkingPeople,
  busyPersonIds,
  onLinkSinglePerson,
  onLinkAllPeople,
  suggestedPrefs,
  onAddSinglePref,
  onAddAllPrefs,
}: ImmichSuggestionsBarProps) {
  return (
    <>
      {/* 顔認識からの人物提案 */}
      {isSavedPiece && unlinkedPeople.length > 0 && (
        <div className="space-y-2 border-t border-gray-100 pt-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500">
              <UserRoundPlus className="w-3.5 h-3.5 text-primary-500" />
              <span>写真に写っている人物（追加候補）</span>
            </div>
            {unlinkedPeople.length > 1 && (
              <button
                type="button"
                disabled={isBulkLinkingPeople}
                onClick={onLinkAllPeople}
                className="text-[11px] font-bold text-primary-600 hover:text-primary-700 disabled:opacity-50"
              >
                {isBulkLinkingPeople ? '紐づけ中...' : 'すべて紐づけ'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unlinkedPeople.map((person) => {
              const isBusy = isBulkLinkingPeople || busyPersonIds.has(person.id);
              return (
                <button
                  key={person.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onLinkSinglePerson(person)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-primary-200/80 bg-primary-50/60 px-2.5 py-1 text-xs font-semibold text-primary-700 hover:bg-primary-100 disabled:opacity-50 transition-colors"
                >
                  {isBusy ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <span>+</span>
                  )}
                  <span>{formatPersonName(person)}</span>
                  <span className="text-[10px] font-mono text-primary-500">
                    {person.photoCount}枚
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* EXIF からの都道府県提案 */}
      {suggestedPrefs.length > 0 && (
        <div className="space-y-2 border-t border-gray-100 pt-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500">
              <MapPin className="w-3.5 h-3.5 text-sky-500" />
              <span>写真の撮影地（都道府県候補）</span>
            </div>
            {suggestedPrefs.length > 1 && (
              <button
                type="button"
                onClick={onAddAllPrefs}
                className="text-[11px] font-bold text-sky-600 hover:text-sky-700"
              >
                すべて追加
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {suggestedPrefs.map((pref) => (
              <button
                key={pref}
                type="button"
                onClick={() => onAddSinglePref(pref)}
                className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 transition-colors"
              >
                <span>+</span>
                <span>{pref}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
