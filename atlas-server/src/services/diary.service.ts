// atlas-server/src/services/diary.service.ts

import {
  CreateDiaryInput,
  DiaryRangeQuery,
  UpdateDiaryInput,
} from '../models/diary.model';
import * as diaryRepo from '../repositories/diary.repository';
import { broadcast } from '../utils/websocket';

/** JST 基準の今日の日付（YYYY-MM-DD）を取得する。 */
export const getTodayJstDateKey = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

/** ローカルDBに保存されている日記一覧を取得する。 */
export const getDiaries = async (range: DiaryRangeQuery) => {
  return await diaryRepo.getDiaries(range);
};

/** 指定日（省略時はJST今日）の過去年同月日の日記を取得する。 */
export const getOnThisDayDiaries = async (targetDate?: string) => {
  const dateKey = targetDate || getTodayJstDateKey();
  const [yearStr, monthStr, dayStr] = dateKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const diaries = await diaryRepo.getDiariesByMonthDay(month, day, year);
  return { date: dateKey, diaries };
};

/** 指定した日付の日記を取得する。 */
export const getDiaryByDate = async (date: string) => {
  return await diaryRepo.getDiaryByDate(date);
};

/** 日記を日付で作成または上書きする。 */
export const upsertDiary = async (payload: CreateDiaryInput) => {
  const diary = await diaryRepo.upsertDiary(payload);
  broadcast(JSON.stringify({ type: 'REFRESH_DIARIES' }));
  return diary;
};

/** 日付指定で日記を部分更新する。 */
export const updateDiaryByDate = async (
  date: string,
  payload: UpdateDiaryInput,
) => {
  const diary = await diaryRepo.updateDiaryByDate(date, payload);
  if (diary) {
    broadcast(JSON.stringify({ type: 'REFRESH_DIARIES' }));
  }
  return diary;
};
