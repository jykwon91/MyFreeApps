// This package sees no platform's globals, so the DOM and React Native can't leak in.
// Nothing is declared yet: the lineup library's endpoints use no browser or runtime global.
// If one is needed, declare only what is used here; each consumer's own type applies,
// because this file loads only when the package checks itself.
