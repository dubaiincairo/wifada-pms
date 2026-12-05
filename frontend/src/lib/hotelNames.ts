import { call } from "./api"
import { setHotelNames } from "./i18n"

/** Fetch the hotel's Arabic names (room types, rate plans, hotels) and hand
 * them to the translator. Called once the app opens and after one is edited;
 * a failure leaves the English names showing. */
export function refreshHotelNames(): Promise<void> {
  return call<Record<string, string>>("kamra.data_names.arabic_names")
    .then((names) => setHotelNames(names ?? {}))
    .catch(() => undefined)
}
