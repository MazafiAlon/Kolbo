// Price rules shared by the server and the browser (served at /shared/pricing.js).

/** A product is on sale when it has a sale price that is lower than its regular price. */
export const isSale = p => +p.sale > 0 && +p.sale < +p.price;

/** The price a customer pays per kg / unit right now. */
export const effectivePrice = p => (isSale(p) ? +p.sale : +p.price);
