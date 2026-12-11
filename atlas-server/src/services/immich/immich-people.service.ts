// atlas-server/src/services/immich/immich-people.service.ts

import * as personRepository from '../../repositories/person.repository';
import type {
  ImmichHidePeopleResult,
  ImmichMatchedPerson,
  ImmichMergePeopleResult,
  ImmichSimilarAtlasPerson,
  ImmichUnnamedPeoplePage,
  ImmichUnnamedPeopleQuery,
  ImmichUnnamedPerson,
} from '../../models/immich.model';
import type { SearchAssetResult } from './immich-assets.service';
import { immichFetch, ImmichServiceError } from './immich.client';

interface RawImmichPersonListItem {
  id?: unknown;
  name?: unknown;
  birthDate?: unknown;
  isHidden?: unknown;
  thumbnailPath?: unknown;
}

const extractImmichPeoplePayload = (
  payload: unknown,
): { items: RawImmichPersonListItem[]; hasNextPage?: boolean } => {
  if (Array.isArray(payload)) {
    return { items: payload as RawImmichPersonListItem[] };
  }
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'people' in payload &&
    Array.isArray((payload as { people?: unknown }).people)
  ) {
    const obj = payload as {
      people: RawImmichPersonListItem[];
      hasNextPage?: unknown;
    };
    return {
      items: obj.people,
      hasNextPage:
        typeof obj.hasNextPage === 'boolean' ? obj.hasNextPage : undefined,
    };
  }
  throw new ImmichServiceError(
    502,
    'Immich people response has an invalid format',
  );
};

/** Atlas側の人物情報をImmichへ反映する。Immichからの取得は行わない。 */
export async function updateImmichPerson(
  personId: string,
  person: { name: string; birthday: string | null },
) {
  const response = await immichFetch(
    `/people/${encodeURIComponent(personId)}`,
    {
      method: 'PATCH',
      body: {
        name: person.name,
        birthDate: person.birthday,
      },
    },
  );

  if (!response.ok) {
    throw new ImmichServiceError(
      502,
      `Immich person update failed (${response.status})`,
    );
  }

  return { personId, name: person.name, birthday: person.birthday };
}

/** 名前完全一致で Immich の人物を検索する。 */
export async function searchImmichPeopleByName(searchTerm: string) {
  const response = await immichFetch('/people');
  if (!response.ok) {
    throw new ImmichServiceError(
      502,
      `Immich people request failed (${response.status})`,
    );
  }

  const payload: unknown = await response.json();
  const { items: people } = extractImmichPeoplePayload(payload);

  return people.flatMap((person) => {
    if (typeof person !== 'object' || person === null || !('name' in person)) {
      throw new ImmichServiceError(
        502,
        'Immich person response has an invalid format',
      );
    }

    const { id, name, birthDate } = person;
    if (
      typeof id !== 'string' ||
      typeof name !== 'string' ||
      (birthDate != null && typeof birthDate !== 'string')
    ) {
      throw new ImmichServiceError(
        502,
        'Immich person response has an invalid format',
      );
    }

    const fullName = name.trim();
    if (fullName !== searchTerm) return [];

    const [family_name, ...givenNameParts] = fullName.split(/\s+/);
    if (!family_name) return [];

    return [
      {
        family_name,
        given_name: givenNameParts.join(' ') || null,
        birthday: birthDate ?? null,
        immich_person_id: id,
      },
    ];
  });
}

