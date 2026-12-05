'use client';

import { useEffect } from 'react';
import useSWR from 'swr';
import { atlasFetch } from '@atlas/shared/api';
import { getDateFullString } from '@atlas/shared/date';
import type { DiaryItem } from '@/types';

interface OnThisDayDiariesResponse {
  date: string;
  diaries: DiaryItem[];
}

interface ImmichCachedStatsResponse {
  data?: {
    dailyCounts?: Record<string, number>;
  } | null;
}

const fetchOnThisDayDiaries = async (dateKey: string): Promise<DiaryItem[]> => {
  const res = await atlasFetch(
    `/diaries/on-this-day?date=${encodeURIComponent(dateKey)}`,
    { method: 'GET' },
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch on-this-day diaries (${res.status})`);
  }
  const json = (await res.json()) as OnThisDayDiariesResponse;
  return Array.isArray(json.diaries) ? json.diaries : [];
};

const fetchCachedDailyCounts = async (): Promise<Record<string, number> | null> => {
  const res = await atlasFetch('/immich/stats?cacheOnly=true', {
    method: 'GET',
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch cached immich stats (${res.status})`);
  }
  const json = (await res.json()) as ImmichCachedStatsResponse;
  return json.data?.dailyCounts ?? null;
};

/**
 * 過去の今日（On This Day）用の日記データと、キャッシュ済み撮影枚数（Immich 通信なし）を取得する。
 */
export function useOnThisDay() {
  const todayKey = getDateFullString(new Date(), 'hyphen');

  const {
    data: diaries = [],
    isLoading: isDiariesLoading,
    mutate: mutateDiaries,
  } = useSWR(['/diaries/on-this-day', todayKey], ([, date]) =>
    fetchOnThisDayDiaries(date),
  );

  const { data: dailyCounts = null, isLoading: isCountsLoading } = useSWR(
    '/immich/stats?cacheOnly=true',
    fetchCachedDailyCounts,
  );

  useEffect(() => {
    const handleRefreshDiaries = () => {
      void mutateDiaries();
    };
    window.addEventListener('refresh_diaries', handleRefreshDiaries);
    return () => {
      window.removeEventListener('refresh_diaries', handleRefreshDiaries);
    };
  }, [mutateDiaries]);

  return {
    todayKey,
    diaries,
    dailyCounts,
    isLoading: isDiariesLoading && isCountsLoading,
  };
}
