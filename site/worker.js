/**
 * agentbox.rovira.sh's Worker (wrangler.jsonc): the static build, served as Workers assets, over
 * HTTPS only. It runs first on every request, so a page asked for over plain HTTP is redirected
 * to the same address over HTTPS before anything is served: the rovira.sh zone does not do it for
 * its hosts. Everything else is the build, with the headers of public/_headers.
 *
 * A page (HTML) is also marked `no-transform`. The rovira.sh zone's Web Analytics injects its own
 * beacon into the pages it serves, and the site already carries its own, with its own token
 * (layouts/Base.astro): Cloudflare injects nothing into an answer marked `no-transform`, so each
 * page is counted once, on the site's own Web Analytics. Rules that leave one host out are not
 * available on the zone's plan.
 *
 * Plain JavaScript, typed in JSDoc, so tests/site-hosting.test.mjs runs it as it is.
 */

/**
 * @typedef {object} Env
 * @property {{ fetch(request: Request): Promise<Response> }} ASSETS The static build (dist/), as
 *   wrangler.jsonc's assets binding.
 */

/**
 * A page's answer with `no-transform` added to its Cache-Control, so Cloudflare injects nothing
 * into it; any other answer as it is.
 * @param {Response} answer
 * @returns {Response}
 */
function withoutInjection(answer) {
  if (!answer.headers.get("content-type")?.startsWith("text/html")) return answer;
  const page = new Response(answer.body, answer);
  const cache = page.headers.get("cache-control");
  page.headers.set("cache-control", cache ? `${cache}, no-transform` : "no-transform");
  return page;
}

export default {
  /**
   * @param {Request} request
   * @param {Env} env
   * @returns {Promise<Response>}
   */
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.protocol === "http:") {
      url.protocol = "https:";
      // 308: permanent, and the method is kept.
      return Response.redirect(url.href, 308);
    }
    return withoutInjection(await env.ASSETS.fetch(request));
  },
};
