/** The sidebar can mount before Harness finishes restoring its session. */
export async function loadPanelState(request, { active = () => true, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), attempts = 6 } = {}) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (!active()) return null;
    try { return await request('state'); }
    catch (error) {
      if (!String(error.message).includes('请先在 Harness 中打开此会话') || attempt === attempts - 1) throw error;
      await wait(500 * (attempt + 1));
    }
  }
}
