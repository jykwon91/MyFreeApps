// This package sees no platform's globals, so the DOM and React Native can't leak in.
// Both have a FormData; each consumer's own type is the one that applies, because
// this file loads only when the package checks itself.
declare class FormData {}
// Every platform has timers too; each consumer's own declaration is the one that applies.
declare function setInterval(handler: () => void, timeout: number): number;
declare function clearInterval(id: number): void;
