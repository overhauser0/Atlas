import { describe, it, expect } from 'vitest';
import type { Person } from '../../../../types';
import {
  formatBirthdayMonthDay,
  getBirthSchoolYear,
  getFiscalYear,
  groupPeopleByGeneration,
  parseBirthday,
} from '../personGeneration';

const makePerson = (overrides: Partial<Person>): Person => ({
  id: 'person-1',
  family_name: '山田',
  given_name: '太郎',
  ruby_family_name: 'やまだ',
  ruby_given_name: 'たろう',
  tags: null,
  immich_person_id: null,
  google_contact_id: null,
  birthday: null,
  blood_type: null,
  notes: null,
  ...overrides,
});

describe('personGeneration', () => {
  it('parses valid YYYY-MM-DD birthdays and rejects invalid values', () => {
    expect(parseBirthday('1995-07-12')).toEqual({
      year: 1995,
      month: 7,
      day: 12,
      dateKey: '1995-07-12',
    });
    expect(parseBirthday('1996-02-29')).toEqual({
      year: 1996,
      month: 2,
      day: 29,
      dateKey: '1996-02-29',
    });
    expect(parseBirthday('1995-02-29')).toBeNull();
    expect(parseBirthday('1995-04-31')).toBeNull();
    expect(parseBirthday('')).toBeNull();
    expect(parseBirthday(null)).toBeNull();
    expect(parseBirthday('1995/07/12')).toBeNull();
  });

  it('computes Japanese school years across the April 1 / April 2 boundary', () => {
    expect(getBirthSchoolYear(parseBirthday('1995-04-01')!)).toBe(1994);
    expect(getBirthSchoolYear(parseBirthday('1995-04-02')!)).toBe(1995);
    expect(getBirthSchoolYear(parseBirthday('1995-12-31')!)).toBe(1995);
    expect(getBirthSchoolYear(parseBirthday('1996-01-01')!)).toBe(1995);
    expect(getBirthSchoolYear(parseBirthday('1996-03-31')!)).toBe(1995);
    expect(getBirthSchoolYear(parseBirthday('1996-04-01')!)).toBe(1995);
    expect(getBirthSchoolYear(parseBirthday('1996-04-02')!)).toBe(1996);
  });

  it('computes fiscal year across March 31 / April 1', () => {
    expect(getFiscalYear(new Date(2026, 2, 31))).toBe(2025);
    expect(getFiscalYear(new Date(2026, 3, 1))).toBe(2026);
    expect(getFiscalYear(new Date(2026, 11, 5))).toBe(2026);
  });

  it('formats month/day without leading zeros', () => {
    expect(formatBirthdayMonthDay(parseBirthday('1995-07-02')!)).toBe('7/2');
    expect(formatBirthdayMonthDay(parseBirthday('1996-12-25')!)).toBe('12/25');
  });

  it('groups people by school year in ascending order with early-born cohort and ruby tie-breaker', () => {
    const people: Person[] = [
      makePerson({ id: 'no-bday', family_name: '未設定', birthday: null }),
      makePerson({
        id: 'p-1996-0401',
        family_name: '早生まれ',
        ruby_family_name: 'はやうまれ',
        birthday: '1996-04-01',
      }),
      makePerson({
        id: 'p-1995-0402',
        family_name: '四月二日',
        ruby_family_name: 'しがつふつか',
        birthday: '1995-04-02',
      }),
      makePerson({
        id: 'p-1995-0401',
        family_name: '一学年上',
        ruby_family_name: 'いちがくねんうえ',
        birthday: '1995-04-01',
      }),
      makePerson({
        id: 'p-same-b',
        family_name: '高橋',
        ruby_family_name: 'たかはし',
        birthday: '1995-07-12',
      }),
      makePerson({
        id: 'p-same-a',
        family_name: '青木',
        ruby_family_name: 'あおき',
        birthday: '1995-07-12',
      }),
      makePerson({
        id: 'p-1996-0402',
        family_name: '一学年下',
        ruby_family_name: 'いちがくねんした',
        birthday: '1996-04-02',
      }),
    ];

    const groups = groupPeopleByGeneration(
      people,
      'asc',
      new Date(2026, 11, 5),
    );

    expect(groups.map((g) => g.schoolYear)).toEqual([1994, 1995, 1996]);
    expect(groups.map((g) => g.fiscalYearAge)).toEqual([32, 31, 30]);
    expect(groups[0].entries.map((e) => e.person.id)).toEqual(['p-1995-0401']);
    expect(groups[1].entries.map((e) => e.person.id)).toEqual([
      'p-1995-0402',
      'p-same-a',
      'p-same-b',
      'p-1996-0401',
    ]);
    expect(groups[1].entries.map((e) => e.monthDayLabel)).toEqual([
      '4/2',
      '7/12',
      '7/12',
      '4/1',
    ]);
    expect(groups[2].entries.map((e) => e.person.id)).toEqual(['p-1996-0402']);
  });

  it('sorts both groups and entries in descending birthday order when sortOrder is desc', () => {
    const people: Person[] = [
      makePerson({ id: 'p-1995-0402', birthday: '1995-04-02' }),
      makePerson({ id: 'p-1995-1010', birthday: '1995-10-10' }),
      makePerson({ id: 'p-1996-0214', birthday: '1996-02-14' }),
      makePerson({ id: 'p-1997-0501', birthday: '1997-05-01' }),
    ];

    const groups = groupPeopleByGeneration(
      people,
      'desc',
      new Date(2026, 11, 5),
    );

    expect(groups.map((g) => g.schoolYear)).toEqual([1997, 1995]);
    expect(groups[0].entries.map((e) => e.person.id)).toEqual(['p-1997-0501']);
    expect(groups[1].entries.map((e) => e.person.id)).toEqual([
      'p-1996-0214',
      'p-1995-1010',
      'p-1995-0402',
    ]);
  });
});