/** 検索結果アセットに含まれる Immich 人物 ID を Atlas の人物データと突合する。 */
export async function matchImmichPeopleToAtlas(
  assets: SearchAssetResult[],
): Promise<ImmichMatchedPerson[]> {
  const countsByImmichPersonId = new Map<string, number>();

  for (const asset of assets) {
    if (!asset.people || asset.people.length === 0) continue;
    const seenInAsset = new Set<string>();
    for (const person of asset.people) {
      if (!person.id || seenInAsset.has(person.id)) continue;
      seenInAsset.add(person.id);
      countsByImmichPersonId.set(
        person.id,
        (countsByImmichPersonId.get(person.id) ?? 0) + 1,
      );
    }
  }

  if (countsByImmichPersonId.size === 0) return [];

  const atlasPeople = await personRepository.getPeople();
  const matched: ImmichMatchedPerson[] = [];

  for (const person of atlasPeople) {
    if (!person.immich_person_id) continue;
    const photoCount = countsByImmichPersonId.get(person.immich_person_id);
    if (!photoCount) continue;
    matched.push({
      id: person.id,
      family_name: person.family_name,
      given_name: person.given_name,
      immich_person_id: person.immich_person_id,
      photoCount,
    });
  }

  return matched.sort(
    (a, b) =>
      b.photoCount - a.photoCount ||
      a.family_name.localeCompare(b.family_name, 'ja'),
  );
}

/** Immich から名前未設定（かつ非表示でない）の人物をページング取得する。 */
export async function getUnnamedImmichPeople(
  query: Partial<ImmichUnnamedPeopleQuery> = {},
): Promise<ImmichUnnamedPeoplePage> {
  const page = Math.max(1, query.page ?? 1);
  const size = Math.min(200, Math.max(1, query.size ?? 48));

  const skipCount = (page - 1) * size;
  const targetNeed = skipCount + size + 1;
  const collected: ImmichUnnamedPerson[] = [];
  const seenIds = new Set<string>();

  const immichPageSize = 500;
  const maxImmichPages = 10;
  let immichPage = 1;
  let reachedEnd = false;

  while (immichPage <= maxImmichPages && collected.length < targetNeed) {
    const params = new URLSearchParams({
      withHidden: 'false',
      page: String(immichPage),
      size: String(immichPageSize),
    });

    const res = await immichFetch(`/people?${params.toString()}`);

    if (!res.ok) {
      throw new ImmichServiceError(
        502,
        `Immich people request failed (${res.status})`,
      );
    }

    const payload: unknown = await res.json();
    const { items, hasNextPage } = extractImmichPeoplePayload(payload);

    for (const person of items) {
      if (typeof person?.id !== 'string' || !person.id) continue;
      if (seenIds.has(person.id)) continue;
      seenIds.add(person.id);

      const isHidden = Boolean(person.isHidden);
      const name = typeof person.name === 'string' ? person.name.trim() : '';
      if (isHidden || name.length > 0) continue;

      collected.push({
        id: person.id,
        thumbnailPath:
          typeof person.thumbnailPath === 'string'
            ? person.thumbnailPath
            : null,
        isHidden: false,
      });
    }

    if (
      hasNextPage === false ||
      items.length === 0 ||
      (hasNextPage === undefined && items.length < immichPageSize)
    ) {
      reachedEnd = true;
      break;
    }

    immichPage++;
  }

  const pageItems = collected.slice(skipCount, skipCount + size);
  const hasNextPage = collected.length > skipCount + size || !reachedEnd;

  return {
    people: pageItems,
    page,
    size,
    hasNextPage,
  };
}

