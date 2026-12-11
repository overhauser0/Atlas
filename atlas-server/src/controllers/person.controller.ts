// atlas-server/src/controllers/person.controller.ts

import { Context } from 'hono';
import { PieceSourceSchema } from '../models/piece.model';
import * as personService from '../services/person.service';

export const getPeople = async (c: Context) => {
  return c.json({ people: await personService.getPeople() }, 200);
};

export const getPerson = async (c: Context) => {
  const person = await personService.getPersonById(c.req.param('id') || '');
  return c.json({ person }, 200);
};

export const createPerson = async (c: Context) => {
  const person = await personService.createPerson(await c.req.json());
  return c.json({ person }, 201);
};

export const updatePerson = async (c: Context) => {
  const person = await personService.updatePerson(
    c.req.param('id') || '',
    await c.req.json(),
  );
  return c.json({ person }, 200);
};

export const updateImmichPerson = async (c: Context) => {
  const result = await personService.updateImmichPerson(
    c.req.param('id') || '',
  );
  return c.json({ success: true, data: result }, 200);
};

export const deletePerson = async (c: Context) => {
  await personService.deletePerson(c.req.param('id') || '');
  return c.json({ success: true }, 200);
};

export const getPersonPieces = async (c: Context) => {
  const person_pieces = await personService.getPersonPieces(
    c.req.param('id') || '',
  );
  return c.json({ person_pieces }, 200);
};

export const getPiecePeople = async (c: Context) => {
  const parsedSource = PieceSourceSchema.safeParse(c.req.query('source'));
  if (!parsedSource.success) {
    return c.json(
      { success: false, code: 'INVALID_SOURCE', message: 'Invalid source.' },
      400,
    );
  }

  const people = await personService.getPiecePeople(
    c.req.param('id') || '',
    parsedSource.data,
  );
  return c.json({ people }, 200);
};

export const createPersonPiece = async (c: Context) => {
  const person_piece = await personService.createPersonPiece(
    c.req.param('id') || '',
    await c.req.json(),
  );
  return c.json({ person_piece }, 201);
};

export const getPersonPiece = async (c: Context) => {
  const person_piece = await personService.getPersonPiece(
    c.req.param('id') || '',
    c.req.param('personPieceId') || '',
  );
  return c.json({ person_piece }, 200);
};

export const updatePersonPiece = async (c: Context) => {
  const person_piece = await personService.updatePersonPiece(
    c.req.param('id') || '',
    c.req.param('personPieceId') || '',
    await c.req.json(),
  );
  return c.json({ person_piece }, 200);
};

export const deletePersonPiece = async (c: Context) => {
  await personService.deletePersonPiece(
    c.req.param('id') || '',
    c.req.param('personPieceId') || '',
  );
  return c.json({ success: true }, 200);
};
