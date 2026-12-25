// Preserve previously issued combat invite links without presenting a second
// game on the new Rock Paper Scissors entry screen.
const params = new URLSearchParams(location.search);
if (params.get('mode') === 'invite' || params.get('mode') === 'legacy') {
  void import('./smoke-burst-legacy.page');
} else {
  void import('./smoke-rps.page');
}
