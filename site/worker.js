/**
 * agentbox.rovira.sh's Worker (wrangler.jsonc): the static build, served as Workers assets, over
 * HTTPS only. It runs first on every request, so a page asked for over plain HTTP is redirected
 * to the same address over HTTPS before anything is served: the rovira.sh zone does not do it for
 * its hosts. Everything else is the build as it is, with the headers of public/_headers. Nothing
 * marks a page `no-transform`, so Cloudflare compresses its body on the way out; the zone adds no
 * analytics of its own (README.md, "Hosting"), and .github/workflows/live-site.yml checks both on
 * the served site.
 *
 * Plain JavaScript, typed in JSDoc, so tests/site-hosting.test.mjs runs it as it is.
 */

/**
 * @typedef {object} Env
 * @property {{ fetch(request: Request): Promise<Response> }} ASSETS The static build (dist/), as
 *   wrangler.jsonc's assets binding.
 */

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
    return env.ASSETS.fetch(request);
  },
};
