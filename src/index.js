// REFERRAL.EXE Worker entry. The logic is in app.js; the keeper's page is imported as text (see wrangler.toml, [[rules]]).
import adminHtml from './admin.html';
import { handle, housekeeping } from './app.js';

export default {
  fetch: (request, env, ctx) => handle(request, env, ctx, { adminHtml }),
  // once a day: drop visit records older than the retention setting
  scheduled: (event, env, ctx) => { ctx.waitUntil(housekeeping(env)); }
};
