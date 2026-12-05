"use strict";

const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const excluded = new Set(["email-template.html"]);

function htmlFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".git", ".vercel"].includes(entry.name)) return [];
      return htmlFiles(fullPath);
    }
    return entry.name.endsWith(".html") && !excluded.has(entry.name) ? [fullPath] : [];
  });
}


const menuOpening = /<div\b[^>]*\bid="myDropdown"[^>]*>/i;
const languageLink = /<a\b(?=[^>]*\bclass="[^"]*\blang-switch-pill\b)[^>]*>/i;

function findMenu(html) {
  const opening = menuOpening.exec(html);
  if (!opening) return null;

  const start = opening.index + opening[0].length;
  const divTag = /<\/?div\b[^>]*>/gi;
  divTag.lastIndex = start;
  let depth = 1;
  for (let tag; (tag = divTag.exec(html)); ) {
    depth += tag[0].startsWith("</") ? -1 : 1;
    if (depth === 0) {
      const indent = html.slice(html.lastIndexOf("\n", opening.index) + 1, opening.index);
      return { start, end: tag.index, indent, content: html.slice(start, tag.index), cleanRoutes: opening[0].includes("data-clean-menu-links") };
    }
  }
  throw new Error("Unclosed Core menu");
}

const homeMenus = {
  en: findMenu(fs.readFileSync(path.join(root, "index.html"), "utf8")),
  ar: findMenu(fs.readFileSync(path.join(root, "ar", "index.html"), "utf8")),
};

function synchronizeMenu(html, file, isArabic) {
  const menu = findMenu(html);
  if (!menu) return html;

  const reference = homeMenus[isArabic ? "ar" : "en"];
  const hrefOf = (link) => link.match(/\bhref="([^"]*)"/i)?.[1];
  const localizedLink = menu.content.match(languageLink)?.[0];
  if (!localizedLink || !hrefOf(localizedLink)) throw new Error("Core menu needs a language switch in " + file);

  let content = reference.content.replace(languageLink, () => localizedLink);
  if (menu.cleanRoutes) {
    const prefix = isArabic ? "/ar" : "";
    content = content.replace(/href="(?:index\.html)?(#(?:tools|about|team|contact))"/g,
      (_, fragment) => 'href="' + (prefix || "/") + fragment + '"');
    content = content.replace(/href="([a-z][\w-]*)\.html"/g,
      (_, route) => 'href="' + prefix + "/" + route + '"');
  } else if (path.basename(file) !== "index.html") {
    content = content.replace(/href="#(tools|about|team|contact)"/g, 'href="index.html#$1"');
  }

  // Keep explicit current-page markers on their original navigation items.
  const route = (href) => href?.replace(/^\/?(?:ar\/)?/, "").replace(/\.html$/, "");
  const active = new Set([...menu.content.matchAll(/<a\b[^>]*aria-current="page"[^>]*>/gi)]
    .map(([link]) => route(hrefOf(link))));
  content = content.replace(/<a\b[^>]*>/gi, (link) =>
    !languageLink.test(link) && active.has(route(hrefOf(link))) ? link.replace(/>$/, ' aria-current="page">') : link
  );

  const eol = html.includes("\r\n") ? "\r\n" : "\n";
  const itemIndent = (body) => body.match(/^[ \t]*(?=<a\b)/m)?.[0] || "";
  const templateIndent = itemIndent(reference.content);
  const pageIndent = itemIndent(menu.content);
  content = content.split(/\r?\n/).map((line) =>
    line.trim() && line.startsWith(templateIndent) ? pageIndent + line.slice(templateIndent.length) : line
  ).join(eol).replace(/[ \t]*$/, menu.indent);
  return html.slice(0, menu.start) + content + html.slice(menu.end);
}

function synchronize(file, checkMenus) {
  let html = fs.readFileSync(file, "utf8");
  const original = html;
  const isArabic = /[\\/]ar[\\/]/.test(file) || /<html[^>]+lang=["']ar/i.test(html);
  html = synchronizeMenu(html, file, isArabic);
  if (checkMenus) return html !== original;
  if (process.argv.includes("--menus-only")) {
    if (html !== original) fs.writeFileSync(file, html, "utf8");
    return html !== original;
  }
  const menuLabel = isArabic ? "فتح القائمة" : "Open menu";
  const navLabel = isArabic ? "التنقل الرئيسي" : "Primary navigation";
  const skipLabel = isArabic ? "انتقل إلى المحتوى الرئيسي" : "Skip to main content";

  html = html.replace(
    /<div class="core-menu" id="coreMenu"[^>]*>([\s\S]*?<span class="dot"[^>]*><\/span>[\s\S]*?<span class="dot"[^>]*><\/span>[\s\S]*?<span class="dot"[^>]*><\/span>[\s\S]*?<span class="dot"[^>]*><\/span>[\s\S]*?<span class="dot"[^>]*><\/span>[\s\S]*?<span class="dot"[^>]*><\/span>[\s\S]*?)<\/div>/,
    `<button class="core-menu" id="coreMenu" type="button" aria-label="${menuLabel}" aria-expanded="false" aria-controls="myDropdown" title="${menuLabel}">$1</button>`
  );

  html = html.replace(
    /<button class="core-menu" id="coreMenu"(?![^>]*aria-expanded)[^>]*>/,
    (tag) => tag.replace(">", ` aria-expanded="false" aria-controls="myDropdown">`)
  );
  html = html.replace(/<h1 id="logo">([\s\S]*?)<\/h1>/, '<div id="logo" aria-label="NexCore Labs">$1</div>');
  html = html.replace(/<(div|header) class="navbar"(?![^>]*role=)/, `<$1 class="navbar" role="navigation" aria-label="${navLabel}"`);
  html = html.replace(/<main(?![^>]*id=)/, '<main id="main-content"');
  if (/<body[^>]*>/i.test(html) && !html.includes('class="skip-link"')) {
    html = html.replace(/(<body[^>]*>)/i, `$1\n  <a class="skip-link" href="#main-content">${skipLabel}</a>`);
  }
  // Paused products remain directly reachable, but not promoted in primary menus.
  html = html.replace(/\s*<a[^>]+class="[^"]*ai-link[^"]*"[^>]*>[\s\S]*?<\/a>/g, "");
  html = html.replace(/\s*<a[^>]+title="Pricing Plans"[^>]*>[\s\S]*?<\/a>/g, "");
  html = html.replace(/\s*<a[^>]+title="خطط (?:التسعير|الأسعار)"[^>]*>[\s\S]*?<\/a>/g, "");

  if (html !== original) fs.writeFileSync(file, html, "utf8");
  return html !== original;
}

const files = htmlFiles(root);
const checkMenus = process.argv.includes("--check-menus");
const changed = files.filter((file) => synchronize(file, checkMenus));
if (checkMenus) {
  if (changed.length) {
    console.error("Core menus differ from their homepages:\n" + changed.map((file) => path.relative(root, file)).join("\n"));
    process.exitCode = 1;
  } else {
    console.log("Core menus match their English and Arabic homepages.");
  }
} else {
  console.log(`Shared shell synchronized: ${changed.length} changed, ${files.length} checked.`);
}
