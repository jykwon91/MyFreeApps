export function webPreloadImage(url: string): void {
  new Image().src = url;
}
