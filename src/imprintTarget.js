import { parseImprint } from "./imprintLink.js";
import { filmLocations } from "./polls.js";

// Only resolve exact public subject IDs. A poll rank can be shared by films,
// and a Criterion box number is not the identity of a film inside that box.
export function imprintTarget(hash, preferred, index) {
  const request = parseImprint(hash);
  const film = request && index.byId.get(request.id);
  if (!film) return;
  const locations = filmLocations(film).filter(({ target }) => target != null);
  const diary = request.source === "diary";
  const source = diary ? preferred : request.source;
  const match =
    locations.find((item) => item.source === source) ??
    (diary ? locations[0] : undefined);
  if (match) return { source: match.source, id: request.id, diary };
}
