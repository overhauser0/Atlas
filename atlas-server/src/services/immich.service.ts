// atlas-server/src/services/immich.service.ts

export { ImmichServiceError } from './immich/immich.client';
export {
  getImmichStatsFromCache,
  syncImmichStatsCache,
} from './immich/immich-stats.service';
export {
  buildSearchDateRange,
  getMissingDateAssets,
  getThumbnailProxy,
  searchMyAssets,
  updateAssetsDate,
  type SearchAssetResult,
} from './immich/immich-assets.service';
export {
  addAssetsToImmichAlbum,
  createImmichAlbum,
  getPieceImmichAlbum,
  linkPieceImmichAlbum,
  listImmichAlbums,
  unlinkPieceImmichAlbum,
} from './immich/immich-albums.service';
export {
  getPersonThumbnailProxy,
  getSimilarAtlasPeople,
  getUnnamedImmichPeople,
  hideImmichPeople,
  matchImmichPeopleToAtlas,
  mergeImmichPeople,
  searchImmichPeopleByName,
  updateImmichPerson,
} from './immich/immich-people.service';
