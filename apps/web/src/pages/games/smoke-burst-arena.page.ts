// Preserve previously issued combat invite links without presenting a second
// game on the new Rock Paper Scissors entry screen.
// Await the selected controller before the standalone shell mounts Mini Omni.
// A fire-and-forget import races the controller replacing #app children.
export {};
const params = new URLSearchParams(location.search);
if (params.get('mode') === 'invite' || params.get('mode') === 'legacy') {
  await import('./smoke-burst-legacy.page');
} else {
  await import('./smoke-rps.page');
}