/** Immich の顔類似度検索（closestPersonId）で似ている Atlas 連携済み人物候補を返す。 */
export async function getSimilarAtlasPeople(
  immichPersonId: string,
): Promise<ImmichSimilarAtlasPerson[]> {
  const trimmedId = immichPersonId.trim();
  if (!trimmedId) {
    throw new ImmichServiceError(400, 'personId is required');
  }

  const params = new URLSearchParams({
    closestPersonId: trimmedId,
    withHidden: 'false',
    size: '50',
  });

  const res = await immichFetch(`/people?${params.toString()}`);

  if (!res.ok) {
    return [];
  }

  const payload: unknown = await res.json().catch(() => null);
  if (!payload) return [];

  let items: RawImmichPersonListItem[];
  try {
    items = extractImmichPeoplePayload(payload).items;
  } catch {
    return [];
  }

  const rankedImmichIds: string[] = [];
  for (const person of items) {
    if (typeof person?.id !== 'string' || !person.id) continue;
    if (person.id === trimmedId) continue;
    if (person.isHidden) continue;
    rankedImmichIds.push(person.id);
  }

  if (rankedImmichIds.length === 0) return [];

  const atlasPeople = await personRepository.getPeople();
  const atlasByImmichId = new Map(
    atlasPeople
      .filter((p): p is typeof p & { immich_person_id: string } =>
        Boolean(p.immich_person_id),
      )
      .map((p) => [p.immich_person_id, p]),
  );

  const matched: ImmichSimilarAtlasPerson[] = [];
  let rank = 1;
  for (const candidateImmichId of rankedImmichIds) {
    const atlasPerson = atlasByImmichId.get(candidateImmichId);
    if (!atlasPerson) continue;
    matched.push({
      id: atlasPerson.id,
      family_name: atlasPerson.family_name,
      given_name: atlasPerson.given_name,
      immich_person_id: atlasPerson.immich_person_id,
      rank: rank++,
    });
    if (matched.length >= 8) break;
  }

  return matched;
}

/** 指定した Immich 人物を非表示（isHidden: true）にする。 */
export async function hideImmichPeople(
  personIds: string[],
): Promise<ImmichHidePeopleResult> {
  const uniqueIds = Array.from(
    new Set(personIds.map((id) => id.trim()).filter(Boolean)),
  );
  if (uniqueIds.length === 0) {
    throw new ImmichServiceError(400, 'At least one personId is required');
  }

  const hiddenIds: string[] = [];
  const failedIds: string[] = [];

  const concurrency = 5;
  for (let i = 0; i < uniqueIds.length; i += concurrency) {
    const chunk = uniqueIds.slice(i, i + concurrency);
    await Promise.all(
      chunk.map(async (id) => {
        try {
          const res = await immichFetch(`/people/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: { isHidden: true },
          });
          if (res.ok) {
            hiddenIds.push(id);
          } else {
            failedIds.push(id);
          }
        } catch {
          failedIds.push(id);
        }
      }),
    );
  }

  return { hiddenIds, failedIds };
}

/**
 * 未割り当て等の Immich 人物を既存の Immich 人物（targetPersonId）へ統合する。
 * Immich v3+ (POST /people/merge) を優先し、404/405 時は旧 API (POST /people/:id/merge) へフォールバックする。
 */
export async function mergeImmichPeople(
  targetPersonId: string,
  sourcePersonIds: string[],
): Promise<ImmichMergePeopleResult> {
  const target = targetPersonId.trim();
  const sources = Array.from(
    new Set(
      sourcePersonIds
        .map((id) => id.trim())
        .filter((id) => id.length > 0 && id !== target),
    ),
  );

  if (!target || sources.length === 0) {
    throw new ImmichServiceError(
      400,
      'Valid targetPersonId and distinct sourcePersonIds are required',
    );
  }

  let res = await immichFetch('/people/merge', {
    method: 'POST',
    body: { ids: [target, ...sources] },
  });

  if (res.status === 404 || res.status === 405) {
    res = await immichFetch(`/people/${encodeURIComponent(target)}/merge`, {
      method: 'POST',
      body: { ids: sources },
    });
  }

  if (res.status === 404) {
    throw new ImmichServiceError(404, 'Immich person not found');
  }
  if (!res.ok) {
    throw new ImmichServiceError(
      502,
      `Immich person merge failed (${res.status})`,
    );
  }

  return {
    targetPersonId: target,
    mergedIds: sources,
  };
}

/** Immichから人物の顔サムネイルを取得する。 */
export async function getPersonThumbnailProxy(personId: string) {
  return immichFetch(`/people/${encodeURIComponent(personId)}/thumbnail`, {
    acceptJson: false,
  });
}
