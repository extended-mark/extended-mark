/** What build.mjs wrote into the page for its script. */
export function given<T>(): T {
  return JSON.parse(document.getElementById("given")!.textContent!) as T;
}
