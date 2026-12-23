// Eleventy build config for darcyneal.com.
// Input is the repo root; output is _site/ (gitignored, deployed by GitHub Actions).
// PATH_PREFIX and SITE_URL come from the environment so the same config works
// at darcyneal.com (and still at drc3p0.github.io/DarcyNeal.com/ via build:pages).
import pluginRss from "@11ty/eleventy-plugin-rss";

export default function (eleventyConfig) {
  // Origin only; PATH_PREFIX carries the subpath. The feed plugin also installs
  // the HTML base transform, which prefixes every root-relative link in the
  // output, so templates use plain "/path" links and no `url` filter.
  const siteUrl = process.env.SITE_URL || "https://darcyneal.com";

  eleventyConfig.addPassthroughCopy("css");
  eleventyConfig.addPassthroughCopy("js");
  eleventyConfig.addPassthroughCopy("images");
  eleventyConfig.addPassthroughCopy("creation.html");

  eleventyConfig.addGlobalData("siteUrl", siteUrl);

  // Portfolio entries, newest first by date, then by explicit `order`.
  eleventyConfig.addCollection("creations", (api) =>
    api.getFilteredByTag("creations").sort((a, b) => {
      const d = b.date - a.date;
      return d !== 0 ? d : (a.data.order ?? 999) - (b.data.order ?? 999);
    })
  );

  eleventyConfig.addFilter("head", (arr, n) => (arr || []).slice(0, n));
  const prefix = process.env.PATH_PREFIX || "/";
  // Structured data for search engines and AI assistants (see _includes/base.njk).
  eleventyConfig.addFilter("words", text => text.trim().split(/\s+/).length);
  eleventyConfig.addShortcode("jsonld", (page, title, desc, image, tags, tag, site, profile) => {
    const abs = (p) => new URL((prefix + String(p).replace(/^\//, "")).replace(/^\//, ""), siteUrl).href;
    const person = { "@type": "Person", "@id": `${siteUrl}/#person`, name: site.name, url: `${siteUrl}/`,
      jobTitle: profile.identity, description: profile.bios[0].text, email: site.email,
      knowsAbout: profile.topics, image: abs("/images/music/solo/rock-lottery-dans-silverleaf.jpg"),
      affiliation: profile.affiliations.map(name => ({ "@type": "Organization", name })),
      subjectOf: profile.highlights.map(([year, name, detail, slug]) => ({ "@type":"WebPage", name, url:abs("/creations/" + slug + "/") })),
      sameAs: site.sameAs.filter(url => !url.includes("sporklogic.com")) };
    const blocks = [];
    const isMusic = tags && tags.includes("music"), isWork = tags && tags.includes("creations");
    if (page.url === "/") blocks.push({ "@context": "https://schema.org", "@graph": [person, { "@type": "WebSite", name: site.name, url: `${siteUrl}/`, author: { "@id": `${siteUrl}/#person` } }] });
    else if (["/about/", "/cv/", "/press/"].includes(page.url)) blocks.push({
      "@context": "https://schema.org", "@type": page.url === "/about/" ? "ProfilePage" : "WebPage",
      url: abs(page.url), name: title + " · " + site.name, mainEntity: person
    });
    else if (isWork || isMusic) {
      blocks.push({ "@context": "https://schema.org", "@type": isMusic ? "MusicGroup" : "CreativeWork", name: title, headline: title, description: desc, image: abs(image), url: abs(page.url),
        datePublished: new Date(page.date).toISOString().slice(0, 10), author: { "@id": `${siteUrl}/#person` }, keywords: tag });
      blocks.push({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
        { "@type": "ListItem", position: 2, name: isMusic ? "Music" : "Creations", item: abs(isMusic ? "/music/" : "/work/") },
        { "@type": "ListItem", position: 3, name: title, item: abs(page.url) }] });
    }
    return blocks.map((b) => `<script type="application/ld+json">${JSON.stringify(b)}</script>`).join("\n");
  });

  // Site-relative path (as Eleventy gives it, no prefix) to a full URL that includes the prefix.
  eleventyConfig.addFilter("toAbsolute", (path) => new URL((prefix + String(path).replace(/^\//, "")).replace(/^\//, ""), siteUrl).href);
  eleventyConfig.addFilter("youtubeId", (url) => {
    const m = String(url).match(/[?&]v=([^&]+)/) || String(url).match(/youtu\.be\/([^?&]+)/);
    return m ? m[1] : null;
  });
  eleventyConfig.addFilter("isoDate", (d) => new Date(d).toISOString().slice(0, 10));

  // Adds the date/url filters used by feed.njk and (once) the HTML base
  // transform that prefixes root-relative links with PATH_PREFIX.
  eleventyConfig.addPlugin(pluginRss);

  return {
    dir: { input: ".", output: "_site", includes: "_includes", data: "_data" },
    pathPrefix: process.env.PATH_PREFIX || "/",
    templateFormats: ["md", "njk"],
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
}
