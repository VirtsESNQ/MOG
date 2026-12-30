/** Loads a picture. Waits for load, not decode(): decode() can stay open for seconds while the window draws nothing, for example right after the start. */
export const picture = (src: string): Promise<HTMLImageElement> => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Picture not readable')); i.src = src; });
