import { db } from '../db/client';
import {
  PersonInput,
  PersonPieceInput,
  UpdatePersonInput,
} from '../models/person.model';

export const getPeople = async () =>
  await db
    .selectFrom('people')
    .selectAll()
    .orderBy('family_name', 'asc')
    .orderBy('given_name', 'asc')
    .execute();

export const getPersonById = async (id: string) =>
  await db
    .selectFrom('people')
    .selectAll()
    .where('id', '=', id)
    .executeTakeFirst();

export const createPerson = async (data: PersonInput) =>
  await db
    .insertInto('people')
    .values({
      family_name: data.family_name,
      given_name: data.given_name ?? null,
      ruby_family_name: data.ruby_family_name ?? null,
      ruby_given_name: data.ruby_given_name ?? null,
      tags: data.tags ?? null,
      immich_person_id: data.immich_person_id ?? null,
      google_contact_id: data.google_contact_id ?? null,
      birthday: data.birthday ?? null,
      blood_type: data.blood_type ?? null,
      notes: data.notes ?? null,
    })
    .onConflict((oc) =>
      oc.column('google_contact_id').doUpdateSet({
        family_name: (eb) => eb.ref('excluded.family_name'),
        given_name: (eb) => eb.ref('excluded.given_name'),
        ruby_family_name: (eb) => eb.ref('excluded.ruby_family_name'),
        ruby_given_name: (eb) => eb.ref('excluded.ruby_given_name'),
        birthday: (eb) => eb.ref('excluded.birthday'),
        notes: (eb) => eb.ref('excluded.notes'),
      }),
    )
    .returningAll()
    .executeTakeFirstOrThrow();

export const updatePerson = async (id: string, data: UpdatePersonInput) =>
  await db
    .updateTable('people')
    .set({ ...data, updated_at: new Date() })
    .where('id', '=', id)
    .returningAll()
    .executeTakeFirst();

export const deletePerson = async (id: string) => {
  const result = await db
    .deleteFrom('people')
    .where('id', '=', id)
    .returning('id')
    .executeTakeFirst();
  return result !== undefined;
};

export const getPersonPieces = async (personId: string) =>
  await db
    .selectFrom('person_pieces')
    .selectAll()
    .where('person_id', '=', personId)
    .orderBy('created_at', 'asc')
    .execute();

export const getPeopleByPiece = async (
  pieceId: string,
  source: 'NOTION' | 'LOCAL',
) => {
  const query = db
    .selectFrom('person_pieces as pp')
    .innerJoin('people as p', 'p.id', 'pp.person_id')
    .select(['p.id', 'p.family_name', 'p.given_name']);

  return source === 'NOTION'
    ? await query.where('pp.notion_piece_id', '=', pieceId).execute()
    : await query.where('pp.local_piece_id', '=', pieceId).execute();
};

export const getPersonPieceById = async (personId: string, id: string) =>
  await db
    .selectFrom('person_pieces')
    .selectAll()
    .where('person_id', '=', personId)
    .where('id', '=', id)
    .executeTakeFirst();

export const createPersonPiece = async (data: PersonPieceInput) =>
  await db
    .insertInto('person_pieces')
    .values({
      person_id: data.person_id,
      notion_piece_id: data.notion_piece_id ?? null,
      local_piece_id: data.local_piece_id ?? null,
    })
    .returningAll()
    .executeTakeFirstOrThrow();

export const updatePersonPiece = async (
  personId: string,
  id: string,
  data: Pick<PersonPieceInput, 'notion_piece_id' | 'local_piece_id'>,
) =>
  await db
    .updateTable('person_pieces')
    .set({
      notion_piece_id: data.notion_piece_id ?? null,
      local_piece_id: data.local_piece_id ?? null,
    })
    .where('person_id', '=', personId)
    .where('id', '=', id)
    .returningAll()
    .executeTakeFirst();

export const deletePersonPiece = async (personId: string, id: string) => {
  const result = await db
    .deleteFrom('person_pieces')
    .where('person_id', '=', personId)
    .where('id', '=', id)
    .returning('id')
    .executeTakeFirst();
  return result !== undefined;
};

/** ローカル Piece に紐づく person_pieces の参照先を Notion Piece へ付け替える。 */
export const migrateLocalPieceLinksToNotion = async (
  localPieceId: string,
  notionPieceId: string,
) => {
  return await db
    .updateTable('person_pieces')
    .set({
      notion_piece_id: notionPieceId,
      local_piece_id: null,
    })
    .where('local_piece_id', '=', localPieceId)
    .returning('id')
    .execute();
};

/** Notion Piece に紐づく person_pieces の参照先をローカル Piece へ付け替える。 */
export const migrateNotionPieceLinksToLocal = async (
  notionPieceId: string,
  localPieceId: string,
) => {
  return await db
    .updateTable('person_pieces')
    .set({
      notion_piece_id: null,
      local_piece_id: localPieceId,
    })
    .where('notion_piece_id', '=', notionPieceId)
    .returning('id')
    .execute();
};
